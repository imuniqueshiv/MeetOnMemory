import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

describe("Meeting wellness dashboard routing (#2516)", () => {
  const routesDir = dirname(fileURLToPath(import.meta.url));
  const protectedRoutesSource = readFileSync(
    join(routesDir, "../ProtectedRoutes.jsx"),
    "utf8",
  );
  const navbarSource = readFileSync(
    join(routesDir, "../../components/Navbar.jsx"),
    "utf8",
  );
  const dashboardSource = readFileSync(
    join(routesDir, "../../pages/Dashboard.jsx"),
    "utf8",
  );

  it("lazy-loads the wellness page at /meeting-wellness", () => {
    expect(protectedRoutesSource).toMatch(
      /import\("\.\.\/pages\/MeetingWellnessDashboard\.jsx"\)/,
    );
    expect(protectedRoutesSource).toMatch(
      /path="\/meeting-wellness"[\s\S]*<MeetingWellnessDashboard \/>/,
    );
  });

  it("guards the route with reports.view", () => {
    expect(protectedRoutesSource).toMatch(
      /path="\/meeting-wellness"[\s\S]*resource="reports" action="view"/,
    );
  });

  it("links to the page from the Insights menu", () => {
    expect(navbarSource).toMatch(/href: "\/meeting-wellness"/);
    expect(navbarSource).toMatch(/t\("navbar\.meetingWellness"\)/);
  });

  it("exposes a dashboard feature card for the wellness page", () => {
    expect(dashboardSource).toMatch(/"meeting-wellness": "\/meeting-wellness"/);
    expect(dashboardSource).toMatch(/id: "meeting-wellness"/);
  });
});
