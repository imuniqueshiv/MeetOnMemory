import React, { useEffect, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  FileText,
  Mic,
  ShieldCheck,
} from "lucide-react";
import {
  DEFAULT_RECORDING_POLICY,
  buildConsentPayload,
  normalizeRecordingPolicy,
} from "../../utils/recordingConsent.js";

/**
 * Issue #2247 — reusable recording & transcription consent dialog.
 *
 * The caller must not start microphone/camera capture, live recording, or an
 * audio upload until `onAccept` fires. Declining invokes `onDecline` so the
 * caller can keep every recording/upload path disabled.
 */
export default function RecordingConsentModal({
  open,
  onAccept,
  onDecline,
  onCancel,
  policy = DEFAULT_RECORDING_POLICY,
  meetingTitle = "",
  participants = [],
  title = "Recording & Transcription Consent",
  acceptLabel = "I consent to recording and transcription",
  actionLabel = "Accept & Continue",
  loading = false,
}) {
  const [accepted, setAccepted] = useState(false);
  const [participantsConfirmed, setParticipantsConfirmed] = useState(false);
  const [error, setError] = useState("");

  const normalizedPolicy = normalizeRecordingPolicy(policy);
  const hasParticipants =
    Array.isArray(participants) && participants.length > 0;

  useEffect(() => {
    if (open) {
      setAccepted(false);
      setParticipantsConfirmed(false);
      setError("");
    }
  }, [open]);

  useEffect(() => {
    if (!open) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        if (onDecline) onDecline();
        else if (onCancel) onCancel();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, onDecline, onCancel]);

  if (!open) return null;

  const handleAccept = () => {
    if (!accepted) {
      setError("Please confirm your consent before continuing.");
      return;
    }
    const payload = buildConsentPayload({
      version: normalizedPolicy.consentVersion,
      participantsConfirmed,
      participants,
    });
    if (onAccept) onAccept(payload);
  };

  const handleDecline = () => {
    setError("");
    if (onDecline) onDecline();
  };

  return (
    <div
      className="fixed inset-0 z-[200] flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-4 overflow-y-auto"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && onCancel) onCancel();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="recording-consent-title"
        aria-describedby="recording-consent-description"
        className="w-full max-w-lg rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl overflow-hidden my-8"
      >
        <div className="p-5 sm:p-6 border-b border-slate-100 dark:border-slate-800 bg-gradient-to-r from-blue-50 to-indigo-50 dark:from-slate-900 dark:to-indigo-950/40">
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0 shadow-md shadow-blue-500/20">
              <ShieldCheck className="w-6 h-6" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2
                id="recording-consent-title"
                className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white"
              >
                {title}
              </h2>
              <p
                id="recording-consent-description"
                className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mt-1"
              >
                Please review and confirm before any audio or video is captured.
              </p>
            </div>
          </div>
        </div>

        <div className="p-5 sm:p-6 space-y-4 max-h-[65vh] overflow-y-auto">
          {meetingTitle ? (
            <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 p-3 flex items-start gap-2.5">
              <Mic
                className="w-4 h-4 text-blue-600 dark:text-blue-400 mt-0.5 shrink-0"
                aria-hidden="true"
              />
              <div className="text-sm">
                <span className="text-slate-500 dark:text-slate-400">
                  Meeting:{" "}
                </span>
                <span className="font-semibold text-slate-800 dark:text-slate-100 break-words">
                  {meetingTitle}
                </span>
              </div>
            </div>
          ) : null}

          <div className="space-y-2 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            <p>
              This meeting may be recorded and transcribed so MeetOnMemory can
              generate searchable notes, summaries and action items.
            </p>
            <ul className="space-y-1.5 pl-1">
              <li className="flex items-start gap-2">
                <CheckCircle2
                  className="w-4 h-4 text-emerald-500 mt-0.5 shrink-0"
                  aria-hidden="true"
                />
                <span>
                  Media is captured only after you accept this consent.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <FileText
                  className="w-4 h-4 text-blue-500 mt-0.5 shrink-0"
                  aria-hidden="true"
                />
                <span>
                  Your acceptance, version and timestamp are stored in an audit
                  record with the meeting.
                </span>
              </li>
            </ul>
          </div>

          <div className="rounded-xl border border-amber-200 dark:border-amber-800/60 bg-amber-50 dark:bg-amber-950/30 p-3 text-xs text-amber-900 dark:text-amber-200 space-y-1">
            <p className="font-semibold flex items-center gap-1.5">
              <AlertCircle
                className="w-3.5 h-3.5 shrink-0"
                aria-hidden="true"
              />
              Retention notice
            </p>
            <p>{normalizedPolicy.retentionNotice}</p>
            <p>
              Policy version: <strong>{normalizedPolicy.consentVersion}</strong>
              {normalizedPolicy.retentionDays >= 0
                ? ` · Retention window: ${normalizedPolicy.retentionDays} day${
                    normalizedPolicy.retentionDays === 1 ? "" : "s"
                  }`
                : null}
            </p>
          </div>

          <div className="space-y-3">
            <label className="flex items-start gap-3 rounded-xl border border-slate-200 dark:border-slate-700 p-3 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors">
              <input
                type="checkbox"
                checked={accepted}
                onChange={(event) => {
                  setAccepted(event.target.checked);
                  if (event.target.checked) setError("");
                }}
                disabled={loading}
                aria-label={acceptLabel}
                className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
              />
              <span className="text-sm text-slate-700 dark:text-slate-200">
                {acceptLabel}
              </span>
            </label>

            {hasParticipants ? (
              <label className="flex items-start gap-3 rounded-xl border border-slate-200 dark:border-slate-700 p-3 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors">
                <input
                  type="checkbox"
                  checked={participantsConfirmed}
                  onChange={(event) =>
                    setParticipantsConfirmed(event.target.checked)
                  }
                  disabled={loading}
                  className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                />
                <span className="text-sm text-slate-700 dark:text-slate-200">
                  I confirm that the other participants have been informed of
                  and consent to this recording ({participants.length} listed).
                </span>
              </label>
            ) : null}
          </div>

          {error ? (
            <p
              role="alert"
              className="text-xs font-medium text-red-600 dark:text-red-400 flex items-center gap-1.5"
            >
              <AlertCircle className="w-3.5 h-3.5" aria-hidden="true" />
              {error}
            </p>
          ) : null}

          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 dark:text-slate-400 pt-1">
            <a
              href="/privacy"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-blue-600 dark:text-blue-400 hover:underline"
            >
              Privacy policy{" "}
              <ExternalLink className="w-3 h-3" aria-hidden="true" />
            </a>
            <a
              href="/data-retention-settings"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-blue-600 dark:text-blue-400 hover:underline"
            >
              Data retention settings{" "}
              <ExternalLink className="w-3 h-3" aria-hidden="true" />
            </a>
          </div>
        </div>

        <div className="p-5 sm:p-6 pt-0 flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5">
          <button
            type="button"
            onClick={handleDecline}
            disabled={loading}
            className="w-full sm:w-auto px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200 text-sm font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors disabled:opacity-50"
          >
            Decline
          </button>
          <button
            type="button"
            onClick={handleAccept}
            disabled={!accepted || loading}
            className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold shadow-md shadow-blue-500/20 transition-colors disabled:opacity-50 disabled:cursor-not-allowed inline-flex items-center justify-center gap-2"
          >
            {loading ? (
              <span>Please wait...</span>
            ) : (
              <>
                <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                {actionLabel}
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
