import { useState } from "react";
import { toast } from "react-toastify";
import { meetingApi } from "../../../services";
import { generateRoomId } from "../utils/utils";
import {
  isConsentAccepted,
  saveSessionConsent,
  toConsentRequestFields,
} from "../../../utils/recordingConsent.js";

export const useLiveMeeting = () => {
  const [liveParticipants, setLiveParticipants] = useState([]);
  const [newLiveParticipant, setNewLiveParticipant] = useState({
    name: "",
    email: "",
  });
  const [showRecordingDialog, setShowRecordingDialog] = useState(false);

  const addLiveParticipant = () => {
    const trimmedName = newLiveParticipant.name.trim();
    const trimmedEmail = newLiveParticipant.email.trim();

    if (!trimmedName) {
      toast.error("Full name is required");
      return;
    }

    if (!trimmedEmail) {
      toast.error("Email address is required");
      return;
    }

    // Validate email format
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(trimmedEmail)) {
      toast.error("Please enter a valid email address");
      return;
    }

    // Prevent duplicate email entries
    const isDuplicate = liveParticipants.some(
      (p) => p.email.toLowerCase() === trimmedEmail.toLowerCase(),
    );
    if (isDuplicate) {
      toast.error("This email address is already added");
      return;
    }

    setLiveParticipants([
      ...liveParticipants,
      {
        name: trimmedName,
        email: trimmedEmail,
        id: Date.now(),
      },
    ]);
    setNewLiveParticipant({ name: "", email: "" });
    toast.success("Participant added");
  };

  const removeLiveParticipant = (id) => {
    setLiveParticipants(liveParticipants.filter((p) => p.id !== id));
  };

  const handleStartLiveMeeting = () => {
    if (liveParticipants.length === 0) {
      toast.warning("Add at least one participant before starting the meeting");
      return;
    }
    setShowRecordingDialog(true);
  };

  const handleRecordingChoice = async (willRecord, consentPayload = null) => {
    // Issue #2247 — never open a recording-enabled room without consent.
    if (willRecord && !isConsentAccepted(consentPayload)) {
      toast.error(
        "Recording consent is required before starting a recorded meeting.",
      );
      return;
    }

    setShowRecordingDialog(false);

    if (willRecord) {
      saveSessionConsent("meeting_recording_consent", consentPayload);
    }

    const recordingStatus = willRecord
      ? "with recording enabled"
      : "without recording";
    toast.success(`🎥 Starting live meeting ${recordingStatus}...`);

    const roomId = generateRoomId();

    // Notify backend to push notifications
    if (liveParticipants.length > 0) {
      meetingApi
        .notifyLive({
          roomId,
          participants: liveParticipants,
          ...(willRecord ? toConsentRequestFields(consentPayload) : {}),
        })
        .catch((error) => {
          console.error("Failed to notify participants:", error);
        });
    }

    // Open meeting room window during user gesture
    const queryParams = new URLSearchParams({
      recording: willRecord.toString(),
    }).toString();

    window.open(`/meeting-room/${roomId}?${queryParams}`, "_blank");

    setLiveParticipants([]);
  };

  return {
    liveParticipants,
    newLiveParticipant,
    setNewLiveParticipant,
    showRecordingDialog,
    setShowRecordingDialog,
    addLiveParticipant,
    removeLiveParticipant,
    handleStartLiveMeeting,
    handleRecordingChoice,
  };
};
