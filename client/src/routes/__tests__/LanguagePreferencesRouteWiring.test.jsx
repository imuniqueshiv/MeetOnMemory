import React from "react";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { render, screen, waitFor } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { MemoryRouter, Routes } from "react-router-dom";
import ProtectedRoutes from "../ProtectedRoutes";
import AppContent from "../../context/AppContent";

vi.mock("../../hooks/useRBAC.js", () => ({
  useRBAC: () => ({
    hasPermission: () => true,
  }),
}));

vi.mock("../../components/Navbar.jsx", () => ({
  default: () => <div data-testid="navbar">Navbar</div>,
}));

vi.mock("react-toastify", () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

const mockGet = vi.fn();
const mockPut = vi.fn();

vi.mock("../../services/apiClient.js", () => ({
  default: {
    get: (...args) => mockGet(...args),
    put: (...args) => mockPut(...args),
  },
}));

describe("LanguagePreferences Route Wiring (#2438)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGet.mockImplementation((url) => {
      if (url === "/api/translations/preferences") {
        return Promise.resolve({
          data: {
            autoTranslate: true,
            showConfidenceScores: true,
            preferredProvider: "auto",
            defaultSourceLanguage: "en",
            defaultTargetLanguages: ["es"],
            customGlossary: [],
          },
        });
      }
      if (url === "/api/translations/languages") {
        return Promise.resolve({
          data: { languages: [{ code: "en", name: "English" }] },
        });
      }
      return Promise.resolve({ data: { meetings: [] } });
    });
  });

  it("resolves and mounts LanguagePreferences on /language-preferences", async () => {
    render(
      <AppContent.Provider
        value={{
          isLoggedin: true,
          loading: false,
          userData: {
            _id: "u_1",
            role: "member",
            hasCompletedOnboarding: true,
          },
        }}
      >
        <MemoryRouter initialEntries={["/language-preferences"]}>
          <Routes>{ProtectedRoutes}</Routes>
        </MemoryRouter>
      </AppContent.Provider>,
    );

    await waitFor(
      () => {
        expect(screen.getByText("Language Preferences")).toBeInTheDocument();
      },
      { timeout: 5000 },
    );
  });

  it("links to /language-preferences from Settings and the Navbar menu", () => {
    const currentDir = dirname(fileURLToPath(import.meta.url));
    const settingsSource = readFileSync(
      resolve(currentDir, "../../pages/Settings.jsx"),
      "utf8",
    );
    const navbarSource = readFileSync(
      resolve(currentDir, "../../components/Navbar.jsx"),
      "utf8",
    );

    expect(settingsSource).toContain('navigate("/language-preferences")');
    expect(settingsSource).toContain("Language Preferences");
    expect(navbarSource).toContain('navigate("/language-preferences")');
    expect(navbarSource).toContain("Language Preferences");
  });
});
