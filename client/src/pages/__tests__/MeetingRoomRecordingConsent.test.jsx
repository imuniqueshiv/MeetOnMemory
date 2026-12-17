import React from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import MeetingRoom from "../MeetingRoom.jsx";
import AppContent from "../../context/AppContent.js";
import { resolveMeetingMediaStream } from "../../utils/mediaStream";

vi.mock("react-router-dom", () => ({
  useParams: () => ({ roomId: "room-consent-123" }),
  useNavigate: () => vi.fn(),
}));

vi.mock("@clerk/clerk-react", () => ({
  useAuth: () => ({
    isSignedIn: true,
    isLoaded: true,
    userId: "user_1",
  }),
}));

vi.mock("socket.io-client", () => ({
  io: vi.fn(() => ({
    id: "socket_1",
    auth: {},
    on: vi.fn(),
    off: vi.fn(),
    emit: vi.fn(),
    disconnect: vi.fn(),
  })),
}));

vi.mock("../../services/apiClient.js", () => ({
  default: {
    get: vi.fn().mockRejectedValue(new Error("no meeting")),
    post: vi.fn().mockResolvedValue({ data: { success: true } }),
  },
  createClerkSocketOptions: vi.fn(async () => ({
    auth: { token: "token_1" },
    transports: ["websocket"],
  })),
  getClerkBearerToken: vi.fn(async () => "token_1"),
}));

vi.mock("../../hooks/useDevicePermission", () => ({
  default: () => ({
    selectedCamera: "cam-1",
    selectedMicrophone: "mic-1",
    releaseStream: vi.fn(),
  }),
}));

vi.mock("../../hooks/useWebRTC", () => ({
  default: () => ({
    socketRef: { current: { on: vi.fn(), emit: vi.fn(), disconnect: vi.fn() } },
    userVideoRef: { current: null },
    streamRef: { current: null },
  }),
}));

vi.mock("../../hooks/useLiveTranscription", () => ({
  default: () => ({
    toggleTranscription: vi.fn(),
  }),
}));

vi.mock("../../hooks/useReactions", () => ({
  default: () => ({
    reactions: [],
    sendReaction: vi.fn(),
    onCooldown: false,
  }),
}));

vi.mock("../../utils/mediaStream", () => ({
  resolveMeetingMediaStream: vi.fn().mockResolvedValue({
    getTracks: () => [],
    getAudioTracks: () => [],
    getVideoTracks: () => [],
  }),
  getTrackEnabledState: vi
    .fn()
    .mockReturnValue({ micOn: true, cameraOn: true }),
}));

vi.mock("../../components/meetings/DeviceSetupModal.jsx", () => ({
  default: ({ onJoin, onContinueWithout }) => (
    <div data-testid="device-setup">
      <button type="button" onClick={() => onJoin(null)}>
        Mock Join Button
      </button>
      <button type="button" onClick={() => onContinueWithout("observer")}>
        Mock Observer Button
      </button>
    </div>
  ),
}));

vi.mock("../../components/meetings/CollaborativeEditor.jsx", () => ({
  default: () => <div data-testid="editor">Editor</div>,
}));

vi.mock("../../components/meetings/ParkingLotPanel.jsx", () => ({
  default: () => <div data-testid="parking-lot">Parking Lot</div>,
}));

vi.mock("../../components/meetings/TranscriptPanel.jsx", () => ({
  default: () => <div data-testid="transcript">Transcript</div>,
}));

vi.mock("../../components/meetings/LiveCaptions.jsx", () => ({
  default: () => <div data-testid="captions">Captions</div>,
}));

describe("MeetingRoom recording consent gate (#2247)", () => {
  const wrapper = ({ children }) => (
    <AppContent.Provider
      value={{
        userData: { _id: "mongo_user_1", name: "Alice", role: "member" },
      }}
    >
      {children}
    </AppContent.Provider>
  );

  beforeEach(() => {
    vi.clearAllMocks();
    window.sessionStorage.clear();
    window.history.replaceState(
      {},
      "",
      "/meeting-room/room-consent-123?recording=true",
    );
  });

  afterEach(() => {
    window.history.replaceState({}, "", "/");
  });

  it("shows consent before device setup and blocks join when declined", () => {
    render(<MeetingRoom />, { wrapper });

    expect(
      screen.getByRole("heading", {
        name: /recording & transcription consent/i,
      }),
    ).toBeInTheDocument();
    expect(screen.queryByTestId("device-setup")).not.toBeInTheDocument();
    expect(resolveMeetingMediaStream).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: /^decline$/i }));

    expect(screen.getByText(/recording consent declined/i)).toBeInTheDocument();
    expect(screen.queryByTestId("device-setup")).not.toBeInTheDocument();
    expect(resolveMeetingMediaStream).not.toHaveBeenCalled();
  });

  it("reveals device setup after consent acceptance and persists audit consent", async () => {
    render(<MeetingRoom />, { wrapper });

    fireEvent.click(screen.getByLabelText(/i consent to recording/i));
    fireEvent.click(
      screen.getByRole("button", { name: /accept & continue to setup/i }),
    );

    expect(screen.getByTestId("device-setup")).toBeInTheDocument();
    expect(
      window.sessionStorage.getItem("meeting_recording_consent"),
    ).toContain('"accepted":true');

    fireEvent.click(screen.getByRole("button", { name: /mock join button/i }));
    await waitFor(() => {
      expect(
        screen.getByRole("banner", { name: /meeting room header/i }),
      ).toBeInTheDocument();
    });
  });
});
