import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { addDays, format, parseISO } from "date-fns";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  Activity,
  AlertCircle,
  ArrowLeftRight,
  BatteryCharging,
  CalendarDays,
  CalendarX,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Coffee,
  Lightbulb,
  ListChecks,
  Moon,
  RefreshCw,
  Sparkles,
  Sunrise,
  Timer,
  TrendingDown,
  Users,
  Utensils,
} from "lucide-react";
import Navbar from "../components/Navbar";
import { meetingEnergyApi } from "../services/meetingEnergyApi";

const CARD_CLASS =
  "rounded-xl border border-gray-200 bg-white shadow-sm dark:border-gray-700 dark:bg-gray-800";

const TIP_ICONS = {
  sunrise: Sunrise,
  coffee: Coffee,
  list: ListChecks,
  timer: Timer,
  users: Users,
  utensils: Utensils,
  moon: Moon,
  "calendar-x": CalendarX,
};

const getMondayISO = (date = new Date()) => {
  const copy = new Date(date);
  const day = copy.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  copy.setDate(copy.getDate() + diff);
  return format(copy, "yyyy-MM-dd");
};

const getInitialDayIndex = () => {
  const day = new Date().getDay();
  return day >= 1 && day <= 5 ? day - 1 : 0;
};

const formatMinutes = (minutes) => {
  const safe = Math.max(0, Number(minutes) || 0);
  const hours = Math.floor(safe / 60);
  const rest = safe % 60;
  if (hours === 0) return `${rest}m`;
  return rest === 0 ? `${hours}h` : `${hours}h ${rest}m`;
};

const getCostColor = (cost) => {
  if (cost >= 30) return "#ef4444";
  if (cost >= 20) return "#f97316";
  if (cost >= 12) return "#f59e0b";
  return "#10b981";
};

const EnergyRing = ({ score, grade, color }) => {
  const radius = 70;
  const circumference = 2 * Math.PI * radius;
  const offset =
    circumference - (Math.min(Math.max(score, 0), 100) / 100) * circumference;

  return (
    <div className="relative h-44 w-44">
      <svg
        viewBox="0 0 160 160"
        className="h-full w-full -rotate-90"
        role="img"
        aria-label={`Overall energy score ${score} out of 100, grade ${grade.grade}`}
      >
        <circle
          cx="80"
          cy="80"
          r={radius}
          fill="none"
          strokeWidth="12"
          className="stroke-gray-200 dark:stroke-gray-700"
        />
        <circle
          cx="80"
          cy="80"
          r={radius}
          fill="none"
          strokeWidth="12"
          stroke={color}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          style={{ transition: "stroke-dashoffset 700ms ease" }}
          className="motion-reduce:transition-none"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-4xl font-bold text-gray-900 dark:text-gray-100">
          {score}%
        </span>
        <span className="text-sm font-semibold" style={{ color }}>
          {grade.grade}
        </span>
      </div>
    </div>
  );
};

const Kpi = ({ icon: Icon, label, value, hint }) => (
  <div className="rounded-lg border border-gray-200 bg-gray-50 p-3 dark:border-gray-700 dark:bg-gray-900/40">
    <div className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400">
      <Icon className="h-3.5 w-3.5" aria-hidden="true" />
      {label}
    </div>
    <p className="mt-1 text-xl font-semibold text-gray-900 dark:text-gray-100">
      {value}
    </p>
    {hint ? (
      <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">{hint}</p>
    ) : null}
  </div>
);

const EnergyTooltip = ({ active, payload, label }) => {
  if (!active || !payload || payload.length === 0) return null;
  const point = payload[0].payload;
  if (!point) return null;

  return (
    <div className="rounded-lg border border-gray-200 bg-white px-3 py-2 text-xs shadow-lg dark:border-gray-700 dark:bg-gray-800">
      <p className="font-semibold text-gray-900 dark:text-gray-100">{label}</p>
      <p className="font-semibold" style={{ color: point.color }}>
        {point.energy}% energy
      </p>
      <p className="text-gray-500 dark:text-gray-400">{point.bandLabel}</p>
      <p className="text-gray-500 dark:text-gray-400">
        {point.meetingCount} meeting{point.meetingCount === 1 ? "" : "s"} in
        this hour
      </p>
    </div>
  );
};

const MeetingEnergyPredictor = () => {
  const [weekStart, setWeekStart] = useState(() => getMondayISO());
  const [activeDayIndex, setActiveDayIndex] = useState(getInitialDayIndex);
  const [forecast, setForecast] = useState(null);
  const [model, setModel] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reloadToken, setReloadToken] = useState(0);
  const [expandedIds, setExpandedIds] = useState(() => new Set());

  useEffect(() => {
    let active = true;

    const loadForecast = async () => {
      setLoading(true);
      setError("");
      try {
        const response = await meetingEnergyApi.getForecast({ weekStart });
        if (!active) return;
        setForecast(response?.data || null);
        setModel(response?.model || null);
      } catch (err) {
        if (!active) return;
        setForecast(null);
        setModel(null);
        setError(
          err?.response?.data?.message ||
            err?.message ||
            "Failed to load your energy forecast.",
        );
      } finally {
        if (active) setLoading(false);
      }
    };

    loadForecast();
    return () => {
      active = false;
    };
  }, [weekStart, reloadToken]);

  const shiftWeek = (days) => {
    setWeekStart(format(addDays(parseISO(weekStart), days), "yyyy-MM-dd"));
    setExpandedIds(new Set());
  };

  const toggleMeeting = (id) => {
    setExpandedIds((previous) => {
      const next = new Set(previous);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const day = forecast?.days?.[activeDayIndex] ?? forecast?.days?.[0] ?? null;
  const todayISO = format(new Date(), "yyyy-MM-dd");
  const isCurrentWeek = weekStart === getMondayISO();
  const weekEnd = format(addDays(parseISO(weekStart), 4), "yyyy-MM-dd");

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900">
      <Navbar />
      <main className="mx-auto max-w-7xl px-4 pb-12 pt-24 sm:px-6 sm:pt-28 lg:px-8">
        <header className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex items-start gap-3">
            <span className="rounded-xl bg-blue-100 p-3 text-blue-600 dark:bg-blue-900/40 dark:text-blue-300">
              <BatteryCharging className="h-6 w-6" aria-hidden="true" />
            </span>
            <div>
              <h1 className="text-2xl font-bold text-gray-900 dark:text-gray-100 sm:text-3xl">
                Meeting Energy Predictor
              </h1>
              <p className="mt-1 max-w-2xl text-sm text-gray-600 dark:text-gray-400">
                See how each day&apos;s schedule drains your focus, which
                meetings cost the most, and where to protect your best hours.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setReloadToken((value) => value + 1)}
            disabled={loading}
            className="inline-flex items-center justify-center gap-2 rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm font-medium text-gray-700 shadow-sm transition hover:bg-gray-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 disabled:cursor-not-allowed disabled:opacity-60 dark:border-gray-600 dark:bg-gray-800 dark:text-gray-200 dark:hover:bg-gray-700"
          >
            <RefreshCw
              className={`h-4 w-4 ${loading ? "animate-spin" : ""}`}
              aria-hidden="true"
            />
            Refresh
          </button>
        </header>

        <div
          className={`${CARD_CLASS} mt-6 flex flex-col gap-3 p-3 sm:flex-row sm:items-center sm:justify-between`}
        >
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => shiftWeek(-7)}
              aria-label="Previous week"
              className="rounded-lg border border-gray-300 p-1.5 text-gray-600 transition hover:bg-gray-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:border-gray-600 dark:text-gray-300 dark:hover:bg-gray-700"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            </button>
            <p className="text-sm font-semibold text-gray-900 dark:text-gray-100">
              {format(parseISO(weekStart), "MMM d")} –{" "}
              {format(parseISO(weekEnd), "MMM d, yyyy")}
            </p>
            <button
              type="button"
              onClick={() => shiftWeek(7)}
              aria-label="Next week"
              className="rounded-lg border border-gray-300 p-1.5 text-gray-600 transition hover:bg-gray-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:border-gray-600 dark:text-gray-300 dark:hover:bg-gray-700"
            >
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
          <div className="flex items-center gap-3">
            {loading && forecast ? (
              <span
                role="status"
                className="text-xs font-medium text-gray-500 dark:text-gray-400"
              >
                Updating forecast…
              </span>
            ) : null}
            <button
              type="button"
              onClick={() => setWeekStart(getMondayISO())}
              disabled={isCurrentWeek}
              className="rounded-lg bg-gray-900 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-gray-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 disabled:cursor-not-allowed disabled:bg-gray-300 disabled:text-gray-600 dark:bg-blue-600 dark:hover:bg-blue-500 dark:disabled:bg-gray-700 dark:disabled:text-gray-400"
            >
              This week
            </button>
          </div>
        </div>

        {loading && !forecast ? (
          <div
            role="status"
            aria-live="polite"
            aria-busy="true"
            className="mt-6 space-y-6"
          >
            <span className="sr-only">Loading energy forecast</span>
            <div className="grid gap-2 sm:grid-cols-5">
              {Array.from({ length: 5 }, (_, index) => (
                <div
                  key={index}
                  className="h-24 animate-pulse rounded-xl bg-gray-200 dark:bg-gray-800"
                />
              ))}
            </div>
            <div className="grid gap-6 lg:grid-cols-3">
              <div className="h-80 animate-pulse rounded-xl bg-gray-200 dark:bg-gray-800" />
              <div className="h-80 animate-pulse rounded-xl bg-gray-200 dark:bg-gray-800 lg:col-span-2" />
            </div>
            <div className="h-64 animate-pulse rounded-xl bg-gray-200 dark:bg-gray-800" />
          </div>
        ) : error ? (
          <div className={`${CARD_CLASS} mt-6 p-8 text-center`}>
            <AlertCircle
              className="mx-auto h-10 w-10 text-red-500"
              aria-hidden="true"
            />
            <h2 className="mt-3 text-lg font-semibold text-gray-900 dark:text-gray-100">
              We couldn&apos;t build your energy forecast
            </h2>
            <p className="mt-1 text-sm text-gray-600 dark:text-gray-400">
              {error}
            </p>
            <button
              type="button"
              onClick={() => setReloadToken((value) => value + 1)}
              className="mt-4 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-blue-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
            >
              Try again
            </button>
          </div>
        ) : forecast && day ? (
          <>
            {forecast.meetingCount === 0 ? (
              <div className="mt-6 flex items-start gap-3 rounded-xl border border-blue-200 bg-blue-50 p-4 text-sm text-blue-800 dark:border-blue-800 dark:bg-blue-900/30 dark:text-blue-200">
                <Sparkles
                  className="mt-0.5 h-5 w-5 shrink-0"
                  aria-hidden="true"
                />
                <p>
                  No meetings are scheduled for this week yet, so the forecast
                  below shows your baseline energy rhythm.{" "}
                  <Link
                    to="/meetings"
                    className="font-semibold underline underline-offset-2"
                  >
                    Review your meetings
                  </Link>{" "}
                  to plan a calmer week.
                </p>
              </div>
            ) : null}

            <div
              className="mt-6 grid gap-2 sm:grid-cols-5"
              role="group"
              aria-label="Choose a weekday"
            >
              {forecast.days.map((option, index) => {
                const selected = index === activeDayIndex;
                const isToday = option.date === todayISO;
                return (
                  <button
                    key={option.date}
                    type="button"
                    onClick={() => {
                      setActiveDayIndex(index);
                      setExpandedIds(new Set());
                    }}
                    aria-pressed={selected}
                    aria-label={`${option.dayName}, ${format(
                      parseISO(option.date),
                      "MMMM d",
                    )}, overall energy ${option.overallEnergyScore} percent, grade ${
                      option.grade.grade
                    }`}
                    className={`rounded-xl border p-3 text-left transition focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                      selected
                        ? "border-blue-500 bg-blue-50 ring-2 ring-blue-500/40 dark:border-blue-400 dark:bg-blue-900/30"
                        : "border-gray-200 bg-white hover:border-blue-300 hover:bg-gray-50 dark:border-gray-700 dark:bg-gray-800 dark:hover:bg-gray-700/50"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
                        {option.shortName}
                      </span>
                      {isToday ? (
                        <span className="rounded-full bg-blue-100 px-1.5 py-0.5 text-[10px] font-semibold text-blue-700 dark:bg-blue-900/60 dark:text-blue-200">
                          Today
                        </span>
                      ) : null}
                    </div>
                    <p className="mt-1 text-sm font-semibold text-gray-900 dark:text-gray-100">
                      {format(parseISO(option.date), "MMM d")}
                    </p>
                    <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
                      {option.meetingCount} meeting
                      {option.meetingCount === 1 ? "" : "s"}
                    </p>
                    <p
                      className="mt-1 text-lg font-bold"
                      style={{ color: option.band.color }}
                    >
                      {option.overallEnergyScore}%{" "}
                      <span className="text-xs font-semibold">
                        {option.grade.grade}
                      </span>
                    </p>
                  </button>
                );
              })}
            </div>

            <div className="mt-6 flex flex-wrap items-end justify-between gap-2">
              <div>
                <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100">
                  {day.dayName}, {format(parseISO(day.date), "MMMM d")}
                </h2>
                <p className="text-sm text-gray-500 dark:text-gray-400">
                  {day.meetingCount === 0
                    ? "No meetings — baseline energy only."
                    : `${day.meetingCount} meeting${
                        day.meetingCount === 1 ? "" : "s"
                      } totaling ${formatMinutes(day.totalMeetingMinutes)}.`}
                </p>
              </div>
              <span
                className="rounded-full px-3 py-1 text-xs font-semibold"
                style={{
                  backgroundColor: `${day.band.color}1a`,
                  color: day.band.color,
                }}
              >
                {day.band.label}
              </span>
            </div>

            <section className="mt-4 grid gap-6 lg:grid-cols-3">
              <div className={`${CARD_CLASS} p-6`}>
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
                    Overall energy score
                  </h2>
                  <span
                    className="rounded-full bg-gray-100 px-2 py-0.5 text-[11px] font-medium text-gray-600 dark:bg-gray-700 dark:text-gray-300"
                    title="Energy is scored from 0 to 100. Higher scores mean more energy available."
                  >
                    Higher is better
                  </span>
                </div>
                <div className="mt-4 flex flex-col items-center">
                  <EnergyRing
                    score={day.overallEnergyScore}
                    grade={day.grade}
                    color={day.band.color}
                  />
                  <p
                    className="mt-3 text-sm font-semibold"
                    style={{ color: day.band.color }}
                  >
                    {day.band.label}
                  </p>
                  <p className="text-xs text-gray-500 dark:text-gray-400">
                    {day.grade.grade} · {day.grade.label}
                  </p>
                </div>
                <dl className="mt-6 grid grid-cols-2 gap-4 text-sm">
                  <div>
                    <dt className="text-gray-500 dark:text-gray-400">
                      Energy drain
                    </dt>
                    <dd className="font-semibold text-gray-900 dark:text-gray-100">
                      {day.totalEnergyDrain}%
                    </dd>
                  </div>
                  <div>
                    <dt className="text-gray-500 dark:text-gray-400">
                      Average energy
                    </dt>
                    <dd className="font-semibold text-gray-900 dark:text-gray-100">
                      {day.averageEnergy}%
                    </dd>
                  </div>
                  <div>
                    <dt className="text-gray-500 dark:text-gray-400">Peak</dt>
                    <dd className="font-semibold text-gray-900 dark:text-gray-100">
                      {day.peakHour.label} · {day.peakHour.energy}%
                    </dd>
                  </div>
                  <div>
                    <dt className="text-gray-500 dark:text-gray-400">Lowest</dt>
                    <dd className="font-semibold text-gray-900 dark:text-gray-100">
                      {day.lowestHour.label} · {day.lowestHour.energy}%
                    </dd>
                  </div>
                </dl>
              </div>

              <div className={`${CARD_CLASS} flex flex-col p-6 lg:col-span-2`}>
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
                    Daily drain at a glance
                  </h2>
                  <TrendingDown
                    className="h-5 w-5 text-gray-400"
                    aria-hidden="true"
                  />
                </div>
                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  <Kpi
                    icon={CalendarDays}
                    label="Meetings"
                    value={day.meetingCount}
                    hint={`${formatMinutes(day.totalMeetingMinutes)} scheduled`}
                  />
                  <Kpi
                    icon={Clock}
                    label="Total meeting time"
                    value={formatMinutes(day.totalMeetingMinutes)}
                    hint="8 AM – 8 PM window"
                  />
                  <Kpi
                    icon={ArrowLeftRight}
                    label="Back-to-back"
                    value={day.backToBackMeetingCount}
                    hint={
                      day.backToBackMeetingCount > 0
                        ? "Gaps under 15 minutes"
                        : "No tight gaps"
                    }
                  />
                  <Kpi
                    icon={TrendingDown}
                    label="Energy drain"
                    value={`${day.totalEnergyDrain}%`}
                    hint={`${day.overallEnergyScore}% energy remains`}
                  />
                </div>
                <div className="mt-auto pt-5">
                  <div className="flex items-center justify-between text-xs text-gray-500 dark:text-gray-400">
                    <span>Meeting drain</span>
                    <span>{day.totalEnergyDrain} / 100</span>
                  </div>
                  <div
                    className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-gray-200 dark:bg-gray-700"
                    role="img"
                    aria-label={`Meeting drain ${day.totalEnergyDrain} out of 100`}
                  >
                    <div
                      className="h-full rounded-full transition-all duration-500"
                      style={{
                        width: `${day.totalEnergyDrain}%`,
                        backgroundColor: day.band.color,
                      }}
                    />
                  </div>
                  <p className="mt-2 text-xs text-gray-500 dark:text-gray-400">
                    The gauge starts at 100 and subtracts each meeting&apos;s
                    weighted cost. A {day.grade.grade} day means{" "}
                    {day.grade.label.toLowerCase()}.
                  </p>
                </div>
              </div>
            </section>

            <section className={`${CARD_CLASS} mt-6 p-6`}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100">
                    Hourly energy forecast
                  </h2>
                  <p className="text-sm text-gray-500 dark:text-gray-400">
                    Taller bars mean more available energy. Meeting time is
                    distributed across the hours it overlaps.
                  </p>
                </div>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-gray-100 px-2.5 py-1 text-xs font-medium text-gray-600 dark:bg-gray-700 dark:text-gray-300">
                  <Activity className="h-3.5 w-3.5" aria-hidden="true" />8 AM –
                  8 PM
                </span>
              </div>

              <div
                className="mt-5 h-72 w-full sm:h-80"
                role="img"
                aria-label={`Hourly energy forecast from 8 AM to 8 PM for ${day.dayName}. Peak energy ${day.peakHour.energy}% at ${day.peakHour.label}; lowest ${day.lowestHour.energy}% at ${day.lowestHour.label}.`}
              >
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={day.hourly}
                    margin={{ top: 12, right: 8, left: -18, bottom: 0 }}
                  >
                    <CartesianGrid
                      strokeDasharray="3 3"
                      vertical={false}
                      stroke="currentColor"
                      className="text-gray-200 dark:text-gray-700"
                    />
                    <XAxis
                      dataKey="label"
                      interval={0}
                      angle={-35}
                      textAnchor="end"
                      height={56}
                      tick={{ fontSize: 11, fill: "currentColor" }}
                      className="text-gray-500 dark:text-gray-400"
                    />
                    <YAxis
                      domain={[0, 100]}
                      ticks={[0, 25, 50, 75, 100]}
                      width={36}
                      tick={{ fontSize: 11, fill: "currentColor" }}
                      className="text-gray-500 dark:text-gray-400"
                    />
                    <Tooltip content={<EnergyTooltip />} cursor={false} />
                    <ReferenceLine
                      y={day.averageEnergy}
                      stroke="#6366f1"
                      strokeDasharray="4 4"
                      label={{
                        value: `Avg ${day.averageEnergy}%`,
                        position: "insideTopRight",
                        fill: "#6366f1",
                        fontSize: 11,
                      }}
                    />
                    <Bar dataKey="energy" radius={[6, 6, 0, 0]} maxBarSize={46}>
                      {day.hourly.map((point) => (
                        <Cell key={point.hour} fill={point.color} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>

              {model?.bands?.length ? (
                <div className="mt-3 flex flex-wrap gap-x-4 gap-y-2">
                  {model.bands.map((band) => (
                    <span
                      key={band.id}
                      className="inline-flex items-center gap-1.5 text-xs text-gray-600 dark:text-gray-300"
                    >
                      <span
                        className="h-2.5 w-2.5 rounded-full"
                        style={{ backgroundColor: band.color }}
                        aria-hidden="true"
                      />
                      {band.label}
                      <span className="text-gray-400 dark:text-gray-500">
                        ({band.range})
                      </span>
                    </span>
                  ))}
                </div>
              ) : null}
            </section>

            <section className="mt-6">
              <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100">
                Time-of-day analysis
              </h2>
              <p className="text-sm text-gray-500 dark:text-gray-400">
                Morning focus is usually your best; afternoons and evenings
                carry the compounding cost of the day.
              </p>
              <div className="mt-3 grid gap-3 sm:grid-cols-3">
                {["morning", "afternoon", "evening"]
                  .map((key) => day.timeOfDay[key])
                  .filter(Boolean)
                  .map((period) => (
                    <div key={period.id} className={`${CARD_CLASS} p-4`}>
                      <div className="flex items-center justify-between">
                        <h3 className="font-semibold text-gray-900 dark:text-gray-100">
                          {period.label}
                        </h3>
                        <span className="text-xs text-gray-500 dark:text-gray-400">
                          {period.range}
                        </span>
                      </div>
                      <p
                        className="mt-2 text-2xl font-bold"
                        style={{ color: period.color }}
                      >
                        {period.averageEnergy}%
                      </p>
                      <p
                        className="text-xs font-medium"
                        style={{ color: period.color }}
                      >
                        {period.bandLabel}
                      </p>
                      <div className="mt-3 h-2 overflow-hidden rounded-full bg-gray-200 dark:bg-gray-700">
                        <div
                          className="h-full rounded-full transition-all duration-500"
                          style={{
                            width: `${period.averageEnergy}%`,
                            backgroundColor: period.color,
                          }}
                        />
                      </div>
                      <p className="mt-2 text-xs text-gray-500 dark:text-gray-400">
                        {period.meetingCount} meeting
                        {period.meetingCount === 1 ? "" : "s"} · {period.drain}{" "}
                        drain points
                      </p>
                    </div>
                  ))}
              </div>
            </section>

            <section className="mt-6 grid gap-6 lg:grid-cols-3">
              <div className={`${CARD_CLASS} p-6 lg:col-span-2`}>
                <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100">
                  What is draining your energy
                </h2>
                <p className="text-sm text-gray-500 dark:text-gray-400">
                  Six weighted factors explain every meeting&apos;s cost.
                </p>
                <ul className="mt-5 space-y-5">
                  {day.factors.map((factor, index) => (
                    <li key={factor.id}>
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-start gap-3">
                          <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-blue-100 text-xs font-bold text-blue-700 dark:bg-blue-900/50 dark:text-blue-200">
                            {index + 1}
                          </span>
                          <div>
                            <p className="text-sm font-semibold text-gray-900 dark:text-gray-100">
                              {factor.label}
                            </p>
                            <p className="text-xs text-gray-500 dark:text-gray-400">
                              {factor.description}
                            </p>
                          </div>
                        </div>
                        <span className="shrink-0 rounded-full bg-gray-100 px-2 py-0.5 text-[11px] font-medium text-gray-600 dark:bg-gray-700 dark:text-gray-300">
                          {Math.round(factor.weight * 100)}% weight
                        </span>
                      </div>
                      <div className="mt-2 h-2 overflow-hidden rounded-full bg-gray-200 dark:bg-gray-700">
                        <div
                          className="h-full rounded-full bg-blue-500 transition-all duration-500"
                          style={{ width: `${factor.averageScore}%` }}
                        />
                      </div>
                      <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                        Average intensity {factor.averageScore}/100 ·{" "}
                        {factor.share}% of today&apos;s drain
                      </p>
                    </li>
                  ))}
                </ul>
              </div>

              <div className={`${CARD_CLASS} p-6`}>
                <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100">
                  How the score works
                </h2>
                <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
                  Higher scores mean more energy left. Every meeting subtracts
                  its weighted cost from a 100-point day.
                </p>
                <div className="mt-4 rounded-lg bg-gray-50 p-3 font-mono text-sm text-gray-700 dark:bg-gray-900/50 dark:text-gray-200">
                  100 − {day.totalEnergyDrain} drain ={" "}
                  <span className="font-bold" style={{ color: day.band.color }}>
                    {day.overallEnergyScore}
                  </span>
                </div>
                <p className="mt-3 text-sm text-gray-500 dark:text-gray-400">
                  Score is capped between 0 and 100. A single meeting&apos;s
                  cost combines duration, time of day, back-to-back load,
                  participant count, meeting type, and day-of-week fatigue.
                </p>
                {model?.grades?.length ? (
                  <div className="mt-4">
                    <h3 className="text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
                      Grade scale
                    </h3>
                    <ul className="mt-2 space-y-1 text-sm">
                      {model.grades.map((entry) => (
                        <li
                          key={entry.grade}
                          className="flex items-center justify-between gap-2 text-gray-600 dark:text-gray-300"
                        >
                          <span className="font-semibold">{entry.grade}</span>
                          <span className="text-xs">
                            {entry.minScore}–100 · {entry.label}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}
              </div>
            </section>

            <section className="mt-6">
              <div className="flex items-center gap-2">
                <Lightbulb
                  className="h-5 w-5 text-amber-500"
                  aria-hidden="true"
                />
                <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100">
                  Eight ways to protect your energy
                </h2>
              </div>
              <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
                Recommendations adapt to {day.dayName}&apos;s schedule.
              </p>
              <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {day.tips.map((tip) => {
                  const Icon = TIP_ICONS[tip.icon] || Sparkles;
                  return (
                    <article
                      key={tip.id}
                      className={`${CARD_CLASS} flex flex-col p-4 ${
                        tip.recommended
                          ? "border-blue-300 ring-1 ring-blue-300 dark:border-blue-700 dark:ring-blue-700"
                          : ""
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="rounded-lg bg-blue-50 p-2 text-blue-600 dark:bg-blue-900/40 dark:text-blue-300">
                          <Icon className="h-4 w-4" aria-hidden="true" />
                        </span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                            tip.impact === "high"
                              ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300"
                              : "bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300"
                          }`}
                        >
                          {tip.impact === "high" ? "High" : "Medium"} impact
                        </span>
                      </div>
                      <h3 className="mt-3 text-sm font-semibold text-gray-900 dark:text-gray-100">
                        {tip.title}
                      </h3>
                      <p className="mt-1 flex-1 text-xs text-gray-500 dark:text-gray-400">
                        {tip.description}
                      </p>
                      {tip.recommended ? (
                        <p className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-blue-600 dark:text-blue-300">
                          <Sparkles
                            className="h-3.5 w-3.5"
                            aria-hidden="true"
                          />
                          Recommended for this day
                        </p>
                      ) : null}
                    </article>
                  );
                })}
              </div>
            </section>

            <section className="mt-6">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100">
                  Meeting-by-meeting breakdown
                </h2>
                <span className="text-sm text-gray-500 dark:text-gray-400">
                  {day.meetingCount} on {day.shortName}
                </span>
              </div>

              {day.meetings.length === 0 ? (
                <div className={`${CARD_CLASS} mt-3 p-8 text-center`}>
                  <CalendarX
                    className="mx-auto h-10 w-10 text-gray-400"
                    aria-hidden="true"
                  />
                  <p className="mt-3 font-semibold text-gray-900 dark:text-gray-100">
                    No meetings on {day.dayName}
                  </p>
                  <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
                    {day.overallEnergyScore}% energy available. Keep it clear
                    for deep work and recovery.
                  </p>
                  <Link
                    to="/meetings"
                    className="mt-4 inline-flex items-center gap-1 rounded-lg border border-gray-300 px-3 py-2 text-sm font-medium text-gray-700 transition hover:bg-gray-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:border-gray-600 dark:text-gray-200 dark:hover:bg-gray-700"
                  >
                    View all meetings
                  </Link>
                </div>
              ) : (
                <div className="mt-3 space-y-3">
                  {day.meetings.map((meeting) => {
                    const expanded = expandedIds.has(meeting.id);
                    const costColor = getCostColor(meeting.energyCost);
                    return (
                      <div
                        key={meeting.id}
                        className={`${CARD_CLASS} overflow-hidden`}
                      >
                        <button
                          type="button"
                          onClick={() => toggleMeeting(meeting.id)}
                          aria-expanded={expanded}
                          aria-controls={`meeting-details-${meeting.id}`}
                          className="flex w-full items-center gap-3 p-4 text-left transition hover:bg-gray-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:hover:bg-gray-700/40"
                        >
                          <span
                            className="flex h-11 w-11 shrink-0 flex-col items-center justify-center rounded-lg text-sm font-bold"
                            style={{
                              backgroundColor: `${costColor}1a`,
                              color: costColor,
                            }}
                            aria-hidden="true"
                          >
                            {meeting.energyCost}
                            <span className="text-[9px] font-semibold uppercase">
                              cost
                            </span>
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <h3 className="truncate font-semibold text-gray-900 dark:text-gray-100">
                                {meeting.title}
                              </h3>
                              {meeting.isBackToBack ? (
                                <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-700 dark:bg-amber-900/40 dark:text-amber-300">
                                  <ArrowLeftRight
                                    className="h-3 w-3"
                                    aria-hidden="true"
                                  />
                                  Back-to-back
                                </span>
                              ) : null}
                            </div>
                            <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
                              {meeting.startTime} – {meeting.endTime} ·{" "}
                              {formatMinutes(meeting.durationMinutes)} ·{" "}
                              {meeting.type.label} · {meeting.participantCount}{" "}
                              participant
                              {meeting.participantCount === 1 ? "" : "s"}
                            </p>
                          </div>
                          <div className="hidden text-right sm:block">
                            <p
                              className="text-sm font-semibold"
                              style={{ color: costColor }}
                            >
                              {meeting.energyCost}%
                            </p>
                            <p className="text-[11px] uppercase tracking-wide text-gray-400">
                              energy cost
                            </p>
                          </div>
                          <ChevronDown
                            className={`h-5 w-5 shrink-0 text-gray-400 transition-transform ${
                              expanded ? "rotate-180" : ""
                            }`}
                            aria-hidden="true"
                          />
                        </button>

                        {expanded ? (
                          <div
                            id={`meeting-details-${meeting.id}`}
                            className="grid gap-4 border-t border-gray-200 p-4 text-sm dark:border-gray-700 sm:grid-cols-2"
                          >
                            <div>
                              <h4 className="text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
                                Meeting profile
                              </h4>
                              <dl className="mt-2 space-y-1.5">
                                <div className="flex justify-between gap-2">
                                  <dt className="text-gray-500 dark:text-gray-400">
                                    Type
                                  </dt>
                                  <dd className="font-medium text-gray-900 dark:text-gray-100">
                                    {meeting.type.label}
                                  </dd>
                                </div>
                                <div className="flex justify-between gap-2">
                                  <dt className="text-gray-500 dark:text-gray-400">
                                    Optimal time
                                  </dt>
                                  <dd className="font-medium text-gray-900 dark:text-gray-100">
                                    {meeting.type.optimalTime}
                                  </dd>
                                </div>
                                <div className="flex justify-between gap-2">
                                  <dt className="text-gray-500 dark:text-gray-400">
                                    Energy cost
                                  </dt>
                                  <dd
                                    className="font-medium"
                                    style={{ color: costColor }}
                                  >
                                    {meeting.energyCost} points
                                  </dd>
                                </div>
                                <div className="flex justify-between gap-2">
                                  <dt className="text-gray-500 dark:text-gray-400">
                                    Gap before
                                  </dt>
                                  <dd className="font-medium text-gray-900 dark:text-gray-100">
                                    {meeting.gapMinutesBefore === null
                                      ? "First meeting"
                                      : meeting.gapMinutesBefore < 0
                                        ? "Overlaps previous meeting"
                                        : `${meeting.gapMinutesBefore} min`}
                                  </dd>
                                </div>
                              </dl>
                            </div>
                            <div>
                              <h4 className="text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
                                Factor contributions
                              </h4>
                              <ul className="mt-2 space-y-1.5">
                                {meeting.factors.map((factor) => (
                                  <li
                                    key={factor.id}
                                    className="flex items-center justify-between gap-2"
                                  >
                                    <span className="text-gray-600 dark:text-gray-300">
                                      {factor.label}
                                    </span>
                                    <span className="text-xs text-gray-500 dark:text-gray-400">
                                      {factor.score}/100 · +
                                      {factor.contribution}
                                    </span>
                                  </li>
                                ))}
                              </ul>
                            </div>
                          </div>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </>
        ) : null}
      </main>
    </div>
  );
};

export default MeetingEnergyPredictor;
