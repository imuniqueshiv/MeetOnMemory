import { describe, it, expect, vi } from "vitest";
import {
  RECORDING_CONSENT_VERSION,
  getOrganizationRecordingConsentPolicy,
  parseConsentInput,
  buildRecordingConsentRecord,
  isConsentRecordAccepted,
  mergeRecordingConsent,
  prepareNewMeetingConsent,
  checkMeetingRecordingConsent,
} from "../utils/recordingConsent.js";

const orgWithPolicy = (recordingPolicy) => ({ recordingPolicy });

describe("Recording consent utilities (#2247)", () => {
  it("returns defaults when no organization policy is provided", async () => {
    const policy = await getOrganizationRecordingConsentPolicy(null);
    expect(policy.requireConsent).toBe(false);
    expect(policy.consentVersion).toBe(RECORDING_CONSENT_VERSION);
    expect(policy.retentionDays).toBe(365);
  });

  it("normalizes an existing organization policy object", async () => {
    const policy = await getOrganizationRecordingConsentPolicy(
      orgWithPolicy({
        requireConsent: true,
        consentVersion: "2.0",
        retentionDays: 30,
        retentionNotice: "Kept for 30 days.",
      }),
    );
    expect(policy).toEqual({
      requireConsent: true,
      consentVersion: "2.0",
      retentionDays: 30,
      retentionNotice: "Kept for 30 days.",
    });
  });

  it("parses nested and flat consent payloads", () => {
    const parsed = parseConsentInput({
      consentAccepted: true,
      consentVersion: "1.2",
      participantsConfirmed: true,
      participantConsents: [
        { name: "Alice", email: "ALICE@example.com", accepted: true },
      ],
    });
    expect(parsed.accepted).toBe(true);
    expect(parsed.version).toBe("1.2");
    expect(parsed.participantsConfirmed).toBe(true);
    expect(parsed.participantConsents).toHaveLength(1);
    expect(parsed.participantConsents[0].email).toBe("alice@example.com");

    const nested = parseConsentInput({
      consent: {
        accepted: true,
        version: "3.0",
        participantConsents: [{ name: "Bob", accepted: false }],
      },
    });
    expect(nested.accepted).toBe(true);
    expect(nested.version).toBe("3.0");
    expect(nested.participantConsents[0].accepted).toBe(false);
  });

  it("builds an auditable consent record", () => {
    const record = buildRecordingConsentRecord({
      body: {
        consentAccepted: true,
        consentVersion: "1.0",
        participantsConfirmed: true,
        participantConsents: [{ name: "Alice", accepted: true }],
      },
      user: { id: "user-1" },
      required: true,
      request: {
        ip: "127.0.0.1",
        headers: { "user-agent": "vitest-agent" },
      },
    });
    expect(record.required).toBe(true);
    expect(record.accepted).toBe(true);
    expect(record.acceptedBy).toBe("user-1");
    expect(record.acceptedAt).toBeInstanceOf(Date);
    expect(record.participantsConfirmed).toBe(true);
    expect(record.participantConsents[0].acceptedAt).toBeInstanceOf(Date);
    expect(record.ipAddress).toBe("127.0.0.1");
    expect(record.userAgent).toBe("vitest-agent");
  });

  it("validates consent records against policy version", () => {
    const policy = { requireConsent: true, consentVersion: "2.0" };
    expect(isConsentRecordAccepted({ accepted: true }, policy)).toBe(true);
    expect(
      isConsentRecordAccepted({ accepted: true, version: "1.0" }, policy),
    ).toBe(false);
    expect(
      isConsentRecordAccepted(
        { accepted: true, version: "2.0", policyVersion: "2.0" },
        policy,
      ),
    ).toBe(true);
    expect(isConsentRecordAccepted({ accepted: false }, policy)).toBe(false);
  });

  it("merges consent records without losing existing acceptance or participants", () => {
    const existing = {
      accepted: true,
      version: "1.0",
      acceptedAt: new Date("2026-01-01T00:00:00Z"),
      acceptedBy: "user-1",
      participantConsents: [{ name: "Alice", accepted: true }],
    };
    const merged = mergeRecordingConsent(existing, {
      accepted: true,
      version: "1.0",
      acceptedBy: "user-2",
      participantConsents: [{ name: "Bob", accepted: true }],
    });
    expect(merged.accepted).toBe(true);
    expect(merged.acceptedBy).toBe("user-1");
    expect(merged.participantConsents.map((p) => p.name)).toEqual([
      "Alice",
      "Bob",
    ]);

    const declinedAttempt = mergeRecordingConsent(existing, {
      accepted: false,
      participantConsents: [],
    });
    expect(declinedAttempt.accepted).toBe(true);
    expect(declinedAttempt.participantConsents).toHaveLength(1);
  });

  it("blocks new media when policy requires consent and none was given", async () => {
    await expect(
      prepareNewMeetingConsent({
        organizationId: orgWithPolicy({
          requireConsent: true,
          consentVersion: "1.0",
        }),
        body: {},
        user: { id: "user-1" },
      }),
    ).rejects.toMatchObject({
      statusCode: 403,
      code: "RECORDING_CONSENT_REQUIRED",
    });
  });

  it("blocks explicit decline even when org policy is not enforced", async () => {
    await expect(
      prepareNewMeetingConsent({
        organizationId: orgWithPolicy({ requireConsent: false }),
        body: { consentAccepted: false },
        user: { id: "user-1" },
      }),
    ).rejects.toMatchObject({
      statusCode: 403,
      code: "RECORDING_CONSENT_REQUIRED",
    });
  });

  it("accepts new media when consent matches required policy", async () => {
    const { policy, consent } = await prepareNewMeetingConsent({
      organizationId: orgWithPolicy({
        requireConsent: true,
        consentVersion: "2.0",
      }),
      body: { consentAccepted: true, consentVersion: "2.0" },
      user: { id: "user-1" },
    });
    expect(policy.requireConsent).toBe(true);
    expect(consent.accepted).toBe(true);
    expect(consent.version).toBe("2.0");
    expect(consent.policyVersion).toBe("2.0");
  });

  it("persists accepted consent for an existing meeting", async () => {
    const meeting = {
      organization: orgWithPolicy({ requireConsent: true }),
      save: vi.fn().mockResolvedValue(true),
    };
    const result = await checkMeetingRecordingConsent({
      meeting,
      request: {
        user: { id: "user-1" },
        body: { consentAccepted: true, consentVersion: "1.0" },
      },
    });
    expect(result.blocked).toBe(false);
    expect(result.accepted).toBe(true);
    expect(meeting.recordingConsent.accepted).toBe(true);
    expect(meeting.save).toHaveBeenCalledTimes(1);
  });

  it("blocks existing meeting without required consent", async () => {
    const meeting = {
      organization: orgWithPolicy({
        requireConsent: true,
        consentVersion: "1.0",
      }),
      save: vi.fn(),
    };
    const result = await checkMeetingRecordingConsent({
      meeting,
      request: { user: { id: "user-1" }, body: {} },
    });
    expect(result.blocked).toBe(true);
    expect(result.accepted).toBe(false);
    expect(meeting.save).not.toHaveBeenCalled();
  });
});
