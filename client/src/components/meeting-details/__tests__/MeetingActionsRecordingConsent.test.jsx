import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import MeetingActions from "../MeetingActions";
import apiClient from "../../../services/apiClient";

vi.mock("../../../services/apiClient", () => ({
  default: {
    post: vi.fn(),
    get: vi.fn(),
  },
}));

vi.mock("../../../hooks/useExport.js", () => ({
  default: () => ({ exportMeeting: vi.fn(), isExporting: false }),
}));

describe("MeetingActions recording consent gate (#2247)", () => {
  const meeting = {
    _id: "m-consent-1",
    title: "Roadmap Review",
    participants: [{ name: "Alice", email: "alice@example.com" }],
  };
  const getUserMedia = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    apiClient.post.mockResolvedValue({ data: { success: true } });
    getUserMedia.mockResolvedValue({
      getTracks: () => [{ stop: vi.fn() }],
    });
    Object.defineProperty(navigator, "mediaDevices", {
      value: { getUserMedia },
      configurable: true,
    });
    globalThis.MediaRecorder = vi.fn().mockImplementation(() => ({
      start: vi.fn(),
      stop: vi.fn(),
      state: "inactive",
    }));
  });

  const renderActions = () =>
    render(
      <MemoryRouter>
        <MeetingActions
          meeting={meeting}
          onDelete={vi.fn()}
          onRename={vi.fn()}
        />
      </MemoryRouter>,
    );

  it("opens consent before touching the microphone and records consent on start", async () => {
    renderActions();

    fireEvent.click(screen.getByRole("button", { name: /start recording/i }));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(getUserMedia).not.toHaveBeenCalled();
    expect(apiClient.post).not.toHaveBeenCalled();

    fireEvent.click(screen.getByLabelText(/i consent to recording/i));
    fireEvent.click(
      screen.getByRole("button", { name: /accept & start recording/i }),
    );

    await waitFor(() => {
      expect(apiClient.post).toHaveBeenCalledWith(
        "/api/meetings/m-consent-1/recording/start",
        expect.objectContaining({
          consentAccepted: true,
          consentVersion: "1.0",
          consent: expect.objectContaining({ accepted: true }),
        }),
        { withCredentials: true },
      );
    });
    expect(getUserMedia).toHaveBeenCalledWith({ audio: true });
  });

  it("does not capture media when consent is declined", () => {
    renderActions();

    fireEvent.click(screen.getByRole("button", { name: /start recording/i }));
    fireEvent.click(screen.getByRole("button", { name: /^decline$/i }));

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(getUserMedia).not.toHaveBeenCalled();
    expect(apiClient.post).not.toHaveBeenCalled();
  });
});
