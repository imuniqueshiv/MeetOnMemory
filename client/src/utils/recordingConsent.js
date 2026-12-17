/**
 * Issue #2247 — Recording consent client helpers.
 *
 * Centralizes the consent payload shape sent to the API, local persistence for
 * the active browser session, and safe detection of an explicit decline.
 */
export const RECORDING_CONSENT_VERSION = "1.0";

export const DEFAULT_RECORDING_POLICY = Object.freeze({
  requireConsent: false,
  consentVersion: RECORDING_CONSENT_VERSION,
  retentionDays: 365,
  retentionNotice:
    "Recordings and transcripts are retained according to your organization's data retention settings.",
});

const STORAGE_KEY = "meetonmemory_recording_consent";

const safeStorage = () => {
  try {
    if (typeof window === "undefined" || !window.sessionStorage) return null;
    return window.sessionStorage;
  } catch {
    return null;
  }
};

export const normalizeRecordingPolicy = (policy) => {
  const source = policy && typeof policy === "object" ? policy : {};
  const retentionDays = Number(source.retentionDays);
  return {
    requireConsent: Boolean(source.requireConsent),
    consentVersion:
      String(source.consentVersion || RECORDING_CONSENT_VERSION).trim() ||
      RECORDING_CONSENT_VERSION,
    retentionDays: Number.isFinite(retentionDays)
      ? Math.max(0, retentionDays)
      : DEFAULT_RECORDING_POLICY.retentionDays,
    retentionNotice:
      source.retentionNotice || DEFAULT_RECORDING_POLICY.retentionNotice,
  };
};

export const buildConsentPayload = ({
  version = RECORDING_CONSENT_VERSION,
  participantsConfirmed = false,
  participants = [],
} = {}) => {
  const normalizedVersion = String(version || RECORDING_CONSENT_VERSION).trim();
  const participantConsents = participantsConfirmed
    ? (Array.isArray(participants) ? participants : [])
        .map((participant) => {
          if (!participant || typeof participant !== "object") return null;
          const name = String(
            participant.name || participant.fullName || "",
          ).trim();
          const email = String(participant.email || "")
            .trim()
            .toLowerCase();
          if (!name && !email) return null;
          return {
            name,
            email,
            accepted: true,
            acceptedAt: new Date().toISOString(),
            version: normalizedVersion,
          };
        })
        .filter(Boolean)
    : [];

  return {
    accepted: true,
    version: normalizedVersion,
    acceptedAt: new Date().toISOString(),
    participantsConfirmed: Boolean(participantsConfirmed),
    participantConsents,
  };
};

export const isConsentAccepted = (consent) =>
  Boolean(consent && consent.accepted === true);

export const toConsentRequestFields = (consent) => {
  if (!isConsentAccepted(consent)) return {};
  return {
    consentAccepted: true,
    consentVersion: consent.version || RECORDING_CONSENT_VERSION,
    participantsConfirmed: Boolean(consent.participantsConfirmed),
    participantConsents: Array.isArray(consent.participantConsents)
      ? consent.participantConsents
      : [],
    consent,
  };
};

export const appendConsentToFormData = (formData, consent) => {
  if (!formData || !isConsentAccepted(consent)) return formData;
  formData.append("consentAccepted", "true");
  formData.append(
    "consentVersion",
    consent.version || RECORDING_CONSENT_VERSION,
  );
  formData.append(
    "participantsConfirmed",
    consent.participantsConfirmed ? "true" : "false",
  );
  formData.append("consent", JSON.stringify(consent));
  if (Array.isArray(consent.participantConsents)) {
    formData.append(
      "participantConsents",
      JSON.stringify(consent.participantConsents),
    );
  }
  return formData;
};

export const saveSessionConsent = (key, consent) => {
  const storage = safeStorage();
  if (!storage || !isConsentAccepted(consent)) return;
  try {
    storage.setItem(
      key || STORAGE_KEY,
      JSON.stringify({
        consent,
        savedAt: new Date().toISOString(),
      }),
    );
  } catch {
    // Storage can be unavailable in private browsing; server payload still carries consent.
  }
};

export const loadSessionConsent = (key) => {
  const storage = safeStorage();
  if (!storage) return null;
  try {
    const raw = storage.getItem(key || STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return isConsentAccepted(parsed?.consent) ? parsed.consent : null;
  } catch {
    return null;
  }
};

export const clearSessionConsent = (key) => {
  const storage = safeStorage();
  if (!storage) return;
  try {
    storage.removeItem(key || STORAGE_KEY);
  } catch {
    // ignore
  }
};

export const isConsentRequiredError = (error) =>
  error?.response?.data?.code === "RECORDING_CONSENT_REQUIRED" ||
  error?.code === "RECORDING_CONSENT_REQUIRED";
