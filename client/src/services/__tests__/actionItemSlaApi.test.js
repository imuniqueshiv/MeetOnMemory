import { describe, it, expect, vi, beforeEach } from "vitest";
import apiClient from "../apiClient";
import {
  getSlaConfig,
  updateSlaConfig,
  getSlaBreaches,
  getSlaComplianceStats,
  acknowledgeBreach,
  notifyBreach,
} from "../actionItemSlaApi";

vi.mock("../apiClient", () => ({
  default: {
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn(),
    delete: vi.fn(),
  },
}));

describe("actionItemSlaApi Service (#2655)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("uses apiClient for getSlaConfig and returns response data", async () => {
    const config = { organizationId: "org-1", responseHours: 24 };
    apiClient.get.mockResolvedValue({ data: config });

    const result = await getSlaConfig("org-1");

    expect(apiClient.get).toHaveBeenCalledWith(
      "/api/action-item-sla/config/org-1",
    );
    expect(result).toEqual(config);
  });

  it("uses apiClient for updateSlaConfig", async () => {
    const updates = { responseHours: 12 };
    const updated = { organizationId: "org-1", ...updates };
    apiClient.put.mockResolvedValue({ data: updated });

    const result = await updateSlaConfig("org-1", updates);

    expect(apiClient.put).toHaveBeenCalledWith(
      "/api/action-item-sla/config/org-1",
      updates,
    );
    expect(result).toEqual(updated);
  });

  it("uses apiClient for getSlaBreaches with query params", async () => {
    const breaches = [{ _id: "breach-1", status: "active" }];
    apiClient.get.mockResolvedValue({ data: breaches });

    const result = await getSlaBreaches("org-1", { status: "active" });

    expect(apiClient.get).toHaveBeenCalledWith(
      "/api/action-item-sla/breaches/org-1",
      { params: { status: "active" } },
    );
    expect(result).toEqual(breaches);
  });

  it("uses apiClient for getSlaComplianceStats", async () => {
    const stats = { total: 10, compliant: 8 };
    apiClient.get.mockResolvedValue({ data: stats });

    const result = await getSlaComplianceStats("org-1");

    expect(apiClient.get).toHaveBeenCalledWith(
      "/api/action-item-sla/stats/org-1",
    );
    expect(result).toEqual(stats);
  });

  it("uses apiClient for acknowledgeBreach", async () => {
    const acknowledged = { _id: "breach-1", acknowledged: true };
    apiClient.post.mockResolvedValue({ data: acknowledged });

    const result = await acknowledgeBreach("breach-1");

    expect(apiClient.post).toHaveBeenCalledWith(
      "/api/action-item-sla/breach/breach-1/acknowledge",
    );
    expect(result).toEqual(acknowledged);
  });

  it("uses apiClient for notifyBreach", async () => {
    const notified = { success: true };
    apiClient.post.mockResolvedValue({ data: notified });

    const result = await notifyBreach("breach-1");

    expect(apiClient.post).toHaveBeenCalledWith(
      "/api/action-item-sla/breach/breach-1/notify",
    );
    expect(result).toEqual(notified);
  });
});
