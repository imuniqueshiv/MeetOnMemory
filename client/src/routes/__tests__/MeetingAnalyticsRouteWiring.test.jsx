import React from "react";
import { render, screen } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { MemoryRouter, Routes } from "react-router-dom";
import ProtectedRoutes from "../ProtectedRoutes";
import AppContent from "../../context/AppContent";

const state = vi.hoisted(() => ({
  permissions: {},
  shouldThrow: false,
}));

vi.mock("../../hooks/useRBAC.js", () => ({
  useRBAC: () => ({
    hasPermission: (resource, action) =>
      state.permissions[`${resource}:${action}`] ?? true,
  }),
}));

vi.mock("../../pages/MeetingAnalytics.jsx", () => ({
  default: function MockMeetingAnalytics() {
    if (state.shouldThrow) {
      throw new Error("analytics crashed");
    }
    return (
      <div data-testid="meeting-analytics-page">Meeting Analytics Page</div>
    );
  },
}));

vi.mock("../../pages/AccessDenied.jsx", () => ({
  default: () => <div data-testid="access-denied">Access Denied</div>,
}));

const appContextValue = {
  isLoggedin: true,
  loading: false,
  userData: {
    _id: "u_1",
    email: "user@example.com",
    role: "member",
    hasCompletedOnboarding: true,
  },
};

const renderRoute = (initialPath) =>
  render(
    <AppContent.Provider value={appContextValue}>
      <MemoryRouter initialEntries={[initialPath]}>
        <Routes>{ProtectedRoutes}</Routes>
      </MemoryRouter>
    </AppContent.Provider>,
  );

describe("MeetingAnalytics route wiring (#2736)", () => {
  beforeEach(() => {
    state.permissions = {};
    state.shouldThrow = false;
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it.each([
    "/meeting/meeting-123/analytics",
    "/meetings/meeting-123/analytics",
    "/analytics/meetings/meeting-123",
  ])("mounts MeetingAnalytics on %s", async (path) => {
    renderRoute(path);

    expect(
      await screen.findByTestId("meeting-analytics-page"),
    ).toBeInTheDocument();
  });

  it("guards the analytics route with reports:view permission", async () => {
    state.permissions["reports:view"] = false;

    renderRoute("/meeting/meeting-123/analytics");

    expect(await screen.findByTestId("access-denied")).toBeInTheDocument();
    expect(
      screen.queryByTestId("meeting-analytics-page"),
    ).not.toBeInTheDocument();
  });

  it("renders the route error boundary when analytics fails", async () => {
    state.shouldThrow = true;

    renderRoute("/meeting/meeting-123/analytics");

    const fallback = await screen.findByTestId("route-error-fallback");
    expect(fallback).toHaveAttribute("data-section", "Meeting Analytics");
    expect(screen.getByText("analytics crashed")).toBeInTheDocument();
  });
});
