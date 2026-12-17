import React from "react";
import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import RecordingConsentModal from "../RecordingConsentModal.jsx";

describe("RecordingConsentModal (#2247)", () => {
  it("does not allow acceptance until the consent checkbox is checked", () => {
    const onAccept = vi.fn();
    render(
      <RecordingConsentModal
        open
        meetingTitle="Quarterly Planning"
        participants={[
          { name: "Alice", email: "alice@example.com" },
          { name: "Bob", email: "bob@example.com" },
        ]}
        policy={{
          requireConsent: true,
          consentVersion: "2.1",
          retentionDays: 90,
          retentionNotice: "Kept for 90 days.",
        }}
        onAccept={onAccept}
        onDecline={vi.fn()}
      />,
    );

    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.getByText("Quarterly Planning")).toBeInTheDocument();
    expect(screen.getByText("Kept for 90 days.")).toBeInTheDocument();

    const acceptBtn = screen.getByRole("button", {
      name: /accept & continue/i,
    });
    expect(acceptBtn).toBeDisabled();

    fireEvent.click(screen.getByLabelText(/i consent to recording/i));
    fireEvent.click(
      screen.getByLabelText(/other participants have been informed/i),
    );
    expect(acceptBtn).not.toBeDisabled();

    fireEvent.click(acceptBtn);
    expect(onAccept).toHaveBeenCalledTimes(1);
    const payload = onAccept.mock.calls[0][0];
    expect(payload.accepted).toBe(true);
    expect(payload.version).toBe("2.1");
    expect(payload.participantsConfirmed).toBe(true);
    expect(payload.participantConsents).toHaveLength(2);
    expect(payload.participantConsents[0]).toMatchObject({
      name: "Alice",
      email: "alice@example.com",
      accepted: true,
    });
  });

  it("invokes onDecline and keeps acceptance closed when declined", () => {
    const onAccept = vi.fn();
    const onDecline = vi.fn();
    render(
      <RecordingConsentModal open onAccept={onAccept} onDecline={onDecline} />,
    );

    fireEvent.click(screen.getByRole("button", { name: /^decline$/i }));
    expect(onDecline).toHaveBeenCalledTimes(1);
    expect(onAccept).not.toHaveBeenCalled();
  });

  it("renders nothing when closed", () => {
    const { container } = render(
      <RecordingConsentModal open={false} onAccept={vi.fn()} />,
    );
    expect(container).toBeEmptyDOMElement();
  });
});
