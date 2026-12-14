import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import MeetingEnergyPredictor from "../MeetingEnergyPredictor.jsx";
import { meetingEnergyApi } from "../../services/meetingEnergyApi";

vi.mock("../../components/Navbar.jsx", () => ({
  default: () => <div data-testid="mock-navbar">Navbar</div>,
}));

vi.mock("../../services/meetingEnergyApi", () => ({
  meetingEnergyApi: {
    getForecast: vi.fn(),
  },
}));

vi.mock("recharts", () => ({
  ResponsiveContainer: ({ children }) => <div>{children}</div>,
  BarChart: ({ children }) => (
    <div data-testid="energy-bar-chart">{children}</div>
  ),
  Bar: () => <div />,
  Cell: () => <div />,
  CartesianGrid: () => <div />,
  ReferenceLine: () => <div />,
  Tooltip: () => <div />,
  XAxis: () => <div />,
  YAxis: () => <div />,
}));

const DAY_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"];
const SHORT_NAMES = ["Mon", "Tue", "Wed", "Thu", "Fri"];
const DATES = [
  "2026-12-14",
  "2026-12-15",
  "2026-12-16",
  "2026-12-17",
  "2026-12-18",
];

const BANDS = [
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

const GRADES = [
  { grade: "A+", minScore: 90, label: "Peak energy" },
  { grade: "A", minScore: 80, label: "Strong energy" },
  { grade: "B+", minScore: 72, label: "Good energy" },
  { grade: "B", minScore: 64, label: "Moderate energy" },
  { grade: "C", minScore: 50, label: "Low energy" },
  { grade: "D", minScore: 0, label: "Burnout risk" },
];

const makeFactors = () =>
  [
    ["duration", "Meeting duration", 0.25, 40, 10],
    ["timeOfDay", "Time of day", 0.2, 35, 7],
    ["backToBack", "Back-to-back load", 0.2, 65, 13],
    ["participantCount", "Participant count", 0.15, 20, 3],
    ["meetingType", "Meeting type", 0.1, 55, 5.5],
    ["dayOfWeek", "Day of the week", 0.1, 45, 4.5],
  ].map(([id, label, weight, score, contribution]) => ({
    id,
    label,
    weight,
    description: `${label} description`,
    score,
    contribution,
  }));

const makeTips = () =>
  [
    ["deep-work", "Protect 9–11 AM for deep work", "high", true],
    ["buffers", "Add a 10-minute buffer between meetings", "high", true],
    ["async-status", "Move status updates to async", "high", false],
    ["fifty-minutes", "Cap meetings at 50 minutes", "medium", false],
    ["batch-one-on-ones", "Batch 1:1s into one block", "medium", false],
    ["lunch-break", "Take a real lunch break", "high", false],
    [
      "friday-afternoon",
      "Keep Friday afternoons meeting-free",
      "medium",
      false,
    ],
    ["decline-one", "Decline or delegate one low-value meeting", "high", false],
  ].map(([id, title, impact, recommended]) => ({
    id,
    icon: "sunrise",
    title,
    description: `${title} description`,
    impact,
    recommended,
  }));

const makeHourly = () =>
  Array.from({ length: 13 }, (_, index) => ({
    hour: 8 + index,
    label: `${index < 5 ? 8 + index : 8 + index - 12} ${
      index < 4 ? "AM" : "PM"
    }`,
    energy: index === 1 ? 72 : 84,
    band: "high",
    bandLabel: "High energy",
    color: "#10b981",
    meetingCount: index === 1 ? 1 : 0,
    meetingIds: index === 1 ? ["m-1"] : [],
  }));

const makeMeeting = (overrides = {}) => ({
  id: "m-1",
  title: "Sprint Planning",
  date: "2026-12-14",
  startMinutes: 540,
  endMinutes: 600,
  startTime: "9:00 AM",
  endTime: "10:00 AM",
  durationMinutes: 60,
  participantCount: 3,
  type: {
    id: "planning",
    label: "Planning",
    energyImpact: 55,
    optimalTime: "09:30",
  },
  isBackToBack: true,
  backToBackCount: 1,
  gapMinutesBefore: null,
  energyCost: 18,
  factors: makeFactors(),
  ...overrides,
});

const makeDay = (index, { score, meetings = [] }) => ({
  dayIndex: index,
  dayName: DAY_NAMES[index],
  shortName: SHORT_NAMES[index],
  date: DATES[index],
  meetingCount: meetings.length,
  totalMeetingMinutes: meetings.reduce(
    (total, meeting) => total + meeting.durationMinutes,
    0,
  ),
  totalEnergyDrain: 100 - score,
  overallEnergyScore: score,
  averageEnergy: Math.max(0, score - 4),
  grade: { grade: "A", minScore: 80, label: "Strong energy" },
  band: BANDS[0],
  backToBackCount: meetings.filter((meeting) => meeting.isBackToBack).length,
  backToBackMeetingCount: meetings.filter((meeting) => meeting.isBackToBack)
    .length,
  statusMeetingCount: 0,
  longMeetingCount: 0,
  peakHour: { hour: 10, label: "10 AM", energy: 96 },
  lowestHour: { hour: 17, label: "5 PM", energy: 70 },
  hourly: makeHourly(),
  timeOfDay: {
    morning: {
      id: "morning",
      label: "Morning",
      range: "8 AM – 12 PM",
      averageEnergy: 85,
      color: "#10b981",
      band: "high",
      bandLabel: "High energy",
      meetingCount: 1,
      drain: 15,
    },
    afternoon: {
      id: "afternoon",
      label: "Afternoon",
      range: "12 PM – 5 PM",
      averageEnergy: 68,
      color: "#f59e0b",
      band: "moderate",
      bandLabel: "Moderate energy",
      meetingCount: 1,
      drain: 22,
    },
    evening: {
      id: "evening",
      label: "Evening",
      range: "5 PM – 8 PM",
      averageEnergy: 62,
      color: "#f59e0b",
      band: "moderate",
      bandLabel: "Moderate energy",
      meetingCount: 0,
      drain: 0,
    },
  },
  factors: makeFactors(),
  tips: makeTips(),
  meetings,
});

const makeResponse = ({ empty = false } = {}) => {
  const days = [
    makeDay(0, { score: 88, meetings: empty ? [] : [makeMeeting()] }),
    makeDay(1, { score: 78 }),
    makeDay(2, {
      score: 64,
      meetings: empty
        ? []
        : [makeMeeting({ id: "m-2", title: "Design Review" })],
    }),
    makeDay(3, { score: 91 }),
    makeDay(4, { score: 72 }),
  ];

  return {
    success: true,
    data: {
      weekStart: "2026-12-14",
      weekEnd: "2026-12-18",
      generatedAt: "2026-12-11T00:00:00.000Z",
      timezoneOffset: 0,
      meetingCount: empty ? 0 : 2,
      days,
    },
    model: { bands: BANDS, grades: GRADES },
  };
};

const renderPage = () =>
  render(
    <MemoryRouter>
      <MeetingEnergyPredictor />
    </MemoryRouter>,
  );

describe("MeetingEnergyPredictor page", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("shows a loading state and then the Monday forecast", async () => {
    meetingEnergyApi.getForecast.mockResolvedValue(makeResponse());

    renderPage();

    expect(screen.getByText(/loading energy forecast/i)).toBeInTheDocument();
    expect(meetingEnergyApi.getForecast).toHaveBeenCalledWith({
      weekStart: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
    });

    fireEvent.click(await screen.findByRole("button", { name: /^Monday,/ }));

    expect(
      screen.getByRole("heading", { name: /Monday, December 14/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByLabelText(/overall energy score 88 out of 100/i),
    ).toBeInTheDocument();
    expect(screen.getByTestId("energy-bar-chart")).toBeInTheDocument();
    expect(
      screen.getAllByText(/recommended for this day/i).length,
    ).toBeGreaterThan(0);
  });

  it("switches the forecast when another weekday is selected", async () => {
    meetingEnergyApi.getForecast.mockResolvedValue(makeResponse());

    renderPage();

    fireEvent.click(await screen.findByRole("button", { name: /^Wednesday,/ }));

    expect(
      screen.getByRole("heading", { name: /Wednesday, December 16/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByLabelText(/overall energy score 64 out of 100/i),
    ).toBeInTheDocument();
    expect(screen.getByText("Design Review")).toBeInTheDocument();
  });

  it("expands a meeting to reveal optimal time and factor costs", async () => {
    meetingEnergyApi.getForecast.mockResolvedValue(makeResponse());

    renderPage();

    fireEvent.click(await screen.findByRole("button", { name: /^Monday,/ }));
    fireEvent.click(screen.getByRole("button", { name: /Sprint Planning/i }));

    expect(screen.getByText(/optimal time/i)).toBeInTheDocument();
    expect(screen.getByText("09:30")).toBeInTheDocument();
    expect(screen.getByText(/factor contributions/i)).toBeInTheDocument();
    expect(screen.getByText(/18 points/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Sprint Planning/i }));
    expect(screen.queryByText(/factor contributions/i)).not.toBeInTheDocument();
  });

  it("shows the baseline forecast when the week has no meetings", async () => {
    meetingEnergyApi.getForecast.mockResolvedValue(
      makeResponse({ empty: true }),
    );

    renderPage();

    expect(
      await screen.findByText(/baseline energy rhythm/i),
    ).toBeInTheDocument();
  });

  it("renders an error state and retries the request", async () => {
    meetingEnergyApi.getForecast
      .mockRejectedValueOnce({
        response: { data: { message: "Forbidden: reports.view required" } },
      })
      .mockResolvedValueOnce(makeResponse());

    renderPage();

    expect(
      await screen.findByText(/forbidden: reports\.view required/i),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /try again/i }));

    expect(
      await screen.findByText(/hourly energy forecast/i),
    ).toBeInTheDocument();
    expect(meetingEnergyApi.getForecast).toHaveBeenCalledTimes(2);
  });
});
