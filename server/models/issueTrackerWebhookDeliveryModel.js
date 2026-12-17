import mongoose from "mongoose";

const issueTrackerWebhookDeliverySchema = new mongoose.Schema(
  {
    organization: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Organization",
      default: null,
    },
    provider: {
      type: String,
      enum: ["jira", "linear"],
      required: true,
    },
    type: {
      type: String,
      required: true,
      trim: true,
    },
    status: {
      type: String,
      enum: ["success", "ignored", "error"],
      required: true,
    },
    error: {
      type: String,
      default: null,
    },
  },
  {
    timestamps: true,
    // Webhook delivery diagnostics should never block a request waiting for a
    // database connection; fail fast and let the controller log the failure.
    bufferCommands: false,
  },
);

issueTrackerWebhookDeliverySchema.index({
  organization: 1,
  provider: 1,
  createdAt: -1,
});
issueTrackerWebhookDeliverySchema.index({ provider: 1, createdAt: -1 });
issueTrackerWebhookDeliverySchema.index(
  { createdAt: 1 },
  { expireAfterSeconds: 2592000 },
);

const IssueTrackerWebhookDelivery =
  mongoose.models.IssueTrackerWebhookDelivery ||
  mongoose.model(
    "IssueTrackerWebhookDelivery",
    issueTrackerWebhookDeliverySchema,
  );

export default IssueTrackerWebhookDelivery;
