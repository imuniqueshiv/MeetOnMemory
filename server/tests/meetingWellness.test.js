import { jest } from "@jest/globals";
import mongoose from "mongoose";
import Meeting from "../models/meetingModel.js";
import MeetingCostConfig from "../models/meetingCostConfigModel.js";
import MeetingSeries from "../models/meetingSeriesModel.js";
import {
  analyzeWellnessMeeting,
  buildDailyLoad,
  buildWellnessReport,
  fetchMeetingWellnessReport,
  getWellnessConfig,
} from "../services/meetingWellnessService.js";

const makeMeeting = (overrides = {}) => ({
  _id: new mongoose.Types.ObjectId().toString(),
  title: "Weekly sync",
  date: new Date("2026-03-02T09:00:00.000Z"),
  time: "09:00",
  duration: 60,
  meetingType: "internal",
  participants: [
    { name: "Alice", email: "alice@example.com" },
    { name: "Bob", email: "bob@example.com" },
  ],
  ...overrides,
});

const CONFIG = {
  defaultHourlyRate: 50,
  currency: "USD",
  memberRateOverrides: [{ email: "Alice@Example.com", hourlyRate: 100 }],
  includePreparationTime: false,
  prepTimeMultiplier: 1.5,
};

describe("Meeting Wellness Dashboard service (#2516)", () => {
  it("calculates duration-based meeting cost using participant hourly rates", () => {
    const config = getWellnessConfig(CONFIG);
    const result = analyzeWellnessMeeting(makeMeeting(), config);

    expect(result.participantCount).toBe(2);
    expect(result.durationMinutes).toBe(60);
    expect(result.participantMinutes).toBe(120);
    expect(result.participantHours).toBe(2);
    expect(result.participants[0].hourlyRate).toBe(100);
    expect(result.participants[1].hourlyRate).toBe(50);
    expect(result.cost).toBe(150);
    expect(result.averageHourlyRate).toBe(75);
  });

  it("applies the preparation time multiplier when enabled", () => {
    const result = analyzeWellnessMeeting(makeMeeting(), {
      ...CONFIG,
      includePreparationTime: true,
      prepTimeMultiplier: 1.5,
    });

    // 90 effective minutes: Alice 100 * 1.5h + Bob 50 * 1.5h = 225
    expect(result.cost).toBe(225);
  });

  it("defaults to one participant when a meeting has no attendee list", () => {
    const result = analyzeWellnessMeeting(
      makeMeeting({ participants: [] }),
      CONFIG,
    );

    expect(result.participantCount).toBe(1);
    expect(result.cost).toBe(50);
    expect(result.participantMinutes).toBe(60);
  });

  it("reports totals, cost rates and recurring projections", () => {
    const seriesId = new mongoose.Types.ObjectId();
    const series = {
      _id: seriesId,
      title: "Weekly sync",
      recurrencePattern: "weekly",
    };
    const meetings = [
      makeMeeting({
        series: seriesId,
        date: new Date("2026-03-02T09:00:00.000Z"),
      }),
      makeMeeting({
        series: seriesId,
        date: new Date("2026-03-09T09:00:00.000Z"),
      }),
    ];

    const report = buildWellnessReport({
      meetings,
      series: [series],
      config: CONFIG,
      startDate: new Date("2026-03-01T00:00:00.000Z"),
      endDate: new Date("2026-03-31T00:00:00.000Z"),
    });

    expect(report.totalMeetings).toBe(2);
    expect(report.totalMeetingMinutes).toBe(120);
    expect(report.totalMeetingHours).toBe(2);
    expect(report.totalParticipantMinutes).toBe(240);
    expect(report.totalParticipantHours).toBe(4);
    expect(report.totalMeetingCost).toBe(300);
    expect(report.costPerParticipant).toBe(75);
    expect(report.costPerMinute).toBe(2.5);
    expect(report.costPerHour).toBe(150);
    expect(report.participantTime.uniqueParticipants).toBe(2);
    expect(report.participantTime.byParticipant[0]).toMatchObject({
      name: "Alice",
      totalMeetings: 2,
      totalMinutes: 120,
      totalHours: 2,
      totalCost: 200,
    });

    expect(report.recurringProjections.recurringMeetingCount).toBe(1);
    expect(report.recurringProjections.series[0]).toMatchObject({
      title: "Weekly sync",
      recurrencePattern: "weekly",
      occurrencesInRange: 2,
      averageOccurrenceCost: 150,
      projectedMonthlyCost: 649.5,
      projectedAnnualCost: 7800,
    });
    expect(report.cost.byMonth).toEqual([
      { month: "2026-03", label: "Mar 2026", cost: 300 },
    ]);
  });

  it("flags back-to-back meetings under a 15 minute gap", () => {
    const entries = [
      analyzeWellnessMeeting(makeMeeting({ time: "09:00" }), CONFIG),
      analyzeWellnessMeeting(
        makeMeeting({
          time: "10:05",
          title: "Follow-up",
          date: new Date("2026-03-02T10:05:00.000Z"),
        }),
        CONFIG,
      ),
    ];

    const { days, totalBackToBack } = buildDailyLoad(entries);

    expect(totalBackToBack).toBe(2);
    expect(days).toHaveLength(1);
    expect(days[0].totalMinutes).toBe(120);
    expect(days[0].backToBackCount).toBe(2);
    expect(days[0].meetings.map((entry) => entry.isBackToBack)).toEqual([
      true,
      true,
    ]);
    expect(days[0].meetings[1].gapMinutesBefore).toBe(5);
  });

  it("does not flag meetings with a 15 minute or longer gap as back-to-back", () => {
    const entries = [
      analyzeWellnessMeeting(makeMeeting({ time: "09:00" }), CONFIG),
      analyzeWellnessMeeting(
        makeMeeting({
          time: "10:15",
          date: new Date("2026-03-02T10:15:00.000Z"),
        }),
        CONFIG,
      ),
    ];

    const { days, totalBackToBack } = buildDailyLoad(entries);

    expect(totalBackToBack).toBe(0);
    expect(days[0].meetings.every((entry) => !entry.isBackToBack)).toBe(true);
  });

  it("computes fatigue, burnout risk, meeting load, frequency and insights", () => {
    const meetings = [
      makeMeeting({
        time: "09:00",
        date: new Date("2026-03-02T09:00:00.000Z"),
      }),
      makeMeeting({
        title: "Planning",
        time: "10:00",
        date: new Date("2026-03-02T10:00:00.000Z"),
      }),
      makeMeeting({
        title: "Review",
        time: "11:00",
        date: new Date("2026-03-02T11:00:00.000Z"),
      }),
      makeMeeting({
        title: "Retro",
        time: "12:00",
        date: new Date("2026-03-02T12:00:00.000Z"),
      }),
    ];

    const report = buildWellnessReport({
      meetings,
      config: CONFIG,
      startDate: new Date("2026-03-01T00:00:00.000Z"),
      endDate: new Date("2026-03-31T00:00:00.000Z"),
    });

    expect(report.totalMeetings).toBe(4);
    expect(report.meetingLoad.totalMeetingMinutes).toBe(240);
    expect(report.meetingLoad.peakDayMeetingMinutes).toBe(240);
    expect(report.meetingLoad.backToBackCount).toBe(4);
    expect(report.meetingLoad.averageParticipantsPerMeeting).toBe(2);
    expect(report.meetingFrequency.totalMeetings).toBe(4);
    expect(report.meetingFrequency.byWeekday[1]).toMatchObject({
      name: "Monday",
      meetingCount: 4,
      totalMinutes: 240,
    });
    expect(report.meetingFatigue.score).toBeGreaterThanOrEqual(60);
    expect(report.meetingFatigue.factors).toHaveLength(5);
    expect(report.wellnessScore).toBe(100 - report.meetingFatigue.score);
    expect(report.burnoutRiskScore).toBeGreaterThan(0);
    expect(["moderate", "high", "critical"]).toContain(
      report.burnoutRisk.level,
    );
    expect(report.insights.map((insight) => insight.id)).toEqual(
      expect.arrayContaining(["heavy-day", "back-to-back", "protect-focus"]),
    );
    expect(report.charts.dailyLoad[0]).toMatchObject({
      date: "2026-03-02",
      totalMinutes: 240,
    });
  });

  it("returns a helpful empty state when there are no meetings", () => {
    const report = buildWellnessReport({ meetings: [], config: CONFIG });

    expect(report.totalMeetings).toBe(0);
    expect(report.totalMeetingCost).toBe(0);
    expect(report.fatigueScore).toBe(0);
    expect(report.wellnessScore).toBe(100);
    expect(report.recurringProjections.series).toEqual([]);
    expect(report.insights[0].id).toBe("no-meetings");
  });

  it("queries only the authorized organization and its cost config", async () => {
    const orgId = new mongoose.Types.ObjectId().toString();
    const meetings = [makeMeeting()];
    const select = jest.fn().mockReturnValue({
      lean: jest.fn().mockResolvedValue(meetings),
    });
    const find = jest.spyOn(Meeting, "find").mockReturnValue({ select });
    const configFindOne = jest
      .spyOn(MeetingCostConfig, "findOne")
      .mockReturnValue({
        lean: jest.fn().mockResolvedValue(CONFIG),
      });
    const seriesFind = jest.spyOn(MeetingSeries, "find").mockReturnValue({
      lean: jest.fn().mockResolvedValue([]),
    });

    try {
      const report = await fetchMeetingWellnessReport({
        userId: new mongoose.Types.ObjectId().toString(),
        organizationId: orgId,
        startDate: "2026-03-01",
        endDate: "2026-03-31",
      });

      expect(report.totalMeetings).toBe(1);
      expect(find).toHaveBeenCalledWith(
        expect.objectContaining({
          organization: new mongoose.Types.ObjectId(orgId),
        }),
      );
      expect(configFindOne).toHaveBeenCalledWith({
        organization: new mongoose.Types.ObjectId(orgId),
      });
      expect(seriesFind).toHaveBeenCalledWith({
        organization: new mongoose.Types.ObjectId(orgId),
      });
    } finally {
      find.mockRestore();
      configFindOne.mockRestore();
      seriesFind.mockRestore();
    }
  });

  it("scopes the report to the signed-in user when no organization is provided", async () => {
    const userId = new mongoose.Types.ObjectId().toString();
    const select = jest.fn().mockReturnValue({
      lean: jest.fn().mockResolvedValue([]),
    });
    const find = jest.spyOn(Meeting, "find").mockReturnValue({ select });

    try {
      await fetchMeetingWellnessReport({ userId });

      const query = find.mock.calls[0][0];
      expect(query.organization).toBeUndefined();
      expect(query.$or).toEqual([
        { uploadedBy: userId },
        { "participants.user": userId },
        { "participants.email": userId },
      ]);
    } finally {
      find.mockRestore();
    }
  });
});
