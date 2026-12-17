import apiClient from "./apiClient";

// The tag endpoints return some payloads spread at the top level rather than
// under a `data` key. Normalize those shapes here so every consumer can rely
// on `response.data.data` being the requested list/object.
const normalizeListResponse = (response) => {
  const body = response?.data;
  if (!body || typeof body !== "object" || Array.isArray(body.data)) {
    return response;
  }

  let list = [];
  if (Array.isArray(body)) {
    list = body;
  } else {
    const numericEntries = Object.entries(body)
      .filter(([key]) => /^\d+$/.test(key))
      .sort(([a], [b]) => Number(a) - Number(b));
    if (numericEntries.length > 0) {
      list = numericEntries.map(([, value]) => value);
    }
  }

  return { ...response, data: { ...body, data: list } };
};

const normalizeNestedResponse = (response) => {
  const body = response?.data;
  if (!body || typeof body !== "object" || body.data !== undefined) {
    return response;
  }
  return { ...response, data: { ...body, data: body } };
};

export const tagApi = {
  // Create a new tag (admin only)
  createTag: async (tagData) => {
    return await apiClient.post("/api/tags", tagData);
  },

  // Get all tags for the organization
  getOrgTags: async () => {
    return normalizeListResponse(await apiClient.get("/api/tags"));
  },

  // Update a tag (admin only)
  updateTag: async (id, tagData) => {
    return await apiClient.put(`/api/tags/${id}`, tagData);
  },

  // Delete a tag (admin only)
  deleteTag: async (id) => {
    return await apiClient.delete(`/api/tags/${id}`);
  },

  // Merge tags (admin only)
  mergeTags: async (mergeData) => {
    return await apiClient.post("/api/tags/merge", mergeData);
  },

  // Bulk retag meetings (admin only)
  bulkRetag: async (retagData) => {
    return await apiClient.post("/api/tags/bulk-retag", retagData);
  },

  // Export tags taxonomy CSV
  exportTags: async () => {
    return await apiClient.get("/api/tags/export", {
      responseType: "blob",
    });
  },

  // Autocomplete tags based on query prefix
  autocomplete: async (query) => {
    return normalizeListResponse(
      await apiClient.get(
        `/api/tags/autocomplete?q=${encodeURIComponent(query)}`,
      ),
    );
  },

  // Get tag statistics (top tags)
  getTagStats: async () => {
    return await apiClient.get("/api/tags/stats");
  },

  // Get meetings for a specific tag with pagination
  getMeetingsByTag: async (name, page = 1, limit = 10) => {
    return normalizeNestedResponse(
      await apiClient.get(
        `/api/tags/${encodeURIComponent(name)}/meetings?page=${page}&limit=${limit}`,
      ),
    );
  },
};
