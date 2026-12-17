import React, { useCallback, useContext, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertTriangle,
  ArrowRight,
  BatteryCharging,
  Brain,
  CalendarDays,
  Clock3,
  DollarSign,
  HeartPulse,
  Info,
  Lightbulb,
  Loader2,
  RefreshCw,
  Repeat2,
  TrendingDown,
  TrendingUp,
  Users,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import Navbar from "../components/Navbar.jsx";
import AppContent from "../context/AppContent";
import { meetingWellnessApi } from "../services/meetingWellnessApi";

const CARD_CLASS =
  "rounded-xl border border-gray-200 bg-white shadow-sm dark:border-gray-700 dark:bg-gray-800";

const INPUT_CLASS =
  "w-full min-w-0 rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-transparent focus:outline-none focus:ring-2 focus:ring-blue-500 dark:border-gray-600 dark:bg-gray-900 dark:text-gray-100";

const PIE_COLORS = ["#3b82f6", "#10b981", "#f59e0b", "#ef4444", "#8b5cf6"];

const INSIGHT_STYLES = {
  high: {
    badge: "bg-red-50 text-red-700 dark:bg-red-900/30 dark:text-red-300",
    border: "border-red-200 dark:border-red-800/70",
    icon: AlertTriangle,
  },
  medium: {
    badge:
      "bg-amber-50 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300",
    border: "border-amber-200 dark:border-amber-800/70",
    icon: Lightbulb,
  },
  info: {
    badge: "bg-blue-50 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300",
    border: "border-blue-200 dark:border-blue-800/70",
    icon: Info,
  },
  positive: {
    badge:
      "bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300",
    border: "border-emerald-200 dark:border-emerald-800/70",
    icon: TrendingUp,
  },
};

const formatNumber = (value, maximumFractionDigits = 1) =>
  new Intl.NumberFormat("en-US", { maximumFractionDigits }).format(
    Number(value) || 0,
  );

const formatCurrencyValue = (amount, currency = "USD") => {
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency,
      maximumFractionDigits: 2,
    }).format(Number(amount) || 0);
  } catch {
    return `${currency} ${formatNumber(amount, 2)}`;
  }
};

const formatMinutes = (minutes) => {
  const safe = Math.max(0, Math.round(Number(minutes) || 0));
  const hours = Math.floor(safe / 60);
  const rest = safe % 60;
  if (hours === 0) return `${rest}m`;
  return rest === 0 ? `${hours}h` : `${hours}h ${rest}m`;
};

const FatigueGauge = ({ score, wellnessScore, color, label }) => {
  const radius = 54;
  const circumference = 2 * Math.PI * radius;
  const safeScore = Math.min(Math.max(Number(score) || 0, 0), 100);
  const offset = circumference - (safeScore / 100) * circumference;

  return (
    <div
      className="relative h-36 w-36 shrink-0"
      role="img"
      aria-label={`Meeting fatigue score ${safeScore} out of 100, ${label}`}
    >
      <svg viewBox="0 0 128 128" className="h-full w-full -rotate-90">
        <circle
          cx="64"
          cy="64"
          r={radius}
          fill="none"
          strokeWidth="11"
          className="stroke-gray-200 dark:stroke-gray-700"
        />
        <circle
          cx="64"
          cy="64"
          r={radius}
          fill="none"
          strokeWidth="11"
          stroke={color}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          style={{ transition: "stroke-dashoffset 700ms ease" }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-3xl font-bold text-gray-900 dark:text-gray-100">
          {safeScore}
        </span>
        <span className="text-[11px] font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400">
          / 100 fatigue
        </span>
        <span className="mt-1 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
          {wellnessScore} wellness
        </span>
      </div>
    </div>
  );
};

const EmptyChart = ({ message }) => (
  <div className="flex h-full min-h-[12rem] items-center justify-center px-4 text-center text-sm text-gray-500 dark:text-gray-400">
    {message}
  </div>
);

const MetricCard = ({ icon: Icon, label, value, sub, testId }) => (
  <div className={`${CARD_CLASS} p-5`} data-testid={testId}>
    <div className="flex items-center gap-2 text-gray-500 dark:text-gray-400">
      <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
      <h3 className="text-xs font-semibold uppercase tracking-wide">{label}</h3>
    </div>
    <p className="mt-3 break-words text-2xl font-bold text-gray-900 dark:text-gray-100 sm:text-3xl">
      {value}
    </p>
    {sub ? (
      <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">{sub}</p>
    ) : null}
  </div>
);

const MeetingWellnessDashboard = () => {
  const { userData, loading: authLoading } = useContext(AppContent) || {};
  const organizationId =
    userData?.organization?._id || userData?.organization || null;

  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [scope, setScope] = useState("");

  const effectiveScope =
    scope || (organizationId ? "organization" : "personal");

  const fetchReport = useCallback(async () => {
    if (authLoading) return;
    setLoading(true);
    setError("");
    try {
      const response = await meetingWellnessApi.getReport({
        startDate,
        endDate,
        scope: effectiveScope,
      });
      if (!response?.success) {
        throw new Error(response?.message || "Failed to load wellness data");
      }
      setReport(response.data || null);
    } catch (err) {
      console.error("Failed to load meeting wellness report:", err);
      setError(
        err.response?.data?.message ||
          err.message ||
          "We could not load the meeting wellness dashboard. Please try again.",
      );
    } finally {
      setLoading(false);
    }
  }, [authLoading, startDate, endDate, effectiveScope]);

  useEffect(() => {
    fetchReport();
  }, [fetchReport]);

  const currency = report?.currency || "USD";
  const formatCurrency = (amount) => formatCurrencyValue(amount, currency);
  const clearFilters = () => {
    setStartDate("");
    setEndDate("");
    setScope("");
  };
  const hasFilters = Boolean(startDate || endDate || scope);

  const fatigue = report?.meetingFatigue || {};
  const burnout = report?.burnoutRisk || {};
  const load = report?.meetingLoad || {};
  const participantTime = report?.participantTime || {};
  const frequency = report?.meetingFrequency || {};
  const cost = report?.costAnalysis || report?.cost || {};
  const recurring =
    report?.recurringProjections || report?.recurringCostProjections || {};
  const insights = report?.insights || [];
  const dailyLoad = report?.charts?.dailyLoad || load.dailyLoad || [];
  const costByMonth = cost.byMonth || report?.charts?.costByMonth || [];
  const costByType = cost.byType || report?.charts?.costByType || [];
  const fatigueFactors =
    fatigue.factors || report?.charts?.fatigueFactors || [];
  const topParticipants =
    participantTime.topParticipants ||
    participantTime.byParticipant?.slice(0, 5) ||
    [];

  const renderChartsAndDetails = () => (
    <>
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <section
          className={`${CARD_CLASS} p-5 sm:p-6`}
          aria-labelledby="wellness-daily-load-title"
        >
          <div className="mb-4 flex items-start justify-between gap-3">
            <div>
              <h2
                id="wellness-daily-load-title"
                className="text-lg font-bold text-gray-900 dark:text-gray-100"
              >
                Meeting Load by Day
              </h2>
              <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                Scheduled minutes and back-to-back pressure in the selected
                period.
              </p>
            </div>
            <span className="rounded-full bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700 dark:bg-blue-900/30 dark:text-blue-300">
              {formatNumber(load.hoursPerWeek)}h / week
            </span>
          </div>
          <div className="h-64 w-full min-w-0 sm:h-72">
            {dailyLoad.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={dailyLoad}
                  margin={{ top: 8, right: 8, left: 0, bottom: 0 }}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke="#e5e7eb"
                    className="dark:opacity-30"
                  />
                  <XAxis
                    dataKey="label"
                    tick={{ fill: "#6b7280", fontSize: 12 }}
                    tickLine={false}
                    axisLine={false}
                  />
                  <YAxis
                    tick={{ fill: "#6b7280", fontSize: 12 }}
                    tickLine={false}
                    axisLine={false}
                    width={40}
                  />
                  <Tooltip
                    formatter={(value) => [`${formatMinutes(value)}`, "Load"]}
                    labelFormatter={(label) => `Day ${label}`}
                  />
                  <Bar
                    dataKey="totalMinutes"
                    fill="#3b82f6"
                    radius={[4, 4, 0, 0]}
                    name="Meeting minutes"
                  />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <EmptyChart message="No meeting load recorded for this period." />
            )}
          </div>
        </section>

        <section
          className={`${CARD_CLASS} p-5 sm:p-6`}
          aria-labelledby="wellness-fatigue-factors-title"
        >
          <h2
            id="wellness-fatigue-factors-title"
            className="text-lg font-bold text-gray-900 dark:text-gray-100"
          >
            Fatigue Drivers
          </h2>
          <p className="mt-1 mb-4 text-xs text-gray-500 dark:text-gray-400">
            Five weighted factors combine into your fatigue score.
          </p>
          {fatigueFactors.length > 0 ? (
            <ul className="space-y-4">
              {fatigueFactors.map((factor) => {
                const score = Math.min(
                  Math.max(Number(factor.score) || 0, 0),
                  100,
                );
                return (
                  <li key={factor.id || factor.label}>
                    <div className="mb-1 flex items-center justify-between gap-3 text-sm">
                      <span className="font-medium text-gray-800 dark:text-gray-200">
                        {factor.label}
                      </span>
                      <span className="shrink-0 text-xs text-gray-500 dark:text-gray-400">
                        {Math.round(score)}/100 ·{" "}
                        {Math.round((factor.weight || 0) * 100)}% weight
                      </span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-gray-100 dark:bg-gray-700">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-emerald-500 via-amber-400 to-red-500"
                        style={{ width: `${score}%` }}
                      />
                    </div>
                    {factor.description ? (
                      <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                        {factor.description}
                      </p>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          ) : (
            <EmptyChart message="Fatigue drivers will appear once meetings are recorded." />
          )}
        </section>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <section
          className={`${CARD_CLASS} p-5 sm:p-6`}
          aria-labelledby="wellness-cost-month-title"
        >
          <div className="mb-4 flex items-center justify-between gap-3">
            <h2
              id="wellness-cost-month-title"
              className="text-lg font-bold text-gray-900 dark:text-gray-100"
            >
              Meeting Cost by Month
            </h2>
            <Link
              to="/meeting-cost-analytics"
              className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-700 dark:text-blue-400"
            >
              Cost analytics <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          <div className="h-64 w-full min-w-0 sm:h-72">
            {costByMonth.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={costByMonth}
                  margin={{ top: 8, right: 8, left: 0, bottom: 0 }}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke="#e5e7eb"
                    className="dark:opacity-30"
                  />
                  <XAxis
                    dataKey="label"
                    tick={{ fill: "#6b7280", fontSize: 12 }}
                    tickLine={false}
                    axisLine={false}
                  />
                  <YAxis
                    tick={{ fill: "#6b7280", fontSize: 12 }}
                    tickLine={false}
                    axisLine={false}
                    width={56}
                  />
                  <Tooltip
                    formatter={(value) => [formatCurrency(value), "Cost"]}
                  />
                  <Bar
                    dataKey="cost"
                    fill="#10b981"
                    radius={[4, 4, 0, 0]}
                    name="Meeting cost"
                  />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <EmptyChart message="No cost history for this period." />
            )}
          </div>
        </section>

        <section
          className={`${CARD_CLASS} p-5 sm:p-6`}
          aria-labelledby="wellness-cost-type-title"
        >
          <h2
            id="wellness-cost-type-title"
            className="mb-4 text-lg font-bold text-gray-900 dark:text-gray-100"
          >
            Cost by Meeting Type
          </h2>
          <div className="h-64 w-full min-w-0 sm:h-72">
            {costByType.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={costByType}
                    dataKey="cost"
                    nameKey="type"
                    cx="50%"
                    cy="50%"
                    outerRadius="70%"
                    label={({ type }) => type}
                  >
                    {costByType.map((entry, index) => (
                      <Cell
                        key={`cost-type-${entry.type || index}`}
                        fill={PIE_COLORS[index % PIE_COLORS.length]}
                      />
                    ))}
                  </Pie>
                  <Tooltip
                    formatter={(value) => [formatCurrency(value), "Cost"]}
                  />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <EmptyChart message="No meeting type breakdown available." />
            )}
          </div>
        </section>
      </div>

      <section
        className={`${CARD_CLASS} overflow-hidden`}
        aria-labelledby="wellness-participant-time-title"
      >
        <div className="flex flex-col gap-2 border-b border-gray-200 p-5 dark:border-gray-700 sm:flex-row sm:items-center sm:justify-between sm:p-6">
          <div>
            <h2
              id="wellness-participant-time-title"
              className="text-lg font-bold text-gray-900 dark:text-gray-100"
            >
              Participant Time Breakdown
            </h2>
            <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
              {formatNumber(participantTime.totalParticipantHours)} total
              participant hours across {participantTime.uniqueParticipants || 0}{" "}
              people.
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 self-start rounded-full bg-violet-50 px-2.5 py-1 text-xs font-semibold text-violet-700 dark:bg-violet-900/30 dark:text-violet-300">
            <Users className="h-3.5 w-3.5" aria-hidden="true" />
            {formatNumber(participantTime.averageHoursPerParticipant)}h avg /
            person
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[34rem] border-collapse text-left">
            <thead>
              <tr className="bg-gray-50 text-sm text-gray-700 dark:bg-gray-900/60 dark:text-gray-300">
                <th className="border-b border-gray-200 p-3 font-semibold dark:border-gray-700 sm:p-4">
                  Participant
                </th>
                <th className="border-b border-gray-200 p-3 text-right font-semibold dark:border-gray-700 sm:p-4">
                  Meetings
                </th>
                <th className="border-b border-gray-200 p-3 text-right font-semibold dark:border-gray-700 sm:p-4">
                  Time
                </th>
                <th className="border-b border-gray-200 p-3 text-right font-semibold dark:border-gray-700 sm:p-4">
                  Hourly rate
                </th>
                <th className="border-b border-gray-200 p-3 text-right font-semibold dark:border-gray-700 sm:p-4">
                  Cost
                </th>
              </tr>
            </thead>
            <tbody>
              {topParticipants.length > 0 ? (
                topParticipants.map((participant, index) => (
                  <tr
                    key={participant.email || participant.name || index}
                    className="border-b border-gray-100 last:border-0 hover:bg-gray-50 dark:border-gray-700/80 dark:hover:bg-gray-700/40"
                  >
                    <td className="p-3 sm:p-4">
                      <p className="font-medium text-gray-900 dark:text-gray-100">
                        {participant.name}
                      </p>
                      {participant.email ? (
                        <p className="text-xs text-gray-500 dark:text-gray-400">
                          {participant.email}
                        </p>
                      ) : null}
                    </td>
                    <td className="p-3 text-right text-gray-800 dark:text-gray-200 sm:p-4">
                      {participant.totalMeetings}
                    </td>
                    <td className="p-3 text-right text-gray-800 dark:text-gray-200 sm:p-4">
                      {formatNumber(participant.totalHours, 2)}h
                    </td>
                    <td className="p-3 text-right text-gray-800 dark:text-gray-200 sm:p-4">
                      {formatCurrency(participant.hourlyRate)}/h
                    </td>
                    <td className="p-3 text-right font-semibold text-gray-900 dark:text-gray-100 sm:p-4">
                      {formatCurrency(participant.totalCost)}
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td
                    colSpan="5"
                    className="p-8 text-center text-gray-500 dark:text-gray-400"
                  >
                    No participant time data for this period.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section
        className={`${CARD_CLASS} overflow-hidden`}
        aria-labelledby="wellness-recurring-title"
      >
        <div className="flex flex-col gap-3 border-b border-gray-200 p-5 dark:border-gray-700 sm:flex-row sm:items-center sm:justify-between sm:p-6">
          <div>
            <h2
              id="wellness-recurring-title"
              className="flex items-center gap-2 text-lg font-bold text-gray-900 dark:text-gray-100"
            >
              <Repeat2 className="h-5 w-5 text-indigo-500" aria-hidden="true" />
              Recurring Meeting Cost Projections
            </h2>
            <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
              Projected spend based on each series&apos; recurrence pattern and
              average occurrence cost.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <span className="rounded-lg bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 dark:bg-indigo-900/30 dark:text-indigo-300">
              {formatCurrency(recurring.projectedMonthlyCost)} / month
            </span>
            <span className="rounded-lg bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 dark:bg-indigo-900/30 dark:text-indigo-300">
              {formatCurrency(recurring.projectedAnnualCost)} / year
            </span>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[42rem] border-collapse text-left">
            <thead>
              <tr className="bg-gray-50 text-sm text-gray-700 dark:bg-gray-900/60 dark:text-gray-300">
                <th className="border-b border-gray-200 p-3 font-semibold dark:border-gray-700 sm:p-4">
                  Series
                </th>
                <th className="border-b border-gray-200 p-3 font-semibold dark:border-gray-700 sm:p-4">
                  Cadence
                </th>
                <th className="border-b border-gray-200 p-3 text-right font-semibold dark:border-gray-700 sm:p-4">
                  Avg occurrence
                </th>
                <th className="border-b border-gray-200 p-3 text-right font-semibold dark:border-gray-700 sm:p-4">
                  Projected monthly
                </th>
                <th className="border-b border-gray-200 p-3 text-right font-semibold dark:border-gray-700 sm:p-4">
                  Projected annual
                </th>
              </tr>
            </thead>
            <tbody>
              {recurring.series?.length > 0 ? (
                recurring.series.map((series, index) => (
                  <tr
                    key={series.seriesId || `${series.title}-${index}`}
                    className="border-b border-gray-100 last:border-0 hover:bg-gray-50 dark:border-gray-700/80 dark:hover:bg-gray-700/40"
                  >
                    <td className="p-3 sm:p-4">
                      <p className="font-medium text-gray-900 dark:text-gray-100">
                        {series.title}
                      </p>
                      <p className="text-xs text-gray-500 dark:text-gray-400">
                        {series.averageDurationMinutes} min ·{" "}
                        {series.averageParticipants} participants ·{" "}
                        {series.occurrencesInRange} in range
                      </p>
                    </td>
                    <td className="p-3 text-gray-700 dark:text-gray-300 sm:p-4">
                      {series.frequencyLabel || series.recurrencePattern}
                    </td>
                    <td className="p-3 text-right text-gray-800 dark:text-gray-200 sm:p-4">
                      {formatCurrency(series.averageOccurrenceCost)}
                    </td>
                    <td className="p-3 text-right font-medium text-gray-900 dark:text-gray-100 sm:p-4">
                      {formatCurrency(series.projectedMonthlyCost)}
                    </td>
                    <td className="p-3 text-right font-semibold text-gray-900 dark:text-gray-100 sm:p-4">
                      {formatCurrency(series.projectedAnnualCost)}
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td
                    colSpan="5"
                    className="p-8 text-center text-gray-500 dark:text-gray-400"
                  >
                    No recurring meetings in this period. Recurring series will
                    appear here with monthly and annual projections.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section aria-labelledby="wellness-insights-title">
        <div className="mb-4 flex items-center gap-2">
          <Lightbulb className="h-5 w-5 text-amber-500" aria-hidden="true" />
          <h2
            id="wellness-insights-title"
            className="text-lg font-bold text-gray-900 dark:text-gray-100"
          >
            Actionable Insights
          </h2>
        </div>
        {insights.length > 0 ? (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {insights.map((insight) => {
              const style =
                INSIGHT_STYLES[insight.severity] || INSIGHT_STYLES.info;
              const Icon = style.icon;
              return (
                <article
                  key={insight.id || insight.title}
                  className={`rounded-xl border bg-white p-5 shadow-sm dark:bg-gray-800 ${style.border}`}
                >
                  <div className="flex items-start gap-3">
                    <span
                      className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${style.badge}`}
                    >
                      <Icon className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-semibold text-gray-900 dark:text-gray-100">
                          {insight.title}
                        </h3>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${style.badge}`}
                        >
                          {insight.severity || "info"}
                        </span>
                      </div>
                      {insight.description ? (
                        <p className="mt-1.5 text-sm text-gray-600 dark:text-gray-300">
                          {insight.description}
                        </p>
                      ) : null}
                      {insight.action ? (
                        <p className="mt-2 text-xs font-medium text-gray-500 dark:text-gray-400">
                          Next step: {insight.action}
                        </p>
                      ) : null}
                      {insight.metric ? (
                        <p className="mt-3 inline-flex rounded-md bg-gray-50 px-2.5 py-1 text-xs font-semibold text-gray-700 dark:bg-gray-700/60 dark:text-gray-200">
                          {insight.metric}
                        </p>
                      ) : null}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <div
            className={`${CARD_CLASS} p-8 text-center text-sm text-gray-500 dark:text-gray-400`}
          >
            Insights will appear once meeting data is available.
          </div>
        )}
      </section>
    </>
  );

  const renderContent = () => {
    if (loading && !report) {
      return (
        <div
          className={`${CARD_CLASS} flex flex-col items-center justify-center gap-3 p-10`}
          role="status"
          aria-live="polite"
          aria-label="Loading meeting wellness dashboard"
          data-testid="wellness-loading"
        >
          <Loader2
            className="h-8 w-8 animate-spin text-blue-600 dark:text-blue-400"
            aria-hidden="true"
          />
          <p className="text-sm font-medium text-gray-700 dark:text-gray-200">
            Loading wellness metrics...
          </p>
        </div>
      );
    }

    if (error && !report) {
      return (
        <div
          role="alert"
          data-testid="wellness-error"
          className={`${CARD_CLASS} p-6`}
        >
          <div className="flex items-start gap-3">
            <AlertTriangle
              className="mt-0.5 h-6 w-6 shrink-0 text-red-500"
              aria-hidden="true"
            />
            <div>
              <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100">
                Unable to load wellness dashboard
              </h2>
              <p className="mt-1 text-sm text-red-600 dark:text-red-400">
                {error}
              </p>
              <button
                type="button"
                onClick={fetchReport}
                className="mt-4 inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-blue-700"
              >
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
                Retry
              </button>
            </div>
          </div>
        </div>
      );
    }

    if (!report) {
      return (
        <div
          className={`${CARD_CLASS} p-8 text-center text-sm text-gray-500 dark:text-gray-400`}
        >
          No wellness data available yet.
        </div>
      );
    }

    return (
      <div className="space-y-6">
        {/* Overview: fatigue + burnout risk */}
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <section
            className={`${CARD_CLASS} p-5 sm:p-6`}
            aria-labelledby="wellness-fatigue-title"
          >
            <div className="flex flex-col items-center gap-5 sm:flex-row sm:items-center">
              <FatigueGauge
                score={fatigue.score ?? report.fatigueScore ?? 0}
                wellnessScore={report.wellnessScore ?? 0}
                color={fatigue.color || "#f97316"}
                label={fatigue.label || "Fatigue"}
              />
              <div className="min-w-0 text-center sm:text-left">
                <div className="flex flex-wrap items-center justify-center gap-2 sm:justify-start">
                  <h2
                    id="wellness-fatigue-title"
                    className="text-lg font-bold text-gray-900 dark:text-gray-100"
                  >
                    Meeting Fatigue
                  </h2>
                  <span
                    className="rounded-full px-2.5 py-0.5 text-xs font-semibold text-white"
                    style={{ backgroundColor: fatigue.color || "#f97316" }}
                  >
                    {fatigue.label || "Low fatigue"}
                  </span>
                </div>
                <p className="mt-2 text-sm text-gray-600 dark:text-gray-300">
                  {fatigue.description ||
                    "Fatigue reflects daily load, back-to-back meetings, meeting length, frequency, and group size."}
                </p>
                <div className="mt-4 grid grid-cols-2 gap-3 text-left">
                  <div className="rounded-lg bg-gray-50 p-3 dark:bg-gray-700/50">
                    <p className="text-xs text-gray-500 dark:text-gray-400">
                      Peak day
                    </p>
                    <p className="mt-0.5 text-sm font-semibold text-gray-900 dark:text-gray-100">
                      {formatMinutes(load.peakDayMeetingMinutes)}
                    </p>
                  </div>
                  <div className="rounded-lg bg-gray-50 p-3 dark:bg-gray-700/50">
                    <p className="text-xs text-gray-500 dark:text-gray-400">
                      Back-to-back
                    </p>
                    <p className="mt-0.5 text-sm font-semibold text-gray-900 dark:text-gray-100">
                      {load.backToBackCount ?? 0} meetings
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </section>

          <section
            className={`${CARD_CLASS} p-5 sm:p-6`}
            aria-labelledby="wellness-burnout-title"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2
                  id="wellness-burnout-title"
                  className="text-lg font-bold text-gray-900 dark:text-gray-100"
                >
                  Burnout Risk
                </h2>
                <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                  Composite of fatigue, daily load, back-to-back pressure, and
                  group size.
                </p>
              </div>
              <span
                className="shrink-0 rounded-full px-3 py-1 text-xs font-semibold text-white"
                style={{ backgroundColor: burnout.color || "#10b981" }}
              >
                {burnout.label || "Low burnout risk"}
              </span>
            </div>
            <div className="mt-5 flex items-end gap-2">
              <span className="text-4xl font-bold text-gray-900 dark:text-gray-100">
                {burnout.score ?? report.burnoutRiskScore ?? 0}
              </span>
              <span className="pb-1 text-sm text-gray-500 dark:text-gray-400">
                / 100 risk score
              </span>
            </div>
            <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-gray-100 dark:bg-gray-700">
              <div
                className="h-full rounded-full transition-all duration-500"
                style={{
                  width: `${Math.min(
                    Math.max(Number(burnout.score) || 0, 0),
                    100,
                  )}%`,
                  backgroundColor: burnout.color || "#10b981",
                }}
              />
            </div>
            <p className="mt-4 text-sm text-gray-600 dark:text-gray-300">
              {burnout.description ||
                "Burnout risk tracks sustained meeting pressure across the selected period."}
            </p>
            <div className="mt-5 grid grid-cols-2 gap-3">
              <div className="rounded-lg bg-gray-50 p-3 dark:bg-gray-700/50">
                <p className="flex items-center gap-1.5 text-xs text-gray-500 dark:text-gray-400">
                  <Clock3 className="h-3.5 w-3.5" aria-hidden="true" />
                  Avg daily load
                </p>
                <p className="mt-0.5 text-sm font-semibold text-gray-900 dark:text-gray-100">
                  {formatMinutes(load.averageDailyMeetingMinutes)}
                </p>
              </div>
              <div className="rounded-lg bg-gray-50 p-3 dark:bg-gray-700/50">
                <p className="flex items-center gap-1.5 text-xs text-gray-500 dark:text-gray-400">
                  <Users className="h-3.5 w-3.5" aria-hidden="true" />
                  Avg attendees
                </p>
                <p className="mt-0.5 text-sm font-semibold text-gray-900 dark:text-gray-100">
                  {formatNumber(load.averageParticipantsPerMeeting)}
                </p>
              </div>
            </div>
          </section>
        </div>

        {/* Required cost and time metrics */}
        <section aria-labelledby="wellness-cost-summary-title">
          <div className="mb-4 flex items-center justify-between gap-3">
            <h2
              id="wellness-cost-summary-title"
              className="flex items-center gap-2 text-lg font-bold text-gray-900 dark:text-gray-100"
            >
              <DollarSign
                className="h-5 w-5 text-emerald-500"
                aria-hidden="true"
              />
              Time &amp; Cost Summary
            </h2>
            <span className="text-xs text-gray-500 dark:text-gray-400">
              {formatCurrency(cost.defaultHourlyRate)} default hourly rate
            </span>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <MetricCard
              icon={Clock3}
              label="Total Participant Time"
              value={`${formatNumber(report.totalParticipantHours)}h`}
              sub={`${formatNumber(report.totalParticipantMinutes)} participant minutes`}
              testId="wellness-total-participant-time"
            />
            <MetricCard
              icon={DollarSign}
              label="Total Meeting Cost"
              value={formatCurrency(report.totalMeetingCost)}
              sub={`${formatNumber(report.totalMeetingHours)} meeting hours`}
              testId="wellness-total-cost"
            />
            <MetricCard
              icon={Users}
              label="Cost per Participant"
              value={formatCurrency(report.costPerParticipant)}
              sub={`${formatNumber(cost.totalParticipantCount)} attendee seats`}
              testId="wellness-cost-per-participant"
            />
            <MetricCard
              icon={TrendingDown}
              label="Cost per Minute"
              value={formatCurrency(report.costPerMinute)}
              sub={`${formatNumber(report.totalMeetingMinutes)} meeting minutes`}
              testId="wellness-cost-per-minute"
            />
            <MetricCard
              icon={TrendingUp}
              label="Cost per Hour"
              value={formatCurrency(report.costPerHour)}
              sub={`${formatCurrency(cost.averageCostPerMeeting)} avg / meeting`}
              testId="wellness-cost-per-hour"
            />
          </div>
        </section>

        {/* Meeting load + frequency metrics */}
        <section aria-labelledby="wellness-load-summary-title">
          <h2
            id="wellness-load-summary-title"
            className="mb-4 flex items-center gap-2 text-lg font-bold text-gray-900 dark:text-gray-100"
          >
            <Brain className="h-5 w-5 text-violet-500" aria-hidden="true" />
            Meeting Load &amp; Frequency
          </h2>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
            <MetricCard
              icon={CalendarDays}
              label="Total Meetings"
              value={frequency.totalMeetings ?? report.totalMeetings ?? 0}
              sub={`${report.period?.days || 0} day period`}
            />
            <MetricCard
              icon={Repeat2}
              label="Meetings / Week"
              value={formatNumber(frequency.meetingsPerWeek)}
              sub={`${formatNumber(frequency.meetingsPerDay, 2)} per day`}
            />
            <MetricCard
              icon={Clock3}
              label="Hours / Week"
              value={`${formatNumber(load.hoursPerWeek)}h`}
              sub="Meeting hours"
            />
            <MetricCard
              icon={HeartPulse}
              label="Avg Meeting Length"
              value={formatMinutes(load.averageMeetingDurationMinutes)}
              sub={`${load.longMeetingCount ?? 0} over 60 min`}
            />
            <MetricCard
              icon={AlertTriangle}
              label="Back-to-Back"
              value={load.backToBackCount ?? 0}
              sub="Meetings with <15m gap"
            />
            <MetricCard
              icon={BatteryCharging}
              label="Peak Day Load"
              value={formatMinutes(load.peakDayMeetingMinutes)}
              sub={load.peakDay?.date || "No peak day"}
            />
          </div>
        </section>

        {renderChartsAndDetails()}
      </div>
    );
  };

  return (
    <div
      data-testid="meeting-wellness-dashboard"
      className="min-h-screen bg-gray-50 dark:bg-gray-900"
    >
      <Navbar />
      <main className="mx-auto max-w-7xl px-4 pb-12 pt-24 sm:px-6 sm:pt-28 lg:px-8">
        <header className="mb-6 flex flex-col gap-4 sm:mb-8 lg:flex-row lg:items-end lg:justify-between">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-gradient-to-br from-emerald-500 to-blue-600 text-white shadow-sm">
                <HeartPulse className="h-5 w-5" aria-hidden="true" />
              </span>
              <h1 className="text-2xl font-bold tracking-tight text-gray-900 dark:text-gray-100 sm:text-3xl">
                Meeting Wellness Dashboard
              </h1>
            </div>
            <p className="mt-2 max-w-2xl text-sm text-gray-500 dark:text-gray-400">
              Track meeting fatigue, burnout risk, participant time, meeting
              load, and the true cost of meetings across your organization.
            </p>
            {report?.period ? (
              <p className="mt-2 text-xs font-medium text-gray-500 dark:text-gray-400">
                Reporting period: {report.period.startDate} to{" "}
                {report.period.endDate} · {report.period.days} days
              </p>
            ) : null}
          </div>
          <div
            className={`${CARD_CLASS} flex flex-col gap-3 p-3 sm:p-4 lg:flex-row lg:items-end`}
          >
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <label className="flex min-w-0 flex-col gap-1">
                <span className="text-xs font-medium text-gray-500 dark:text-gray-400">
                  Start date
                </span>
                <input
                  type="date"
                  className={INPUT_CLASS}
                  value={startDate}
                  onChange={(event) => setStartDate(event.target.value)}
                  aria-label="Start date"
                />
              </label>
              <label className="flex min-w-0 flex-col gap-1">
                <span className="text-xs font-medium text-gray-500 dark:text-gray-400">
                  End date
                </span>
                <input
                  type="date"
                  className={INPUT_CLASS}
                  value={endDate}
                  onChange={(event) => setEndDate(event.target.value)}
                  aria-label="End date"
                />
              </label>
            </div>
            {organizationId ? (
              <label className="flex min-w-0 flex-col gap-1">
                <span className="text-xs font-medium text-gray-500 dark:text-gray-400">
                  Scope
                </span>
                <select
                  className={INPUT_CLASS}
                  value={effectiveScope}
                  onChange={(event) => setScope(event.target.value)}
                  aria-label="Wellness scope"
                >
                  <option value="organization">Organization</option>
                  <option value="personal">My meetings</option>
                </select>
              </label>
            ) : null}
            <div className="flex gap-2">
              {hasFilters ? (
                <button
                  type="button"
                  onClick={clearFilters}
                  className="inline-flex items-center justify-center rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm font-medium text-gray-700 transition-colors hover:bg-gray-50 dark:border-gray-600 dark:bg-gray-900 dark:text-gray-200 dark:hover:bg-gray-800"
                >
                  Clear
                </button>
              ) : null}
              <button
                type="button"
                onClick={fetchReport}
                disabled={loading}
                className="inline-flex items-center justify-center gap-2 rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm font-medium text-gray-700 transition-colors hover:bg-gray-50 disabled:opacity-60 dark:border-gray-600 dark:bg-gray-900 dark:text-gray-200 dark:hover:bg-gray-800"
                aria-label="Refresh wellness report"
              >
                <RefreshCw
                  className={`h-4 w-4 ${loading ? "animate-spin" : ""}`}
                  aria-hidden="true"
                />
                Refresh
              </button>
            </div>
          </div>
        </header>

        {error && report ? (
          <div
            role="alert"
            className="mb-6 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-800 dark:bg-red-900/20 dark:text-red-300"
          >
            <AlertTriangle
              className="mt-0.5 h-4 w-4 shrink-0"
              aria-hidden="true"
            />
            <span>{error}</span>
          </div>
        ) : null}

        {renderContent()}
      </main>
    </div>
  );
};

export default MeetingWellnessDashboard;
