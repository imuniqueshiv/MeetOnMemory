import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import MeetingMetadata from "../MeetingMetadata";
import { meetingApi } from "../../../services";

vi.mock("react-toastify", () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

vi.mock("../../../services", () => ({
  meetingApi: {
    updateMeeting: vi.fn(),
  },
}));

vi.mock("../../meetings/TagAutocomplete", () => ({
  default: ({ selectedTags, setSelectedTags }) => (
    <div data-testid="tag-autocomplete">
      {selectedTags.map((tag) => (
        <span key={tag}>{tag}</span>
      ))}
      <button
        type="button"
        onClick={() => setSelectedTags([...selectedTags, "urgent"])}
      >
        Add urgent
      </button>
    </div>
  ),
}));

const baseMeeting = {
  _id: "meeting-1",
  title: "Budget Review",
  tags: ["finance"],
  createdAt: "2026-02-01T10:00:00.000Z",
  date: "2026-02-02T10:00:00.000Z",
  duration: 30,
};

describe("MeetingMetadata tag editing (#2544)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    meetingApi.updateMeeting.mockResolvedValue({
      data: { success: true, meeting: { _id: "meeting-1" } },
    });
  });

  it("allows organizers to assign tags to an existing meeting", async () => {
    render(<MeetingMetadata meeting={baseMeeting} canEdit />);

    expect(screen.getByText("finance")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Edit tags" }));

    expect(screen.getByTestId("tag-autocomplete")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Add urgent" }));
    fireEvent.click(screen.getByRole("button", { name: "Save tags" }));

    await waitFor(() => {
      expect(meetingApi.updateMeeting).toHaveBeenCalledWith("meeting-1", {
        tags: ["finance", "urgent"],
      });
    });

    await waitFor(() => {
      expect(screen.queryByTestId("tag-autocomplete")).not.toBeInTheDocument();
    });
    expect(screen.getByText("urgent")).toBeInTheDocument();
  });

  it("does not expose tag editing to users who cannot edit the meeting", () => {
    render(<MeetingMetadata meeting={baseMeeting} canEdit={false} />);

    expect(
      screen.queryByRole("button", { name: "Edit tags" }),
    ).not.toBeInTheDocument();
  });
});
