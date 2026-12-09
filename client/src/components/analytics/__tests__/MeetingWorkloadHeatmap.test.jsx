import React from "react";
import { render, screen, waitFor } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import MeetingWorkloadHeatmap from "../MeetingWorkloadHeatmap.jsx";
import apiClient from "../../../services/apiClient.js";

vi.mock("../../../services/apiClient.js");

describe("MeetingWorkloadHeatmap", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("reads rows by day index from the 7x24 heatmap response", async () => {
    const heatmap = Array.from({ length: 7 }, () => Array(24).fill(0));
    heatmap[1][9] = 4;
    apiClient.get.mockResolvedValue({ data: { data: heatmap } });

    render(<MeetingWorkloadHeatmap organizationId="org-1" />);

    await waitFor(() => {
      expect(screen.getByTitle("Mon 9:00 - 4 meeting(s)")).toBeInTheDocument();
    });
    expect(screen.getByTitle("Sun 9:00 - 0 meeting(s)")).toBeInTheDocument();
  });

  it("falls back to zero hours when a day row is missing", async () => {
    const heatmap = [Array(24).fill(2)];
    apiClient.get.mockResolvedValue({ data: { data: heatmap } });

    render(<MeetingWorkloadHeatmap organizationId="org-1" />);

    await waitFor(() => {
      expect(screen.getByTitle("Sun 0:00 - 2 meeting(s)")).toBeInTheDocument();
    });
    expect(screen.getByTitle("Sat 23:00 - 0 meeting(s)")).toBeInTheDocument();
  });
});
