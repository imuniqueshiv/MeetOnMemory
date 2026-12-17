import React, { useState } from "react";
import { AlertCircle, FileText, ShieldCheck, Video } from "lucide-react";
import { buildConsentPayload } from "../../../../utils/recordingConsent.js";

const RecordingDialog = ({ handleRecordingChoice }) => {
  const [accepted, setAccepted] = useState(false);
  const [participantsConfirmed, setParticipantsConfirmed] = useState(false);
  const [error, setError] = useState("");

  const handleRecord = () => {
    if (!accepted) {
      setError("Please confirm your recording consent before continuing.");
      return;
    }
    setError("");
    handleRecordingChoice(
      true,
      buildConsentPayload({
        participantsConfirmed,
        participants: [],
      }),
    );
  };

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center z-50 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="live-recording-dialog-title"
        className="bg-white dark:bg-slate-900 border border-gray-200 dark:border-gray-800 rounded-2xl shadow-2xl max-w-md w-full p-6 animate-fade-in"
      >
        <div className="flex items-center gap-3 mb-4">
          <div className="w-12 h-12 bg-indigo-100 dark:bg-indigo-950/50 rounded-full flex items-center justify-center">
            <Video className="text-indigo-600 dark:text-indigo-400" size={24} />
          </div>
          <div>
            <h3
              id="live-recording-dialog-title"
              className="text-xl font-bold text-gray-900 dark:text-white"
            >
              Recording Permission
            </h3>
            <p className="text-sm text-gray-600 dark:text-gray-400">
              Choose recording option
            </p>
          </div>
        </div>

        <div className="mb-5">
          <p className="text-gray-700 dark:text-gray-300 mb-4">
            Do you want to record this meeting for AI transcription and
            summarization?
          </p>
          <div className="bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 rounded-lg p-3 text-sm text-gray-700 dark:text-gray-300">
            <strong className="text-blue-900 dark:text-blue-200">
              With Recording:
            </strong>{" "}
            AI will transcribe the meeting in real-time and generate a summary
            with action items after the meeting ends.
          </div>

          <div className="mt-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 p-3 space-y-3">
            <label className="flex items-start gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={accepted}
                onChange={(event) => {
                  setAccepted(event.target.checked);
                  if (event.target.checked) setError("");
                }}
                aria-label="I consent to recording and transcription of this meeting"
                className="mt-0.5 h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
              />
              <span className="text-xs sm:text-sm text-slate-700 dark:text-slate-200">
                I consent to recording and transcription of this meeting. My
                acceptance, the policy version and timestamp will be stored for
                audit purposes.
              </span>
            </label>
            <label className="flex items-start gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={participantsConfirmed}
                onChange={(event) =>
                  setParticipantsConfirmed(event.target.checked)
                }
                className="mt-0.5 h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
              />
              <span className="text-xs sm:text-sm text-slate-700 dark:text-slate-200">
                I confirm the other participants have been informed of and
                consent to this recording.
              </span>
            </label>
          </div>

          <p className="mt-3 text-[11px] text-slate-500 dark:text-slate-400 flex items-start gap-1.5">
            <FileText className="w-3.5 h-3.5 mt-0.5 shrink-0" />
            Declining keeps recording disabled — no audio or video will be
            captured for transcription.
          </p>

          {error && (
            <p
              role="alert"
              className="mt-2 text-xs font-medium text-red-600 dark:text-red-400 flex items-center gap-1.5"
            >
              <AlertCircle className="w-3.5 h-3.5" />
              {error}
            </p>
          )}
        </div>

        <div className="flex flex-col sm:flex-row gap-3">
          <button
            type="button"
            onClick={() => handleRecordingChoice(false)}
            className="flex-1 px-4 py-3 border-2 border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-200 rounded-lg font-semibold hover:bg-gray-50 dark:hover:bg-gray-800 transition cursor-pointer"
          >
            No, Skip Recording
          </button>
          <button
            type="button"
            onClick={handleRecord}
            disabled={!accepted}
            className="flex-1 px-4 py-3 bg-indigo-600 text-white rounded-lg font-semibold hover:bg-indigo-700 transition flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <ShieldCheck size={18} />
            Yes, Record
          </button>
        </div>
      </div>
    </div>
  );
};

export default RecordingDialog;
