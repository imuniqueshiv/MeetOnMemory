import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi, beforeEach } from "vitest";
import { MemoryRouter } from "react-router-dom";
import { toast } from "react-toastify";
import PolicyCompliance from "../PolicyCompliance.jsx";
import { policyComplianceApi } from "../../services";

vi.mock("../../services", () => ({
  policyComplianceApi: {
    getFlags: vi.fn(),
    getRetryWorkerHealth: vi.fn(),
    updateFlagStatus: vi.fn(),
    getDecisionCompliance: vi.fn(),
    getPolicyRelatedDecisions: vi.fn(),
    getPolicyVersion: vi.fn(),
    exportEvidence: vi.fn(),
    reEvaluate: vi.fn(),
  },
}));

vi.mock("../../components/Navbar.jsx", () => ({
  default: () => <div>Navbar</div>,
}));
vi.mock("react-toastify", () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));

describe("PolicyCompliance evidence and durable links", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    policyComplianceApi.getRetryWorkerHealth.mockResolvedValue({
      data: {
        success: true,
        policyComplianceRetry: {
          queue: "policy-compliance-retry-queue",
          degraded: false,
          workerRunning: true,
          reason: null,
          message: "Policy compliance re-evaluation is available.",
        },
      },
    });
  });

  const flag = {
    _id: "flag-1",
    classification: "potential_conflict",
    status: "unresolved",
    similarityScore: 0.9,
    policyVersion: "2.1",
    decisionId: { _id: "decision-1", text: "Approve vendor" },
    policyId: { _id: "policy-1", name: "Procurement Policy", version: "2.1" },
    reasoning: "Vendor approval requires procurement review.",
  };

  const unclassifiedFlag = {
    _id: "flag-unclassified",
    classification: "unclassified",
    status: "unresolved",
    similarityScore: null,
    policyVersion: "2.1",
    decisionId: { _id: "decision-2", text: "Vendor contract renewal" },
    policyId: { _id: "policy-1", name: "Procurement Policy", version: "2.1" },
    reasoning: "Classification failed; waiting for a background retry.",
  };

  const degradedMessage =
    "Policy compliance re-evaluation is temporarily unavailable: the background retry worker is not running.";

  it("exports a compliance item and exposes a durable version URL", async () => {
    policyComplianceApi.getFlags.mockResolvedValue({
      data: { success: true, flags: [flag] },
    });
    policyComplianceApi.exportEvidence.mockResolvedValue({
      data: new Blob(["zip"]),
      headers: { "content-disposition": 'attachment; filename="evidence.zip"' },
    });

    render(
      <MemoryRouter>
        <PolicyCompliance />
      </MemoryRouter>,
    );

    expect(await screen.findByText("Approve vendor")).toBeInTheDocument();
    expect(screen.getByText(/Durable link:/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Export ZIP/i }));
    await waitFor(() =>
      expect(policyComplianceApi.exportEvidence).toHaveBeenCalledWith(
        "flag-1",
        "zip",
      ),
    );
  });

  it("loads a policy version from a durable query-string link", async () => {
    policyComplianceApi.getFlags.mockResolvedValue({
      data: { success: true, flags: [] },
    });
    policyComplianceApi.getPolicyVersion.mockResolvedValue({
      data: {
        success: true,
        data: {
          policyId: "policy-1",
          version: {
            name: "Procurement Policy",
            version: "2.1",
            summary: "Approval rules",
          },
        },
      },
    });

    render(
      <MemoryRouter
        initialEntries={[
          "/policy-compliance?policyId=policy-1&version=2.1&classification=potential_conflict",
        ]}
      >
        <PolicyCompliance />
      </MemoryRouter>,
    );

    await waitFor(() =>
      expect(policyComplianceApi.getPolicyVersion).toHaveBeenCalledWith(
        "policy-1",
        "2.1",
      ),
    );
    expect(
      await screen.findByText(/Procurement Policy · v2.1/),
    ).toBeInTheDocument();
  });

  it("shows a degraded banner and disables retry when the worker is offline", async () => {
    policyComplianceApi.getFlags.mockResolvedValue({
      data: { success: true, flags: [unclassifiedFlag] },
    });
    policyComplianceApi.getRetryWorkerHealth.mockResolvedValue({
      data: {
        success: true,
        policyComplianceRetry: {
          queue: "policy-compliance-retry-queue",
          degraded: true,
          workerRunning: false,
          reason: "worker-not-started",
          message: degradedMessage,
        },
      },
    });

    render(
      <MemoryRouter>
        <PolicyCompliance />
      </MemoryRouter>,
    );

    expect(
      await screen.findByText(
        /Compliance re-evaluation is temporarily unavailable/,
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent(degradedMessage);
    expect(
      await screen.findByRole("button", { name: /Unavailable/i }),
    ).toBeDisabled();
  });

  it("surfaces the server explanation when a retry is refused with 503", async () => {
    policyComplianceApi.getFlags.mockResolvedValue({
      data: { success: true, flags: [unclassifiedFlag] },
    });
    policyComplianceApi.reEvaluate.mockRejectedValue({
      response: {
        status: 503,
        data: { code: "RETRY_WORKER_UNAVAILABLE", message: degradedMessage },
      },
    });

    render(
      <MemoryRouter>
        <PolicyCompliance />
      </MemoryRouter>,
    );

    // `name: "Retry"` (not a regex) — the "Needs Retry" status tab is a button
    // whose accessible name also contains the word.
    fireEvent.click(await screen.findByRole("button", { name: "Retry" }));

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(degradedMessage),
    );
    // The failure flips the page into the degraded state, so the banner and the
    // disabled action stay consistent with what the server just reported.
    expect(
      await screen.findByText(
        /Compliance re-evaluation is temporarily unavailable/,
      ),
    ).toBeInTheDocument();
  });
});
