import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import crypto from "crypto";

vi.mock("../models/actionItemModel.js", () => ({
  default: { findOne: vi.fn() },
}));

vi.mock("../models/issueTrackerIntegrationModel.js", () => ({
  default: { findOne: vi.fn() },
}));

vi.mock("../models/issueTrackerWebhookDeliveryModel.js", () => ({
  default: {
    create: vi.fn(),
    find: vi.fn(),
  },
}));

import ActionItem from "../models/actionItemModel.js";
import IssueTrackerIntegration from "../models/issueTrackerIntegrationModel.js";
import IssueTrackerWebhookDelivery from "../models/issueTrackerWebhookDeliveryModel.js";
import {
  handleJiraWebhook,
  handleLinearWebhook,
} from "../controllers/issueTrackerWebhookController.js";
import { getWebhookDeliveries } from "../controllers/issueTrackerController.js";

const oldEnv = process.env;

const createRes = () => ({
  status: vi.fn().mockReturnThis(),
  json: vi.fn().mockReturnThis(),
  send: vi.fn().mockReturnThis(),
});

const signLinear = (payload, secret) =>
  crypto
    .createHmac("sha256", secret)
    .update(JSON.stringify(payload))
    .digest("hex");

describe("Issue tracker webhook delivery persistence (#2660)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env = {
      ...oldEnv,
      JIRA_WEBHOOK_SECRET: "jira-secret",
      LINEAR_WEBHOOK_SECRET: "linear-secret",
    };
    IssueTrackerWebhookDelivery.create.mockResolvedValue({});
    ActionItem.findOne.mockResolvedValue(null);
    IssueTrackerIntegration.findOne.mockResolvedValue(null);
  });

  afterEach(() => {
    process.env = oldEnv;
  });

  it("persists failed Jira signature verification as an error delivery", async () => {
    const res = createRes();
    await handleJiraWebhook(
      {
        headers: {},
        body: { webhookEvent: "jira:issue_updated", issue: { key: "PROJ-1" } },
      },
      res,
    );

    expect(res.status).toHaveBeenCalledWith(401);
    expect(IssueTrackerWebhookDelivery.create).toHaveBeenCalledWith(
      expect.objectContaining({
        provider: "jira",
        type: "jira:issue_updated",
        status: "error",
        error: expect.stringContaining("Missing Jira authorization"),
      }),
    );
  });

  it("persists unmatched Jira deliveries as ignored with an error reason", async () => {
    const res = createRes();
    await handleJiraWebhook(
      {
        headers: { authorization: "Bearer jira-secret" },
        body: {
          webhookEvent: "jira:issue_updated",
          issue: { key: "PROJ-404", fields: {} },
        },
      },
      res,
    );

    expect(res.status).toHaveBeenCalledWith(200);
    expect(IssueTrackerWebhookDelivery.create).toHaveBeenCalledWith(
      expect.objectContaining({
        provider: "jira",
        type: "jira:issue_updated",
        status: "ignored",
        error: "No matching action item found",
        organization: null,
      }),
    );
  });

  it("persists successful Jira deliveries with the matched organization", async () => {
    const actionItem = {
      organization: "org-1",
      status: "open",
      text: "Old title",
      save: vi.fn().mockResolvedValue(true),
    };
    ActionItem.findOne.mockResolvedValue(actionItem);
    const res = createRes();

    await handleJiraWebhook(
      {
        headers: { authorization: "Bearer jira-secret" },
        body: {
          webhookEvent: "jira:issue_updated",
          issue: {
            key: "PROJ-1",
            fields: { summary: "New title", status: { name: "Done" } },
          },
        },
      },
      res,
    );

    expect(actionItem.save).toHaveBeenCalled();
    expect(IssueTrackerWebhookDelivery.create).toHaveBeenCalledWith(
      expect.objectContaining({
        provider: "jira",
        type: "jira:issue_updated",
        status: "success",
        organization: "org-1",
        error: null,
      }),
    );
  });

  it("persists unexpected Jira processing failures and still returns 500", async () => {
    const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    ActionItem.findOne.mockRejectedValue(new Error("database unavailable"));
    const res = createRes();

    await handleJiraWebhook(
      {
        headers: { authorization: "Bearer jira-secret" },
        body: { issue: { key: "PROJ-2", fields: {} } },
      },
      res,
    );

    expect(res.status).toHaveBeenCalledWith(500);
    expect(IssueTrackerWebhookDelivery.create).toHaveBeenCalledWith(
      expect.objectContaining({
        provider: "jira",
        type: "jira:webhook",
        status: "error",
        error: "database unavailable",
      }),
    );
    consoleSpy.mockRestore();
  });

  it("persists failed Linear signature verification as an error delivery", async () => {
    const res = createRes();
    await handleLinearWebhook(
      {
        headers: { "linear-signature": "bad-signature" },
        body: { action: "update", type: "Issue", data: { id: "lin-1" } },
      },
      res,
    );

    expect(res.status).toHaveBeenCalledWith(401);
    expect(IssueTrackerWebhookDelivery.create).toHaveBeenCalledWith(
      expect.objectContaining({
        provider: "linear",
        type: "linear:Issue.update",
        status: "error",
        error: "Invalid Linear signature",
      }),
    );
  });

  it("persists unmatched Linear deliveries as ignored", async () => {
    const payload = {
      action: "update",
      type: "Issue",
      data: { id: "lin-404", state: { name: "Done" } },
    };
    const res = createRes();
    await handleLinearWebhook(
      {
        headers: { "linear-signature": signLinear(payload, "linear-secret") },
        body: payload,
      },
      res,
    );

    expect(res.status).toHaveBeenCalledWith(200);
    expect(IssueTrackerWebhookDelivery.create).toHaveBeenCalledWith(
      expect.objectContaining({
        provider: "linear",
        type: "linear:Issue.update",
        status: "ignored",
        error: "No matching action item found",
      }),
    );
  });

  it("persists successful Linear deliveries with the matched organization", async () => {
    const payload = {
      action: "update",
      type: "Issue",
      data: {
        id: "lin-1",
        title: "Updated title",
        state: { name: "In Progress" },
      },
    };
    const actionItem = {
      organization: "org-2",
      status: "open",
      text: "Old",
      save: vi.fn().mockResolvedValue(true),
    };
    ActionItem.findOne.mockResolvedValue(actionItem);
    const res = createRes();

    await handleLinearWebhook(
      {
        headers: { "linear-signature": signLinear(payload, "linear-secret") },
        body: payload,
      },
      res,
    );

    expect(actionItem.save).toHaveBeenCalled();
    expect(IssueTrackerWebhookDelivery.create).toHaveBeenCalledWith(
      expect.objectContaining({
        provider: "linear",
        type: "linear:Issue.update",
        status: "success",
        organization: "org-2",
        error: null,
      }),
    );
  });

  it("persists unsupported but valid Linear events as ignored", async () => {
    const payload = { action: "remove", type: "Comment", data: {} };
    const res = createRes();

    await handleLinearWebhook(
      {
        headers: { "linear-signature": signLinear(payload, "linear-secret") },
        body: payload,
      },
      res,
    );

    expect(res.status).toHaveBeenCalledWith(200);
    expect(IssueTrackerWebhookDelivery.create).toHaveBeenCalledWith(
      expect.objectContaining({
        provider: "linear",
        type: "linear:Comment.remove",
        status: "ignored",
        error: "Unsupported Linear webhook event",
      }),
    );
  });
});

describe("GET webhook deliveries controller (#2660)", () => {
  let res;

  const mockFindChain = (result = []) => {
    const lean = vi.fn().mockResolvedValue(result);
    const limit = vi.fn().mockReturnValue({ lean });
    const sort = vi.fn().mockReturnValue({ limit });
    IssueTrackerWebhookDelivery.find.mockReturnValue({ sort });
    return { sort, limit, lean };
  };

  beforeEach(() => {
    vi.clearAllMocks();
    res = createRes();
  });

  it("rejects invalid providers and missing organization context", async () => {
    await getWebhookDeliveries(
      { params: { provider: "github" }, user: { organization: "org-1" } },
      res,
    );
    expect(res.status).toHaveBeenCalledWith(400);

    await getWebhookDeliveries({ params: { provider: "jira" }, user: {} }, res);
    expect(res.status).toHaveBeenCalledWith(400);
    expect(IssueTrackerWebhookDelivery.find).not.toHaveBeenCalled();
  });

  it("returns recent deliveries scoped to the organization plus provider diagnostics", async () => {
    const deliveries = [
      {
        _id: "d1",
        provider: "jira",
        type: "jira:issue_updated",
        status: "success",
        error: null,
        createdAt: "2026-12-17T10:00:00.000Z",
      },
    ];
    const chain = mockFindChain(deliveries);

    await getWebhookDeliveries(
      { params: { provider: "jira" }, user: { organization: "org-1" } },
      res,
    );

    expect(IssueTrackerWebhookDelivery.find).toHaveBeenCalledWith({
      provider: "jira",
      $or: [{ organization: "org-1" }, { organization: null }],
    });
    expect(chain.sort).toHaveBeenCalledWith({ createdAt: -1 });
    expect(chain.limit).toHaveBeenCalledWith(25);
    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.json).toHaveBeenCalledWith({ success: true, data: deliveries });
  });

  it("clamps the requested limit to a safe range", async () => {
    const chain = mockFindChain([]);

    await getWebhookDeliveries(
      {
        params: { provider: "linear" },
        user: { organization: "org-1" },
        query: { limit: "500" },
      },
      res,
    );
    expect(chain.limit).toHaveBeenCalledWith(100);

    await getWebhookDeliveries(
      {
        params: { provider: "linear" },
        user: { organization: "org-1" },
        query: { limit: "0" },
      },
      res,
    );
    expect(chain.limit).toHaveBeenCalledWith(1);
  });

  it("returns 500 when querying deliveries fails", async () => {
    const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    IssueTrackerWebhookDelivery.find.mockImplementation(() => {
      throw new Error("db error");
    });

    await getWebhookDeliveries(
      { params: { provider: "jira" }, user: { organization: "org-1" } },
      res,
    );

    expect(res.status).toHaveBeenCalledWith(500);
    expect(res.json).toHaveBeenCalledWith({
      success: false,
      error: "Server error",
    });
    consoleSpy.mockRestore();
  });
});
