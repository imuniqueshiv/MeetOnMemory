import React from "react";
import {
  render,
  screen,
  waitFor,
  act,
  fireEvent,
} from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { MemoryRouter } from "react-router-dom";
import MeetingRepository from "../MeetingRepository";

vi.mock("react-toastify", () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

vi.mock("../../../services", () => ({
  meetingApi: {
    getAllMeetings: vi.fn(),
    deleteMeeting: vi.fn(),
    updateMeeting: vi.fn(),
  },

  tagApi: {
    getOrgTags: vi.fn(),
  },

  savedFilterApi: {
    getSavedFilters: vi.fn().mockResolvedValue({ data: [] }),
    getFilters: vi.fn().mockResolvedValue({
      data: { success: true, filters: [] },
    }),
    createSavedFilter: vi.fn(),
    deleteSavedFilter: vi.fn(),
  },
}));

vi.mock("../MeetingCard.jsx", () => ({
  default: ({ meeting }) => <div>{meeting.title}</div>,
}));

vi.mock("../MeetingSearch.jsx", () => ({
  default: () => <div data-testid="meeting-search" />,
}));

vi.mock("../MeetingFilters.jsx", () => ({
  default: ({ onFilterChange, availableTags = [] }) => (
    <div data-testid="meeting-filters">
      {availableTags.map((tag) => (
        <button
          key={tag.name}
          type="button"
          onClick={() => onFilterChange("tag", tag.name)}
        >
          {`filter-${tag.name}`}
        </button>
      ))}
    </div>
  ),
}));

vi.mock("../Pagination.jsx", () => ({
  default: () => null,
}));

vi.mock("../EmptyState.jsx", () => ({
  default: () => <div>Empty</div>,
}));

import { meetingApi, tagApi } from "../../../services";

const cancelError = () => {
  const err = new Error("canceled");
  err.code = "ERR_CANCELED";
  return err;
};

describe("MeetingRepository race protection (#1131)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    tagApi.getOrgTags.mockResolvedValue({
      data: { success: true, data: [] },
    });
  });

  it("forwards an AbortSignal to getAllMeetings", async () => {
    meetingApi.getAllMeetings.mockResolvedValue({
      data: {
        success: true,
        meetings: [{ _id: "1", title: "Kickoff", createdAt: "2026-01-01" }],
      },
    });

    render(
      <MemoryRouter>
        <MeetingRepository />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText("Kickoff")).toBeInTheDocument();
    });

    expect(meetingApi.getAllMeetings).toHaveBeenCalledWith(
      {},
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );
  });

  it("aborts an in-flight load so a late response cannot overwrite newer data", async () => {
    let resolveSlow;
    let slowSignal;

    meetingApi.getAllMeetings
      .mockImplementationOnce((_params, { signal } = {}) => {
        slowSignal = signal;
        return new Promise((resolve, reject) => {
          signal?.addEventListener("abort", () => reject(cancelError()));
          resolveSlow = (meetings) => {
            if (signal?.aborted) {
              reject(cancelError());
              return;
            }
            resolve({ data: { success: true, meetings } });
          };
        });
      })
      .mockResolvedValueOnce({
        data: {
          success: true,
          meetings: [
            { _id: "new", title: "Fresh Meeting", createdAt: "2026-02-01" },
          ],
        },
      });

    const { unmount } = render(
      <MemoryRouter>
        <MeetingRepository />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(meetingApi.getAllMeetings).toHaveBeenCalledTimes(1);
    });

    // Leaving the page aborts the outstanding request (#978 / #1131).
    unmount();
    expect(slowSignal?.aborted).toBe(true);

    render(
      <MemoryRouter>
        <MeetingRepository />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText("Fresh Meeting")).toBeInTheDocument();
    });

    await act(async () => {
      resolveSlow?.([
        { _id: "old", title: "Stale Meeting", createdAt: "2026-01-01" },
      ]);
      await new Promise((r) => setTimeout(r, 20));
    });

    expect(screen.queryByText("Stale Meeting")).not.toBeInTheDocument();
    expect(screen.getByText("Fresh Meeting")).toBeInTheDocument();
  });
});

describe("MeetingRepository tag filtering (#2544)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    tagApi.getOrgTags.mockResolvedValue({
      data: {
        success: true,
        data: [{ _id: "tag-1", name: "Finance" }],
      },
    });
  });

  it("filters meetings by organization and meeting-level tags", async () => {
    meetingApi.getAllMeetings.mockResolvedValue({
      data: {
        success: true,
        meetings: [
          {
            _id: "m1",
            title: "Budget Review",
            tags: ["Finance", "urgent"],
            createdAt: "2026-02-01T10:00:00.000Z",
          },
          {
            _id: "m2",
            title: "Design Sync",
            tags: ["design"],
            createdAt: "2026-02-02T10:00:00.000Z",
          },
        ],
      },
    });

    render(
      <MemoryRouter>
        <MeetingRepository />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText("Budget Review")).toBeInTheDocument();
      expect(screen.getByText("Design Sync")).toBeInTheDocument();
    });

    expect(
      screen.getByRole("button", { name: "filter-Finance" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "filter-urgent" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "filter-design" }),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "filter-Finance" }));

    await waitFor(() => {
      expect(screen.getByText("Budget Review")).toBeInTheDocument();
      expect(screen.queryByText("Design Sync")).not.toBeInTheDocument();
    });
    expect(screen.getByText("Tag: Finance")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "filter-design" }));

    await waitFor(() => {
      expect(screen.getByText("Design Sync")).toBeInTheDocument();
      expect(screen.queryByText("Budget Review")).not.toBeInTheDocument();
    });
  });
});
