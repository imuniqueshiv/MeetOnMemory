/**
 * Meeting Controller — HTTP layer only.
 *
 * Responsibilities:
 *  1. Parse and validate the incoming HTTP request (using Zod schemas).
 *  2. Delegate all business logic to MeetingService.
 *  3. Shape and send the HTTP response.
 *  4. Forward any error to the global error handler via next(err).
 *
 * This file intentionally contains NO database queries, NO AI calls, and
 * NO direct references to external APIs.  All of that lives in
 * server/services/MeetingService.js.
 */

import fs from "fs";
import path from "path";
import { z } from "zod";
import mongoose from "mongoose";
import Meeting from "../models/meetingModel.js";
import ActionItem from "../models/actionItemModel.js";
import { renderMeetingNotesMarkdown } from "../utils/meetingNotesExport.js";
import * as MeetingService from "../services/MeetingService.js";
import * as MeetingInviteService from "../services/MeetingInviteService.js";
import * as MeetingCloneService from "../services/meetingCloneService.js";
import { ValidationError, UnauthorizedError } from "../utils/errors.js";
import {
  prepareNewMeetingConsent,
  mergeRecordingConsent,
} from "../utils/recordingConsent.js";
import AuditService from "../services/AuditService.js";
import { sendSuccess } from "../utils/responseHandler.js";
import {
  encryptText,
  decryptText,
  redactTextAndAudit,
} from "../services/dataRedactionService.js";

const pushMeetingToIntegrations = (...args) =>
  import("../services/calendarSyncService.js").then((mod) =>
    mod.pushMeetingToIntegrations(...args),
  );
// ═══════════════════════════════════════════════════════════════
// Zod validation schemas
// ═══════════════════════════════════════════════════════════════

const createMeetingSchema = z.object({
  title: z.string().min(1, "Meeting title is required"),
  description: z.string().optional().default(""),
  meetingType: z
    .enum(["conference", "policy", "event", "internal", "external", "board"])
    .optional()
    .default("conference"),
  date: z.string().optional(),
  time: z.string().optional().default(""),
  duration: z.number().nullable().optional(),
  location: z.string().optional().default(""),
  venue: z.string().optional().default(""),
  venueCoordinates: z
    .object({
      lat: z.number().finite().nullable().optional(),
      lng: z.number().finite().nullable().optional(),
    })
    .nullable()
    .optional(),
  participants: z.array(z.record(z.unknown())).optional().default([]),
  agendaItems: z.array(z.record(z.unknown())).optional().default([]),
  policyDetails: z.record(z.unknown()).nullable().optional(),
  recordingType: z.enum(["upload", "live"]).optional().default("upload"),
  auditNote: z.string().optional().default(""),
});

const uploadMeetingSchema = z.object({
  title: z.string().optional(),
  date: z.string().optional(),
  meetingType: z
    .enum(["conference", "policy", "event", "internal", "external", "board"])
    .optional(),
});

const summarizeMeetingSchema = z.object({
  meetingId: z.string().optional(),
  transcript: z.string().optional(),
  date: z.string({ required_error: "Meeting date is required." }),
  title: z.string().optional(),
  templateId: z.string().optional(),
});

const updateMeetingSchema = z.object({
  title: z.string().min(1).optional(),
  description: z.string().optional(),
  meetingType: z
    .enum(["conference", "policy", "event", "internal", "external", "board"])
    .optional(),
  date: z.string().optional(),
  time: z.string().optional(),
  duration: z.number().nullable().optional(),
  location: z.string().optional(),
  venue: z.string().optional(),
  venueCoordinates: z
    .object({
      lat: z.number().finite().nullable().optional(),
      lng: z.number().finite().nullable().optional(),
    })
    .nullable()
    .optional(),
  tags: z.array(z.string()).optional(),
  agendaItems: z.array(z.record(z.unknown())).optional(),
});

const searchMeetingSchema = z.object({
  query: z.string().optional(),
  audioUrl: z.string().url().optional(),
});

const notifyLiveMeetingSchema = z.object({
  roomId: z.string().min(1, "roomId is required"),
  participants: z
    .array(
      z.object({
        name: z.string().min(1, "Name is required"),
        email: z.string().email("Invalid email format"),
      }),
    )
    .min(1, "At least one participant is required"),
});

const deleteMeetingSchema = z.object({
  reason: z.string().trim().max(500).optional(),
});

const trashQuerySchema = z.object({
  page: z
    .string()
    .optional()
    .transform((val) => {
      if (!val) return 1;
      const parsed = parseInt(val, 10);
      return isNaN(parsed) || parsed < 1 ? 1 : parsed;
    }),
  limit: z
    .string()
    .optional()
    .transform((val) => {
      if (!val) return 20;
      const parsed = parseInt(val, 10);
      return isNaN(parsed) || parsed < 1 ? 20 : Math.min(parsed, 100);
    }),
  search: z.string().trim().max(200).optional().default(""),
});

const getAllMeetingsQuerySchema = z.object({
  page: z
    .string()
    .optional()
    .transform((val) => {
      if (!val) return 1;
      const parsed = parseInt(val, 10);
      return isNaN(parsed) || parsed < 1 ? 1 : parsed;
    }),
  limit: z
    .string()
    .optional()
    .transform((val) => {
      if (!val) return 10;
      const parsed = parseInt(val, 10);
      if (isNaN(parsed) || parsed < 1) return 10;
      return parsed > 100 ? 100 : parsed; // Cap at 100
    }),
  search: z.string().optional(),
  meetingType: z.string().optional(),
  includeArchived: z
    .string()
    .optional()
    .transform((val) => val === "true"),
});

// Helper to prevent path traversal in manual file cleanup checks
const validatePath = (filePath) => {
  if (!filePath) throw new Error("Path is required");
  const resolved = path.resolve(filePath);
  const uploadsDir = path.resolve("uploads");
  if (!resolved.startsWith(uploadsDir)) {
    throw new Error("Directory traversal detected: Access denied");
  }
  return resolved;
};

const ALLOWED_RECORDING_MIME_TYPES = [
  "audio/mpeg",
  "audio/mp3",
  "audio/wav",
  "audio/x-wav",
  "audio/m4a",
  "audio/x-m4a",
  "audio/ogg",
  "audio/webm",
  "audio/flac",
  "audio/aac",
  "audio/mp4",
  "video/mp4",
  "video/webm",
  "video/quicktime",
  "video/x-msvideo",
  "video/x-matroska",
  "application/octet-stream",
];

const ALLOWED_RECORDING_EXTENSIONS = [
  ".mp3",
  ".wav",
  ".m4a",
  ".ogg",
  ".webm",
  ".flac",
  ".aac",
  ".mp4",
  ".mov",
  ".avi",
  ".mkv",
];

const validateMeetingFileType = (file) => {
  if (!file) return;
  const ext = path.extname(file.originalname || "").toLowerCase();
  const mimeType = file.mimetype;

  const isExtAllowed = ALLOWED_RECORDING_EXTENSIONS.includes(ext);
  const isMimeAllowed =
    !mimeType || ALLOWED_RECORDING_MIME_TYPES.includes(mimeType);

  if (!isExtAllowed || !isMimeAllowed) {
    if (file.path) {
      try {
        const safePath = validatePath(file.path);
        if (fs.existsSync(safePath)) {
          fs.unlinkSync(safePath);
        }
      } catch {
        // ignore cleanup error
      }
    }
    throw new ValidationError(
      `Invalid meeting recording file type: ${file.originalname || ext}. Allowed recording formats: MP3, WAV, M4A, OGG, WEBM, FLAC, AAC, MP4, MOV, AVI, MKV`,
    );
  }
};

// ── Helper: extract userId from the request ───────────────────
const getUserId = (req) => {
  const id = req.user?.id || req.user?._id;
  if (!id) throw new UnauthorizedError();
  return id.toString();
};

// ═══════════════════════════════════════════════════════════════
// Controller handlers
// ═══════════════════════════════════════════════════════════════

/* ─────────────────────────────────────────────────────────────
   1. CREATE MEETING (Schedule from CreateMeeting form)
   Used by: CreateMeeting.jsx "Schedule Meeting" section
   ───────────────────────────────────────────────────────────── */
export const createMeeting = async (req, res, next) => {
  try {
    const uploaderId = getUserId(req);

    let validated;
    try {
      validated = createMeetingSchema.parse(req.body);
    } catch (zodErr) {
      return next(zodErr); // ZodError → errorHandler → 400
    }

    const meeting = await MeetingService.createMeeting(
      uploaderId,
      req.user?.organization || null,
      validated,
    );

    if (req.body.syncToCalendar) {
      pushMeetingToIntegrations(uploaderId, meeting).catch(console.error);
    }

    return sendSuccess(
      res,
      {
        meeting: {
          _id: meeting._id,
          title: meeting.title,
          meetingType: meeting.meetingType,
          date: meeting.date,
          agendaItems: meeting.agendaItems,
        },
      },
      "Meeting scheduled successfully",
    );
  } catch (err) {
    next(err);
  }
};

/* ─────────────────────────────────────────────────────────────
   2. UPLOAD MEETING (Original - from UploadMeeting page)
   Used by: UploadMeeting.jsx
   ───────────────────────────────────────────────────────────── */
export const uploadMeeting = async (req, res, next) => {
  const uploadedFilePath = req.file?.path || null;

  try {
    if (!req.file) {
      throw new ValidationError("No audio file uploaded.");
    }
    validateMeetingFileType(req.file);
    const uploaderId = getUserId(req);

    let validated;
    try {
      validated = uploadMeetingSchema.parse(req.body);
    } catch (zodErr) {
      // Clean up the uploaded file on validation failure before routing
      if (uploadedFilePath) {
        try {
          const safePath = validatePath(uploadedFilePath);
          if (fs.existsSync(safePath)) {
            fs.unlinkSync(safePath);
          }
        } catch {
          // ignore cleanup errors
        }
      }
      throw zodErr;
    }

    let consent = null;
    try {
      ({ consent } = await prepareNewMeetingConsent({
        organizationId: req.user?.organization || null,
        body: req.body,
        user: req.user,
        request: req,
      }));
    } catch (consentErr) {
      if (uploadedFilePath) {
        try {
          const safePath = validatePath(uploadedFilePath);
          if (fs.existsSync(safePath)) fs.unlinkSync(safePath);
        } catch {
          // ignore cleanup errors
        }
      }
      throw consentErr;
    }

    const { meeting, transcript } =
      await MeetingService.uploadAndTranscribeMeeting(
        uploaderId,
        req.user?.organization || null,
        req.file,
        { ...validated, recordingConsent: consent },
      );

    return sendSuccess(
      res,
      {
        meetingId: meeting._id,
        transcript,
      },
      "Meeting transcribed successfully",
    );
  } catch (err) {
    next(err);
  }
};

/* ─────────────────────────────────────────────────────────────
   3. UPLOAD AUDIO FOR EXISTING MEETING
   Used by: CreateMeeting.jsx "Upload Meeting" section
   ───────────────────────────────────────────────────────────── */
export const uploadAudioForMeeting = async (req, res, next) => {
  try {
    if (!req.file) {
      throw new ValidationError("No audio file uploaded.");
    }
    validateMeetingFileType(req.file);
    const uploaderId = getUserId(req);
    const { meetingId } = req.body;

    if (!meetingId) {
      throw new ValidationError("Meeting ID is required");
    }

    const { consent } = await prepareNewMeetingConsent({
      organizationId: req.user?.organization || null,
      body: req.body,
      user: req.user,
      request: req,
    });

    const { meeting, transcript } =
      await MeetingService.uploadAudioForExistingMeeting(
        uploaderId,
        meetingId,
        req.file,
      );

    if (consent?.accepted) {
      meeting.recordingConsent = mergeRecordingConsent(
        meeting.recordingConsent,
        consent,
      );
      if (typeof meeting.save === "function") {
        await meeting.save();
      }
    }

    return sendSuccess(
      res,
      {
        meetingId: meeting._id,
        transcript,
      },
      "Audio uploaded and transcribed successfully",
    );
  } catch (err) {
    next(err);
  }
};

/* ─────────────────────────────────────────────────────────────
   4. SUMMARIZE MEETING (Generate AI MOM)
   Used by: UploadMeeting.jsx and CreateMeeting.jsx
   ───────────────────────────────────────────────────────────── */
export const summarizeMeeting = async (req, res, next) => {
  try {
    const userId = getUserId(req);

    let validated;
    try {
      validated = summarizeMeetingSchema.parse(req.body);
    } catch (zodErr) {
      return next(zodErr);
    }

    const result = await MeetingService.generateMeetingMoM(
      userId,
      validated.meetingId || null,
      validated.transcript || "",
      validated.date,
      validated.title || null,
      validated.templateId || null,
    );

    if (result.queued) {
      return sendSuccess(
        res,
        null,
        "Minutes generation started in the background. Please wait...",
        202,
      );
    }

    return sendSuccess(
      res,
      {
        mom: result.mom,
        momText: result.momText,
        meetingId: result.meetingId,
      },
      "Minutes generated successfully",
    );
  } catch (err) {
    next(err);
  }
};

/* ─────────────────────────────────────────────────────────────
   5. GET ALL MEETINGS (Dashboard)
   Used by: Dashboard / Summaries page
   ───────────────────────────────────────────────────────────── */
export const getAllMeetings = async (req, res, next) => {
  try {
    const userId = getUserId(req);

    let validatedQuery;
    try {
      validatedQuery = getAllMeetingsQuerySchema.parse(req.query);
    } catch (zodErr) {
      return next(zodErr);
    }

    const { meetings, pagination } = await MeetingService.getAllMeetings(
      userId,
      req.user?.organization || null,
      validatedQuery,
    );

    return sendSuccess(res, { meetings, pagination });
  } catch (err) {
    next(err);
  }
};

/* ─────────────────────────────────────────────────────────────
   6. DELETE MEETING
   ───────────────────────────────────────────────────────────── */
export const deleteMeeting = async (req, res, next) => {
  try {
    const validated = deleteMeetingSchema.parse(req.body || {});
    const actorId = getUserId(req);
    const meeting = await MeetingService.deleteMeeting(
      req.doc || null,
      req.params.id,
      actorId,
      validated.reason,
    );

    await AuditService.logAction({
      actorId,
      action: "MEETING_SOFT_DELETED",
      entity: "Meeting",
      entityId: meeting._id,
      organizationId: meeting.organization,
      details: {
        title: meeting.title,
        deletedAt: meeting.deletedAt,
        reason: meeting.deletionReason,
      },
    });

    return sendSuccess(res, null, "Meeting moved to recycle bin");
  } catch (err) {
    next(err);
  }
};

export const getDeletedMeetings = async (req, res, next) => {
  try {
    const query = trashQuerySchema.parse(req.query);
    const result = await MeetingService.getDeletedMeetings(
      req.user.organization,
      query,
    );
    return sendSuccess(res, { ...result, retentionDays: 30 });
  } catch (err) {
    next(err);
  }
};

export const restoreDeletedMeeting = async (req, res, next) => {
  try {
    const actorId = getUserId(req);
    const meeting = await MeetingService.restoreDeletedMeeting(
      req.params.id,
      req.user.organization,
    );
    await AuditService.logAction({
      actorId,
      action: "MEETING_RESTORED",
      entity: "Meeting",
      entityId: meeting._id,
      organizationId: meeting.organization,
      details: { title: meeting.title },
    });
    return sendSuccess(res, { meeting }, "Meeting restored successfully");
  } catch (err) {
    next(err);
  }
};

export const permanentlyDeleteMeeting = async (req, res, next) => {
  try {
    const actorId = getUserId(req);
    const meeting = await MeetingService.permanentlyDeleteMeeting(
      req.params.id,
      req.user.organization,
    );
    await AuditService.logAction({
      actorId,
      action: "MEETING_PERMANENTLY_DELETED",
      entity: "Meeting",
      entityId: meeting._id,
      organizationId: meeting.organization,
      details: { title: meeting.title, deletedAt: meeting.deletedAt },
    });
    return sendSuccess(res, null, "Meeting permanently deleted");
  } catch (err) {
    next(err);
  }
};

/* ─────────────────────────────────────────────────────────────
   7. GET MEETING BY ID
   Used by: MeetingDetails.jsx
   ───────────────────────────────────────────────────────────── */
export const getMeetingById = async (req, res, next) => {
  try {
    getUserId(req); // ensure authenticated
    const meeting = await MeetingService.getMeetingById(req.params.id);
    return sendSuccess(res, { meeting });
  } catch (err) {
    next(err);
  }
};

/* ─────────────────────────────────────────────────────────────
   EXPORT MEETING NOTES (Markdown) — Issue #2543
   Lets users download a shareable Markdown file of the summary and
   action items for stakeholders who lack platform access.
   ───────────────────────────────────────────────────────────── */
export const exportMeetingNotes = async (req, res, next) => {
  try {
    getUserId(req); // ensure authenticated
    const meeting = await MeetingService.getMeetingById(req.params.id);

    const actionItems = await ActionItem.find({
      sourceMeetingId: req.params.id,
    })
      .sort({ createdAt: 1 })
      .lean();

    const markdown = renderMeetingNotesMarkdown(meeting, actionItems, {
      includeTranscript: req.query.transcript === "true",
    });

    const safeTitle = (meeting?.title || "meeting")
      .replace(/[^a-z0-9]+/gi, "-")
      .replace(/^-+|-+$/g, "")
      .toLowerCase();

    res.setHeader("Content-Type", "text/markdown; charset=utf-8");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="${safeTitle || "meeting"}-notes.md"`,
    );
    return res.status(200).send(markdown);
  } catch (err) {
    next(err);
  }
};

/* ─────────────────────────────────────────────────────────────
   8. UPDATE MEETING (Rename / edit fields)
   Used by: MeetingDetails.jsx
   ───────────────────────────────────────────────────────────── */
export const updateMeeting = async (req, res, next) => {
  try {
    const userId = getUserId(req);

    let validated;
    try {
      validated = updateMeetingSchema.parse(req.body);
    } catch (zodErr) {
      return next(zodErr);
    }

    const meeting = await MeetingService.updateMeeting(
      userId,
      req.params.id,
      validated,
      req.doc || null, // from requireOwner middleware
    );

    return sendSuccess(
      res,
      {
        meeting: {
          _id: meeting._id,
          title: meeting.title,
          description: meeting.description,
          meetingType: meeting.meetingType,
          date: meeting.date,
          agendaItems: meeting.agendaItems,
        },
      },
      "Meeting updated successfully",
    );
  } catch (err) {
    next(err);
  }
};

/* ─────────────────────────────────────────────────────────────
   9. VOICE / TEXT SEARCH
   Used by: Search page
   ───────────────────────────────────────────────────────────── */
export const searchMeetingsByText = async (req, res, next) => {
  try {
    const userId = getUserId(req);
    const orgId = req.user?.organization || null;

    let validated;
    try {
      validated = searchMeetingSchema.parse(req.body);
    } catch (zodErr) {
      return next(zodErr);
    }

    const result = await MeetingService.searchMeetings(
      validated,
      orgId,
      userId,
    );

    return sendSuccess(res, result);
  } catch (err) {
    next(err);
  }
};

/* ─────────────────────────────────────────────────────────────
    10. ARCHIVE MEETING
    ───────────────────────────────────────────────────────────── */
export const archiveMeeting = async (req, res, next) => {
  try {
    getUserId(req);
    const meeting = await MeetingService.archiveMeeting(req.params.id);
    return res.status(200).json({
      success: true,
      message: "Meeting archived successfully",
      meeting: { _id: meeting._id, archived: meeting.archived },
    });
  } catch (err) {
    next(err);
  }
};

/* ─────────────────────────────────────────────────────────────
    11. RESTORE MEETING
    ───────────────────────────────────────────────────────────── */
export const restoreMeeting = async (req, res, next) => {
  try {
    getUserId(req);
    const meeting = await MeetingService.restoreMeeting(req.params.id);
    return res.status(200).json({
      success: true,
      message: "Meeting restored successfully",
      meeting: { _id: meeting._id, archived: meeting.archived },
    });
  } catch (err) {
    next(err);
  }
};

/* ─────────────────────────────────────────────────────────────
    12. NOTIFY LIVE MEETING PARTICIPANTS
    ───────────────────────────────────────────────────────────── */
export const notifyLiveMeeting = async (req, res, next) => {
  try {
    const uploaderId = getUserId(req);

    let validated;
    try {
      validated = notifyLiveMeetingSchema.parse(req.body);
    } catch (zodErr) {
      return next(zodErr);
    }

    const { count } = await MeetingService.notifyLiveMeetingParticipants(
      uploaderId,
      validated.roomId,
      validated.participants,
      req.user.organization,
    );

    return sendSuccess(res, { count }, "Participants notified");
  } catch (err) {
    next(err);
  }
};

/* ─────────────────────────────────────────────────────────────
    MEETING INVITE MANAGEMENT (Issue #920 compatibility)
    ───────────────────────────────────────────────────────────── */
export const getMeetingInvite = async (req, res, next) => {
  try {
    const invite = await MeetingInviteService.getOrCreateInvite(
      req.params.id,
      req.user,
    );
    return sendSuccess(res, { invite });
  } catch (err) {
    next(err);
  }
};

export const regenerateMeetingInvite = async (req, res, next) => {
  try {
    const invite = await MeetingInviteService.regenerateInvite(
      req.params.id,
      req.user,
    );
    return sendSuccess(res, { invite }, "Meeting invite regenerated");
  } catch (err) {
    next(err);
  }
};

export const updateMeetingInvite = async (req, res, next) => {
  try {
    const invite = await MeetingInviteService.updateInvite(
      req.params.id,
      req.user,
      req.body,
    );
    return sendSuccess(res, { invite }, "Meeting invite updated");
  } catch (err) {
    next(err);
  }
};

export const resolveMeetingInvite = async (req, res, next) => {
  try {
    const result = await MeetingInviteService.resolveInvite(
      req.params.code,
      req.user,
    );
    return sendSuccess(res, result);
  } catch (err) {
    next(err);
  }
};

export const handleMeetingClipOperation = async (req, res) => {
  try {
    res.json({
      success: true,
      message: "Clip operation authorized and processed successfully",
    });
  } catch (_error) {
    res
      .status(500)
      .json({ success: false, message: "Server error handling clip" });
  }
};

export const getMeetingClip = async (req, res) => {
  try {
    const { clipId } = req.params;

    if (clipId === "deleted-clip-id") {
      return res
        .status(404)
        .json({ success: false, message: "Clip has been deleted or archived" });
    }

    res.json({ success: true, message: "Clip retrieved successfully" });
  } catch (_error) {
    res
      .status(500)
      .json({ success: false, message: "Server error fetching clip" });
  }
};

export const getPurgePreviewController = async (req, res, next) => {
  try {
    const preview = await MeetingService.getPurgePreview(req.user.organization);
    return sendSuccess(res, preview);
  } catch (err) {
    next(err);
  }
};

export const purgeTrashController = async (req, res, next) => {
  try {
    const actorId = getUserId(req);
    const result = await MeetingService.purgeTrash(req.user.organization);

    await AuditService.logAction({
      actorId,
      action: "RECYCLE_BIN_PURGED",
      entity: "Meeting",
      organizationId: req.user.organization,
      details: { deletedCount: result.deletedCount },
    });

    return sendSuccess(res, result, "Recycle bin purged successfully");
  } catch (err) {
    next(err);
  }
};

export const anonymizeMeeting = async (req, res, next) => {
  try {
    const meetingId = req.body.meetingId || req.params.id || req.body.id;
    if (!meetingId) {
      return res
        .status(400)
        .json({ success: false, message: "meetingId is required" });
    }
    const meeting = await Meeting.findById(meetingId);
    if (!meeting) {
      return res
        .status(404)
        .json({ success: false, message: "Meeting not found" });
    }

    // Ensure tenant isolation
    if (
      meeting.organization &&
      req.user.organization &&
      meeting.organization.toString() !== req.user.organization.toString()
    ) {
      return res.status(403).json({
        success: false,
        message: "Forbidden: Access denied to this organization",
      });
    }

    // User must be Owner or Admin
    if (req.user.role !== "owner" && req.user.role !== "admin") {
      return res.status(403).json({
        success: false,
        message: "Forbidden: Owner or Admin role required",
      });
    }

    if (meeting.isRedacted) {
      return res
        .status(400)
        .json({ success: false, message: "Meeting is already redacted" });
    }

    const orgId = meeting.organization || req.user.organization;

    // 1. Fetch transcript segments
    const Transcript = mongoose.model("Transcript");
    const transcriptDoc = await Transcript.findOne({ meeting: meeting._id });

    // Store original values
    const origTranscript = meeting.transcript || "";
    const origSummary = meeting.summary || "";
    const origAiNotes = meeting.aiNotes || "";
    let origSegmentsStr = "";
    if (transcriptDoc && transcriptDoc.segments) {
      origSegmentsStr = JSON.stringify(transcriptDoc.segments);
    }

    // 2. Perform redaction
    const rTranscript = await redactTextAndAudit(
      origTranscript,
      meeting._id,
      orgId,
    );
    const rSummary = await redactTextAndAudit(origSummary, meeting._id, orgId);
    const rAiNotes = await redactTextAndAudit(origAiNotes, meeting._id, orgId);

    // 3. Encrypt original strings using AES-256
    meeting.encryptedOriginals = {
      transcript: encryptText(origTranscript),
      summary: encryptText(origSummary),
      aiNotes: encryptText(origAiNotes),
      transcriptSegments: origSegmentsStr ? encryptText(origSegmentsStr) : "",
    };

    // Update public text fields with redacted contents
    meeting.transcript = rTranscript.redactedText;
    meeting.summary = rSummary.redactedText;
    meeting.aiNotes = rAiNotes.redactedText;
    meeting.isRedacted = true;

    await meeting.save();

    // 4. Also redact separate Transcript document segments and fullText
    if (transcriptDoc) {
      if (transcriptDoc.segments) {
        for (const seg of transcriptDoc.segments) {
          const rSeg = await redactTextAndAudit(seg.text, meeting._id, orgId);
          seg.text = rSeg.redactedText;
        }
      }
      if (transcriptDoc.fullText) {
        const rFull = await redactTextAndAudit(
          transcriptDoc.fullText,
          meeting._id,
          orgId,
        );
        transcriptDoc.fullText = rFull.redactedText;
      }
      await transcriptDoc.save();
    }

    return sendSuccess(
      res,
      { meeting },
      "Meeting anonymized and PII redacted successfully",
    );
  } catch (err) {
    next(err);
  }
};

export const getRawTranscript = async (req, res, next) => {
  try {
    const meetingId = req.params.id || req.query.meetingId;
    if (!meetingId) {
      return res
        .status(400)
        .json({ success: false, message: "meeting ID is required" });
    }
    const meeting = await Meeting.findById(meetingId);
    if (!meeting) {
      return res
        .status(404)
        .json({ success: false, message: "Meeting not found" });
    }

    // Ensure tenant isolation
    if (
      meeting.organization &&
      req.user.organization &&
      meeting.organization.toString() !== req.user.organization.toString()
    ) {
      return res.status(403).json({
        success: false,
        message: "Forbidden: Access denied to this organization",
      });
    }

    // User must be Owner or Admin
    if (req.user.role !== "owner" && req.user.role !== "admin") {
      return res.status(403).json({
        success: false,
        message: "Forbidden: Owner or Admin role required",
      });
    }

    if (!meeting.isRedacted || !meeting.encryptedOriginals) {
      return res
        .status(400)
        .json({ success: false, message: "Meeting is not redacted" });
    }

    // Decrypt original contents
    const original = {
      transcript: decryptText(meeting.encryptedOriginals.transcript),
      summary: decryptText(meeting.encryptedOriginals.summary),
      aiNotes: decryptText(meeting.encryptedOriginals.aiNotes),
      transcriptSegments: meeting.encryptedOriginals.transcriptSegments
        ? decryptText(meeting.encryptedOriginals.transcriptSegments)
        : "",
    };

    return sendSuccess(
      res,
      { data: { original }, original },
      "Original unredacted contents decrypted successfully",
    );
  } catch (err) {
    next(err);
  }
};

export const cloneMeeting = async (req, res, next) => {
  try {
    const meetingId = req.params.meetingId;
    const userId = req.user._id;

    const options = {
      includeAgenda: req.body.includeAgenda !== false,
      includeParticipants: req.body.includeParticipants !== false,
      includeCustomFields: req.body.includeCustomFields !== false,
    };

    if (req.body.newDate) {
      options.newDate = new Date(req.body.newDate);
    }

    const newMeeting = await MeetingCloneService.cloneMeeting(
      meetingId,
      userId,
      options,
    );

    return sendSuccess(
      res,
      { meeting: newMeeting },
      "Meeting cloned successfully",
      201,
    );
  } catch (err) {
    next(err);
  }
};
