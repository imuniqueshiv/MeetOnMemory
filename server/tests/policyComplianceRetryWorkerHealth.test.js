import { describe, it, expect, vi, beforeEach } from "vitest";

/**
 * Inactive-worker path for policy-compliance re-evaluation (Issue #2652).
 *
 * Before this change `re-evaluate` only checked `policyComplianceRetryQueue.isActive`,
 * which reports whether Redis is configured — not whether a worker is consuming
 * the queue. A stopped worker therefore produced a 503 with no explanation (or,
 * worse, accepted a job nothing would process), and the Policy Compliance page
 * had no way to show a degraded state.
 */

vi.mock("../services/queueService.js", () => ({
  POLICY_COMPLIANCE_RETRY_QUEUE: "policy-compliance-retry-queue",
  policyComplianceRetryQueue: { isActive: false, add: vi.fn() },
  getPolicyComplianceRetryHealth: vi.fn(),
}));

vi.mock("../models/policyComplianceModel.js", () => ({
  default: { findOne: vi.fn() },
}));

import {
  policyComplianceRetryQueue,
  getPolicyComplianceRetryHealth,
} from "../services/queueService.js";
import PolicyCompliance from "../models/policyComplianceModel.js";
import {
  getRetryWorkerHealth,
  reEvaluateCompliance,
} from "../controllers/policyComplianceController.js";

const ORG_ID = "507f1f77bcf86cd799439011";
const FLAG_ID = "507f1f77bcf86cd799439033";

const health = (overrides = {}) => ({
  queue: "policy-compliance-retry-queue",
  redisConfigured: true,
  queueActive: true,
  workerRunning: true,
  shuttingDown: false,
  degraded: false,
  reason: null,
  message: "Policy compliance re-evaluation is available.",
  checkedAt: "2026-12-15T10:00:00.000Z",
  ...overrides,
});

const degradedHealth = health({
  workerRunning: false,
  degraded: true,
  reason: "worker-not-started",
  message:
    "Policy compliance re-evaluation is temporarily unavailable: the background retry worker is not running.",
});

/** Minimal Express response double: records status and JSON body. */
const response = () => {
  const res = {};
  res.status = vi.fn(() => res);
  res.json = vi.fn(() => res);
  return res;
};

const request = (body = {}) => ({
  body,
  user: { organization: ORG_ID },
});

const retryableFlag = () => ({ _id: FLAG_ID, classification: "unclassified" });

const bodyOf = (res) => res.json.mock.calls[0][0];

describe("Policy compliance retry worker health (#2652)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getPolicyComplianceRetryHealth.mockReset();
    policyComplianceRetryQueue.add.mockReset();
    PolicyCompliance.findOne.mockReset();
  });

  it("exposes the worker probe so the admin UI can render live status", async () => {
    getPolicyComplianceRetryHealth.mockReturnValue(health());
    const res = response();

    await getRetryWorkerHealth(request(), res);

    expect(res.status).toHaveBeenCalledWith(200);
    expect(bodyOf(res)).toMatchObject({
      success: true,
      policyComplianceRetry: { workerRunning: true, degraded: false },
    });
  });

  it("still answers 200 when degraded, with the reason the UI should show", async () => {
    getPolicyComplianceRetryHealth.mockReturnValue(degradedHealth);
    const res = response();

    await getRetryWorkerHealth(request(), res);

    expect(res.status).toHaveBeenCalledWith(200);
    expect(bodyOf(res).policyComplianceRetry).toMatchObject({
      degraded: true,
      workerRunning: false,
      reason: "worker-not-started",
      message: degradedHealth.message,
    });
  });

  it("refuses to queue a retry while the worker is not running", async () => {
    PolicyCompliance.findOne.mockResolvedValue(retryableFlag());
    getPolicyComplianceRetryHealth.mockReturnValue(degradedHealth);

    const res = response();
    await reEvaluateCompliance(request({ flagId: FLAG_ID }), res);

    expect(res.status).toHaveBeenCalledWith(503);
    expect(bodyOf(res)).toMatchObject({
      success: false,
      code: "RETRY_WORKER_UNAVAILABLE",
      degraded: true,
      reason: "worker-not-started",
      workerRunning: false,
      queue: "policy-compliance-retry-queue",
      message: degradedHealth.message,
    });
    expect(policyComplianceRetryQueue.add).not.toHaveBeenCalled();
  });

  it("queues the retry when the worker is healthy", async () => {
    PolicyCompliance.findOne.mockResolvedValue(retryableFlag());
    getPolicyComplianceRetryHealth.mockReturnValue(health());
    policyComplianceRetryQueue.add.mockResolvedValue({ id: "job-42" });

    const res = response();
    await reEvaluateCompliance(request({ flagId: FLAG_ID }), res);

    expect(res.status).toHaveBeenCalledWith(200);
    expect(bodyOf(res)).toMatchObject({ queued: true, jobId: "job-42" });
    expect(policyComplianceRetryQueue.add).toHaveBeenCalledWith("re-evaluate", {
      recordId: FLAG_ID,
      organizationId: ORG_ID,
    });
  });

  it("reports degraded when the queue disappears between the check and the enqueue", async () => {
    PolicyCompliance.findOne.mockResolvedValue(retryableFlag());
    getPolicyComplianceRetryHealth
      .mockReturnValueOnce(health())
      .mockReturnValueOnce(degradedHealth);
    policyComplianceRetryQueue.add.mockResolvedValue(null);

    const res = response();
    await reEvaluateCompliance(request({ flagId: FLAG_ID }), res);

    expect(res.status).toHaveBeenCalledWith(503);
    expect(bodyOf(res)).toMatchObject({
      success: false,
      code: "RETRY_WORKER_UNAVAILABLE",
      degraded: true,
    });
  });

  it("keeps validation errors distinct from an infrastructure outage", async () => {
    PolicyCompliance.findOne.mockResolvedValue({
      _id: FLAG_ID,
      classification: "aligned",
    });
    getPolicyComplianceRetryHealth.mockReturnValue(degradedHealth);

    const res = response();
    await reEvaluateCompliance(request({ flagId: FLAG_ID }), res);

    expect(res.status).toHaveBeenCalledWith(409);
    expect(bodyOf(res)).toMatchObject({
      success: false,
      message: "Compliance record is not awaiting retry",
    });
  });
});
