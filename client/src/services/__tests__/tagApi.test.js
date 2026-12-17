import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../apiClient", () => ({
  default: {
    get: vi.fn(),
  },
}));

import apiClient from "../apiClient";
import { tagApi } from "../tagApi";

describe("tagApi response normalization (#2544)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("normalizes top-level numeric-key tag arrays into data.data", async () => {
    apiClient.get.mockResolvedValue({
      data: {
        success: true,
        message: "Tags retrieved successfully",
        0: { _id: "1", name: "Finance" },
        1: { _id: "2", name: "Urgent" },
      },
    });

    const response = await tagApi.getOrgTags();

    expect(response.data.data).toEqual([
      { _id: "1", name: "Finance" },
      { _id: "2", name: "Urgent" },
    ]);
  });

  it("keeps already-normalized tag lists intact", async () => {
    apiClient.get.mockResolvedValue({
      data: {
        success: true,
        data: [{ _id: "1", name: "Finance" }],
      },
    });

    const response = await tagApi.autocomplete("fin");

    expect(response.data.data).toEqual([{ _id: "1", name: "Finance" }]);
  });

  it("wraps top-level meeting results for getMeetingsByTag consumers", async () => {
    apiClient.get.mockResolvedValue({
      data: {
        success: true,
        meetings: [{ _id: "m1", title: "Budget Review" }],
        totalPages: 1,
      },
    });

    const response = await tagApi.getMeetingsByTag("Finance");

    expect(response.data.data.meetings).toEqual([
      { _id: "m1", title: "Budget Review" },
    ]);
  });
});
