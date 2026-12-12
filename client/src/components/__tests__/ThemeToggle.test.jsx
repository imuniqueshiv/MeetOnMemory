import React from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import { describe, it, expect, beforeEach } from "vitest";
import { ThemeProvider } from "../../context/ThemeContext.jsx";
import ThemeToggle from "../ThemeToggle.jsx";

describe("ThemeToggle Component", () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.classList.remove("dark");
  });
  it("renders light, dark, and system theme buttons", () => {
    render(
      <ThemeProvider>
        <ThemeToggle />
      </ThemeProvider>,
    );

    expect(
      screen.getByRole("button", { name: /switch to light theme/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /switch to dark theme/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /switch to system color scheme/i }),
    ).toBeInTheDocument();
  });

  it("switches theme mode on button click", () => {
    render(
      <ThemeProvider>
        <ThemeToggle />
      </ThemeProvider>,
    );

    const darkBtn = screen.getByRole("button", {
      name: /switch to dark theme/i,
    });
    fireEvent.click(darkBtn);
    expect(document.documentElement.classList.contains("dark")).toBe(true);

    const lightBtn = screen.getByRole("button", {
      name: /switch to light theme/i,
    });
    fireEvent.click(lightBtn);
    expect(document.documentElement.classList.contains("dark")).toBe(false);
  });

  it("exposes the active option and persists the selected mode", () => {
    render(
      <ThemeProvider>
        <ThemeToggle />
      </ThemeProvider>,
    );

    const systemBtn = screen.getByRole("button", {
      name: /switch to system color scheme/i,
    });
    const darkBtn = screen.getByRole("button", {
      name: /switch to dark theme/i,
    });
    const lightBtn = screen.getByRole("button", {
      name: /switch to light theme/i,
    });

    expect(systemBtn).toHaveAttribute("aria-pressed", "true");

    fireEvent.click(darkBtn);
    expect(darkBtn).toHaveAttribute("aria-pressed", "true");
    expect(systemBtn).toHaveAttribute("aria-pressed", "false");
    expect(localStorage.getItem("theme")).toBe("dark");

    fireEvent.click(lightBtn);
    expect(lightBtn).toHaveAttribute("aria-pressed", "true");
    expect(localStorage.getItem("theme")).toBe("light");

    fireEvent.click(systemBtn);
    expect(systemBtn).toHaveAttribute("aria-pressed", "true");
    expect(localStorage.getItem("theme")).toBeNull();
  });

  it("applies a persisted dark preference on mount", () => {
    localStorage.setItem("theme", "dark");

    render(
      <ThemeProvider>
        <ThemeToggle />
      </ThemeProvider>,
    );

    expect(
      screen.getByRole("button", { name: /switch to dark theme/i }),
    ).toHaveAttribute("aria-pressed", "true");
    expect(document.documentElement.classList.contains("dark")).toBe(true);
  });
});
