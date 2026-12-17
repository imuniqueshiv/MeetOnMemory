import React from "react";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import AgendaBuilder from "../AgendaBuilder.jsx";

vi.mock("../../components/Navbar.jsx", () => ({
  default: () => <div data-testid="mock-navbar">Navbar</div>,
}));

const renderPage = () =>
  render(
    <MemoryRouter>
      <AgendaBuilder />
    </MemoryRouter>,
  );

describe("AgendaBuilder page (#2673)", () => {
  it("renders the five tabs and six one-click templates", () => {
    renderPage();

    const tablist = screen.getByRole("tablist", {
      name: /agenda builder sections/i,
    });
    expect(within(tablist).getAllByRole("tab")).toHaveLength(5);
    expect(
      within(tablist).getByRole("tab", { name: "Templates" }),
    ).toHaveAttribute("aria-selected", "true");
    expect(
      within(tablist).getByRole("tab", { name: "Agenda" }),
    ).toBeInTheDocument();
    expect(
      within(tablist).getByRole("tab", { name: "Prep" }),
    ).toBeInTheDocument();
    expect(
      within(tablist).getByRole("tab", { name: "Actions" }),
    ).toBeInTheDocument();
    expect(
      within(tablist).getByRole("tab", { name: "Score" }),
    ).toBeInTheDocument();

    [
      "Standup",
      "Sprint Planning",
      "Retrospective",
      "1:1",
      "Brainstorm",
      "All Hands",
    ].forEach((name) => {
      expect(
        screen.getByRole("button", { name: `Use ${name} template` }),
      ).toBeInTheDocument();
    });
    expect(
      screen.getByRole("button", { name: /start from scratch/i }),
    ).toBeInTheDocument();
  });

  it("loads agenda sections and prep items from a template in one click", () => {
    renderPage();

    fireEvent.click(
      screen.getByRole("button", { name: "Use Standup template" }),
    );

    expect(screen.getByLabelText("Agenda title")).toHaveValue(
      "Standup Meeting",
    );
    expect(screen.getByLabelText("Section 1 title")).toHaveValue(
      "Yesterday's progress",
    );
    expect(screen.getByLabelText("Section 1 title")).toBeInTheDocument();
    expect(screen.getByLabelText("Start time for section 1")).toHaveValue(
      "09:00",
    );
    expect(screen.getByLabelText("End time for section 1")).toHaveValue(
      "09:04",
    );
    expect(
      screen.getAllByText(/Loaded Standup template with 4 sections/).length,
    ).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole("tab", { name: "Prep" }));
    expect(
      screen.getByText("Update your task board before the standup"),
    ).toBeInTheDocument();
    expect(screen.getByText("0/3 completed · 0%")).toBeInTheDocument();
  });

  it("starts a blank agenda from scratch and supports section type and notes editing", () => {
    renderPage();

    fireEvent.click(
      screen.getByRole("button", { name: /start from scratch/i }),
    );

    expect(screen.getByLabelText("Agenda title")).toHaveValue(
      "Untitled Meeting",
    );
    expect(screen.getByLabelText("Section 1 title")).toHaveValue("Opening");
    expect(
      screen.queryByText(/Loaded Standup template/),
    ).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Section type for section 1"), {
      target: { value: "Decision" },
    });
    fireEvent.change(screen.getByLabelText("Notes for section 1"), {
      target: { value: "Confirm launch date" },
    });
    expect(screen.getByLabelText("Section type for section 1")).toHaveValue(
      "Decision",
    );
    expect(screen.getByLabelText("Notes for section 1")).toHaveValue(
      "Confirm launch date",
    );

    fireEvent.click(screen.getByRole("button", { name: /add time block/i }));
    expect(screen.getByLabelText("Section 2 title")).toBeInTheDocument();
    expect(screen.getByLabelText("Start time for section 2")).toHaveValue(
      "09:10",
    );
    expect(screen.getByLabelText("End time for section 2")).toHaveValue(
      "09:20",
    );
  });

  it("automatically recalculates start and end times when durations change", () => {
    renderPage();
    fireEvent.click(
      screen.getByRole("button", { name: "Use Standup template" }),
    );

    fireEvent.change(screen.getByLabelText("Duration for section 1"), {
      target: { value: "14" },
    });

    expect(screen.getByLabelText("End time for section 1")).toHaveValue(
      "09:14",
    );
    expect(screen.getByLabelText("Start time for section 2")).toHaveValue(
      "09:14",
    );
    expect(screen.getByLabelText("End time for section 2")).toHaveValue(
      "09:18",
    );

    fireEvent.click(
      screen.getByRole("button", {
        name: "Increase duration for section 1",
      }),
    );
    expect(screen.getByLabelText("Duration for section 1")).toHaveValue(19);
    expect(screen.getByLabelText("End time for section 1")).toHaveValue(
      "09:19",
    );
    expect(screen.getByLabelText("Start time for section 2")).toHaveValue(
      "09:19",
    );

    fireEvent.click(
      screen.getByRole("button", {
        name: "Decrease duration for section 1",
      }),
    );
    expect(screen.getByLabelText("Duration for section 1")).toHaveValue(14);

    fireEvent.change(screen.getByLabelText("End time for section 1"), {
      target: { value: "09:20" },
    });
    expect(screen.getByLabelText("Duration for section 1")).toHaveValue(20);
    expect(screen.getByLabelText("Start time for section 2")).toHaveValue(
      "09:20",
    );
  });

  it("opens a full agenda preview with sections, times, and notes", () => {
    renderPage();
    fireEvent.click(
      screen.getByRole("button", { name: "Use Standup template" }),
    );
    fireEvent.click(screen.getByRole("button", { name: /preview agenda/i }));

    const dialog = screen.getByRole("dialog", { name: "Agenda preview" });
    expect(within(dialog).getByText("Standup Meeting")).toBeInTheDocument();
    expect(
      within(dialog).getByText("Yesterday's progress"),
    ).toBeInTheDocument();
    expect(within(dialog).getByText("09:00 – 09:04 · 4m")).toBeInTheDocument();
    expect(
      within(dialog).getByText("Each teammate shares what they completed."),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByText("Blockers & dependencies"),
    ).toBeInTheDocument();

    fireEvent.click(
      within(dialog).getByRole("button", { name: /close agenda preview/i }),
    );
    expect(
      screen.queryByRole("dialog", { name: "Agenda preview" }),
    ).not.toBeInTheDocument();
  });

  it("adds, edits, toggles, deletes, and tracks prep checklist progress", () => {
    renderPage();
    fireEvent.click(screen.getByRole("tab", { name: "Prep" }));

    fireEvent.change(screen.getByLabelText("New prep item"), {
      target: { value: "Review the quarterly numbers" },
    });
    fireEvent.click(screen.getByRole("button", { name: /add prep item/i }));
    expect(
      screen.getByText("Review the quarterly numbers"),
    ).toBeInTheDocument();
    expect(screen.getByText("0/1 completed · 0%")).toBeInTheDocument();

    fireEvent.click(
      screen.getByLabelText("Toggle prep item: Review the quarterly numbers"),
    );
    expect(screen.getByText("1/1 completed · 100%")).toBeInTheDocument();
    expect(
      screen.getByRole("progressbar", {
        name: "Preparation checklist progress",
      }),
    ).toHaveAttribute("aria-valuenow", "100");

    fireEvent.click(
      screen.getByRole("button", {
        name: "Edit prep item: Review the quarterly numbers",
      }),
    );
    fireEvent.change(screen.getByLabelText("Edit prep item text"), {
      target: { value: "Review the updated numbers" },
    });
    fireEvent.click(screen.getByRole("button", { name: /^save$/i }));
    expect(screen.getByText("Review the updated numbers")).toBeInTheDocument();
    expect(screen.getByText("Review the updated numbers")).toHaveClass(
      "line-through",
    );

    fireEvent.click(
      screen.getByRole("button", {
        name: "Delete prep item: Review the updated numbers",
      }),
    );
    expect(
      screen.queryByText("Review the updated numbers"),
    ).not.toBeInTheDocument();
    expect(screen.getByText("0/0 completed · 0%")).toBeInTheDocument();
  });

  it("adds, edits, and deletes prioritized action items", () => {
    renderPage();
    fireEvent.click(screen.getByRole("tab", { name: "Actions" }));

    const prioritySelect = screen.getByLabelText("Action item priority");
    expect(
      within(prioritySelect)
        .getAllByRole("option")
        .map((option) => option.value),
    ).toEqual(["Critical", "High", "Medium", "Low"]);

    fireEvent.change(screen.getByLabelText("Action item description"), {
      target: { value: "Send the revised proposal" },
    });
    fireEvent.change(screen.getByLabelText("Action item assignee"), {
      target: { value: "Maya" },
    });
    fireEvent.change(screen.getByLabelText("Action item deadline"), {
      target: { value: "2026-12-24" },
    });
    fireEvent.change(prioritySelect, {
      target: { value: "Critical" },
    });
    fireEvent.click(screen.getByRole("button", { name: /add action item/i }));

    expect(screen.getByText("Send the revised proposal")).toBeInTheDocument();
    expect(screen.getByText("Maya")).toBeInTheDocument();
    expect(screen.getByText("2026-12-24")).toBeInTheDocument();
    expect(screen.getAllByText("Critical").length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText("1 total")).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", {
        name: "Edit action item: Send the revised proposal",
      }),
    );
    fireEvent.change(screen.getByLabelText("Action item description"), {
      target: { value: "Send the final proposal" },
    });
    fireEvent.change(screen.getByLabelText("Action item priority"), {
      target: { value: "High" },
    });
    fireEvent.click(
      screen.getByRole("button", { name: /update action item/i }),
    );
    expect(screen.getByText("Send the final proposal")).toBeInTheDocument();
    expect(screen.getAllByText("High").length).toBeGreaterThanOrEqual(1);

    fireEvent.click(
      screen.getByRole("button", {
        name: "Delete action item: Send the final proposal",
      }),
    );
    expect(
      screen.queryByText("Send the final proposal"),
    ).not.toBeInTheDocument();
    expect(screen.getByText("0 total")).toBeInTheDocument();
  });

  it("scores six weighted criteria interactively and shows grade breakdown", () => {
    renderPage();
    fireEvent.click(screen.getByRole("tab", { name: "Score" }));

    const criteria = [
      "Agenda Clarity",
      "Time Management",
      "Participation",
      "Decisions",
      "Action Items",
      "Prep Quality",
    ];
    criteria.forEach((label) => {
      expect(screen.getByLabelText(`${label} score`)).toBeInTheDocument();
      expect(screen.getAllByText(label).length).toBeGreaterThanOrEqual(1);
    });

    expect(screen.getByTestId("effectiveness-grade")).toHaveTextContent("B");
    expect(screen.getAllByText("75.0").length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText("Grade B").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("20%").length).toBeGreaterThanOrEqual(3);
    expect(screen.getAllByText("15.0").length).toBeGreaterThanOrEqual(1);

    criteria.forEach((label) => {
      fireEvent.change(screen.getByLabelText(`${label} score`), {
        target: { value: "100" },
      });
    });
    expect(screen.getByTestId("effectiveness-grade")).toHaveTextContent("A+");
    expect(screen.getAllByText("Grade A+").length).toBeGreaterThanOrEqual(1);

    criteria.forEach((label) => {
      fireEvent.change(screen.getByLabelText(`${label} score`), {
        target: { value: "50" },
      });
    });
    expect(screen.getByTestId("effectiveness-grade")).toHaveTextContent("D");
    expect(screen.getAllByText("Grade D").length).toBeGreaterThanOrEqual(1);
  });
});
