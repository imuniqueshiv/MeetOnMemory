import express from "express";
import multer from "multer";
import Meeting from "../models/meetingModel.js";
import {
  requireOwnerOrAdmin,
  requireOwner,
  requireOrgAccess,
  requireAdminOrOwner,
  requirePermission,
  requireOrgMembership,
} from "../middleware/rbac.js";
import userAuth from "../middleware/userAuth.js";
import {
  apiLimiter,
  writeLimiter,
  uploadLimiter,
} from "../middleware/rateLimiter.js";
import {
  createMeeting, // NEW: Schedule meetings from CreateMeeting form
  uploadMeeting, // EXISTING: Upload audio and transcribe
  uploadAudioForMeeting, // NEW: Upload audio for existing meeting
  summarizeMeeting, // EXISTING: Generate AI summary/MOM
  getAllMeetings,
  getMeetingById, // NEW: Get single meeting details
  exportMeetingNotes, // Export meeting notes as Markdown (#2543)
  updateMeeting, // NEW: Update meeting (rename)
  deleteMeeting, // Soft-delete meeting
  getDeletedMeetings,
  restoreDeletedMeeting,
  permanentlyDeleteMeeting,
  getPurgePreviewController,
  purgeTrashController,
  searchMeetingsByText, // 🆕 NEW: Voice/Text Search
  archiveMeeting,
  restoreMeeting,
  notifyLiveMeeting, // NEW: Notify participants of a live meeting
  handleMeetingClipOperation,
  getMeetingClip,
  getMeetingInvite,
  regenerateMeetingInvite,
  updateMeetingInvite,
  resolveMeetingInvite,
  anonymizeMeeting,
  getRawTranscript,
  cloneMeeting,
} from "../controllers/meetingController.js";
import {
  addMeetingBookmark,
  removeMeetingBookmark,
  getMeetingBookmarkStatus,
  getBookmarkedMeetings,
} from "../controllers/bookmarkController.js";
import {
  resendDigest,
  previewDigest,
} from "../controllers/digestController.js";
import {
  getReactionSummary,
  getReactionTimeline,
} from "../controllers/reactionController.js";
import { exportMeeting } from "../controllers/exportController.js";
import {
  startRecording,
  stopRecording,
  uploadTranscriptAudio,
  getTranscript,
  retryTranscription,
  recordRecordingConsent,
  uploadTranscriptChunk,
  storeEncryptedTranscript,
  persistCaptionSegments,
} from "../controllers/transcriptController.js";
import { getMeetingRoles } from "../controllers/roleRotationController.js";
import { getOrgRetentionLeaderboard } from "../controllers/meetingQuizController.js";
import { initiateTransfer } from "../controllers/meetingOwnershipTransferController.js";

import path from "path";
import { ValidationError } from "../utils/errors.js";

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

export const meetingRecordingFilter = (req, file, cb) => {
  if (!file) {
    return cb(null, true);
  }
  const ext = path.extname(file.originalname || "").toLowerCase();
  const mimeType = file.mimetype;

  const isExtAllowed = ALLOWED_RECORDING_EXTENSIONS.includes(ext);
  const isMimeAllowed =
    !mimeType || ALLOWED_RECORDING_MIME_TYPES.includes(mimeType);

  if (!isExtAllowed || !isMimeAllowed) {
    return cb(
      new ValidationError(
        `Invalid meeting recording file type: ${file.originalname || ext}. Allowed recording formats: MP3, WAV, M4A, OGG, WEBM, FLAC, AAC, MP4, MOV, AVI, MKV`,
      ),
      false,
    );
  }
  cb(null, true);
};

const router = express.Router();
const upload = multer({
  dest: "uploads/",
  fileFilter: meetingRecordingFilter,
}); // temporary upload directory
const transcriptUpload = multer({
  dest: "uploads/transcripts/",
  limits: { fileSize: 100 * 1024 * 1024 }, // 100MB limit
  fileFilter: meetingRecordingFilter,
});
export const transcriptChunkUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 50 * 1024 * 1024 }, // 50MB limit per chunk
  fileFilter: meetingRecordingFilter,
});

// Apply rate limiting to all routes
router.use(apiLimiter);

// ========== RECORDING / LIVE TRANSCRIPT (Issue #679 contract) ==========
// Frontend expects these under /api/meetings/:meetingId/...

// POST /api/meetings/:meetingId/recording/consent
router.post(
  "/:meetingId/recording/consent",
  userAuth,
  uploadLimiter,
  requireOrgMembership,
  requirePermission("meetings", "create"),
  recordRecordingConsent,
);

// POST /api/meetings/:meetingId/recording/start
router.post(
  "/:meetingId/recording/start",
  userAuth,
  uploadLimiter,
  requireOrgMembership,
  requirePermission("meetings", "create"),
  startRecording,
);

// POST /api/meetings/:meetingId/recording/stop
router.post(
  "/:meetingId/recording/stop",
  userAuth,
  uploadLimiter,
  requireOrgMembership,
  requirePermission("meetings", "create"),
  stopRecording,
);

// POST /api/meetings/:meetingId/transcript/upload
router.post(
  "/:meetingId/transcript/upload",
  userAuth,
  uploadLimiter,
  requireOrgMembership,
  requirePermission("meetings", "create"),
  transcriptUpload.single("audio"),
  uploadTranscriptAudio,
);

// POST /api/meetings/:meetingId/clone
router.post(
  "/:meetingId/clone",
  userAuth,
  uploadLimiter,
  requireOrgMembership,
  requirePermission("meetings", "create"),
  cloneMeeting,
);

// POST /api/meetings/:meetingId/transcript/chunk
router.post(
  "/:meetingId/transcript/chunk",
  userAuth,
  uploadLimiter,
  requireOrgMembership,
  requirePermission("meetings", "create"),
  transcriptChunkUpload.single("audio"),
  uploadTranscriptChunk,
);

// GET /api/meetings/:meetingId/transcript
router.get(
  "/:meetingId/transcript",
  userAuth,
  requireOrgMembership,
  requirePermission("meetings", "view"),
  getTranscript,
);

// POST /api/meetings/:meetingId/transcript/encrypted (Issue #1335 E2EE)
router.post(
  "/:meetingId/transcript/encrypted",
  userAuth,
  writeLimiter,
  requireOrgMembership,
  requirePermission("meetings", "edit"),
  storeEncryptedTranscript,
);

// POST /api/meetings/:meetingId/transcript/captions (Issue #2246)
router.post(
  "/:meetingId/transcript/captions",
  userAuth,
  writeLimiter,
  requireOrgMembership,
  requirePermission("meetings", "edit"),
  persistCaptionSegments,
);

// POST /api/meetings/:meetingId/transcript/retry
router.post(
  "/:meetingId/transcript/retry",
  userAuth,
  uploadLimiter,
  requireOrgMembership,
  requirePermission("meetings", "create"),
  retryTranscription,
);

// GET /api/meetings/:meetingId/roles
router.get(
  "/:meetingId/roles",
  userAuth,
  requireOrgMembership,
  requirePermission("meetings", "view"),
  getMeetingRoles,
);

// ========== EXISTING ROUTES (Working) ==========

import {
  initResumableUpload,
  uploadChunk,
  getUploadStatus,
  completeResumableUpload,
  abortResumableUpload,
} from "../controllers/resumableUploadController.js";

// ✅ Upload & Transcribe Meeting (from UploadMeetings page) - admin only

router.post(
  "/upload",
  userAuth,
  requireAdminOrOwner,
  uploadLimiter,
  requireOrgMembership,
  requirePermission("meetings", "create"),
  upload.single("file"),
  uploadMeeting,
);

// Resumable Chunk Upload Routes (#2268)
router.post(
  "/upload/init",
  userAuth,
  uploadLimiter,
  requireOrgMembership,
  requirePermission("meetings", "create"),
  initResumableUpload,
);

router.post(
  "/upload/chunk",
  userAuth,
  uploadLimiter,
  requireOrgMembership,
  requirePermission("meetings", "create"),
  upload.single("chunk"),
  uploadChunk,
);

router.get(
  "/upload/status/:uploadId",
  userAuth,
  requireOrgMembership,
  requirePermission("meetings", "create"),
  getUploadStatus,
);

router.post(
  "/upload/complete",
  userAuth,
  uploadLimiter,
  requireOrgMembership,
  requirePermission("meetings", "create"),
  completeResumableUpload,
);

router.post(
  "/upload/abort",
  userAuth,
  uploadLimiter,
  requireOrgMembership,
  requirePermission("meetings", "create"),
  abortResumableUpload,
);

// ✅ Summarize Transcript (send meetingId or transcript)
router.post(
  "/summarize",
  userAuth,
  writeLimiter,
  requireOrgMembership,
  requirePermission("meetings", "transcribe"),
  summarizeMeeting,
);

// ✅ Fetch All Meetings (for Summaries Page)
router.get(
  "/all",
  userAuth,
  requireOrgMembership,
  requirePermission("meetings", "view"),
  getAllMeetings,
);

// ✅ Fetch All Bookmarked Meetings for current user (#1827)
router.get(
  "/bookmarked",
  userAuth,
  requireOrgMembership,
  requirePermission("meetings", "view"),
  getBookmarkedMeetings,
);

// ✅ Meeting bookmark operations (#1827)
router.post(
  "/:id/bookmark",
  userAuth,
  writeLimiter,
  requireOrgMembership,
  requirePermission("meetings", "view"),
  addMeetingBookmark,
);
router.delete(
  "/:id/bookmark",
  userAuth,
  writeLimiter,
  requireOrgMembership,
  requirePermission("meetings", "view"),
  removeMeetingBookmark,
);
router.get(
  "/:id/bookmark",
  userAuth,
  requireOrgMembership,
  requirePermission("meetings", "view"),
  getMeetingBookmarkStatus,
);

// ✅ Resolve shareable meeting invite (must be before /:id)
router.get("/invite/:code", userAuth, resolveMeetingInvite);

// ✅ Meeting invite management (Issue #920)
router.get(
  "/:id/invite",
  userAuth,
  requireOrgAccess(Meeting),
  requirePermission("meetings", "view"),
  getMeetingInvite,
);
router.post(
  "/:id/invite/regenerate",
  userAuth,
  writeLimiter,
  requireOrgAccess(Meeting),
  requirePermission("meetings", "edit"),
  regenerateMeetingInvite,
);
router.patch(
  "/:id/invite",
  userAuth,
  writeLimiter,
  requireOrgAccess(Meeting),
  requirePermission("meetings", "edit"),
  updateMeetingInvite,
);

// Recycle bin routes must be registered before /:id.
router.get(
  "/trash",
  userAuth,
  requireOrgMembership,
  requirePermission("meetings", "view"),
  getDeletedMeetings,
);
router.get(
  "/trash/purge-preview",
  userAuth,
  requireAdminOrOwner,
  requireOrgMembership,
  requirePermission("meetings", "view"),
  getPurgePreviewController,
);
router.delete(
  "/trash/purge",
  userAuth,
  writeLimiter,
  requireAdminOrOwner,
  requireOrgMembership,
  requirePermission("meetings", "edit"),
  purgeTrashController,
);
router.post(
  "/:id/restore-deleted",
  userAuth,
  writeLimiter,
  requireOrgMembership,
  requirePermission("meetings", "edit"),
  restoreDeletedMeeting,
);
router.delete(
  "/:id/permanent",
  userAuth,
  writeLimiter,
  requireAdminOrOwner,
  requireOrgMembership,
  permanentlyDeleteMeeting,
);

// ✅ Get Single Meeting Details (for Meeting Details Page)
router.get(
  "/:id",
  userAuth,
  requireOrgAccess(Meeting),
  requirePermission("meetings", "view"),
  getMeetingById,
);

// ✅ Export Meeting Notes as Markdown (Download button on Meeting Details)
router.get(
  "/:id/export",
  userAuth,
  requireOrgAccess(Meeting),
  requirePermission("meetings", "view"),
  exportMeetingNotes,
);

// ✅ Update Meeting (for Meeting Details Page - rename)
router.patch(
  "/:id",
  userAuth,
  requireOwner(Meeting),
  requirePermission("meetings", "edit"),
  updateMeeting,
);

// ✅ Export Meeting
router.get(
  "/:id/export",
  userAuth,
  requireOrgAccess(Meeting),
  requirePermission("meetings", "export"),
  exportMeeting,
);

// ✅ Archive Meeting
router.patch(
  "/:id/archive",
  userAuth,
  writeLimiter,
  requireOwnerOrAdmin(Meeting),
  requirePermission("meetings", "edit"),
  archiveMeeting,
);

// ✅ Restore Meeting
router.patch(
  "/:id/restore",
  userAuth,
  writeLimiter,
  requireOwnerOrAdmin(Meeting),
  requirePermission("meetings", "edit"),
  restoreMeeting,
);

// ✅ Delete Meeting
router.delete(
  "/delete/:id",
  userAuth,
  writeLimiter,
  requireOwnerOrAdmin(Meeting),
  requirePermission("meetings", "delete"),
  deleteMeeting,
);

// ========== NEW ROUTES (for CreateMeeting.jsx) ==========

// ✅ Create/Schedule Meeting (from CreateMeeting Schedule section)
router.post(
  "/create",
  userAuth,
  writeLimiter,
  requireOrgMembership,
  requirePermission("meetings", "create"),
  createMeeting,
);

// ✅ Upload Audio for existing meeting (from CreateMeeting Upload section) - admin only
router.post(
  "/upload-audio",
  userAuth,
  requireAdminOrOwner,
  uploadLimiter,
  requireOrgMembership,
  requirePermission("meetings", "create"),
  upload.single("audio"),
  uploadAudioForMeeting,
);

// 🆕 ✅ Voice/Text Search Route (Frontend: Summaries.jsx or Live Search)
router.post(
  "/search",
  userAuth,
  requireOrgMembership,
  requirePermission("meetings", "view"),
  searchMeetingsByText,
);

// 🆕 ✅ Update Meeting Route (Frontend: Meeting Repository - rename, etc.)
router.put(
  "/:id",
  userAuth,
  writeLimiter,
  requireOwner(Meeting),
  requirePermission("meetings", "edit"),
  updateMeeting,
);

// ✅ Notify Live Meeting Participants (from CreateMeeting Live section)
router.post(
  "/notify-live",
  userAuth,
  writeLimiter,
  requirePermission("meetings", "create"),
  notifyLiveMeeting,
);

// ✅ Create/Modify Meeting Clip
router.post(
  "/:id/clip",
  userAuth,
  requireOrgMembership,
  requireOrgAccess(Meeting),
  requirePermission("meetings", "edit"),
  handleMeetingClipOperation,
);

// ✅ View Meeting Clip
router.get(
  "/:id/clip/:clipId",
  userAuth,
  requireOrgMembership,
  requireOrgAccess(Meeting),
  requirePermission("meetings", "view"),
  getMeetingClip,
);

// ✅ Resend Meeting Digest
router.post(
  "/:id/digest/resend",
  userAuth,
  writeLimiter,
  requireOwnerOrAdmin(Meeting),
  resendDigest,
);

// ✅ Preview Meeting Digest
router.get(
  "/:id/digest/preview",
  userAuth,
  requireOwnerOrAdmin(Meeting),
  previewDigest,
);

// ✅ Get Reaction Summary
router.get(
  "/:id/reactions/summary",
  userAuth,
  requireOrgAccess(Meeting),
  requirePermission("meetings", "view"),
  getReactionSummary,
);

// ✅ Get Reaction Timeline
router.get(
  "/:id/reactions/timeline",
  userAuth,
  requireOrgAccess(Meeting),
  requirePermission("meetings", "view"),
  getReactionTimeline,
);

// ✅ Retrieve organization quiz retention leaderboard
router.get("/quiz/leaderboard", userAuth, getOrgRetentionLeaderboard);

// ✅ Initiate Meeting Ownership Transfer
router.post(
  "/:meetingId/transfers",
  userAuth,
  writeLimiter,
  requireOwner(Meeting),
  requirePermission("meetings", "edit"),
  initiateTransfer,
);
// ✅ Anonymize / Scrub PII from Meeting
router.post(
  "/anonymize",
  userAuth,
  writeLimiter,
  requireAdminOrOwner,
  anonymizeMeeting,
);

// ✅ Retrieve unredacted original transcript
router.get("/:id/raw", userAuth, requireAdminOrOwner, getRawTranscript);

export default router;
