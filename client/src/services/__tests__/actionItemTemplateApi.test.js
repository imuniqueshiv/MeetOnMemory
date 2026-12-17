import { describe, it, expect, vi, beforeEach } from "vitest";
import apiClient from "../apiClient";
import {
  getTemplates,
  getTemplateById,
  createTemplate,
  updateTemplate,
  deleteTemplate,
  applyTemplateToMeeting,
} from "../actionItemTemplateApi";

vi.mock("../apiClient", () => ({
  default: {
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn(),
    delete: vi.fn(),
  },
}));

describe("actionItemTemplateApi Service (#2655)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("uses apiClient for getTemplates", async () => {
    const templates = [{ _id: "tpl-1", name: "Standard" }];
    apiClient.get.mockResolvedValue({ data: templates });

    const result = await getTemplates();

    expect(apiClient.get).toHaveBeenCalledWith("/api/action-item-templates");
    expect(result).toEqual(templates);
  });

  it("uses apiClient for getTemplateById", async () => {
    const template = { _id: "tpl-1", name: "Standard" };
    apiClient.get.mockResolvedValue({ data: template });

    const result = await getTemplateById("tpl-1");

    expect(apiClient.get).toHaveBeenCalledWith(
      "/api/action-item-templates/tpl-1",
    );
    expect(result).toEqual(template);
  });

  it("uses apiClient for createTemplate", async () => {
    const payload = { name: "New Template", items: [] };
    const created = { _id: "tpl-2", ...payload };
    apiClient.post.mockResolvedValue({ data: created });

    const result = await createTemplate(payload);

    expect(apiClient.post).toHaveBeenCalledWith(
      "/api/action-item-templates",
      payload,
    );
    expect(result).toEqual(created);
  });

  it("uses apiClient for updateTemplate", async () => {
    const payload = { name: "Renamed" };
    apiClient.put.mockResolvedValue({ data: payload });

    const result = await updateTemplate("tpl-1", payload);

    expect(apiClient.put).toHaveBeenCalledWith(
      "/api/action-item-templates/tpl-1",
      payload,
    );
    expect(result).toEqual(payload);
  });

  it("uses apiClient for deleteTemplate", async () => {
    apiClient.delete.mockResolvedValue({ data: { success: true } });

    const result = await deleteTemplate("tpl-1");

    expect(apiClient.delete).toHaveBeenCalledWith(
      "/api/action-item-templates/tpl-1",
    );
    expect(result).toEqual({ success: true });
  });

  it("uses apiClient for applyTemplateToMeeting", async () => {
    apiClient.post.mockResolvedValue({ data: { applied: true } });

    const result = await applyTemplateToMeeting("tpl-1", "meet-1");

    expect(apiClient.post).toHaveBeenCalledWith(
      "/api/action-item-templates/apply",
      { templateId: "tpl-1", meetingId: "meet-1" },
    );
    expect(result).toEqual({ applied: true });
  });
});
