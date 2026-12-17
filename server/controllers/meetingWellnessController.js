import { fetchMeetingWellnessReport } from "../services/meetingWellnessService.js";
import { resolveAuthorizedOrganizationId } from "../utils/organizationScope.js";

/**
 * GET /api/meeting-wellness (#2516)
 *
 * Returns meeting fatigue, burnout risk, load, participant time, frequency,
 * cost metrics and recurring cost projections. When the caller belongs to an
 * organization, the report covers that organization by default; passing
 * `scope=personal` narrows it to meetings the caller uploaded or attends.
 */
export const getMeetingWellnessReport = async (req, res, next) => {
  try {
    const userId = req.user?._id || req.user?.id;
    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Unauthorized",
      });
    }

    const scope = String(req.query?.scope || "").toLowerCase();
    const organizationId =
      scope === "personal" ? null : resolveAuthorizedOrganizationId(req);
    const { startDate, endDate } = req.query || {};

    const report = await fetchMeetingWellnessReport({
      userId: String(userId),
      organizationId,
      startDate:
        typeof startDate === "string" && startDate.trim()
          ? startDate
          : undefined,
      endDate:
        typeof endDate === "string" && endDate.trim() ? endDate : undefined,
    });

    return res.status(200).json({
      success: true,
      data: report,
    });
  } catch (error) {
    return next(error);
  }
};

export default {
  getMeetingWellnessReport,
};
