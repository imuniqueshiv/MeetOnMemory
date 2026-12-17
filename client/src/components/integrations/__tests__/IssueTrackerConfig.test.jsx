import React from "react";
import {
  render,
  screen,
  fireEvent,
  waitFor,
  within,
} from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { toast } from "react-toastify";
import IssueTrackerConfig from "../IssueTrackerConfig";
import apiClient from "../../../services/apiClient";

vi.mock("../../../services/apiClient", () => ({
  default: {
    get: vi.fn(),
    post: vi.fn(),
    delete: vi.fn(),
  },
}));

vi.mock("react-toastify", () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

describe("IssueTrackerConfig Component (#2238, #2648)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders disconnected form initially when config is empty", async () => {
    apiClient.get.mockImplementation((url) => {
      if (url.includes("/config")) {
        return Promise.resolve({ data: { data: null } });
      }
      if (url.includes("/sync-status")) {
        return Promise.resolve({
          data: {
            data: {
              connected: false,
              lastSyncAt: null,
              lastSyncStatus: "idle",
              syncCount: 0,
              syncLogs: [],
            },
          },
        });
      }
      return Promise.resolve({ data: {} });
    });

    render(
      <IssueTrackerConfig
        provider="jira"
        title="Jira Integration"
        description="Sync action items to Jira"
        icon={<span>JiraIcon</span>}
      />,
    );

    await waitFor(() => {
      expect(
        screen.getByPlaceholderText(
          /Enter your Jira Integration access token/i,
        ),
      ).toBeInTheDocument();
    });

    expect(
      screen.getByPlaceholderText(/https:\/\/your-domain.atlassian.net/i),
    ).toBeInTheDocument();
    expect(screen.getByPlaceholderText(/e.g. PROJ/i)).toBeInTheDocument();
  });

  it("renders connected status and sync history when integration exists", async () => {
    apiClient.get.mockImplementation((url) => {
      if (url.includes("/config")) {
        return Promise.resolve({
          data: {
            data: {
              provider: "jira",
              config: {
                siteUrl: "https://myorg.atlassian.net",
                projectKey: "PROJ",
              },
            },
          },
        });
      }
      if (url.includes("/sync-status")) {
        return Promise.resolve({
          data: {
            data: {
              connected: true,
              lastSyncAt: "2026-08-25T12:00:00Z",
              lastSyncStatus: "success",
              syncCount: 12,
              syncLogs: [
                {
                  timestamp: "2026-08-25T12:00:00Z",
                  action: "outbound_push",
                  status: "success",
                  details: "Created Jira issue PROJ-101",
                },
              ],
            },
          },
        });
      }
      return Promise.resolve({ data: {} });
    });

    render(
      <IssueTrackerConfig
        provider="jira"
        title="Jira Integration"
        description="Sync action items to Jira"
        icon={<span>JiraIcon</span>}
      />,
    );

    await waitFor(() => {
      expect(screen.getByText("Connected")).toBeInTheDocument();
    });

    expect(screen.getByText("PROJ")).toBeInTheDocument();
    expect(screen.getByText("12 tasks")).toBeInTheDocument();
  });

  it("triggers manual sync when Sync Now is clicked (#2648)", async () => {
    apiClient.get.mockImplementation((url) => {
      if (url.includes("/config")) {
        return Promise.resolve({
          data: {
            data: {
              provider: "jira",
              config: { projectKey: "PROJ" },
            },
          },
        });
      }
      if (url.includes("/sync-status")) {
        return Promise.resolve({
          data: {
            data: {
              connected: true,
              lastSyncStatus: "idle",
              syncCount: 5,
              syncLogs: [],
            },
          },
        });
      }
      return Promise.resolve({ data: {} });
    });

    apiClient.post.mockResolvedValue({
      data: {
        success: true,
        message: "Sync completed successfully",
        data: {
          lastSyncAt: "2026-08-29T12:00:00Z",
          lastSyncStatus: "success",
          syncCount: 6,
          syncLogs: [],
        },
      },
    });

    render(
      <IssueTrackerConfig
        provider="jira"
        title="Jira Integration"
        description="Sync action items to Jira"
        icon={<span>JiraIcon</span>}
      />,
    );

    await waitFor(() => {
      expect(screen.getByTestId("sync-now-button")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByTestId("sync-now-button"));

    await waitFor(() => {
      expect(apiClient.post).toHaveBeenCalledWith(
        "/api/issue-tracker/jira/sync",
      );
    });
  });

  it("renders lastSyncError banner when sync error is present (#2648)", async () => {
    apiClient.get.mockImplementation((url) => {
      if (url.includes("/config")) {
        return Promise.resolve({
          data: {
            data: { provider: "linear", config: { teamId: "ENG" } },
          },
        });
      }
      if (url.includes("/sync-status")) {
        return Promise.resolve({
          data: {
            data: {
              connected: true,
              lastSyncStatus: "error",
              lastSyncError: "Webhook timeout while reconciling issues",
              syncCount: 2,
              syncLogs: [],
            },
          },
        });
      }
      return Promise.resolve({ data: {} });
    });

    render(
      <IssueTrackerConfig
        provider="linear"
        title="Linear Integration"
        description="Sync action items to Linear"
        icon={<span>LinearIcon</span>}
      />,
    );

    await waitFor(() => {
      expect(screen.getByTestId("sync-error-banner")).toBeInTheDocument();
    });

    expect(
      screen.getByText("Webhook timeout while reconciling issues"),
    ).toBeInTheDocument();
  });

  it("renders incoming webhook delivery log with type, status, error, and timestamp (#2660)", async () => {
    apiClient.get.mockImplementation((url) => {
      if (url.includes("/config")) {
        return Promise.resolve({
          data: {
            data: { provider: "jira", config: { projectKey: "PROJ" } },
          },
        });
      }
      if (url.includes("/sync-status")) {
        return Promise.resolve({
          data: {
            data: {
              connected: true,
              lastSyncStatus: "success",
              syncCount: 3,
              syncLogs: [],
            },
          },
        });
      }
      if (url.endsWith("/webhook-deliveries")) {
        return Promise.resolve({
          data: {
            data: [
              {
                _id: "delivery-1",
                type: "jira:issue_updated",
                status: "success",
                error: null,
                createdAt: "2026-12-17T10:00:00.000Z",
              },
              {
                _id: "delivery-2",
                type: "jira:issue_updated",
                status: "error",
                error: "No matching action item found",
                createdAt: "2026-12-17T09:55:00.000Z",
              },
            ],
          },
        });
      }
      return Promise.resolve({ data: {} });
    });

    render(
      <IssueTrackerConfig
        provider="jira"
        title="Jira Integration"
        description="Sync action items to Jira"
        icon={<span>JiraIcon</span>}
      />,
    );

    const logPanel = await screen.findByTestId("webhook-delivery-log");
    await waitFor(() => {
      expect(within(logPanel).getAllByText("jira:issue_updated")).toHaveLength(
        2,
      );
    });

    expect(within(logPanel).getByText("success")).toBeInTheDocument();
    expect(within(logPanel).getByText("error")).toBeInTheDocument();
    expect(
      within(logPanel).getByText("No matching action item found"),
    ).toBeInTheDocument();
    expect(
      within(logPanel).getByText(
        new Date("2026-12-17T10:00:00.000Z").toLocaleString(),
      ),
    ).toBeInTheDocument();
  });

  it("refreshes the webhook delivery log when Refresh Events is clicked (#2660)", async () => {
    let deliveryCalls = 0;
    apiClient.get.mockImplementation((url) => {
      if (url.includes("/config")) {
        return Promise.resolve({
          data: {
            data: { provider: "linear", config: { teamId: "ENG" } },
          },
        });
      }
      if (url.includes("/sync-status")) {
        return Promise.resolve({
          data: {
            data: {
              connected: true,
              lastSyncStatus: "success",
              syncCount: 1,
              syncLogs: [],
            },
          },
        });
      }
      if (url.endsWith("/webhook-deliveries")) {
        deliveryCalls += 1;
        return Promise.resolve({
          data: {
            data:
              deliveryCalls === 1
                ? []
                : [
                    {
                      _id: "delivery-3",
                      type: "linear:Issue.update",
                      status: "ignored",
                      error: "No matching action item found",
                      createdAt: "2026-12-17T11:00:00.000Z",
                    },
                  ],
          },
        });
      }
      return Promise.resolve({ data: {} });
    });

    render(
      <IssueTrackerConfig
        provider="linear"
        title="Linear Integration"
        description="Sync action items to Linear"
        icon={<span>LinearIcon</span>}
      />,
    );

    await waitFor(() => {
      expect(
        screen.getByText("No webhook delivery events recorded yet."),
      ).toBeInTheDocument();
    });

    fireEvent.click(screen.getByTestId("refresh-webhook-deliveries-button"));

    await waitFor(() => {
      expect(screen.getByText("linear:Issue.update")).toBeInTheDocument();
    });
    expect(
      screen.getByText("No matching action item found"),
    ).toBeInTheDocument();
    expect(apiClient.get).toHaveBeenCalledWith(
      "/api/issue-tracker/linear/webhook-deliveries",
    );
    expect(deliveryCalls).toBeGreaterThanOrEqual(2);
  });

  it("shows an actionable error when webhook deliveries cannot be loaded (#2660)", async () => {
    const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    apiClient.get.mockImplementation((url) => {
      if (url.includes("/config")) {
        return Promise.resolve({
          data: {
            data: { provider: "jira", config: { projectKey: "PROJ" } },
          },
        });
      }
      if (url.includes("/sync-status")) {
        return Promise.resolve({
          data: {
            data: {
              connected: true,
              lastSyncStatus: "success",
              syncCount: 1,
              syncLogs: [],
            },
          },
        });
      }
      if (url.endsWith("/webhook-deliveries")) {
        return Promise.reject(new Error("network down"));
      }
      return Promise.resolve({ data: {} });
    });

    render(
      <IssueTrackerConfig
        provider="jira"
        title="Jira Integration"
        description="Sync action items to Jira"
        icon={<span>JiraIcon</span>}
      />,
    );

    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith(
        "Failed to load Jira Integration webhook deliveries",
      );
    });
    consoleSpy.mockRestore();
  });
});
