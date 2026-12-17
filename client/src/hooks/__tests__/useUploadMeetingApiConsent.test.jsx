import { renderHook, act } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import useUploadMeetingApi from "../useUploadMeetingApi";
import { meetingApi } from "../../services";

vi.mock("../../services", () => ({
  meetingApi: {
    initResumableUpload: vi.fn(),
    uploadChunk: vi.fn(),
    getUploadStatus: vi.fn(),
    completeResumableUpload: vi.fn(),
    abortResumableUpload: vi.fn(),
    uploadMeeting: vi.fn(),
  },
}));

describe("useUploadMeetingApi consent propagation (#2247)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("sends consent fields on resumable upload init and complete", async () => {
    meetingApi.initResumableUpload.mockResolvedValue({
      data: { success: true, data: { uploadId: "upload-c1" } },
    });
    meetingApi.uploadChunk.mockResolvedValue({
      data: {
        success: true,
        data: { uploadId: "upload-c1", uploadedChunks: [0] },
      },
    });
    meetingApi.completeResumableUpload.mockResolvedValue({
      data: { success: true, data: { meetingId: "m-1", transcript: "ok" } },
    });

    const { result } = renderHook(() => useUploadMeetingApi());
    const file = new File(["audio"], "meeting.mp3", { type: "audio/mpeg" });
    const consent = {
      accepted: true,
      version: "1.0",
      participantsConfirmed: false,
      participantConsents: [],
    };

    await act(async () => {
      await result.current.uploadMeetingResumable(
        file,
        "Title",
        [],
        "2026-12-17",
        {
          consent,
        },
      );
    });

    expect(meetingApi.initResumableUpload).toHaveBeenCalledWith(
      expect.objectContaining({
        fileName: "meeting.mp3",
        consentAccepted: true,
        consentVersion: "1.0",
        consent,
      }),
    );
    expect(meetingApi.completeResumableUpload).toHaveBeenCalledWith(
      expect.objectContaining({
        uploadId: "upload-c1",
        consentAccepted: true,
        consent,
      }),
    );
  });
});
