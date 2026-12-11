import {
  ENERGY_BANDS,
  ENERGY_FACTORS,
  FORECAST_END_HOUR,
  FORECAST_HOURS,
  FORECAST_START_HOUR,
  GRADE_SCALE,
  WORKDAYS,
  fetchMeetingEnergyForecast,
} from "../services/meetingEnergyService.js";
import { resolveAuthorizedOrganizationId } from "../utils/organizationScope.js";

/**
 * The scoring model is returned with every forecast so the UI explains the
 * same rules the server applied instead of duplicating magic numbers.
 */
const ENERGY_MODEL = {
  scoreDirection: "higher-is-better",
  maxScore: 100,
  forecastStartHour: FORECAST_START_HOUR,
  forecastEndHour: FORECAST_END_HOUR,
  forecastHours: FORECAST_HOURS,
  workdays: WORKDAYS,
  factors: ENERGY_FACTORS,
  bands: ENERGY_BANDS,
  grades: GRADE_SCALE,
};

const parseTimezoneOffset = (value) => {
  const parsed = Number.parseInt(value, 10);
  if (!Number.isFinite(parsed)) return 0;
  // Real-world offsets span UTC-12:00 to UTC+14:00.
  return Math.min(Math.max(parsed, -720), 840);
};

// @desc    Get a Monday–Friday meeting energy forecast for the signed-in user
// @route   GET /api/meeting-energy/forecast
// @access  Private (reports.view — enforced in routes)
export const getMeetingEnergyForecast = async (req, res, next) => {
  try {
    const userId = req.user?._id || req.user?.id;
    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Unauthorized",
      });
    }

    const forecast = await fetchMeetingEnergyForecast({
      userId: String(userId),
      userEmail: req.user?.email || null,
      organizationId: resolveAuthorizedOrganizationId(req),
      weekStart:
        typeof req.query.weekStart === "string"
          ? req.query.weekStart
          : undefined,
      timezoneOffset: parseTimezoneOffset(req.query.timezoneOffset),
    });

    return res.status(200).json({
      success: true,
      data: forecast,
      model: ENERGY_MODEL,
    });
  } catch (error) {
    return next(error);
  }
};

export default {
  getMeetingEnergyForecast,
};
