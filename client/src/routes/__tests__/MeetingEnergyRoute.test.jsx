import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

describe("Meeting energy predictor routing", () => {
  const routesDir = dirname(fileURLToPath(import.meta.url));
  const protectedRoutesSource = readFileSync(
    join(routesDir, "../ProtectedRoutes.jsx"),
    "utf8",
  );
  const navbarSource = readFileSync(
    join(routesDir, "../../components/Navbar.jsx"),
    "utf8",
  );

  it("lazy-loads the predictor page at /energy", () => {
    expect(protectedRoutesSource).toMatch(
      /import\("\.\.\/pages\/MeetingEnergyPredictor\.jsx"\)/,
    );
    expect(protectedRoutesSource).toMatch(
      /path="\/energy"[\s\S]*<MeetingEnergyPredictor \/>/,
    );
  });

  it("guards the route with reports.view like the other analytics pages", () => {
    expect(protectedRoutesSource).toMatch(
      /path="\/energy"[\s\S]*resource="reports" action="view"/,
    );
  });

  it("links to the page from the Insights menu", () => {
    expect(navbarSource).toMatch(/href: "\/energy"/);
    expect(navbarSource).toMatch(/t\("navbar\.meetingEnergy"\)/);
  });
});
