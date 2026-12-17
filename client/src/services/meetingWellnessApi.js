import apiClient from "./apiClient.js";

const getReport = async ({ startDate, endDate, scope } = {}) => {
  const params = {};
  if (startDate) params.startDate = startDate;
  if (endDate) params.endDate = endDate;
  if (scope) params.scope = scope;

  const response = await apiClient.get("/api/meeting-wellness", { params });
  return response.data;
};

export const meetingWellnessApi = {
  getReport,
};
