import { addDays, format } from "date-fns";
import Meeting from "../models/meetingModel.js";

/**
 * Meeting Energy Predictor — scoring model and week forecast builder.
 *
 * The model is intentionally transparent:
 *   • Energy is scored 0–100, where **higher is better**.
 *   • Every meeting gets a cost from six weighted factors.
 *   • `overallEnergyScore = 100 - min(100, sum(meeting costs))`.
 *   • The hourly forecast starts from a circadian baseline and subtracts
 *     each meeting's cost, distributed across the minutes it overlaps.
 *
 * This keeps the gauge, grade, drain KPI, and hourly chart on one model.
 */

export const FORECAST_START_HOUR = 8;
export const FORECAST_END_HOUR = 20;
export const BACK_TO_BACK_GAP_MINUTES = 15;

export const FORECAST_HOURS = Array.from(
  { length: FORECAST_END_HOUR - FORECAST_START_HOUR + 1 },
  (_, index) => FORECAST_START_HOUR + index,
);

export const WORKDAYS = [
  { index: 0, name: "Monday", shortName: "Mon" },
  { index: 1, name: "Tuesday", shortName: "Tue" },
  { index: 2, name: "Wednesday", shortName: "Wed" },
  { index: 3, name: "Thursday", shortName: "Thu" },
  { index: 4, name: "Friday", shortName: "Fri" },
];

/**
 * Six energy factors. Weights sum to 1 so the weighted score stays 0–100.
 * The same metadata is returned to the client so the UI never invents a
 * different explanation of the model.
 */
export const ENERGY_FACTORS = [
  {
    id: "duration",
    label: "Meeting duration",
    weight: 0.25,
    description: "Longer meetings consume more sustained focus.",
  },
  {
    id: "timeOfDay",
    label: "Time of day",
    weight: 0.2,
    description: "Energy follows a circadian rhythm across the day.",
  },
  {
    id: "backToBack",
    label: "Back-to-back load",
    weight: 0.2,
    description: "Gaps under 15 minutes compound meeting fatigue.",
  },
  {
    id: "participantCount",
    label: "Participant count",
    weight: 0.15,
    description: "Larger groups increase cognitive and social load.",
  },
  {
    id: "meetingType",
    label: "Meeting type",
    weight: 0.1,
    description: "Workshops and all-hands demand more than standups.",
  },
  {
    id: "dayOfWeek",
    label: "Day of the week",
    weight: 0.1,
    description: "Meeting fatigue accumulates as the week progresses.",
  },
];

/**
 * Meeting type catalog. `energyImpact` is a 0–100 factor score, not a
 * percentage of the meeting's total cost.
 */
export const MEETING_TYPES = [
  {
    id: "standup",
    label: "Daily standup",
    energyImpact: 12,
    optimalTime: "09:00",
    keywords: ["standup", "stand-up", "daily scrum", "scrum"],
  },
  {
    id: "one-on-one",
    label: "1:1 meeting",
    energyImpact: 18,
    optimalTime: "11:00",
    keywords: ["1:1", "1-1", "one-on-one", "one on one"],
  },
  {
    id: "status",
    label: "Status update",
    energyImpact: 24,
    optimalTime: "16:00",
    keywords: ["status", "check-in", "check in", "sync", "update"],
  },
  {
    id: "review",
    label: "Review",
    energyImpact: 42,
    optimalTime: "14:00",
    keywords: ["review", "critique", "feedback", "post-mortem", "postmortem"],
  },
  {
    id: "planning",
    label: "Planning",
    energyImpact: 55,
    optimalTime: "09:30",
    keywords: ["planning", "sprint plan", "roadmap", "grooming"],
  },
  {
    id: "retrospective",
    label: "Retrospective",
    energyImpact: 50,
    optimalTime: "15:00",
    keywords: ["retro", "retrospective", "lessons learned"],
  },
  {
    id: "brainstorm",
    label: "Brainstorm",
    energyImpact: 60,
    optimalTime: "10:00",
    keywords: ["brainstorm", "ideation", "workshop", "design sprint"],
  },
  {
    id: "all-hands",
    label: "All hands",
    energyImpact: 70,
    optimalTime: "10:00",
    keywords: ["all-hands", "all hands", "town hall", "company update"],
  },
  {
    id: "interview",
    label: "Interview",
    energyImpact: 55,
    optimalTime: "11:00",
    keywords: ["interview", "hiring", "candidate"],
  },
  {
    id: "training",
    label: "Training",
    energyImpact: 45,
    optimalTime: "10:00",
    keywords: ["training", "onboarding", "demo", "walkthrough"],
  },
  {
    id: "general",
    label: "General meeting",
    energyImpact: 35,
    optimalTime: "10:00",
    keywords: [],
  },
];

/** Maps the Meeting model's coarse `meetingType` enum to the catalog. */
const MODEL_TYPE_MAP = {
  conference: "general",
  policy: "review",
  event: "all-hands",
  internal: "status",
};

/**
 * Baseline energy without meetings (8 AM–8 PM). The shape peaks late
 * morning and dips after lunch — the circadian effect users expect.
 */
const CIRCADIAN_BASELINE = [
  88, 98, 100, 97, 84, 72, 80, 90, 86, 76, 70, 66, 62,
];

/** Higher score means meetings at that hour are more draining. */
const TIME_OF_DAY_SCORES = {
  8: 30,
  9: 20,
  10: 15,
  11: 25,
  12: 65,
  13: 80,
  14: 55,
  15: 45,
  16: 60,
  17: 75,
  18: 85,
  19: 90,
  20: 90,
};

/** Monday–Friday meeting fatigue. Higher means the day is harder. */
const DAY_OF_WEEK_SCORES = [45, 35, 30, 40, 55];

/** Cost weights are applied to the factor score; 0.45 keeps a busy week < 100. */
const COST_SCALE = 0.45;

export const ENERGY_BANDS = [
  {
    id: "high",
    label: "High energy",
    minScore: 80,
    color: "#10b981",
    range: "80–100%",
  },
  {
    id: "moderate",
    label: "Moderate energy",
    minScore: 60,
    color: "#f59e0b",
    range: "60–79%",
  },
  {
    id: "low",
    label: "Low energy",
    minScore: 40,
    color: "#f97316",
    range: "40–59%",
  },
  {
    id: "critical",
    label: "Burnout risk",
    minScore: 0,
    color: "#ef4444",
    range: "Below 40%",
  },
];

export const GRADE_SCALE = [
  { grade: "A+", minScore: 90, label: "Peak energy" },
  { grade: "A", minScore: 80, label: "Strong energy" },
  { grade: "B+", minScore: 72, label: "Good energy" },
  { grade: "B", minScore: 64, label: "Moderate energy" },
  { grade: "C", minScore: 50, label: "Low energy" },
  { grade: "D", minScore: 0, label: "Burnout risk" },
];

/**
 * Eight actionable tips. `recommended` is set per-day by buildEnergyTips so
 * the list stays the same length while matching the selected schedule.
 */
export const ENERGY_TIPS = [
  {
    id: "deep-work",
    icon: "sunrise",
    title: "Protect 9–11 AM for deep work",
    description:
      "Your forecast peaks in the late morning. Keep demanding focus work before the first meeting block.",
    impact: "high",
    matches: () => true,
  },
  {
    id: "buffers",
    icon: "coffee",
    title: "Add a 10-minute buffer between meetings",
    description:
      "A short reset lowers the back-to-back penalty and helps you arrive prepared instead of depleted.",
    impact: "high",
    matches: (day) => day.backToBackCount > 0,
  },
  {
    id: "async-status",
    icon: "list",
    title: "Move status updates to async",
    description:
      "Replace routine status syncs with a written update and reclaim a block of focus time.",
    impact: "high",
    matches: (day) => day.statusMeetingCount > 0,
  },
  {
    id: "fifty-minutes",
    icon: "timer",
    title: "Cap meetings at 50 minutes",
    description:
      "Ending ten minutes early creates room for notes and recovery without losing the meeting's outcome.",
    impact: "medium",
    matches: (day) => day.longMeetingCount > 0,
  },
  {
    id: "batch-one-on-ones",
    icon: "users",
    title: "Batch 1:1s into one block",
    description:
      "Grouping small conversations reduces context switching and keeps the rest of the day meeting-free.",
    impact: "medium",
    matches: (day) =>
      day.meetings.filter((meeting) => meeting.type.id === "one-on-one")
        .length >= 2,
  },
  {
    id: "lunch-break",
    icon: "utensils",
    title: "Take a real lunch break",
    description:
      "The midday dip is strongest when lunch is skipped or eaten during a call. Block 30 minutes away from screens.",
    impact: "high",
    matches: (day) => day.timeOfDay.afternoon.averageEnergy < 70,
  },
  {
    id: "friday-afternoon",
    icon: "moon",
    title: "Keep Friday afternoons meeting-free",
    description:
      "Friday carries the highest weekly fatigue. Protect the afternoon for recovery and light follow-ups.",
    impact: "medium",
    matches: (day) => day.dayIndex === 4,
  },
  {
    id: "decline-one",
    icon: "calendar-x",
    title: "Decline or delegate one low-value meeting",
    description:
      "Removing even one medium-drain meeting can lift the day's grade. Ask whether your presence is required.",
    impact: "high",
    matches: (day) => day.meetingCount >= 3,
  },
];

const clamp = (value, min, max) => Math.min(Math.max(value, min), max);
const round = (value) => Math.round(value);
const pad = (value) => String(value).padStart(2, "0");

/**
 * Returns the energy band (color + label) for a 0–100 energy score.
 * Higher scores are always better.
 * @param {number} score
 * @returns {{id: string, label: string, minScore: number, color: string, range: string}}
 */
export const getEnergyBand = (score) => {
  const normalized = clamp(Number(score) || 0, 0, 100);
  return (
    ENERGY_BANDS.find((band) => normalized >= band.minScore) || ENERGY_BANDS[3]
  );
};

/**
 * Returns the letter grade for a 0–100 energy score (A+ through D).
 * @param {number} score
 * @returns {{grade: string, minScore: number, label: string}}
 */
export const getEnergyGrade = (score) => {
  const normalized = clamp(Number(score) || 0, 0, 100);
  return (
    GRADE_SCALE.find((entry) => normalized >= entry.minScore) || GRADE_SCALE[5]
  );
};

/**
 * Formats minutes-after-midnight as a 12-hour clock string.
 * @param {number} minutes
 * @returns {string}
 */
export const formatClock = (minutes) => {
  const normalized = ((round(minutes) % 1440) + 1440) % 1440;
  const hour = Math.floor(normalized / 60);
  const minute = normalized % 60;
  const suffix = hour >= 12 ? "PM" : "AM";
  const displayHour = hour % 12 === 0 ? 12 : hour % 12;
  return `${displayHour}:${pad(minute)} ${suffix}`;
};

/**
 * Formats a forecast hour as a 12-hour label (e.g. 8 → "8 AM", 13 → "1 PM").
 * @param {number} hour
 * @returns {string}
 */
export const formatHourLabel = (hour) => {
  const suffix = hour >= 12 ? "PM" : "AM";
  const displayHour = hour % 12 === 0 ? 12 : hour % 12;
  return `${displayHour} ${suffix}`;
};

/**
 * Parses a HH:MM string into minutes after midnight.
 * @param {string} value
 * @returns {number|null}
 */
export const timeToMinutes = (value) => {
  if (typeof value !== "string") return null;
  const match = /^(\d{1,2}):(\d{2})$/.exec(value.trim());
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours > 23 || minutes > 59) return null;
  return hours * 60 + minutes;
};

/**
 * Converts a stored Date to the meeting's calendar key.
 *
 * Meetings created from the schedule form store the picked date as UTC
 * midnight (`new Date("2026-12-14")`) next to a wall-clock `time` string.
 * Shifting those by the viewer's offset would move every U.S. meeting to the
 * previous day, so exact-midnight values are treated as calendar dates.
 * Real instants (anything with a non-zero UTC time) are converted with the
 * caller's offset.
 *
 * @param {Date|string} date
 * @param {number} timezoneOffset Minutes east of UTC (e.g. IST = 330).
 * @returns {string} YYYY-MM-DD
 */
export const getLocalDateKey = (date, timezoneOffset = 0) => {
  const parsed = new Date(date);
  const isCalendarDate =
    parsed.getUTCHours() === 0 &&
    parsed.getUTCMinutes() === 0 &&
    parsed.getUTCSeconds() === 0 &&
    parsed.getUTCMilliseconds() === 0;
  const shifted = isCalendarDate
    ? parsed
    : new Date(parsed.getTime() + Number(timezoneOffset || 0) * 60000);
  return `${shifted.getUTCFullYear()}-${pad(shifted.getUTCMonth() + 1)}-${pad(
    shifted.getUTCDate(),
  )}`;
};

/**
 * Picks a start time for a meeting. The explicit `time` field wins; otherwise
 * the timestamp's local time is used, falling back to 9 AM for date-only rows.
 * @param {object} meeting
 * @param {number} timezoneOffset
 * @returns {number} minutes after midnight
 */
export const getMeetingStartMinutes = (meeting, timezoneOffset = 0) => {
  const parsed = timeToMinutes(meeting?.time);
  if (parsed !== null) return parsed;

  if (meeting?.date) {
    const shifted = new Date(
      new Date(meeting.date).getTime() + Number(timezoneOffset || 0) * 60000,
    );
    const hours = shifted.getUTCHours();
    const minutes = shifted.getUTCMinutes();
    if (hours !== 0 || minutes !== 0) {
      return hours * 60 + minutes;
    }
  }

  return 9 * 60;
};

/**
 * Classifies a meeting using title/description/tags keywords, then falls back
 * to the Meeting model's `meetingType` enum.
 * @param {object} meeting
 * @returns {object} catalog entry
 */
export const classifyMeetingType = (meeting = {}) => {
  const haystack = [
    meeting.title,
    meeting.description,
    ...(Array.isArray(meeting.tags) ? meeting.tags : []),
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();

  if (haystack) {
    for (const type of MEETING_TYPES) {
      if (type.keywords.some((keyword) => haystack.includes(keyword))) {
        return type;
      }
    }
  }

  const mappedId = MODEL_TYPE_MAP[meeting.meetingType];
  return (
    MEETING_TYPES.find((type) => type.id === mappedId) ||
    MEETING_TYPES[MEETING_TYPES.length - 1]
  );
};

/**
 * Normalizes a Meeting document into the shape the energy model expects.
 * @param {object} meeting
 * @param {number} timezoneOffset
 * @returns {object}
 */
export const normalizeMeeting = (meeting, timezoneOffset = 0) => {
  const startMinutes = getMeetingStartMinutes(meeting, timezoneOffset);
  const durationMinutes = Math.max(5, Number(meeting?.duration) || 30);
  const participants = Math.max(
    1,
    Array.isArray(meeting?.participants) ? meeting.participants.length : 1,
  );
  const type = classifyMeetingType(meeting);

  return {
    id: String(
      meeting?._id || meeting?.id || `${startMinutes}-${durationMinutes}`,
    ),
    title: meeting?.title || "Untitled meeting",
    date: meeting?.date || null,
    startMinutes,
    endMinutes: startMinutes + durationMinutes,
    startTime: formatClock(startMinutes),
    endTime: formatClock(startMinutes + durationMinutes),
    durationMinutes,
    participantCount: participants,
    type,
    isBackToBack: false,
    backToBackCount: 0,
    gapMinutesBefore: null,
  };
};

/**
 * Flags meetings whose gap is under 15 minutes. Overlaps also count as
 * back-to-back. The flag is applied to both sides of the pair so either
 * meeting card explains the load.
 * @param {Array<object>} meetings
 * @returns {Array<object>}
 */
export const detectBackToBack = (meetings) => {
  const sorted = [...meetings].sort((a, b) => a.startMinutes - b.startMinutes);
  const annotated = sorted.map((meeting) => ({
    ...meeting,
    isBackToBack: false,
    backToBackCount: 0,
    gapMinutesBefore: null,
  }));

  for (let index = 1; index < annotated.length; index += 1) {
    const previous = annotated[index - 1];
    const current = annotated[index];
    const gap = current.startMinutes - previous.endMinutes;
    current.gapMinutesBefore = gap;

    if (gap < BACK_TO_BACK_GAP_MINUTES) {
      current.isBackToBack = true;
      current.backToBackCount += 1;
      previous.isBackToBack = true;
      previous.backToBackCount += 1;
    }
  }

  return annotated;
};

/**
 * Calculates a meeting's energy cost and the six factor contributions.
 * @param {object} meeting normalized meeting
 * @param {number} dayIndex 0 = Monday
 * @returns {{cost: number, factors: Array<object>}}
 */
export const calculateMeetingCost = (meeting, dayIndex) => {
  const startHour = Math.floor(meeting.startMinutes / 60);
  const durationScore = clamp(
    ((meeting.durationMinutes - 15) / 105) * 100,
    0,
    100,
  );
  const timeOfDayScore =
    TIME_OF_DAY_SCORES[startHour] ?? (startHour < 8 ? 30 : 90);
  const backToBackScore =
    meeting.backToBackCount >= 2 ? 100 : meeting.backToBackCount === 1 ? 65 : 0;
  const participantScore = clamp(
    ((meeting.participantCount - 1) / 19) * 100,
    0,
    100,
  );
  const meetingTypeScore = clamp(meeting.type?.energyImpact ?? 35, 0, 100);
  const dayOfWeekScore = DAY_OF_WEEK_SCORES[dayIndex] ?? 35;

  const scores = {
    duration: durationScore,
    timeOfDay: timeOfDayScore,
    backToBack: backToBackScore,
    participantCount: participantScore,
    meetingType: meetingTypeScore,
    dayOfWeek: dayOfWeekScore,
  };

  const factors = ENERGY_FACTORS.map((factor) => {
    const score = round(scores[factor.id] || 0);
    return {
      ...factor,
      score,
      contribution: Number((score * factor.weight).toFixed(1)),
    };
  });

  const weightedScore = factors.reduce(
    (total, factor) => total + factor.score * factor.weight,
    0,
  );

  return {
    cost: round(weightedScore * COST_SCALE),
    factors,
  };
};

/**
 * Builds the 13-point hourly forecast. Meeting cost is distributed across
 * the minutes each meeting overlaps, so a 90-minute meeting lowers two or
 * three hourly points rather than one.
 * @param {Array<object>} meetings
 * @returns {Array<object>}
 */
export const buildHourlyForecast = (meetings) => {
  const drainByHour = FORECAST_HOURS.map(() => 0);

  meetings.forEach((meeting) => {
    const duration = Math.max(1, meeting.durationMinutes);
    FORECAST_HOURS.forEach((hour, index) => {
      const hourStart = hour * 60;
      const hourEnd = hourStart + 60;
      const overlap = Math.max(
        0,
        Math.min(meeting.endMinutes, hourEnd) -
          Math.max(meeting.startMinutes, hourStart),
      );
      if (overlap > 0) {
        drainByHour[index] += (overlap / duration) * meeting.energyCost;
      }
    });
  });

  return FORECAST_HOURS.map((hour, index) => {
    const energy = clamp(
      round(CIRCADIAN_BASELINE[index] - drainByHour[index]),
      0,
      100,
    );
    const band = getEnergyBand(energy);
    const meetingsAtHour = meetings
      .filter(
        (meeting) =>
          meeting.startMinutes < (hour + 1) * 60 &&
          meeting.endMinutes > hour * 60,
      )
      .map((meeting) => meeting.id);

    return {
      hour,
      label: formatHourLabel(hour),
      energy,
      band: band.id,
      bandLabel: band.label,
      color: band.color,
      meetingCount: meetingsAtHour.length,
      meetingIds: meetingsAtHour,
    };
  });
};

/**
 * Averages hourly energy across a window.
 * @param {Array<object>} hourly
 * @param {number} startHour
 * @param {number} endHour inclusive
 * @returns {number}
 */
const averageWindow = (hourly, startHour, endHour) => {
  const values = hourly
    .filter((point) => point.hour >= startHour && point.hour <= endHour)
    .map((point) => point.energy);
  if (values.length === 0) return 0;
  return round(
    values.reduce((total, value) => total + value, 0) / values.length,
  );
};

/**
 * Morning / afternoon / evening breakdown.
 * @param {Array<object>} hourly
 * @param {Array<object>} meetings
 * @returns {object}
 */
export const buildTimeOfDayBreakdown = (hourly, meetings) => {
  const windows = [
    {
      id: "morning",
      label: "Morning",
      range: "8 AM – 12 PM",
      startHour: 8,
      endHour: 11,
    },
    {
      id: "afternoon",
      label: "Afternoon",
      range: "12 PM – 5 PM",
      startHour: 12,
      endHour: 16,
    },
    {
      id: "evening",
      label: "Evening",
      range: "5 PM – 8 PM",
      startHour: 17,
      endHour: 20,
    },
  ];

  return windows.reduce((result, window) => {
    const averageEnergy = averageWindow(
      hourly,
      window.startHour,
      window.endHour,
    );
    const band = getEnergyBand(averageEnergy);
    const windowMeetings = meetings.filter((meeting) => {
      const meetingHour = Math.floor(meeting.startMinutes / 60);
      return meetingHour >= window.startHour && meetingHour <= window.endHour;
    });

    result[window.id] = {
      id: window.id,
      label: window.label,
      range: window.range,
      averageEnergy,
      color: band.color,
      band: band.id,
      bandLabel: band.label,
      meetingCount: windowMeetings.length,
      drain: clamp(
        round(
          windowMeetings.reduce(
            (total, meeting) => total + meeting.energyCost,
            0,
          ),
        ),
        0,
        100,
      ),
    };
    return result;
  }, {});
};

/**
 * Aggregates factor scores across the day. `share` explains what fraction
 * of the day's weighted drain each factor produced.
 * @param {Array<object>} meetings
 * @returns {Array<object>}
 */
export const buildFactorBreakdown = (meetings) => {
  const contributionTotals = {};
  const scoreTotals = {};

  ENERGY_FACTORS.forEach((factor) => {
    contributionTotals[factor.id] = 0;
    scoreTotals[factor.id] = 0;
  });

  meetings.forEach((meeting) => {
    meeting.factors.forEach((factor) => {
      contributionTotals[factor.id] += factor.contribution;
      scoreTotals[factor.id] += factor.score;
    });
  });

  const totalContribution = Object.values(contributionTotals).reduce(
    (total, value) => total + value,
    0,
  );

  return ENERGY_FACTORS.map((factor) => ({
    ...factor,
    averageScore:
      meetings.length > 0 ? round(scoreTotals[factor.id] / meetings.length) : 0,
    share:
      totalContribution > 0
        ? round((contributionTotals[factor.id] / totalContribution) * 100)
        : 0,
  }));
};

/**
 * Selects all eight tips and marks the ones that match the selected day.
 * @param {object} day
 * @returns {Array<object>}
 */
export const buildEnergyTips = (day) => {
  return ENERGY_TIPS.map((tip) => ({
    id: tip.id,
    icon: tip.icon,
    title: tip.title,
    description: tip.description,
    impact: tip.impact,
    recommended: Boolean(tip.matches(day)),
  }));
};

/**
 * Builds one weekday's forecast.
 * @param {object} options
 * @param {Array<object>} options.rawMeetings Meeting documents for this day
 * @param {number} options.dayIndex 0 = Monday
 * @param {string} options.dateISO YYYY-MM-DD
 * @param {number} [options.timezoneOffset]
 * @returns {object}
 */
export const buildDayForecast = ({
  rawMeetings = [],
  dayIndex,
  dateISO,
  timezoneOffset = 0,
}) => {
  const workday = WORKDAYS[dayIndex] || WORKDAYS[0];
  const normalized = rawMeetings
    .map((meeting) => normalizeMeeting(meeting, timezoneOffset))
    .sort((a, b) => a.startMinutes - b.startMinutes);
  const annotated = detectBackToBack(normalized);

  const meetings = annotated
    .map((meeting) => {
      const { cost, factors } = calculateMeetingCost(meeting, dayIndex);
      return {
        ...meeting,
        energyCost: cost,
        factors,
      };
    })
    .sort((a, b) => a.startMinutes - b.startMinutes);

  const hourly = buildHourlyForecast(meetings);
  const totalEnergyDrain = clamp(
    round(meetings.reduce((total, meeting) => total + meeting.energyCost, 0)),
    0,
    100,
  );
  const overallEnergyScore = clamp(100 - totalEnergyDrain, 0, 100);
  const grade = getEnergyGrade(overallEnergyScore);
  const band = getEnergyBand(overallEnergyScore);
  const timeOfDay = buildTimeOfDayBreakdown(hourly, meetings);
  const averageEnergy = round(
    hourly.reduce((total, point) => total + point.energy, 0) / hourly.length,
  );
  const peakHour = hourly.reduce(
    (best, point) => (point.energy > best.energy ? point : best),
    hourly[0],
  );
  const lowestHour = hourly.reduce(
    (worst, point) => (point.energy < worst.energy ? point : worst),
    hourly[0],
  );

  const day = {
    dayIndex,
    dayName: workday.name,
    shortName: workday.shortName,
    date: dateISO,
    meetingCount: meetings.length,
    totalMeetingMinutes: meetings.reduce(
      (total, meeting) => total + meeting.durationMinutes,
      0,
    ),
    totalEnergyDrain,
    overallEnergyScore,
    averageEnergy,
    grade,
    band,
    backToBackCount:
      meetings.reduce(
        (count, meeting) => count + (meeting.isBackToBack ? 1 : 0),
        0,
      ) / 2,
    backToBackMeetingCount: meetings.filter((meeting) => meeting.isBackToBack)
      .length,
    statusMeetingCount: meetings.filter(
      (meeting) => meeting.type.id === "status",
    ).length,
    longMeetingCount: meetings.filter(
      (meeting) => meeting.durationMinutes >= 50,
    ).length,
    peakHour,
    lowestHour,
    hourly,
    timeOfDay,
    meetings,
    factors: [],
    tips: [],
  };

  day.backToBackCount = Math.max(0, Math.round(day.backToBackCount));
  day.factors = buildFactorBreakdown(meetings);
  day.tips = buildEnergyTips(day);

  return day;
};

/**
 * Resolves a YYYY-MM-DD week start to local midnight. Invalid or missing
 * values fall back to the current week's Monday.
 * @param {string} [weekStart]
 * @returns {Date}
 */
export const resolveWeekStart = (weekStart) => {
  if (typeof weekStart === "string") {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(weekStart.trim());
    if (match) {
      const year = Number(match[1]);
      const month = Number(match[2]) - 1;
      const day = Number(match[3]);
      const parsed = new Date(year, month, day);
      if (
        !Number.isNaN(parsed.getTime()) &&
        parsed.getFullYear() === year &&
        parsed.getMonth() === month &&
        parsed.getDate() === day
      ) {
        return parsed;
      }
    }
  }

  const now = new Date();
  const dayOfWeek = now.getDay();
  const diff = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() + diff);
};

/**
 * Builds a Monday–Friday forecast from a list of meeting documents.
 * @param {object} options
 * @param {Date|string} [options.weekStart]
 * @param {Array<object>} [options.meetings]
 * @param {number} [options.timezoneOffset]
 * @returns {object}
 */
export const buildWeekForecast = ({
  weekStart,
  meetings = [],
  timezoneOffset = 0,
}) => {
  const start = resolveWeekStart(
    weekStart instanceof Date ? format(weekStart, "yyyy-MM-dd") : weekStart,
  );

  const meetingsByDate = new Map();
  meetings.forEach((meeting) => {
    if (!meeting?.date) return;
    const key = getLocalDateKey(meeting.date, timezoneOffset);
    if (!meetingsByDate.has(key)) meetingsByDate.set(key, []);
    meetingsByDate.get(key).push(meeting);
  });

  const days = WORKDAYS.map((workday) => {
    const date = addDays(start, workday.index);
    const dateISO = format(date, "yyyy-MM-dd");
    return buildDayForecast({
      rawMeetings: meetingsByDate.get(dateISO) || [],
      dayIndex: workday.index,
      dateISO,
      timezoneOffset,
    });
  });

  const weekEnd = format(addDays(start, 4), "yyyy-MM-dd");

  return {
    weekStart: format(start, "yyyy-MM-dd"),
    weekEnd,
    generatedAt: new Date().toISOString(),
    timezoneOffset,
    meetingCount: meetings.length,
    days,
  };
};

/**
 * Fetches the authenticated user's meetings for a week and builds the
 * forecast. The query is scoped to the user's own schedule and organization.
 * @param {object} options
 * @param {string} options.userId
 * @param {string} [options.userEmail]
 * @param {string|null} [options.organizationId]
 * @param {string} [options.weekStart]
 * @param {number} [options.timezoneOffset]
 * @returns {Promise<object>}
 */
export const fetchMeetingEnergyForecast = async ({
  userId,
  userEmail,
  organizationId = null,
  weekStart,
  timezoneOffset = 0,
}) => {
  const start = resolveWeekStart(weekStart);
  const end = addDays(start, 7);

  // The week is sent in the user's local calendar. Shift the query window by
  // their offset and widen it by a day on each side: the date field mixes
  // calendar dates (UTC midnight) and timestamps, so the exact boundary is
  // resolved by getLocalDateKey during grouping instead of by the query.
  const rangeStart = new Date(
    start.getTime() - Number(timezoneOffset || 0) * 60000 - 24 * 60 * 60000,
  );
  const rangeEnd = new Date(
    end.getTime() - Number(timezoneOffset || 0) * 60000 + 24 * 60 * 60000,
  );

  const personalScope = [
    { uploadedBy: userId },
    { "participants.user": userId },
  ];
  if (userEmail) {
    personalScope.push({ "participants.email": userEmail });
  }

  const query = {
    $or: personalScope,
    date: { $gte: rangeStart, $lt: rangeEnd },
    deletedAt: null,
    archived: { $ne: true },
  };

  if (organizationId) {
    query.organization = organizationId;
  }

  const meetings = await Meeting.find(query)
    .select(
      "title description date time duration participants meetingType tags organization uploadedBy",
    )
    .lean();

  return buildWeekForecast({
    weekStart: format(start, "yyyy-MM-dd"),
    meetings,
    timezoneOffset,
  });
};
