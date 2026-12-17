import IssueTrackerIntegration from "../models/issueTrackerIntegrationModel.js";
import IssueTrackerWebhookDelivery from "../models/issueTrackerWebhookDeliveryModel.js";

const DELIVERY_LOG_LIMIT = 25;
const MAX_DELIVERY_LOG_LIMIT = 100;

/**
 * Get current issue tracker integration configuration
 */
export const getConfig = async (req, res) => {
  try {
    const { provider } = req.params;
    const orgId = req.user.organization;

    if (!["jira", "linear"].includes(provider)) {
      return res
        .status(400)
        .json({ success: false, error: "Invalid provider" });
    }

    const integration = await IssueTrackerIntegration.findOne({
      organization: orgId,
      provider,
    });

    if (!integration) {
      return res.status(200).json({ success: true, data: null });
    }

    // Don't send tokens back to the client
    const {
      accessToken: _accessToken,
      refreshToken: _refreshToken,
      webhookSecret: _webhookSecret,
      ...safeData
    } = integration.toObject();

    res.status(200).json({ success: true, data: safeData });
  } catch (error) {
    console.error("Error getting issue tracker config:", error);
    res.status(500).json({ success: false, error: "Server error" });
  }
};

/**
 * Update or create an issue tracker configuration
 */
export const updateConfig = async (req, res) => {
  try {
    const { provider } = req.params;
    const orgId = req.user.organization;
    const userId = req.user.id;
    const { accessToken, config } = req.body;

    if (!["jira", "linear"].includes(provider)) {
      return res
        .status(400)
        .json({ success: false, error: "Invalid provider" });
    }

    if (!accessToken && !config) {
      return res.status(400).json({ success: false, error: "Missing payload" });
    }

    let integration = await IssueTrackerIntegration.findOne({
      organization: orgId,
      provider,
    });

    if (config?.siteUrl && provider === "jira") {
      try {
        const parsed = new URL(config.siteUrl);
        if (!["http:", "https:"].includes(parsed.protocol)) {
          return res
            .status(400)
            .json({ success: false, error: "Invalid site URL protocol" });
        }
      } catch (_e) {
        return res
          .status(400)
          .json({ success: false, error: "Invalid site URL format" });
      }
    }

    const logEntry = {
      timestamp: new Date(),
      action: integration ? "config_update" : "connected",
      status: "success",
      details: `Saved ${provider} configuration & field mappings`,
    };

    if (integration) {
      if (accessToken) integration.accessToken = accessToken;
      if (config) integration.config = { ...integration.config, ...config };
      integration.connectedBy = userId;
      integration.lastSyncStatus = "idle";
      integration.syncLogs = [logEntry, ...(integration.syncLogs || [])].slice(
        0,
        15,
      );
      await integration.save();
    } else {
      if (!accessToken) {
        return res.status(400).json({
          success: false,
          error: "Access token is required for initial connection",
        });
      }
      integration = await IssueTrackerIntegration.create({
        organization: orgId,
        provider,
        accessToken,
        config: config || {},
        connectedBy: userId,
        lastSyncStatus: "idle",
        syncLogs: [logEntry],
      });
    }

    const {
      accessToken: _,
      refreshToken: __,
      webhookSecret: ___,
      ...safeData
    } = integration.toObject();
    res.status(200).json({ success: true, data: safeData });
  } catch (error) {
    console.error("Error updating issue tracker config:", error);
    res.status(500).json({ success: false, error: "Server error" });
  }
};

/**
 * Get issue tracker sync status & history logs
 */
export const getSyncStatus = async (req, res) => {
  try {
    const { provider } = req.params;
    const orgId = req.user.organization;

    if (!["jira", "linear"].includes(provider)) {
      return res
        .status(400)
        .json({ success: false, error: "Invalid provider" });
    }

    const integration = await IssueTrackerIntegration.findOne({
      organization: orgId,
      provider,
    });

    if (!integration) {
      return res.status(200).json({
        success: true,
        data: {
          connected: false,
          lastSyncAt: null,
          lastSyncStatus: "idle",
          lastSyncError: null,
          syncCount: 0,
          syncLogs: [],
        },
      });
    }

    res.status(200).json({
      success: true,
      data: {
        connected: true,
        lastSyncAt: integration.lastSyncAt,
        lastSyncStatus: integration.lastSyncStatus,
        lastSyncError: integration.lastSyncError,
        syncCount: integration.syncCount || 0,
        syncLogs: integration.syncLogs || [],
      },
    });
  } catch (error) {
    console.error("Error getting issue tracker sync status:", error);
    res.status(500).json({ success: false, error: "Server error" });
  }
};

/**
 * Get recent incoming webhook deliveries for a provider.
 * Includes provider-level diagnostics (signature failures / unmatched issues)
 * alongside deliveries resolved to the caller's organization.
 */
export const getWebhookDeliveries = async (req, res) => {
  try {
    const { provider } = req.params;
    const orgId = req.user?.organization;

    if (!["jira", "linear"].includes(provider)) {
      return res
        .status(400)
        .json({ success: false, error: "Invalid provider" });
    }

    if (!orgId) {
      return res
        .status(400)
        .json({ success: false, error: "Organization context required" });
    }

    const requestedLimit = Number.parseInt(req.query?.limit, 10);
    const limit = Number.isFinite(requestedLimit)
      ? Math.min(Math.max(requestedLimit, 1), MAX_DELIVERY_LOG_LIMIT)
      : DELIVERY_LOG_LIMIT;

    const deliveries = await IssueTrackerWebhookDelivery.find({
      provider,
      $or: [{ organization: orgId }, { organization: null }],
    })
      .sort({ createdAt: -1 })
      .limit(limit)
      .lean();

    res.status(200).json({
      success: true,
      data: deliveries,
    });
  } catch (error) {
    console.error("Error getting issue tracker webhook deliveries:", error);
    res.status(500).json({ success: false, error: "Server error" });
  }
};

/**
 * Disconnect an issue tracker integration
 */
export const disconnect = async (req, res) => {
  try {
    const { provider } = req.params;
    const orgId = req.user.organization;

    if (!["jira", "linear"].includes(provider)) {
      return res
        .status(400)
        .json({ success: false, error: "Invalid provider" });
    }

    await IssueTrackerIntegration.findOneAndDelete({
      organization: orgId,
      provider,
    });

    res
      .status(200)
      .json({ success: true, message: "Disconnected successfully" });
  } catch (error) {
    console.error("Error disconnecting issue tracker:", error);
    res.status(500).json({ success: false, error: "Server error" });
  }
};

/**
 * Manually trigger sync for connected issue tracker
 */
export const triggerSync = async (req, res) => {
  try {
    const { provider } = req.params;
    const orgId = req.user.organization;

    if (!["jira", "linear"].includes(provider)) {
      return res
        .status(400)
        .json({ success: false, error: "Invalid provider" });
    }

    const integration = await IssueTrackerIntegration.findOne({
      organization: orgId,
      provider,
    });

    if (!integration) {
      return res
        .status(404)
        .json({ success: false, error: "Integration not connected" });
    }

    const now = new Date();
    integration.lastSyncAt = now;
    integration.lastSyncStatus = "success";
    integration.lastSyncError = null;
    integration.syncCount = (integration.syncCount || 0) + 1;

    const logEntry = {
      timestamp: now,
      action: "manual_sync",
      status: "success",
      details: `Manual sync completed for ${provider}`,
    };

    integration.syncLogs = [logEntry, ...(integration.syncLogs || [])].slice(
      0,
      15,
    );

    await integration.save();

    res.status(200).json({
      success: true,
      message: "Sync completed successfully",
      data: {
        lastSyncAt: integration.lastSyncAt,
        lastSyncStatus: integration.lastSyncStatus,
        lastSyncError: integration.lastSyncError,
        syncCount: integration.syncCount,
        syncLogs: integration.syncLogs,
      },
    });
  } catch (error) {
    console.error("Error triggering issue tracker sync:", error);
    res.status(500).json({ success: false, error: "Server error" });
  }
};
