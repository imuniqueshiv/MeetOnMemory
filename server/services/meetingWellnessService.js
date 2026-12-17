import mongoose from "mongoose";
import Meeting from "../models/meetingModel.js";
import MeetingSeries from "../models/meetingSeriesModel.js";
import MeetingCostConfig, {
  normalizeOverrideEmail,
  readMemberRateOverrides,
} from "../models/meetingCostConfigModel.js";

/**
 * Meeting Wellness Dashboard (#2516).
 *
 * All calculations live in this module as pure functions so the API, unit
 * tests and the client all share one definition of fatigue, burnout risk,
 * meeting load, participant time, cost and recurring cost projections.
 */

export const DEFAULT_HOURLY_RATE = 50;
export const DEFAULT_CURRENCY = "USD";
export const DEFAULT_RANGE_DAYS = 30;
export const BACK_TO_BACK_GAP_MINUTES = 15;

export const RECURRENCE_FREQUENCY = {
  daily: { perMonth: 30.44, perYear: 365, label: "Daily" },
  weekly: { perMonth: 4.33, perYear: 52, label: "Weekly" },
  biweekly: { perMonth: 2.17, perYear: 26, label: "Biweekly" },
  monthly: { perMonth: 1, perYear: 12, label: "Monthly" },
};

const DEFAULT_CONFIG = {
  defaultHourlyRate: DEFAULT_HOURLY_RATE,
  currency: DEFAULT_CURRENCY,
  memberRateOverrides: [],
  includePreparationTime: false,
  prepTimeMultiplier: 1,
};

const clamp = (value, min = 0, max = 100) =>
  Math.min(Math.max(Number(value) || 0, min), max);
const round = (value) => Math.round(Number(value) || 0);
const roundTwo = (value) => Math.round((Number(value) || 0) * 100) / 100;
const pad = (value) => String(value).padStart(2, "0");

const toValidDate = (value) => {
  if (!value) return null;
  const date = value instanceof Date ? new Date(value) : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
};

const addDays = (date, days) =>
  new Date(date.getTime() + days * 24 * 60 * 60 * 1000);

const dateKey = (date) => {
  const valid = toValidDate(date);
  if (!valid) return "unknown";
  return `${valid.getUTCFullYear()}-${pad(valid.getUTCMonth() + 1)}-${pad(
    valid.getUTCDate(),
  )}`;
};

const monthKey = (date) => {
  const valid = toValidDate(date);
  if (!valid) return "unknown";
  return `${valid.getUTCFullYear()}-${pad(valid.getUTCMonth() + 1)}`;
};

const formatMonthLabel = (key) => {
  if (!/^\d{4}-\d{2}$/.test(key)) return key;
  const [year, month] = key.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, 1));
  return date.toLocaleString("en-US", {
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
};

export const formatCurrency = (amount, currency = DEFAULT_CURRENCY) => {
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency,
      maximumFractionDigits: 2,
    }).format(Number(amount) || 0);
  } catch {
    return `${currency} ${roundTwo(amount).toFixed(2)}`;
  }
};

/** Parses "HH:MM" or "h:MM AM/PM" into minutes after midnight. */
export const parseWellnessTime = (value) => {
  if (typeof value !== "string") return null;
  const match = value
    .trim()
    .match(/^(\d{1,2}):([0-5]\d)(?:\s*([AaPp])\.?[Mm]\.?)?$/);
  if (!match) return null;
  let hours = Number(match[1]);
  const minutes = Number(match[2]);
  const meridiem = match[3]?.toLowerCase();
  if (meridiem) {
    if (hours < 1 || hours > 12) return null;
    hours = hours === 12 ? (meridiem === "a" ? 0 : 12) : hours + 12;
  } else if (hours > 23) {
    return null;
  }
  return hours * 60 + minutes;
};

const getMeetingStartMinutes = (meeting) => {
  const parsed = parseWellnessTime(meeting?.time);
  if (parsed !== null) return parsed;
  const date = toValidDate(meeting?.date);
  if (!date) return 9 * 60;
  if (date.getUTCHours() === 0 && date.getUTCMinutes() === 0) return 9 * 60;
  return date.getUTCHours() * 60 + date.getUTCMinutes();
};

export const normalizeWellnessParticipants = (meeting) => {
  const raw = Array.isArray(meeting?.participants)
    ? meeting.participants.filter(Boolean)
    : [];
  if (raw.length === 0) {
    return [
      {
        name: "Unassigned participant",
        email: "",
        role: "",
      },
    ];
  }
  return raw.map((participant, index) => ({
    name:
      String(
        participant?.name || participant?.email || `Participant ${index + 1}`,
      ).trim() || `Participant ${index + 1}`,
    email: String(participant?.email || "")
      .trim()
      .toLowerCase(),
    role: String(participant?.role || ""),
  }));
};

export const resolveHourlyRate = (participant, overrides, defaultRate) => {
  const email = normalizeOverrideEmail(participant?.email);
  if (email && overrides?.has?.(email)) return Number(overrides.get(email));
  const parsedDefault = Number(defaultRate);
  return Number.isFinite(parsedDefault) && parsedDefault >= 0
    ? parsedDefault
    : DEFAULT_HOURLY_RATE;
};

export const getWellnessConfig = (config) => {
  const source = config || DEFAULT_CONFIG;
  const defaultHourlyRate = Number(source.defaultHourlyRate);
  const prepMultiplier = Number(source.prepTimeMultiplier);
  const overrides =
    source.overrides instanceof Map
      ? source.overrides
      : readMemberRateOverrides(source);
  return {
    defaultHourlyRate:
      Number.isFinite(defaultHourlyRate) && defaultHourlyRate >= 0
        ? defaultHourlyRate
        : DEFAULT_HOURLY_RATE,
    currency: source.currency || DEFAULT_CURRENCY,
    includePreparationTime: Boolean(source.includePreparationTime),
    prepTimeMultiplier:
      Number.isFinite(prepMultiplier) && prepMultiplier > 0
        ? prepMultiplier
        : 1,
    overrides,
  };
};

/**
 * Computes participant time and cost for one meeting from participant hourly
 * rates and the meeting's duration (minutes).
 */
export const analyzeWellnessMeeting = (meeting, rawConfig, overridesMap) => {
  const baseConfig = getWellnessConfig(rawConfig);
  const config = overridesMap
    ? { ...baseConfig, overrides: overridesMap }
    : baseConfig;
  const durationMinutes = Math.max(0, Number(meeting?.duration) || 0);
  const participants = normalizeWellnessParticipants(meeting);
  const multiplier = config.includePreparationTime
    ? config.prepTimeMultiplier
    : 1;
  const effectiveHours = (durationMinutes / 60) * multiplier;

  let cost = 0;
  let hourlyRateTotal = 0;
  const participantCosts = participants.map((participant) => {
    const hourlyRate = resolveHourlyRate(
      participant,
      config.overrides,
      config.defaultHourlyRate,
    );
    hourlyRateTotal += hourlyRate;
    const participantCost = hourlyRate * effectiveHours;
    cost += participantCost;
    return {
      ...participant,
      hourlyRate: roundTwo(hourlyRate),
      cost: roundTwo(participantCost),
      minutes: durationMinutes,
    };
  });

  const participantCount = participants.length;
  const participantMinutes = durationMinutes * participantCount;

  return {
    meeting,
    durationMinutes,
    participantCount,
    participants: participantCosts,
    participantMinutes,
    participantHours: roundTwo(participantMinutes / 60),
    cost: roundTwo(cost),
    averageHourlyRate: roundTwo(
      hourlyRateTotal / Math.max(1, participantCount),
    ),
    currency: config.currency,
  };
};

const getMeetingSeriesKey = (meeting) => {
  if (!meeting?.series) return null;
  if (typeof meeting.series === "object") {
    return String(meeting.series._id || meeting.series.id || "");
  }
  return String(meeting.series);
};

const getRecurrencePattern = (meeting, seriesMap) => {
  const direct =
    meeting?.recurrencePattern || meeting?.recurrence?.pattern || null;
  if (direct && RECURRENCE_FREQUENCY[String(direct).toLowerCase()]) {
    return String(direct).toLowerCase();
  }
  const seriesId = getMeetingSeriesKey(meeting);
  const series = seriesId ? seriesMap.get(seriesId) : null;
  const fromSeries = series?.recurrencePattern;
  if (fromSeries && RECURRENCE_FREQUENCY[String(fromSeries).toLowerCase()]) {
    return String(fromSeries).toLowerCase();
  }
  if (meeting?.series && typeof meeting.series === "object") {
    const populated = meeting.series.recurrencePattern;
    if (populated && RECURRENCE_FREQUENCY[String(populated).toLowerCase()]) {
      return String(populated).toLowerCase();
    }
  }
  if (meeting?.isRecurring === true) return "weekly";
  return null;
};

/**
 * Detects meetings whose gap is under 15 minutes on the same day, and builds
 * per-day load aggregates. Returned day entries carry the meeting-level
 * `isBackToBack` and `gapMinutesBefore` annotations.
 */
export const buildDailyLoad = (analyzedMeetings) => {
  const byDate = new Map();

  analyzedMeetings.forEach((entry) => {
    const key = dateKey(entry.meeting?.date);
    if (!byDate.has(key)) byDate.set(key, []);
    byDate.get(key).push(entry);
  });

  const days = [];
  let totalBackToBack = 0;

  for (const [date, entries] of byDate.entries()) {
    const sorted = [...entries].sort((a, b) => {
      const startDiff =
        getMeetingStartMinutes(a.meeting) - getMeetingStartMinutes(b.meeting);
      if (startDiff !== 0) return startDiff;
      return String(a.meeting?.title || "").localeCompare(
        String(b.meeting?.title || ""),
      );
    });

    const annotated = sorted.map((entry) => ({
      ...entry,
      isBackToBack: false,
      gapMinutesBefore: null,
    }));

    for (let index = 1; index < annotated.length; index += 1) {
      const previous = annotated[index - 1];
      const current = annotated[index];
      const previousStart = getMeetingStartMinutes(previous.meeting);
      const currentStart = getMeetingStartMinutes(current.meeting);
      const gap = currentStart - (previousStart + previous.durationMinutes);
      current.gapMinutesBefore = gap;
      if (gap < BACK_TO_BACK_GAP_MINUTES) {
        current.isBackToBack = true;
        previous.isBackToBack = true;
      }
    }

    const meetingCount = annotated.length;
    const totalMinutes = annotated.reduce(
      (sum, entry) => sum + entry.durationMinutes,
      0,
    );
    const participantMinutes = annotated.reduce(
      (sum, entry) => sum + entry.participantMinutes,
      0,
    );
    const cost = annotated.reduce((sum, entry) => sum + entry.cost, 0);
    const backToBackCount = annotated.filter(
      (entry) => entry.isBackToBack,
    ).length;
    totalBackToBack += backToBackCount;

    days.push({
      date,
      meetingCount,
      totalMinutes,
      totalHours: roundTwo(totalMinutes / 60),
      participantMinutes,
      participantHours: roundTwo(participantMinutes / 60),
      cost: roundTwo(cost),
      backToBackCount,
      meetings: annotated,
    });
  }

  days.sort((a, b) => a.date.localeCompare(b.date));
  return { days, totalBackToBack };
};

const fatigueLevelFor = (score) => {
  if (score >= 75) {
    return {
      id: "severe",
      label: "Severe fatigue",
      color: "#dc2626",
      description: "Meeting load is very high and recovery time is limited.",
    };
  }
  if (score >= 55) {
    return {
      id: "high",
      label: "High fatigue",
      color: "#f97316",
      description: "Long or back-to-back meetings are draining focus.",
    };
  }
  if (score >= 30) {
    return {
      id: "moderate",
      label: "Moderate fatigue",
      color: "#f59e0b",
      description: "Meeting load is noticeable but still manageable.",
    };
  }
  return {
    id: "low",
    label: "Low fatigue",
    color: "#10b981",
    description: "Your meeting schedule looks sustainable.",
  };
};

const burnoutRiskFor = (score) => {
  if (score >= 70) {
    return {
      level: "critical",
      label: "Critical burnout risk",
      color: "#dc2626",
      description:
        "Immediate action is recommended: reduce recurring meetings and protect focus blocks.",
    };
  }
  if (score >= 50) {
    return {
      level: "high",
      label: "High burnout risk",
      color: "#f97316",
      description:
        "Sustained meeting load is likely to cause fatigue and burnout.",
    };
  }
  if (score >= 30) {
    return {
      level: "moderate",
      label: "Moderate burnout risk",
      color: "#f59e0b",
      description:
        "Some meeting habits are adding strain; small schedule changes can help.",
    };
  }
  return {
    level: "low",
    label: "Low burnout risk",
    color: "#10b981",
    description: "Current meeting habits appear healthy and balanced.",
  };
};

const buildInsights = ({
  analyzedMeetings,
  dailyLoad,
  fatigueScore,
  burnoutRisk,
  costAnalysis,
  recurringProjections,
  currency,
}) => {
  const insights = [];
  if (analyzedMeetings.length === 0) {
    insights.push({
      id: "no-meetings",
      severity: "info",
      title: "No meetings in this period",
      description:
        "Add or schedule meetings to start tracking wellness, fatigue and meeting costs.",
      action:
        "Adjust the date range or upload/record meetings to populate the dashboard.",
    });
    return insights;
  }

  const busiestDay = dailyLoad.days.reduce(
    (peak, day) => (!peak || day.totalMinutes > peak.totalMinutes ? day : peak),
    null,
  );
  const peakMinutes = busiestDay?.totalMinutes || 0;
  const backToBackCount = analyzedMeetings.filter(
    (entry) => entry.isBackToBack,
  ).length;
  const longMeetings = analyzedMeetings.filter(
    (entry) => entry.durationMinutes > 60,
  );
  const averageMeetingCost =
    costAnalysis.totalCost / Math.max(1, analyzedMeetings.length);
  const mostExpensive = costAnalysis.mostExpensiveMeeting;

  if (peakMinutes >= 180) {
    insights.push({
      id: "heavy-day",
      severity: "high",
      title: "Reduce meeting-heavy days",
      description: `The busiest day has ${roundTwo(
        peakMinutes / 60,
      )} hours of meetings across ${busiestDay.meetingCount} meetings.`,
      action:
        "Move or decline at least one meeting on the busiest day and keep a 30-minute focus buffer.",
      metric: `${roundTwo(peakMinutes / 60)}h peak daily load`,
    });
  }

  if (backToBackCount > 0) {
    insights.push({
      id: "back-to-back",
      severity: backToBackCount >= 4 ? "high" : "medium",
      title: "Add buffers between back-to-back meetings",
      description: `${backToBackCount} meeting${
        backToBackCount === 1 ? " is" : "s are"
      } scheduled with less than ${BACK_TO_BACK_GAP_MINUTES} minutes between them.`,
      action:
        "Shorten meetings by 10 minutes or add a 15-minute recovery gap to reduce fatigue.",
      metric: `${backToBackCount} back-to-back meeting${
        backToBackCount === 1 ? "" : "s"
      }`,
    });
  }

  if (longMeetings.length > 0) {
    const longMinutes = longMeetings.reduce(
      (sum, entry) => sum + entry.durationMinutes,
      0,
    );
    const savedMinutes = longMeetings.length * 10;
    const savedHourlyRate =
      longMeetings.reduce(
        (sum, entry) => sum + entry.averageHourlyRate * entry.participantCount,
        0,
      ) / Math.max(1, longMeetings.length);
    const savedCost = (savedMinutes / 60) * savedHourlyRate;
    insights.push({
      id: "shorten-long-meetings",
      severity: "medium",
      title: "Cap long meetings at 50 minutes",
      description: `${longMeetings.length} meeting${
        longMeetings.length === 1 ? " runs" : "s run"
      } over 60 minutes (${roundTwo(longMinutes / 60)} hours total).`,
      action:
        "End ten minutes early to create recovery time and invite only essential participants.",
      metric: `Potential ~${formatCurrency(
        savedCost,
        currency,
      )} saved across these meetings`,
      potentialSavings: roundTwo(savedCost),
    });
  }

  if (mostExpensive && mostExpensive.cost > averageMeetingCost * 1.25) {
    insights.push({
      id: "expensive-meeting",
      severity: "high",
      title: "Review the most expensive meeting",
      description: `“${mostExpensive.title}” cost ${formatCurrency(
        mostExpensive.cost,
        currency,
      )} (${mostExpensive.durationMinutes} min, ${
        mostExpensive.participantCount
      } participants).`,
      action:
        "Consider making it shorter, async, or trimming attendees with lower hourly rates.",
      metric: `${formatCurrency(mostExpensive.cost, currency)} total cost`,
    });
  }

  const topRecurring = recurringProjections.series[0];
  if (topRecurring && topRecurring.projectedMonthlyCost > 0) {
    insights.push({
      id: "recurring-cost",
      severity: topRecurring.projectedMonthlyCost >= 500 ? "high" : "medium",
      title: `Review recurring costs: ${topRecurring.title}`,
      description: `This ${topRecurring.recurrencePattern} series projects to ${formatCurrency(
        topRecurring.projectedMonthlyCost,
        currency,
      )} per month and ${formatCurrency(
        topRecurring.projectedAnnualCost,
        currency,
      )} per year.`,
      action:
        "Confirm the recurring meeting is still needed and consider reducing its frequency or duration.",
      metric: `${formatCurrency(
        topRecurring.projectedAnnualCost,
        currency,
      )}/year projected`,
    });
  }

  if (
    fatigueScore >= 55 ||
    burnoutRisk.level === "high" ||
    burnoutRisk.level === "critical"
  ) {
    insights.push({
      id: "protect-focus",
      severity: burnoutRisk.level === "critical" ? "high" : "medium",
      title: "Protect focus time and recovery blocks",
      description: `Fatigue is ${fatigueScore}/100 with ${burnoutRisk.label.toLowerCase()}.`,
      action:
        "Block meeting-free focus time, prefer async updates, and keep one meeting-free day where possible.",
      metric: `${fatigueScore}/100 fatigue score`,
    });
  }

  if (insights.length === 0) {
    insights.push({
      id: "healthy-schedule",
      severity: "positive",
      title: "Meeting habits look healthy",
      description:
        "No major fatigue, overload or cost risks were detected in this period.",
      action:
        "Keep protecting focus blocks and reviewing recurring meetings regularly.",
      metric: `${analyzedMeetings.length} meetings reviewed`,
    });
  }

  return insights;
};

/**
 * Builds the complete wellness report from raw meeting documents, cost config
 * and (optionally) MeetingSeries documents.
 */
export const buildWellnessReport = ({
  meetings = [],
  config = null,
  series = [],
  startDate = null,
  endDate = null,
  now = new Date(),
} = {}) => {
  const normalizedConfig = getWellnessConfig(config);
  const seriesMap = new Map();
  (Array.isArray(series) ? series : []).forEach((item) => {
    if (item?._id) seriesMap.set(String(item._id), item);
  });

  const validMeetings = (Array.isArray(meetings) ? meetings : []).filter(
    (meeting) => meeting && toValidDate(meeting.date),
  );

  const analyzedMeetings = validMeetings.map((meeting) =>
    analyzeWellnessMeeting(
      meeting,
      normalizedConfig,
      normalizedConfig.overrides,
    ),
  );

  const daily = buildDailyLoad(analyzedMeetings);
  const dailyDays = daily.days;
  const enriched = dailyDays.flatMap((day) => day.meetings);

  const explicitStart = toValidDate(startDate);
  const explicitEnd = toValidDate(endDate);
  let rangeEnd = explicitEnd || toValidDate(now) || new Date();
  let rangeStart = explicitStart;
  if (!rangeStart) {
    rangeStart = addDays(rangeEnd, -(DEFAULT_RANGE_DAYS - 1));
  } else if (!explicitEnd) {
    rangeEnd = toValidDate(now) || new Date();
  }
  const periodDays = Math.max(
    1,
    Math.round((rangeEnd.getTime() - rangeStart.getTime()) / 86400000) + 1,
  );
  const periodWeeks = Math.max(0.5, periodDays / 7);

  const totalMeetings = enriched.length;
  const totalMeetingMinutes = enriched.reduce(
    (sum, entry) => sum + entry.durationMinutes,
    0,
  );
  const totalMeetingHours = roundTwo(totalMeetingMinutes / 60);
  const totalParticipantMinutes = enriched.reduce(
    (sum, entry) => sum + entry.participantMinutes,
    0,
  );
  const totalParticipantHours = roundTwo(totalParticipantMinutes / 60);
  const totalCost = roundTwo(
    enriched.reduce((sum, entry) => sum + entry.cost, 0),
  );
  const totalParticipantCount = enriched.reduce(
    (sum, entry) => sum + entry.participantCount,
    0,
  );
  const costPerParticipant = roundTwo(
    totalCost / Math.max(1, totalParticipantCount),
  );
  const costPerMinute = roundTwo(totalCost / Math.max(1, totalMeetingMinutes));
  const costPerHour = roundTwo(
    totalCost / Math.max(1, totalMeetingMinutes / 60),
  );
  const averageCostPerMeeting = roundTwo(
    totalCost / Math.max(1, totalMeetings),
  );

  const busiestDay = dailyDays.reduce(
    (peak, day) => (!peak || day.totalMinutes > peak.totalMinutes ? day : peak),
    null,
  );
  const averageDailyMeetingMinutes = roundTwo(
    totalMeetingMinutes / Math.max(1, periodDays),
  );
  const peakDayMeetingMinutes = busiestDay?.totalMinutes || 0;

  const loadScore = clamp((peakDayMeetingMinutes / 240) * 100);
  const backToBackCount = enriched.filter((entry) => entry.isBackToBack).length;
  const backToBackScore = clamp(
    (backToBackCount / Math.max(1, totalMeetings)) * 150,
  );
  const longMeetingCount = enriched.filter(
    (entry) => entry.durationMinutes > 60,
  ).length;
  const veryLongMeetingCount = enriched.filter(
    (entry) => entry.durationMinutes >= 90,
  ).length;
  const longMeetingScore = clamp(
    ((longMeetingCount + veryLongMeetingCount) / Math.max(1, totalMeetings)) *
      100,
  );
  const meetingsPerWeek = roundTwo(totalMeetings / periodWeeks);
  const frequencyScore = clamp((meetingsPerWeek / 15) * 100);
  const participantLoadScore = clamp(
    (totalParticipantCount / Math.max(1, totalMeetings) / 10) * 100,
  );

  const fatigueScore = totalMeetings
    ? round(
        loadScore * 0.4 +
          backToBackScore * 0.25 +
          longMeetingScore * 0.15 +
          frequencyScore * 0.1 +
          participantLoadScore * 0.1,
      )
    : 0;
  const fatigueLevel = fatigueLevelFor(fatigueScore);
  const wellnessScore = clamp(100 - fatigueScore);
  const burnoutRiskScore = totalMeetings
    ? round(
        fatigueScore * 0.55 +
          loadScore * 0.2 +
          backToBackScore * 0.15 +
          participantLoadScore * 0.1,
      )
    : 0;
  const burnout = burnoutRiskFor(burnoutRiskScore);

  // Participant time breakdown
  const participantMap = new Map();
  enriched.forEach((entry) => {
    entry.participants.forEach((participant) => {
      const key =
        participant.email ||
        participant.name.toLowerCase() ||
        "unassigned-participant";
      if (!participantMap.has(key)) {
        participantMap.set(key, {
          name: participant.name,
          email: participant.email,
          hourlyRate: participant.hourlyRate,
          totalMeetings: 0,
          totalMinutes: 0,
          totalCost: 0,
        });
      }
      const current = participantMap.get(key);
      current.totalMeetings += 1;
      current.totalMinutes += entry.durationMinutes;
      current.totalCost += participant.cost;
    });
  });

  const participantBreakdown = [...participantMap.values()]
    .map((participant) => ({
      ...participant,
      totalMinutes: round(participant.totalMinutes),
      totalHours: roundTwo(participant.totalMinutes / 60),
      totalCost: roundTwo(participant.totalCost),
    }))
    .sort((a, b) => b.totalHours - a.totalHours || b.totalCost - a.totalCost);
  const uniqueParticipants = participantBreakdown.length;

  // Cost by type / month
  const typeMap = new Map();
  const monthMap = new Map();
  enriched.forEach((entry) => {
    const type = entry.meeting?.meetingType || "general";
    const month = monthKey(entry.meeting?.date);
    typeMap.set(type, (typeMap.get(type) || 0) + entry.cost);
    monthMap.set(month, (monthMap.get(month) || 0) + entry.cost);
  });
  const costByType = [...typeMap.entries()]
    .map(([type, cost]) => ({ type, cost: roundTwo(cost) }))
    .sort((a, b) => b.cost - a.cost);
  const costByMonth = [...monthMap.entries()]
    .map(([month, cost]) => ({
      month,
      label: formatMonthLabel(month),
      cost: roundTwo(cost),
    }))
    .sort((a, b) => a.month.localeCompare(b.month));

  const mostExpensiveEntry = enriched.reduce(
    (best, entry) => (!best || entry.cost > best.cost ? entry : best),
    null,
  );
  const mostExpensiveMeeting = mostExpensiveEntry
    ? {
        _id: mostExpensiveEntry.meeting._id,
        title: mostExpensiveEntry.meeting.title || "Untitled meeting",
        cost: mostExpensiveEntry.cost,
        date: mostExpensiveEntry.meeting.date,
        durationMinutes: mostExpensiveEntry.durationMinutes,
        participantCount: mostExpensiveEntry.participantCount,
      }
    : null;

  // Recurring projections. Group occurrences by series id, falling back to
  // recurrence metadata or (for ad-hoc recurring meetings) title + pattern.
  const recurringGroups = new Map();
  enriched.forEach((entry) => {
    const meeting = entry.meeting;
    const pattern = getRecurrencePattern(meeting, seriesMap);
    const seriesId = getMeetingSeriesKey(meeting);
    if (!pattern && !seriesId) return;

    const key =
      seriesId ||
      `title:${String(meeting.title || "").toLowerCase()}:${pattern}`;
    if (!recurringGroups.has(key)) {
      recurringGroups.set(key, {
        seriesId: seriesId || null,
        title: meeting.title || "Recurring meeting",
        recurrencePattern: pattern || "weekly",
        occurrences: [],
      });
    }
    const group = recurringGroups.get(key);
    if (!group.recurrencePattern && pattern) {
      group.recurrencePattern = pattern;
    }
    group.occurrences.push(entry);
  });

  const recurringSeries = [...recurringGroups.values()]
    .map((group) => {
      const freq =
        RECURRENCE_FREQUENCY[group.recurrencePattern] ||
        RECURRENCE_FREQUENCY.weekly;
      const count = Math.max(1, group.occurrences.length);
      const averageOccurrenceCost = roundTwo(
        group.occurrences.reduce((sum, entry) => sum + entry.cost, 0) / count,
      );
      const averageDurationMinutes = round(
        group.occurrences.reduce(
          (sum, entry) => sum + entry.durationMinutes,
          0,
        ) / count,
      );
      const averageParticipants = round(
        group.occurrences.reduce(
          (sum, entry) => sum + entry.participantCount,
          0,
        ) / count,
      );
      return {
        seriesId: group.seriesId,
        title: group.title,
        recurrencePattern: group.recurrencePattern,
        frequencyLabel: freq.label,
        occurrencesInRange: group.occurrences.length,
        averageOccurrenceCost,
        averageDurationMinutes,
        averageParticipants,
        occurrencesPerMonth: freq.perMonth,
        occurrencesPerYear: freq.perYear,
        projectedMonthlyCost: roundTwo(averageOccurrenceCost * freq.perMonth),
        projectedAnnualCost: roundTwo(averageOccurrenceCost * freq.perYear),
        currency: normalizedConfig.currency,
      };
    })
    .sort((a, b) => b.projectedAnnualCost - a.projectedAnnualCost);

  const recurringProjections = {
    recurringMeetingCount: recurringSeries.length,
    projectedMonthlyCost: roundTwo(
      recurringSeries.reduce((sum, item) => sum + item.projectedMonthlyCost, 0),
    ),
    projectedAnnualCost: roundTwo(
      recurringSeries.reduce((sum, item) => sum + item.projectedAnnualCost, 0),
    ),
    currency: normalizedConfig.currency,
    series: recurringSeries,
  };

  const costAnalysis = {
    totalCost,
    currency: normalizedConfig.currency,
    defaultHourlyRate: normalizedConfig.defaultHourlyRate,
    includePreparationTime: normalizedConfig.includePreparationTime,
    prepTimeMultiplier: normalizedConfig.prepTimeMultiplier,
    totalMeetingMinutes: round(totalMeetingMinutes),
    totalMeetingHours,
    totalParticipantMinutes: round(totalParticipantMinutes),
    totalParticipantHours,
    totalParticipantCount,
    costPerParticipant,
    costPerMinute,
    costPerHour,
    averageCostPerMeeting,
    mostExpensiveMeeting,
    byType: costByType,
    byMonth: costByMonth,
    recurringProjections,
  };

  const participantTime = {
    totalParticipantMinutes: round(totalParticipantMinutes),
    totalParticipantHours,
    averageMinutesPerParticipant: round(
      totalParticipantMinutes / Math.max(1, totalParticipantCount),
    ),
    averageHoursPerParticipant: roundTwo(
      totalParticipantMinutes / Math.max(1, totalParticipantCount) / 60,
    ),
    uniqueParticipants,
    byParticipant: participantBreakdown,
    topParticipants: participantBreakdown.slice(0, 5),
  };

  const byWeekday = [
    "Sunday",
    "Monday",
    "Tuesday",
    "Wednesday",
    "Thursday",
    "Friday",
    "Saturday",
  ].map((name) => ({ name, meetingCount: 0, totalMinutes: 0 }));
  enriched.forEach((entry) => {
    const date = toValidDate(entry.meeting.date);
    if (!date) return;
    const label = byWeekday[date.getUTCDay()];
    label.meetingCount += 1;
    label.totalMinutes += entry.durationMinutes;
  });

  const meetingFrequency = {
    totalMeetings,
    meetingsPerWeek,
    meetingsPerDay: roundTwo(totalMeetings / Math.max(1, periodDays)),
    averageGapDays:
      totalMeetings > 1
        ? roundTwo(Math.max(0, periodDays - 1) / (totalMeetings - 1))
        : null,
    byWeekday,
  };

  const meetingLoad = {
    totalMeetingMinutes: round(totalMeetingMinutes),
    totalMeetingHours,
    hoursPerWeek: roundTwo(totalMeetingHours / periodWeeks),
    averageDailyMeetingMinutes,
    peakDayMeetingMinutes,
    peakDay: busiestDay
      ? {
          date: busiestDay.date,
          meetingCount: busiestDay.meetingCount,
          totalMinutes: busiestDay.totalMinutes,
          totalHours: busiestDay.totalHours,
          cost: busiestDay.cost,
        }
      : null,
    averageMeetingDurationMinutes: round(
      totalMeetingMinutes / Math.max(1, totalMeetings),
    ),
    averageParticipantsPerMeeting: roundTwo(
      totalParticipantCount / Math.max(1, totalMeetings),
    ),
    longMeetingCount,
    veryLongMeetingCount,
    backToBackCount,
    backToBackMeetings: backToBackCount,
    dailyLoad: dailyDays.map((day) => ({
      date: day.date,
      meetingCount: day.meetingCount,
      totalMinutes: day.totalMinutes,
      totalHours: day.totalHours,
      participantMinutes: day.participantMinutes,
      cost: day.cost,
      backToBackCount: day.backToBackCount,
      fatigueScore: round(clamp((day.totalMinutes / 240) * 100)),
    })),
  };

  const fatigueFactors = [
    {
      id: "load",
      label: "Daily meeting load",
      score: round(loadScore),
      weight: 0.4,
      contribution: round(loadScore * 0.4),
      description: "Peak meeting minutes in a single day.",
    },
    {
      id: "backToBack",
      label: "Back-to-back meetings",
      score: round(backToBackScore),
      weight: 0.25,
      contribution: round(backToBackScore * 0.25),
      description: "Meetings with under 15 minutes between them.",
    },
    {
      id: "longMeetings",
      label: "Long meetings",
      score: round(longMeetingScore),
      weight: 0.15,
      contribution: round(longMeetingScore * 0.15),
      description: "Share of meetings longer than an hour.",
    },
    {
      id: "frequency",
      label: "Meeting frequency",
      score: round(frequencyScore),
      weight: 0.1,
      contribution: round(frequencyScore * 0.1),
      description: "Meetings per week in the selected period.",
    },
    {
      id: "participantLoad",
      label: "Participant load",
      score: round(participantLoadScore),
      weight: 0.1,
      contribution: round(participantLoadScore * 0.1),
      description: "Average number of participants per meeting.",
    },
  ];

  const meetingFatigue = {
    score: fatigueScore,
    wellnessScore,
    level: fatigueLevel.id,
    label: fatigueLevel.label,
    color: fatigueLevel.color,
    description: fatigueLevel.description,
    factors: fatigueFactors,
  };

  const burnoutRisk = {
    score: burnoutRiskScore,
    level: burnout.level,
    label: burnout.label,
    color: burnout.color,
    description: burnout.description,
  };

  const insights = buildInsights({
    analyzedMeetings: enriched,
    dailyLoad: { days: dailyDays },
    fatigueScore,
    burnoutRisk,
    costAnalysis,
    recurringProjections,
    currency: normalizedConfig.currency,
  });

  const charts = {
    dailyLoad: meetingLoad.dailyLoad.map((day) => ({
      ...day,
      label: day.date.slice(5),
    })),
    costByMonth: costByMonth.map((item) => ({
      month: item.month,
      label: item.label,
      cost: item.cost,
    })),
    costByType,
    participantTime: participantBreakdown.slice(0, 8).map((participant) => ({
      name: participant.name,
      hours: participant.totalHours,
      cost: participant.totalCost,
    })),
    fatigueFactors,
  };

  return {
    generatedAt: new Date().toISOString(),
    period: {
      startDate: dateKey(rangeStart),
      endDate: dateKey(rangeEnd),
      days: periodDays,
      weeks: roundTwo(periodWeeks),
    },
    currency: normalizedConfig.currency,
    totalMeetings,
    totalMeetingMinutes: round(totalMeetingMinutes),
    totalMeetingHours,
    totalParticipantMinutes: round(totalParticipantMinutes),
    totalParticipantHours,
    totalMeetingCost: totalCost,
    totalCost,
    costPerParticipant,
    costPerMinute,
    costPerHour,
    fatigueScore,
    wellnessScore,
    burnoutRiskScore,
    burnoutRiskLevel: burnout.level,
    meetingFatigue,
    burnoutRisk,
    meetingLoad,
    participantTime,
    meetingFrequency,
    cost: costAnalysis,
    costAnalysis,
    recurringProjections,
    recurringCostProjections: recurringProjections,
    insights,
    charts,
  };
};

/**
 * Queries meetings, the organization cost config and meeting series, then
 * builds the wellness report. Organization-scoped when an org is present;
 * otherwise scoped to the signed-in user's own meetings.
 */
export const fetchMeetingWellnessReport = async ({
  userId,
  organizationId = null,
  startDate = null,
  endDate = null,
  now = new Date(),
} = {}) => {
  const end = toValidDate(endDate) || toValidDate(now) || new Date();
  const start =
    toValidDate(startDate) || addDays(end, -(DEFAULT_RANGE_DAYS - 1));

  const query = {
    deletedAt: null,
    archived: { $ne: true },
    date: { $gte: start, $lte: end },
  };

  if (organizationId && mongoose.isValidObjectId(organizationId)) {
    query.organization = new mongoose.Types.ObjectId(organizationId);
  } else if (userId) {
    query.$or = [
      { uploadedBy: userId },
      { "participants.user": userId },
      { "participants.email": userId },
    ];
  }

  const meetingsQuery = Meeting.find(query).select(
    "title date time duration participants meetingType tags series recurrencePattern isRecurring organization uploadedBy",
  );
  const meetingsPromise =
    typeof meetingsQuery?.lean === "function"
      ? meetingsQuery.lean()
      : meetingsQuery;

  const configPromise =
    organizationId && mongoose.isValidObjectId(organizationId)
      ? MeetingCostConfig.findOne({
          organization: new mongoose.Types.ObjectId(organizationId),
        }).lean()
      : Promise.resolve(null);

  const seriesPromise =
    organizationId && mongoose.isValidObjectId(organizationId)
      ? MeetingSeries.find({
          organization: new mongoose.Types.ObjectId(organizationId),
        }).lean()
      : Promise.resolve([]);

  const [meetings, config, seriesDocs] = await Promise.all([
    meetingsPromise,
    configPromise,
    seriesPromise,
  ]);

  return buildWellnessReport({
    meetings: Array.isArray(meetings) ? meetings : [],
    config: config || null,
    series: Array.isArray(seriesDocs) ? seriesDocs : [],
    startDate: start,
    endDate: end,
    now,
  });
};

export default {
  buildWellnessReport,
  fetchMeetingWellnessReport,
  analyzeWellnessMeeting,
  getWellnessConfig,
  buildDailyLoad,
};
