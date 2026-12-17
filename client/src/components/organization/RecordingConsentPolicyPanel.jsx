import React, { useEffect, useState } from "react";
import { toast } from "react-toastify";
import {
  AlertTriangle,
  Clock,
  FileText,
  Loader2,
  Save,
  ShieldCheck,
  ShieldOff,
} from "lucide-react";
import { DEFAULT_RECORDING_POLICY } from "../../utils/recordingConsent.js";

const INITIAL_POLICY = {
  requireConsent: false,
  consentVersion: DEFAULT_RECORDING_POLICY.consentVersion,
  retentionDays: DEFAULT_RECORDING_POLICY.retentionDays,
  retentionNotice: DEFAULT_RECORDING_POLICY.retentionNotice,
};

/**
 * Issue #2247 — organization-wide recording consent policy controls.
 */
export default function RecordingConsentPolicyPanel({
  recordingPolicy,
  canEdit = false,
  onSave,
}) {
  const [policy, setPolicy] = useState(() => ({
    ...INITIAL_POLICY,
    ...(recordingPolicy || {}),
  }));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const normalizedIncoming = {
    ...INITIAL_POLICY,
    ...(recordingPolicy || {}),
  };

  useEffect(() => {
    setPolicy(normalizedIncoming);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    recordingPolicy?.requireConsent,
    recordingPolicy?.consentVersion,
    recordingPolicy?.retentionDays,
    recordingPolicy?.retentionNotice,
  ]);

  const isDirty =
    Boolean(policy.requireConsent) !==
      Boolean(normalizedIncoming.requireConsent) ||
    String(policy.consentVersion || "") !==
      String(normalizedIncoming.consentVersion || "") ||
    Number(policy.retentionDays) !== Number(normalizedIncoming.retentionDays) ||
    String(policy.retentionNotice || "") !==
      String(normalizedIncoming.retentionNotice || "");

  const updateField = (field, value) => {
    if (!canEdit) return;
    setPolicy((prev) => ({ ...prev, [field]: value }));
    setError("");
  };

  const validate = () => {
    const version = String(policy.consentVersion || "").trim();
    if (!version || version.length > 32) {
      return "Consent version must be between 1 and 32 characters.";
    }
    const days = Number(policy.retentionDays);
    if (!Number.isFinite(days) || days < 0 || days > 3650) {
      return "Retention days must be between 0 and 3650.";
    }
    if (String(policy.retentionNotice || "").length > 500) {
      return "Retention notice cannot exceed 500 characters.";
    }
    return "";
  };

  const handleSave = async () => {
    if (!canEdit || !onSave) return;
    const validationError = validate();
    if (validationError) {
      setError(validationError);
      return;
    }
    setSaving(true);
    try {
      await onSave({
        requireConsent: Boolean(policy.requireConsent),
        consentVersion: String(policy.consentVersion).trim(),
        retentionDays: Number(policy.retentionDays),
        retentionNotice: String(policy.retentionNotice || "").trim(),
      });
      toast.success("Recording consent policy updated.");
    } catch (err) {
      console.error("Failed to save recording consent policy:", err);
      const message =
        err.response?.data?.message ||
        err.message ||
        "Failed to update recording consent policy";
      setError(message);
      toast.error(message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-6 shadow-sm space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-100 dark:border-slate-800">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-blue-50 dark:bg-blue-900/30 rounded-xl text-blue-600 dark:text-blue-400">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              Recording Consent Policy
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Require explicit participant consent before any meeting audio or
              video is captured (#2247)
            </p>
          </div>
        </div>
        <span
          className={`px-2.5 py-1 rounded-full text-xs font-bold border flex items-center gap-1.5 w-fit ${
            policy.requireConsent
              ? "bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800"
              : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700"
          }`}
        >
          {policy.requireConsent ? (
            <>
              <ShieldCheck className="w-3.5 h-3.5" />
              Consent enforced
            </>
          ) : (
            <>
              <ShieldOff className="w-3.5 h-3.5" />
              Prompt only
            </>
          )}
        </span>
      </div>

      <div className="space-y-4">
        <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200/70 dark:border-slate-700/60 flex items-start justify-between gap-4">
          <div className="space-y-1">
            <h4 className="text-sm font-bold text-slate-900 dark:text-white">
              Require consent for all recordings and uploads
            </h4>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-xl">
              When enabled, the API rejects upload, live recording, transcript
              and resumable upload requests that do not include a valid accepted
              consent record.
            </p>
          </div>
          <label className="relative inline-flex items-center cursor-pointer">
            <input
              type="checkbox"
              checked={Boolean(policy.requireConsent)}
              onChange={(event) =>
                updateField("requireConsent", event.target.checked)
              }
              disabled={!canEdit || saving}
              aria-label="Require recording consent"
              className="sr-only peer"
            />
            <div className="w-11 h-6 bg-slate-300 peer-focus:outline-none rounded-full peer dark:bg-slate-700 peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all dark:border-slate-600 peer-checked:bg-blue-600 peer-disabled:opacity-50" />
          </label>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label
              htmlFor="recording-consent-version"
              className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5"
            >
              Consent policy version
            </label>
            <input
              id="recording-consent-version"
              type="text"
              value={policy.consentVersion || ""}
              onChange={(event) =>
                updateField("consentVersion", event.target.value)
              }
              disabled={!canEdit || saving}
              maxLength={32}
              placeholder="1.0"
              className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-60"
            />
          </div>
          <div>
            <label
              htmlFor="recording-retention-days"
              className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5 flex items-center gap-1"
            >
              <Clock className="w-3.5 h-3.5" />
              Retention window (days)
            </label>
            <input
              id="recording-retention-days"
              type="number"
              min={0}
              max={3650}
              value={policy.retentionDays}
              onChange={(event) =>
                updateField("retentionDays", event.target.value)
              }
              disabled={!canEdit || saving}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-60"
            />
          </div>
        </div>

        <div>
          <label
            htmlFor="recording-retention-notice"
            className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5 flex items-center gap-1"
          >
            <FileText className="w-3.5 h-3.5" />
            Retention notice shown in the consent dialog
          </label>
          <textarea
            id="recording-retention-notice"
            rows={3}
            value={policy.retentionNotice || ""}
            onChange={(event) =>
              updateField("retentionNotice", event.target.value)
            }
            disabled={!canEdit || saving}
            maxLength={500}
            className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-60"
          />
          <p className="mt-1 text-[11px] text-slate-400">
            {String(policy.retentionNotice || "").length}/500 characters
          </p>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="p-3 rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-800 text-xs text-red-700 dark:text-red-300 flex items-start gap-2"
        >
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {canEdit && (
        <div className="flex justify-end">
          <button
            type="button"
            onClick={handleSave}
            disabled={!isDirty || saving}
            className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold shadow-md shadow-blue-500/20 transition-all disabled:opacity-50 inline-flex items-center gap-2"
          >
            {saving ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Saving...
              </>
            ) : (
              <>
                <Save className="w-4 h-4" />
                Save Policy
              </>
            )}
          </button>
        </div>
      )}
    </div>
  );
}
