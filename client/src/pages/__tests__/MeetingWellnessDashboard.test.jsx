import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import MeetingWellnessDashboard from "../MeetingWellnessDashboard.jsx";
import AppContent from "../../context/AppContent";
import { meetingWellnessApi } from "../../services/meetingWellnessApi";

vi.mock("../../components/Navbar.jsx", () => ({
  default: () => <div data-testid="mock-navbar">Navbar</div>,
}));

vi.mock("../../services/meetingWellnessApi", () => ({
  meetingWellnessApi: {
    getReport: vi.fn(),
  },
}));

vi.mock("recharts", () => ({
  ResponsiveContainer: ({ children }) => <div>{children}</div>,
  BarChart: ({ children }) => (
    <div data-testid="wellness-bar-chart">{children}</div>
  ),
  PieChart: ({ children }) => (
    <div data-testid="wellness-pie-chart">{children}</div>
  ),
  Bar: () => <div />,
  Pie: () => <div />,
  Cell: () => <div />,
  CartesianGrid: () => <div />,
  Legend: () => <div />,
  Tooltip: () => <div />,
  XAxis: () => <div />,
  YAxis: () => <div />,
}));

const REPORT = {
  success: true,
  data: {
    generatedAt: "2026-03-31T00:00:00.000Z",
    period: {
      startDate: "2026-03-01",
      endDate: "2026-03-31",
      days: 31,
      weeks: 4.43,
    },
    currency: "USD",
    totalMeetings: 2,
    totalMeetingMinutes: 120,
    totalMeetingHours: 2,
    totalParticipantMinutes: 240,
    totalParticipantHours: 4,
    totalMeetingCost: 300,
    costPerParticipant: 75,
    costPerMinute: 2.5,
    costPerHour: 150,
    fatigueScore: 42,
    wellnessScore: 58,
    burnoutRiskScore: 48,
    meetingFatigue: {
      score: 42,
      wellnessScore: 58,
      level: "moderate",
      label: "Moderate fatigue",
      color: "#f59e0b",
      description: "Meeting load is noticeable but still manageable.",
      factors: [
        {
          id: "load",
          label: "Daily meeting load",
          score: 50,
          weight: 0.4,
          description: "Peak meeting minutes in a single day.",
        },
      ],
    },
    burnoutRisk: {
      score: 48,
      level: "moderate",
      label: "Moderate burnout risk",
      color: "#f59e0b",
      description: "Some meeting habits are adding strain.",
    },
    meetingLoad: {
      totalMeetingMinutes: 120,
      totalMeetingHours: 2,
      hoursPerWeek: 0.45,
      averageDailyMeetingMinutes: 3.9,
      peakDayMeetingMinutes: 60,
      peakDay: { date: "2026-03-02", meetingCount: 1 },
      averageMeetingDurationMinutes: 60,
      averageParticipantsPerMeeting: 2,
      longMeetingCount: 0,
      backToBackCount: 0,
      dailyLoad: [],
    },
    participantTime: {
      totalParticipantMinutes: 240,
      totalParticipantHours: 4,
      averageMinutesPerParticipant: 120,
      averageHoursPerParticipant: 2,
      uniqueParticipants: 2,
      byParticipant: [
        {
          name: "Alice",
          email: "alice@example.com",
          hourlyRate: 100,
          totalMeetings: 2,
          totalMinutes: 120,
          totalHours: 2,
          totalCost: 200,
        },
        {
          name: "Bob",
          email: "bob@example.com",
          hourlyRate: 50,
          totalMeetings: 2,
          totalMinutes: 120,
          totalHours: 2,
          totalCost: 100,
        },
      ],
      topParticipants: [
        {
          name: "Alice",
          email: "alice@example.com",
          hourlyRate: 100,
          totalMeetings: 2,
          totalMinutes: 120,
          totalHours: 2,
          totalCost: 200,
        },
        {
          name: "Bob",
          email: "bob@example.com",
          hourlyRate: 50,
          totalMeetings: 2,
          totalMinutes: 120,
          totalHours: 2,
          totalCost: 100,
        },
      ],
    },
    meetingFrequency: {
      totalMeetings: 2,
      meetingsPerWeek: 0.45,
      meetingsPerDay: 0.06,
      averageGapDays: 29,
      byWeekday: [{ name: "Monday", meetingCount: 2, totalMinutes: 120 }],
    },
    costAnalysis: {
      totalCost: 300,
      currency: "USD",
      defaultHourlyRate: 50,
      totalParticipantCount: 4,
      averageCostPerMeeting: 150,
      mostExpensiveMeeting: null,
      byType: [{ type: "internal", cost: 300 }],
      byMonth: [{ month: "2026-03", label: "Mar 2026", cost: 300 }],
    },
    recurringProjections: {
      recurringMeetingCount: 1,
      projectedMonthlyCost: 649.5,
      projectedAnnualCost: 7800,
      currency: "USD",
      series: [
        {
          seriesId: "series-1",
          title: "Weekly sync",
          recurrencePattern: "weekly",
          frequencyLabel: "Weekly",
          occurrencesInRange: 2,
          averageOccurrenceCost: 150,
          averageDurationMinutes: 60,
          averageParticipants: 2,
          projectedMonthlyCost: 649.5,
          projectedAnnualCost: 7800,
        },
      ],
    },
    insights: [
      {
        id: "back-to-back",
        severity: "medium",
        title: "Add buffers between back-to-back meetings",
        description: "2 meetings are scheduled back-to-back.",
        action: "Shorten meetings by 10 minutes.",
        metric: "2 back-to-back meetings",
      },
    ],
    charts: {
      dailyLoad: [
        {
          date: "2026-03-02",
          label: "03-02",
          meetingCount: 2,
          totalMinutes: 120,
        },
      ],
      costByMonth: [{ month: "2026-03", label: "Mar 2026", cost: 300 }],
      costByType: [{ type: "internal", cost: 300 }],
      fatigueFactors: [
        {
          id: "load",
          label: "Daily meeting load",
          score: 50,
          weight: 0.4,
          description: "Peak meeting minutes in a single day.",
        },
      ],
    },
  },
};

const renderDashboard = (userData = { organization: { _id: "org-123" } }) =>
  render(
    <MemoryRouter>
      <AppContent.Provider value={{ userData, loading: false }}>
        <MeetingWellnessDashboard />
      </AppContent.Provider>
    </MemoryRouter>,
  );

describe("MeetingWellnessDashboard (#2516)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("shows a loading state while the wellness report is fetched", () => {
    meetingWellnessApi.getReport.mockImplementation(
      () => new Promise(() => {}),
    );

    renderDashboard();

    expect(screen.getByTestId("wellness-loading")).toBeInTheDocument();
    expect(meetingWellnessApi.getReport).toHaveBeenCalledWith({
      startDate: "",
      endDate: "",
      scope: "organization",
    });
  });

  it("renders fatigue, burnout, cost, participant time, projections and insights", async () => {
    meetingWellnessApi.getReport.mockResolvedValue(REPORT);

    renderDashboard();

    expect(
      await screen.findByTestId("meeting-wellness-dashboard"),
    ).toBeInTheDocument();
    expect(
      screen.getByTestId("wellness-total-participant-time"),
    ).toHaveTextContent("4h");
    expect(screen.getByTestId("wellness-total-cost")).toHaveTextContent(
      "$300.00",
    );
    expect(
      screen.getByTestId("wellness-cost-per-participant"),
    ).toHaveTextContent("$75.00");
    expect(screen.getByTestId("wellness-cost-per-minute")).toHaveTextContent(
      "$2.50",
    );
    expect(screen.getByTestId("wellness-cost-per-hour")).toHaveTextContent(
      "$150.00",
    );
    expect(
      screen.getByRole("img", {
        name: /meeting fatigue score 42 out of 100, moderate fatigue/i,
      }),
    ).toBeInTheDocument();
    expect(screen.getByText("Moderate burnout risk")).toBeInTheDocument();
    expect(screen.getByText("Weekly sync")).toBeInTheDocument();
    expect(screen.getByText("$649.50 / month")).toBeInTheDocument();
    expect(
      screen.getByText("Add buffers between back-to-back meetings"),
    ).toBeInTheDocument();
    expect(screen.getByText("Alice")).toBeInTheDocument();
    expect(screen.getAllByTestId("wellness-bar-chart").length).toBeGreaterThan(
      0,
    );
    expect(screen.getByTestId("wellness-pie-chart")).toBeInTheDocument();
  });

  it("refetches with selected dates and personal scope", async () => {
    meetingWellnessApi.getReport.mockResolvedValue(REPORT);

    renderDashboard();

    await screen.findByTestId("meeting-wellness-dashboard");
    fireEvent.change(screen.getByLabelText("Start date"), {
      target: { value: "2026-03-01" },
    });
    fireEvent.change(screen.getByLabelText("End date"), {
      target: { value: "2026-03-31" },
    });
    fireEvent.change(screen.getByLabelText("Wellness scope"), {
      target: { value: "personal" },
    });

    await waitFor(() => {
      expect(meetingWellnessApi.getReport).toHaveBeenLastCalledWith({
        startDate: "2026-03-01",
        endDate: "2026-03-31",
        scope: "personal",
      });
    });
  });

  it("shows an error state and retries after a failed request", async () => {
    meetingWellnessApi.getReport
      .mockRejectedValueOnce({
        response: { data: { message: "Forbidden: reports access required" } },
      })
      .mockResolvedValueOnce(REPORT);

    renderDashboard();

    expect(await screen.findByTestId("wellness-error")).toHaveTextContent(
      /reports access required/i,
    );
    fireEvent.click(screen.getByRole("button", { name: /retry/i }));

    expect(
      await screen.findByTestId("meeting-wellness-dashboard"),
    ).toBeInTheDocument();
    expect(meetingWellnessApi.getReport).toHaveBeenCalledTimes(2);
  });

  it("defaults to personal scope when the user has no organization", async () => {
    meetingWellnessApi.getReport.mockResolvedValue(REPORT);

    renderDashboard({ _id: "user-1" });

    await screen.findByTestId("meeting-wellness-dashboard");
    expect(meetingWellnessApi.getReport).toHaveBeenCalledWith({
      startDate: "",
      endDate: "",
      scope: "personal",
    });
    expect(screen.queryByLabelText("Wellness scope")).not.toBeInTheDocument();
  });
});
