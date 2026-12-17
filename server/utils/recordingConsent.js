import mongoose from "mongoose";
import Organization from "../models/organizationModel.js";
import { ForbiddenError } from "./errors.js";

/**
 * Issue #2247 — Recording consent gate.
 *
 * Central helpers used by the upload, live recording and transcription paths:
 *  - evaluate the organization's recording consent policy
 *  - parse/build the consent record sent by the client
 *  - merge participant/meeting records without losing earlier audit history
 *  - enforce the policy before any media is accepted
 */

export const RECORDING_CONSENT_VERSION = "1.0";

export const DEFAULT_RECORDING_POLICY = Object.freeze({
  requireConsent: false,
  consentVersion: RECORDING_CONSENT_VERSION,
  retentionDays: 365,
  retentionNotice:
    "Recordings and transcripts are retained according to your organization's data retention settings.",
});

const truthy = (value) =>
  value === true ||
  value === "true" ||
  value === "1" ||
  value === 1 ||
  value === "on" ||
  value === "yes";

const toPlain = (value) => {
  if (!value) return null;
  if (typeof value.toObject === "function") return value.toObject();
  return value;
};

const toIdString = (value) => {
  if (!value) return null;
  if (typeof value === "string") return value;
  if (value._id) return value._id.toString();
  return value.toString();
};

const normalizePolicy = (raw = {}) => {
  const retentionDays = Number(raw.retentionDays);
  return {
    requireConsent: Boolean(raw.requireConsent),
    consentVersion: String(
      raw.consentVersion || RECORDING_CONSENT_VERSION,
    ).trim(),
    retentionDays: Number.isFinite(retentionDays)
      ? Math.max(0, Math.min(3650, retentionDays))
      : DEFAULT_RECORDING_POLICY.retentionDays,
    retentionNotice:
      raw.retentionNotice || DEFAULT_RECORDING_POLICY.retentionNotice,
  };
};

const isRealModel = (Model) =>
  Boolean(
    Model && Model.collection && typeof Model.collection.findOne === "function",
  );

export const getOrganizationRecordingConsentPolicy = async (orgRef) => {
  if (!orgRef) {
    return normalizePolicy(DEFAULT_RECORDING_POLICY);
  }

  // A populated / lean organization document already carries the policy.
  if (
    typeof orgRef === "object" &&
    !(orgRef instanceof mongoose.Types.ObjectId) &&
    ("recordingPolicy" in orgRef || "name" in orgRef || "slug" in orgRef)
  ) {
    return normalizePolicy(orgRef.recordingPolicy);
  }

  if (!Organization || typeof Organization.findById !== "function") {
    return normalizePolicy(DEFAULT_RECORDING_POLICY);
  }

  // Avoid buffering a Mongoose query indefinitely when the test/runtime has no
  // database connection and the real model is in use. Mocked models (which
  // have no collection) are still invoked so controller tests can stub policy.
  if (isRealModel(Organization) && mongoose.connection?.readyState !== 1) {
    return normalizePolicy(DEFAULT_RECORDING_POLICY);
  }

  try {
    let query = Organization.findById(toIdString(orgRef));
    if (query && typeof query.select === "function") {
      query = query.select("recordingPolicy");
    }
    if (query && typeof query.lean === "function") {
      query = query.lean();
    }
    const org = await query;
    return normalizePolicy(org?.recordingPolicy);
  } catch {
    return normalizePolicy(DEFAULT_RECORDING_POLICY);
  }
};

const hasOwn = (obj, key) =>
  Boolean(obj && Object.prototype.hasOwnProperty.call(obj, key));

export const hasExplicitConsentDecision = (body = {}) => {
  const source =
    body?.consent && typeof body.consent === "object" ? body.consent : null;
  if (
    hasOwn(body, "consentAccepted") ||
    hasOwn(body, "recordingConsentAccepted")
  ) {
    return true;
  }
  return Boolean(
    source &&
    (hasOwn(source, "accepted") || hasOwn(source, "participantsConfirmed")),
  );
};

export const parseConsentInput = (body = {}) => {
  const source =
    body?.consent && typeof body.consent === "object"
      ? body.consent
      : body || {};

  const accepted = truthy(
    body?.consentAccepted ?? body?.recordingConsentAccepted ?? source?.accepted,
  );
  const version =
    String(
      body?.consentVersion ??
        source?.version ??
        source?.policyVersion ??
        RECORDING_CONSENT_VERSION,
    )
      .trim()
      .slice(0, 32) || RECORDING_CONSENT_VERSION;

  let rawParticipants =
    body?.participantConsents ?? source?.participantConsents;
  if (typeof rawParticipants === "string") {
    try {
      rawParticipants = JSON.parse(rawParticipants);
    } catch {
      rawParticipants = [];
    }
  }
  if (!Array.isArray(rawParticipants)) rawParticipants = [];

  const participantConsents = rawParticipants
    .slice(0, 200)
    .map((participant) => {
      if (!participant || typeof participant !== "object") return null;
      const name = String(participant.name || "")
        .trim()
        .slice(0, 120);
      const email = String(participant.email || "")
        .trim()
        .toLowerCase()
        .slice(0, 200);
      const user = toIdString(participant.user || participant.userId) || null;
      if (!name && !email && !user) return null;
      const participantAccepted =
        participant.accepted === undefined
          ? true
          : truthy(participant.accepted);
      const rawAcceptedAt = participant.acceptedAt
        ? new Date(participant.acceptedAt)
        : null;
      return {
        user,
        name,
        email,
        accepted: participantAccepted,
        acceptedAt:
          participantAccepted &&
          rawAcceptedAt &&
          !Number.isNaN(rawAcceptedAt.getTime())
            ? rawAcceptedAt
            : null,
        version:
          String(participant.version || version)
            .trim()
            .slice(0, 32) || version,
      };
    })
    .filter(Boolean);

  return {
    accepted,
    version,
    participantsConfirmed: truthy(
      body?.participantsConfirmed ??
        body?.allParticipantsConfirmed ??
        source?.participantsConfirmed,
    ),
    participantConsents,
  };
};

export const buildRecordingConsentRecord = ({
  body = {},
  user = null,
  required = false,
  policyVersion = RECORDING_CONSENT_VERSION,
  request = null,
} = {}) => {
  const parsed = parseConsentInput(body);
  const now = new Date();
  const userId = user?.id || user?._id || null;
  const userAgent =
    typeof request?.get === "function"
      ? request.get("user-agent") || ""
      : request?.headers?.["user-agent"] || "";

  return {
    required: Boolean(required),
    policyVersion: policyVersion || RECORDING_CONSENT_VERSION,
    accepted: parsed.accepted,
    version: parsed.version,
    acceptedAt: parsed.accepted ? now : null,
    acceptedBy: parsed.accepted ? userId : null,
    participantsConfirmed: parsed.participantsConfirmed,
    participantConsents: parsed.participantConsents.map((participant) => ({
      ...participant,
      acceptedAt:
        participant.accepted && participant.acceptedAt
          ? participant.acceptedAt
          : participant.accepted
            ? now
            : null,
    })),
    ipAddress: request?.ip || "",
    userAgent: String(userAgent).slice(0, 500),
  };
};

export const isConsentRecordAccepted = (record, policy = {}) => {
  if (!record?.accepted) return false;
  if (policy?.requireConsent) {
    const expectedVersion = policy.consentVersion || RECORDING_CONSENT_VERSION;
    if (record.version && record.version !== expectedVersion) {
      return false;
    }
    if (record.policyVersion && record.policyVersion !== expectedVersion) {
      return false;
    }
  }
  return true;
};

const participantKey = (participant) =>
  `${participant.user || ""}|${participant.email || ""}|${participant.name || ""}`;

export const mergeRecordingConsent = (existingValue, incomingValue) => {
  const existing = toPlain(existingValue);
  const incoming = toPlain(incomingValue);

  if (!incoming) return existing || null;
  if (!existing) {
    const participantConsents = Array.isArray(incoming.participantConsents)
      ? [...incoming.participantConsents]
      : [];
    return { ...incoming, participantConsents };
  }

  if (!incoming.accepted) {
    // A declined attempt must never erase a previously recorded acceptance.
    return {
      ...existing,
      required: Boolean(existing.required || incoming.required),
      policyVersion: incoming.policyVersion || existing.policyVersion,
      participantConsents: Array.isArray(existing.participantConsents)
        ? [...existing.participantConsents]
        : [],
    };
  }

  const mergedParticipants = new Map();
  const addParticipant = (participant) => {
    if (!participant) return;
    const key = participantKey(participant);
    const current = mergedParticipants.get(key);
    if (!current) {
      mergedParticipants.set(key, { ...participant });
      return;
    }
    if (participant.accepted && !current.accepted) {
      mergedParticipants.set(key, { ...current, ...participant });
    }
  };
  (Array.isArray(existing.participantConsents)
    ? existing.participantConsents
    : []
  ).forEach(addParticipant);
  (Array.isArray(incoming.participantConsents)
    ? incoming.participantConsents
    : []
  ).forEach(addParticipant);

  return {
    ...existing,
    required: Boolean(incoming.required || existing.required),
    policyVersion: incoming.policyVersion || existing.policyVersion,
    accepted: true,
    version: incoming.version || existing.version,
    acceptedAt:
      existing.accepted && existing.acceptedAt
        ? existing.acceptedAt
        : incoming.acceptedAt || new Date(),
    acceptedBy:
      existing.accepted && existing.acceptedBy
        ? existing.acceptedBy
        : incoming.acceptedBy,
    participantsConfirmed: Boolean(
      existing.participantsConfirmed || incoming.participantsConfirmed,
    ),
    participantConsents: Array.from(mergedParticipants.values()),
    ipAddress: incoming.ipAddress || existing.ipAddress || "",
    userAgent: incoming.userAgent || existing.userAgent || "",
  };
};

/**
 * Evaluate a brand new upload/meeting that does not have a persisted meeting
 * document yet. Throws 403 RECORDING_CONSENT_REQUIRED when the organization
 * requires consent and the request did not accept.
 */
export const prepareNewMeetingConsent = async ({
  organizationId,
  body = {},
  user = null,
  request = null,
}) => {
  const policy = await getOrganizationRecordingConsentPolicy(organizationId);
  const consent = buildRecordingConsentRecord({
    body,
    user,
    required: policy.requireConsent,
    policyVersion: policy.consentVersion,
    request,
  });

  const explicitDecision = hasExplicitConsentDecision(body);
  if (
    (policy.requireConsent && !isConsentRecordAccepted(consent, policy)) ||
    (explicitDecision && !consent.accepted)
  ) {
    throw new ForbiddenError(
      explicitDecision && !consent.accepted
        ? "Recording consent was declined. Media capture and upload are not permitted."
        : "Recording consent is required by your organization's policy before uploading or recording media.",
      "RECORDING_CONSENT_REQUIRED",
    );
  }

  return { policy, consent };
};

/**
 * Evaluate (and persist when newly accepted) consent for an existing meeting.
 */
export const checkMeetingRecordingConsent = async ({
  meeting,
  request = {},
  persist = true,
} = {}) => {
  const policy = await getOrganizationRecordingConsentPolicy(
    meeting?.organization || request?.user?.organization,
  );
  const incoming = buildRecordingConsentRecord({
    body: request?.body || {},
    user: request?.user,
    required: policy.requireConsent,
    policyVersion: policy.consentVersion,
    request,
  });

  const existing = toPlain(meeting?.recordingConsent);
  const merged = mergeRecordingConsent(existing, incoming);
  const accepted = isConsentRecordAccepted(merged, policy);
  const explicitlyDeclined =
    hasExplicitConsentDecision(request?.body) && !incoming.accepted;
  const blocked = (policy.requireConsent && !accepted) || explicitlyDeclined;

  let changed = false;
  if (meeting && incoming.accepted && merged) {
    const persisted = Boolean(
      existing?.accepted &&
      existing?.acceptedAt &&
      existing?.version === merged.version &&
      Boolean(existing?.acceptedBy),
    );
    if (!persisted) {
      meeting.recordingConsent = merged;
      changed = true;
      if (persist && typeof meeting.save === "function") {
        await meeting.save();
      }
    }
  }

  return {
    policy,
    incoming,
    consent: merged,
    accepted,
    blocked,
    changed,
    message: blocked
      ? "Recording consent is required by your organization's policy before recording media."
      : null,
  };
};
