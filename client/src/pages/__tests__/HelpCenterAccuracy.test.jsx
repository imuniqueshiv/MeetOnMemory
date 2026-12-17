import React from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import { describe, it, expect, vi } from "vitest";
import { MemoryRouter } from "react-router-dom";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import HelpCenter from "../HelpCenter.jsx";
import {
  faqs,
  troubleshootingGuides,
} from "../../constants/helpCenterContent.js";

vi.mock("../../components/Navbar.jsx", () => ({
  default: () => <nav data-testid="navbar" />,
}));

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const clientRoot = path.resolve(__dirname, "../../..");
const repoRoot = path.resolve(clientRoot, "..");
const readRepoFile = (relativePath) =>
  fs.readFileSync(path.join(repoRoot, relativePath), "utf8");

const findFaq = (pattern) => {
  const faq = faqs.find((item) => pattern.test(item.q));
  if (!faq) throw new Error(`FAQ not found for ${pattern}`);
  return faq;
};

const collectRoutePaths = () => {
  const routeFiles = [
    "client/src/routes/ProtectedRoutes.jsx",
    "client/src/routes/PublicRoutes.jsx",
  ];
  const routes = new Set();
  for (const file of routeFiles) {
    const source = readRepoFile(file);
    for (const match of source.matchAll(/path=["']([^"']+)["']/g)) {
      const route = match[1];
      routes.add(route);
      if (route.endsWith("/*")) routes.add(route.slice(0, -2));
    }
  }
  return routes;
};

describe("HelpCenter content accuracy (#2241)", () => {
  it("documents Clerk for password and account security instead of local passwords", () => {
    const passwordFaq = findFaq(/password|secure my account/i);
    expect(passwordFaq.a).toMatch(/Clerk/);
    expect(passwordFaq.a).toMatch(/Manage account security/i);
    expect(passwordFaq.a).toMatch(/change your password/i);
    expect(passwordFaq.a).not.toMatch(/Change Password/i);
    expect(passwordFaq.a).not.toMatch(/stored locally|local authentication/i);

    const securitySection = readRepoFile(
      "client/src/components/settings/ClerkSecuritySection.jsx",
    );
    const settingsPage = readRepoFile("client/src/pages/Settings.jsx");
    expect(securitySection).toMatch(/openUserProfile/);
    expect(settingsPage).toMatch(/Manage account security/);
  });

  it("lists the full RBAC role hierarchy and matches server permissions", () => {
    const rbac = readRepoFile("server/utils/rbacPermissions.js");
    const roleFaq = findFaq(/roles and permissions/i);
    const roles = ["Owner", "Admin", "Moderator", "Member", "Viewer", "Guest"];

    for (const role of roles) {
      expect(roleFaq.a).toContain(role);
      expect(rbac.toLowerCase()).toContain(`"${role.toLowerCase()}"`);
    }

    // Meeting creation must list server-allowed roles and never claim "at least Moderator".
    expect(roleFaq.a).toMatch(
      /Meeting creation requires Owner, Admin, Moderator, or Member/i,
    );
    expect(roleFaq.a).not.toMatch(/at least a Moderator/i);

    const meetingsCreate = rbac.match(
      /meetings:\s*\{[\s\S]*?create:\s*\[([^\]]+)\]/,
    );
    expect(meetingsCreate).not.toBeNull();
    expect(meetingsCreate[1]).not.toContain('"viewer"');
    expect(meetingsCreate[1]).not.toContain('"guest"');

    // Viewer can run AI Search (server allows ai_search.search for viewer), guest cannot.
    expect(roleFaq.a).toMatch(/Viewers are read-only[^.]*run AI Search/i);
    expect(roleFaq.a).not.toMatch(/Viewers[^.]*cannot[^.]*run AI Search/i);
    expect(roleFaq.a).toMatch(
      /Guests cannot create meetings or run AI Search/i,
    );

    const aiSearch = rbac.match(
      /ai_search:\s*\{[\s\S]*?search:\s*\[([^\]]+)\]/,
    );
    expect(aiSearch).not.toBeNull();
    expect(aiSearch[1]).toContain('"viewer"');
    expect(aiSearch[1]).not.toContain('"guest"');

    expect(roleFaq.a).toMatch(
      /Analytics views are limited to Owner, Admin, or Moderator/i,
    );
    expect(roleFaq.a).toMatch(
      /audit logs and the admin panel require Owner or Admin/i,
    );
  });

  it("only links to routes that exist in the router configuration", () => {
    const routes = collectRoutePaths();
    expect(routes.has("/settings")).toBe(true);
    expect(routes.has("/help-center")).toBe(true);

    for (const faq of faqs) {
      for (const link of faq.links || []) {
        expect(
          routes.has(link.to),
          `FAQ "${faq.q}" links to missing route ${link.to}`,
        ).toBe(true);
      }
    }
  });

  it("matches server-supported upload formats and avoids unsupported size promises", () => {
    const controller = readRepoFile(
      "server/controllers/resumableUploadController.js",
    );
    const extMatch = controller.match(
      /ALLOWED_RECORDING_EXTENSIONS\s*=\s*\[([^\]]+)\]/,
    );
    expect(extMatch).not.toBeNull();
    const extensions = [...extMatch[1].matchAll(/"\.([a-z0-9]+)"/gi)].map(
      (match) => match[1].toUpperCase(),
    );
    expect(extensions.length).toBeGreaterThan(0);

    const formatsFaq = findFaq(/file formats/i);
    for (const ext of extensions) {
      expect(formatsFaq.a).toMatch(new RegExp(`\\b${ext}\\b`));
    }
    expect(formatsFaq.a).not.toMatch(/250MB|1GB/i);
    expect(formatsFaq.a).toMatch(/5 MB chunks/i);

    const uploadSource = readRepoFile(
      "client/src/hooks/useUploadMeetingApi.js",
    );
    expect(uploadSource).toMatch(/5 \* 1024 \* 1024/);
  });

  it("does not promise fixed transcription timings", () => {
    const timingFaq = findFaq(/how long does transcription take/i);
    expect(timingFaq.a).toMatch(/no fixed processing time/i);
    expect(timingFaq.a).not.toMatch(/15-30%|10-15 minutes/i);
  });

  it("describes Memory Consolidation behavior and permissions from the implementation", () => {
    const consolidationFaq = findFaq(/Memory Consolidation/i);
    expect(consolidationFaq.a).toMatch(/Decision and ActionItem/);
    expect(consolidationFaq.a).toMatch(/embedding similarity/i);
    expect(consolidationFaq.a).toMatch(/superseded rather than deleted/i);
    expect(consolidationFaq.a).toMatch(/dry run/i);
    expect(consolidationFaq.a).toMatch(/Owner, Admin, or Moderator/i);

    const links = (consolidationFaq.links || []).map((link) => link.to);
    expect(links).toContain("/knowledge/consolidate");
    expect(links).toContain("/knowledge/conflicts");

    const rbac = readRepoFile("server/utils/rbacPermissions.js");
    const consolidate = rbac.match(/consolidate:\s*\[([^\]]+)\]/);
    expect(consolidate).not.toBeNull();
    expect(consolidate[1]).toContain('"owner"');
    expect(consolidate[1]).toContain('"admin"');
    expect(consolidate[1]).toContain('"moderator"');
    expect(consolidate[1]).not.toContain('"member"');
  });

  it("describes AI Search modes and permissions consistent with server routes", () => {
    const searchFaq = findFaq(/AI Semantic Search/i);
    expect(searchFaq.a).toMatch(/Pinecone/);
    expect(searchFaq.a).toMatch(/hybrid and federated modes/i);
    expect(searchFaq.a).toMatch(/Viewer and above/i);

    const searchRoutes = readRepoFile("server/routes/searchRoutes.js");
    expect(searchRoutes).toMatch(/hybrid/);
    expect(searchRoutes).toMatch(/federated/);
  });

  it("keeps troubleshooting guides aligned with supported features", () => {
    expect(troubleshootingGuides.length).toBeGreaterThanOrEqual(3);
    for (const guide of troubleshootingGuides) {
      expect(guide.title).toBeTruthy();
      expect(guide.problem).toBeTruthy();
      expect(guide.steps.length).toBeGreaterThan(0);
      expect(guide.steps.join(" ")).not.toMatch(/change password|local auth/i);
    }

    const uploadGuide = troubleshootingGuides.find((guide) =>
      /upload/i.test(guide.title),
    );
    expect(uploadGuide).toBeTruthy();
    expect(uploadGuide.steps.join(" ")).toMatch(/5 MB chunks/i);

    const searchGuide = troubleshootingGuides.find((guide) =>
      /AI Search/i.test(guide.title),
    );
    expect(searchGuide).toBeTruthy();
    expect(searchGuide.steps.join(" ")).toMatch(
      /Guest users cannot run AI Search/i,
    );
  });
});

describe("HelpCenter UI (#2241)", () => {
  it("renders FAQs and exposes working deep links when expanded", () => {
    render(
      <MemoryRouter>
        <HelpCenter />
      </MemoryRouter>,
    );

    expect(
      screen.getByRole("heading", { name: /how can we help you today/i }),
    ).toBeInTheDocument();
    expect(screen.getByTestId("navbar")).toBeInTheDocument();

    const faqQuestion = screen.getByRole("button", {
      name: /how do i create or join an organization/i,
    });
    fireEvent.click(faqQuestion);

    const hubLink = screen.getByRole("link", { name: /organization hub/i });
    expect(hubLink).toHaveAttribute("href", "/organizations");
    const browseLinks = screen.getAllByRole("link", {
      name: /browse organizations/i,
    });
    expect(browseLinks[0]).toHaveAttribute("href", "/browse-organizations");
  });

  it("filters FAQs by answer text and link labels", () => {
    render(
      <MemoryRouter>
        <HelpCenter />
      </MemoryRouter>,
    );

    const searchInput = screen.getByPlaceholderText(/search/i);
    fireEvent.change(searchInput, { target: { value: "Clerk" } });

    expect(
      screen.getByRole("button", {
        name: /how can i change my password or secure my account/i,
      }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", {
        name: /how do i create or join an organization/i,
      }),
    ).not.toBeInTheDocument();
  });
});
