import { jest } from "@jest/globals";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import mongoose from "mongoose";
import Meeting from "../models/meetingModel.js";
import {
  ENERGY_FACTORS,
  ENERGY_TIPS,
  FORECAST_HOURS,
  buildDayForecast,
  buildWeekForecast,
  fetchMeetingEnergyForecast,
  getEnergyBand,
  getEnergyGrade,
  getLocalDateKey,
} from "../services/meetingEnergyService.js";

const __dirname = dirname(fileURLToPath(import.meta.url));

const makeMeeting = (overrides = {}) => ({
  _id: new mongoose.Types.ObjectId().toString(),
  title: "Sprint planning",
  description: "",
  date: new Date(2026, 11, 14),
  time: "09:00",
  duration: 60,
  participants: [{ name: "Alice" }, { name: "Bob" }],
  meetingType: "internal",
  tags: [],
  organization: null,
  uploadedBy: null,
  ...overrides,
});

describe("Meeting energy scoring model", () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("keeps factor weights at 1.0 and ships all eight tips", () => {
    const totalWeight = ENERGY_FACTORS.reduce(
      (total, factor) => total + factor.weight,
      0,
    );

    expect(totalWeight).toBeCloseTo(1, 5);
    expect(ENERGY_FACTORS).toHaveLength(6);
    expect(ENERGY_TIPS).toHaveLength(8);
    expect(FORECAST_HOURS[0]).toBe(8);
    expect(FORECAST_HOURS[FORECAST_HOURS.length - 1]).toBe(20);
  });

  it("maps scores to the documented A+–D grades and colour bands", () => {
    expect(getEnergyGrade(95).grade).toBe("A+");
    expect(getEnergyGrade(85).grade).toBe("A");
    expect(getEnergyGrade(75).grade).toBe("B+");
    expect(getEnergyGrade(65).grade).toBe("B");
    expect(getEnergyGrade(55).grade).toBe("C");
    expect(getEnergyGrade(20).grade).toBe("D");

    expect(getEnergyBand(80).id).toBe("high");
    expect(getEnergyBand(79).id).toBe("moderate");
    expect(getEnergyBand(60).id).toBe("moderate");
    expect(getEnergyBand(59).id).toBe("low");
    expect(getEnergyBand(40).id).toBe("low");
    expect(getEnergyBand(39).id).toBe("critical");
  });

  it("builds a day where the gauge, grade, drain and hourly chart agree", () => {
    const day = buildDayForecast({
      rawMeetings: [makeMeeting()],
      dayIndex: 0,
      dateISO: "2026-12-14",
    });

    expect(day.meetings).toHaveLength(1);
    expect(day.meetings[0].energyCost).toBeGreaterThan(0);
    expect(day.meetings[0].factors).toHaveLength(6);
    expect(day.hourly).toHaveLength(13);
    expect(day.tips).toHaveLength(8);
    expect(day.overallEnergyScore).toBe(100 - day.totalEnergyDrain);
    expect(day.grade.grade).toBe(getEnergyGrade(day.overallEnergyScore).grade);
    expect(day.band.id).toBe(getEnergyBand(day.overallEnergyScore).id);
    expect(day.peakHour.energy).toBeGreaterThanOrEqual(day.lowestHour.energy);
  });

  it("flags meetings with gaps under 15 minutes on both sides", () => {
    const day = buildDayForecast({
      rawMeetings: [
        makeMeeting({ time: "09:00", duration: 60 }),
        makeMeeting({
          title: "Status sync",
          time: "10:10",
          duration: 50,
          participants: [{ name: "Alice" }, { name: "Bob" }, { name: "Cara" }],
        }),
      ],
      dayIndex: 0,
      dateISO: "2026-12-14",
    });

    expect(day.meetings[0].isBackToBack).toBe(true);
    expect(day.meetings[1].isBackToBack).toBe(true);
    expect(day.meetings[1].gapMinutesBefore).toBe(10);
    expect(day.backToBackMeetingCount).toBe(2);
  });

  it("does not flag a 15-minute gap as back-to-back", () => {
    const day = buildDayForecast({
      rawMeetings: [
        makeMeeting({ time: "09:00", duration: 60 }),
        makeMeeting({ title: "Review", time: "10:15", duration: 45 }),
      ],
      dayIndex: 0,
      dateISO: "2026-12-14",
    });

    expect(day.meetings[1].gapMinutesBefore).toBe(15);
    expect(day.meetings.every((meeting) => !meeting.isBackToBack)).toBe(true);
    expect(day.backToBackMeetingCount).toBe(0);
  });

  it("distributes a long meeting's drain across every hour it overlaps", () => {
    const baseline = buildDayForecast({
      rawMeetings: [],
      dayIndex: 0,
      dateISO: "2026-12-14",
    });
    const withMeeting = buildDayForecast({
      rawMeetings: [makeMeeting({ time: "09:00", duration: 90 })],
      dayIndex: 0,
      dateISO: "2026-12-14",
    });

    const energyAt = (day, hour) =>
      day.hourly.find((point) => point.hour === hour).energy;

    expect(energyAt(withMeeting, 9)).toBeLessThan(energyAt(baseline, 9));
    expect(energyAt(withMeeting, 10)).toBeLessThan(energyAt(baseline, 10));
    // The 90-minute meeting ends at 10:30, so 11 AM is untouched.
    expect(energyAt(withMeeting, 11)).toBe(energyAt(baseline, 11));
  });

  it("marks schedule-aware tips as recommended for a busy day", () => {
    const day = buildDayForecast({
      rawMeetings: [
        makeMeeting({ time: "09:00", duration: 60 }),
        makeMeeting({ title: "Status update", time: "10:05", duration: 30 }),
        makeMeeting({ title: "1:1 with Alice", time: "11:00", duration: 30 }),
      ],
      dayIndex: 0,
      dateISO: "2026-12-14",
    });

    const tipsById = Object.fromEntries(day.tips.map((tip) => [tip.id, tip]));

    expect(day.tips).toHaveLength(8);
    expect(tipsById.buffers.recommended).toBe(true);
    expect(tipsById["async-status"].recommended).toBe(true);
  });

  it("keeps date-only meetings on their calendar day in western timezones", () => {
    expect(getLocalDateKey(new Date("2026-12-14T00:00:00Z"), -480)).toBe(
      "2026-12-14",
    );
    expect(getLocalDateKey(new Date("2026-12-15T04:00:00Z"), -480)).toBe(
      "2026-12-14",
    );

    const week = buildWeekForecast({
      weekStart: "2026-12-14",
      timezoneOffset: -480,
      meetings: [
        makeMeeting({ date: new Date("2026-12-14T00:00:00Z"), time: "09:00" }),
      ],
    });

    expect(week.days[0].meetingCount).toBe(1);
    expect(week.days[1].meetingCount).toBe(0);
  });
});

describe("fetchMeetingEnergyForecast", () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("queries only the caller's meetings and returns a Mon–Fri forecast", async () => {
    const meetings = [
      makeMeeting({
        date: new Date("2026-12-14T09:00:00Z"),
        time: "09:00",
      }),
      makeMeeting({
        date: new Date("2026-12-15T14:00:00Z"),
        time: "14:00",
        title: "Roadmap review",
      }),
    ];

    const lean = jest.fn().mockResolvedValue(meetings);
    const select = jest.fn().mockReturnValue({ lean });
    const find = jest.spyOn(Meeting, "find").mockReturnValue({ select });

    const forecast = await fetchMeetingEnergyForecast({
      userId: "user-1",
      userEmail: "user@example.com",
      organizationId: "org-1",
      weekStart: "2026-12-14",
      timezoneOffset: 0,
    });

    expect(forecast.weekStart).toBe("2026-12-14");
    expect(forecast.weekEnd).toBe("2026-12-18");
    expect(forecast.meetingCount).toBe(2);
    expect(forecast.days).toHaveLength(5);
    expect(forecast.days[0].meetingCount).toBe(1);
    expect(forecast.days[1].meetingCount).toBe(1);
    expect(forecast.days[2].meetingCount).toBe(0);

    const query = find.mock.calls[0][0];
    expect(query.organization).toBe("org-1");
    expect(query.$or).toEqual(
      expect.arrayContaining([
        { uploadedBy: "user-1" },
        { "participants.user": "user-1" },
        { "participants.email": "user@example.com" },
      ]),
    );
    expect(query.date.$gte).toBeInstanceOf(Date);
    expect(query.date.$lt).toBeInstanceOf(Date);
    // The widened window still includes a Monday 00:00 UTC calendar date.
    expect(query.date.$gte.getTime()).toBeLessThanOrEqual(
      new Date("2026-12-14T00:00:00Z").getTime(),
    );
    expect(query.date.$lt.getTime()).toBeGreaterThan(
      new Date("2026-12-18T00:00:00Z").getTime(),
    );
    expect(select).toHaveBeenCalledWith(
      expect.stringContaining("participants"),
    );
  });
});

describe("Meeting energy API wiring", () => {
  const readSource = (relativePath) =>
    readFileSync(resolve(__dirname, relativePath), "utf8");

  it("mounts the forecast route on the central router", () => {
    const indexSource = readSource("../routes/index.js");

    expect(indexSource).toMatch(
      /import meetingEnergyRoutes from "\.\/meetingEnergyRoutes\.js"/,
    );
    expect(indexSource).toMatch(
      /router\.use\("\/api\/meeting-energy", meetingEnergyRoutes\)/,
    );
  });

  it("protects the forecast with userAuth and reports.view", () => {
    const routeSource = readSource("../routes/meetingEnergyRoutes.js");
    const controllerSource = readSource(
      "../controllers/meetingEnergyController.js",
    );

    expect(routeSource).toMatch(/router\.use\(userAuth\)/);
    expect(routeSource).toMatch(/requirePermission\("reports", "view"\)/);
    // No client-supplied tenant id is accepted.
    expect(routeSource).not.toMatch(/organizationId/);
    expect(controllerSource).not.toMatch(/req\.query\.organizationId/);
    expect(controllerSource).toMatch(/fetchMeetingEnergyForecast/);
  });
});
