import { describe, expect, it } from "vitest";
import {
  AGENDA_TEMPLATES,
  SCORE_CRITERIA,
  buildBlocksFromTemplate,
  calculateEffectivenessScore,
  getGradeForScore,
  recalculateScheduleFrom,
} from "../agendaBuilderUtils.js";

describe("agenda builder utilities", () => {
  it("defines the six required meeting templates", () => {
    expect(AGENDA_TEMPLATES.map((template) => template.name)).toEqual([
      "Standup",
      "Sprint Planning",
      "Retrospective",
      "1:1",
      "Brainstorm",
      "All Hands",
    ]);
    AGENDA_TEMPLATES.forEach((template) => {
      expect(template.blocks.length).toBeGreaterThan(0);
      expect(template.prepItems.length).toBeGreaterThan(0);
    });
  });

  it("builds template blocks with sequential start and end times", () => {
    const standup = AGENDA_TEMPLATES.find(
      (template) => template.id === "standup",
    );
    const blocks = buildBlocksFromTemplate(standup);

    expect(blocks[0]).toMatchObject({
      startTime: "09:00",
      endTime: "09:04",
      duration: 4,
    });
    expect(blocks[1]).toMatchObject({
      startTime: "09:04",
      endTime: "09:08",
    });
    expect(blocks[3]).toMatchObject({
      startTime: "09:13",
      endTime: "09:15",
    });
  });

  it("recalculates subsequent blocks when a duration changes", () => {
    const standup = AGENDA_TEMPLATES.find(
      (template) => template.id === "standup",
    );
    const blocks = buildBlocksFromTemplate(standup).map((block, index) =>
      index === 0 ? { ...block, duration: 10 } : block,
    );
    const recalculated = recalculateScheduleFrom(blocks, 0);

    expect(recalculated[0]).toMatchObject({
      startTime: "09:00",
      endTime: "09:10",
    });
    expect(recalculated[1]).toMatchObject({
      startTime: "09:10",
      endTime: "09:14",
    });
    expect(recalculated[2]).toMatchObject({
      startTime: "09:14",
      endTime: "09:19",
    });
  });

  it("calculates weighted scores and A+ to D grades", () => {
    expect(
      SCORE_CRITERIA.reduce((sum, criterion) => sum + criterion.weight, 0),
    ).toBeCloseTo(1);

    const perfect = calculateEffectivenessScore(
      Object.fromEntries(
        SCORE_CRITERIA.map((criterion) => [criterion.id, 100]),
      ),
    );
    expect(perfect.total).toBe(100);
    expect(perfect.grade).toBe("A+");

    const failing = calculateEffectivenessScore(
      Object.fromEntries(SCORE_CRITERIA.map((criterion) => [criterion.id, 50])),
    );
    expect(failing.total).toBe(50);
    expect(failing.grade).toBe("D");

    expect(getGradeForScore(90)).toBe("A");
    expect(getGradeForScore(75)).toBe("B");
    expect(getGradeForScore(60)).toBe("C");
  });

  it("uses each criterion's weight in the weighted breakdown", () => {
    const result = calculateEffectivenessScore({
      agendaClarity: 100,
      timeManagement: 0,
      participation: 100,
      decisions: 0,
      actionItems: 100,
      prepQuality: 0,
    });

    expect(result.breakdown).toHaveLength(6);
    expect(result.total).toBeCloseTo(55);
    expect(result.grade).toBe("C-");
    expect(
      result.breakdown.find((item) => item.id === "agendaClarity")
        ?.weightedPoints,
    ).toBeCloseTo(20);
  });
});
