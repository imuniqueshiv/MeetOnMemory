import apiClient from "./apiClient.js";

const getForecast = async ({ weekStart, timezoneOffset } = {}) => {
  const params = {
    // `getTimezoneOffset()` is minutes *west* of UTC; the server expects
    // minutes *east*, so the sign is flipped.
    timezoneOffset:
      timezoneOffset === undefined || timezoneOffset === null
        ? -new Date().getTimezoneOffset()
        : timezoneOffset,
  };

  if (weekStart) {
    params.weekStart = weekStart;
  }

  const response = await apiClient.get("/api/meeting-energy/forecast", {
    params,
  });
  return response.data;
};

export const meetingEnergyApi = {
  getForecast,
};
