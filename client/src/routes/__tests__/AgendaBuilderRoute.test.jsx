import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

describe("Agenda builder routing (#2673)", () => {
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
  const localeSource = readFileSync(
    join(routesDir, "../../locales/en.json"),
    "utf8",
  );

  it("lazy-loads the agenda builder page at /agenda-builder", () => {
    expect(protectedRoutesSource).toMatch(
      /import\("\.\.\/pages\/AgendaBuilder\.jsx"\)/,
    );
    expect(protectedRoutesSource).toMatch(
      /path="\/agenda-builder"[\s\S]*<AgendaBuilder \/>/,
    );
  });

  it("guards the route with meetings.view", () => {
    expect(protectedRoutesSource).toMatch(
      /path="\/agenda-builder"[\s\S]*resource="meetings" action="view"/,
    );
  });

  it("links to the page from the Meetings navigation menu", () => {
    expect(navbarSource).toMatch(/href: "\/agenda-builder"/);
    expect(navbarSource).toMatch(/t\("navbar\.agendaBuilder"\)/);
    expect(localeSource).toMatch(/"agendaBuilder": "Agenda Builder"/);
  });

  it("exposes a dashboard feature card for the agenda builder", () => {
    expect(dashboardSource).toMatch(/"agenda-builder": "\/agenda-builder"/);
    expect(dashboardSource).toMatch(/id: "agenda-builder"/);
  });
});
