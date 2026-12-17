import React from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { BrowserRouter } from "react-router-dom";
import UploadMeeting from "../UploadMeeting.jsx";
import AppContent from "../../context/AppContent";

const mocks = vi.hoisted(() => ({
  handleUpload: vi.fn(),
}));

vi.mock("../../components/Navbar.jsx", () => ({
  default: () => <nav data-testid="navbar">Navbar</nav>,
}));

vi.mock("../../hooks/useDevicePermission", () => ({
  default: () => ({
    releaseStream: vi.fn(),
    checkPermissions: vi.fn(),
  }),
}));

vi.mock("../../hooks/useMeetingUpload", () => ({
  default: () => ({
    file: new File(["audio"], "meeting.mp3", { type: "audio/mpeg" }),
    setFile: vi.fn(),
    uploadProgress: 0,
    isUploading: false,
    isDragging: false,
    transcript: "",
    meetingId: null,
    setMeetingId: vi.fn(),
    fileInputRef: { current: null },
    handleDragOver: vi.fn(),
    handleDragLeave: vi.fn(),
    handleDrop: vi.fn(),
    handleFileChange: vi.fn(),
    resetUpload: vi.fn(),
    handleUpload: mocks.handleUpload,
    formatFileSize: vi.fn(),
    checkInactivityOrRehydrate: vi.fn().mockResolvedValue(null),
    pauseUpload: vi.fn(),
    abortCurrentUpload: vi.fn(),
  }),
}));

vi.mock("../../hooks/useExport.js", () => ({
  default: () => ({ exportMeeting: vi.fn(), isExporting: false }),
}));

vi.mock("../../components/meetings/Dropzone.jsx", () => ({
  default: () => <div data-testid="dropzone">Dropzone</div>,
}));

vi.mock("../../components/meetings/MeetingRecorder.jsx", () => ({
  default: () => <div data-testid="recorder">Recorder</div>,
}));

vi.mock("../../components/meetings/DeviceSetupModal.jsx", () => ({
  default: () => <div data-testid="device-setup">Device Setup</div>,
}));

vi.mock("../../components/meetings/TagAutocomplete.jsx", () => ({
  default: () => <div data-testid="tags">Tags</div>,
}));

vi.mock("../../services/apiClient.js", () => ({
  createClerkSocketOptions: vi.fn(async () => ({
    auth: { token: "token" },
    transports: ["websocket"],
  })),
}));

const renderPage = () =>
  render(
    <AppContent.Provider
      value={{
        userData: { role: "member", organization: "org_1" },
        backendUrl: "http://localhost:4000",
      }}
    >
      <BrowserRouter>
        <UploadMeeting />
      </BrowserRouter>
    </AppContent.Provider>,
  );

describe("UploadMeeting recording consent gate (#2247)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("requires consent before uploading and sends the consent payload", () => {
    renderPage();

    fireEvent.click(
      screen.getByRole("button", { name: /upload & transcribe/i }),
    );

    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(
      screen.getByText(/recording & transcription consent/i),
    ).toBeInTheDocument();
    expect(mocks.handleUpload).not.toHaveBeenCalled();

    fireEvent.click(screen.getByLabelText(/i consent to recording/i));
    fireEvent.click(screen.getByRole("button", { name: /accept & upload/i }));

    expect(mocks.handleUpload).toHaveBeenCalledTimes(1);
    const callArgs = mocks.handleUpload.mock.calls[0];
    expect(callArgs[4].consent.accepted).toBe(true);
    expect(callArgs[4].consent.version).toBe("1.0");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("prevents uploading when consent is declined", () => {
    renderPage();

    fireEvent.click(
      screen.getByRole("button", { name: /upload & transcribe/i }),
    );
    fireEvent.click(screen.getByRole("button", { name: /^decline$/i }));

    expect(mocks.handleUpload).not.toHaveBeenCalled();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("requires consent before device setup / media capture on the record tab", () => {
    renderPage();

    fireEvent.click(screen.getByRole("button", { name: /record live/i }));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.queryByTestId("device-setup")).not.toBeInTheDocument();

    fireEvent.click(screen.getByLabelText(/i consent to recording/i));
    fireEvent.click(
      screen.getByRole("button", { name: /accept & set up recording/i }),
    );

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByTestId("device-setup")).toBeInTheDocument();
  });

  it("does not open device setup when recording consent is declined", () => {
    renderPage();

    fireEvent.click(screen.getByRole("button", { name: /record live/i }));
    fireEvent.click(screen.getByRole("button", { name: /^decline$/i }));

    expect(screen.queryByTestId("device-setup")).not.toBeInTheDocument();
  });
});
