export const SECTION_TYPES = [
  "Discussion",
  "Decision",
  "Action",
  "Presentation",
];

export const ACTION_PRIORITIES = ["Critical", "High", "Medium", "Low"];

export const SCORE_CRITERIA = [
  {
    id: "agendaClarity",
    label: "Agenda Clarity",
    weight: 0.2,
    description: "Sections are focused, clearly titled, and easy to follow.",
  },
  {
    id: "timeManagement",
    label: "Time Management",
    weight: 0.15,
    description: "Time blocks are realistic and the meeting stays on schedule.",
  },
  {
    id: "participation",
    label: "Participation",
    weight: 0.2,
    description: "Everyone contributes and the discussion is inclusive.",
  },
  {
    id: "decisions",
    label: "Decisions",
    weight: 0.2,
    description: "Clear decisions are reached and documented.",
  },
  {
    id: "actionItems",
    label: "Action Items",
    weight: 0.15,
    description:
      "Owners, deadlines, and priorities are assigned for follow-ups.",
  },
  {
    id: "prepQuality",
    label: "Prep Quality",
    weight: 0.1,
    description: "Participants complete preparation before the meeting.",
  },
];

export const AGENDA_TEMPLATES = [
  {
    id: "standup",
    name: "Standup",
    description:
      "A fast daily sync to share progress, surface blockers, and plan the day.",
    startTime: "09:00",
    blocks: [
      {
        title: "Yesterday's progress",
        duration: 4,
        type: "Discussion",
        notes: "Each teammate shares what they completed.",
      },
      {
        title: "Today's priorities",
        duration: 4,
        type: "Action",
        notes: "Confirm the most important work for today.",
      },
      {
        title: "Blockers & dependencies",
        duration: 5,
        type: "Decision",
        notes: "Identify blockers and assign owners to unblock them.",
      },
      {
        title: "Shout-outs & wrap-up",
        duration: 2,
        type: "Discussion",
        notes: "Recognize contributions and confirm next check-in.",
      },
    ],
    prepItems: [
      "Update your task board before the standup",
      "Prepare a short summary of yesterday's progress",
      "List any blockers that need team input",
    ],
  },
  {
    id: "sprint-planning",
    name: "Sprint Planning",
    description:
      "Align the team on sprint goals, scope, estimates, and commitments.",
    startTime: "10:00",
    blocks: [
      {
        title: "Sprint goal & context",
        duration: 10,
        type: "Presentation",
        notes: "Product owner shares priorities and success measures.",
      },
      {
        title: "Backlog review & sizing",
        duration: 25,
        type: "Discussion",
        notes: "Review top backlog items and confirm estimates.",
      },
      {
        title: "Capacity & dependencies",
        duration: 10,
        type: "Decision",
        notes: "Confirm available capacity and cross-team dependencies.",
      },
      {
        title: "Sprint commitment",
        duration: 10,
        type: "Decision",
        notes: "Lock the sprint scope and confirm the goal.",
      },
      {
        title: "Task breakdown & owners",
        duration: 5,
        type: "Action",
        notes: "Assign owners for the first items in the sprint.",
      },
    ],
    prepItems: [
      "Groom top backlog items and acceptance criteria",
      "Review team capacity and upcoming time off",
      "Prepare questions or dependencies for discussion",
      "Update estimates on candidate sprint items",
    ],
  },
  {
    id: "retrospective",
    name: "Retrospective",
    description:
      "Reflect on the last iteration, celebrate wins, and choose improvements.",
    startTime: "14:00",
    blocks: [
      {
        title: "Set the stage & working agreements",
        duration: 5,
        type: "Discussion",
        notes: "Create a safe, blameless space for honest reflection.",
      },
      {
        title: "What went well",
        duration: 10,
        type: "Discussion",
        notes: "Gather wins, successful practices, and team strengths.",
      },
      {
        title: "What could improve",
        duration: 15,
        type: "Discussion",
        notes: "Identify friction, risks, and missed opportunities.",
      },
      {
        title: "Choose experiments",
        duration: 10,
        type: "Decision",
        notes: "Select one or two high-impact improvements to try.",
      },
      {
        title: "Assign action owners",
        duration: 5,
        type: "Action",
        notes: "Give each improvement an owner and follow-up date.",
      },
    ],
    prepItems: [
      "Reflect on the sprint and note wins and challenges",
      "Review sprint metrics and completed work",
      "Bring one idea for improving team workflow",
    ],
  },
  {
    id: "one-on-one",
    name: "1:1",
    description:
      "A focused conversation on growth, support, feedback, and priorities.",
    startTime: "11:00",
    blocks: [
      {
        title: "Check-in & wins",
        duration: 5,
        type: "Discussion",
        notes: "How are you doing? Share recent wins and energy levels.",
      },
      {
        title: "Progress & priorities",
        duration: 10,
        type: "Discussion",
        notes: "Review current goals, workload, and obstacles.",
      },
      {
        title: "Feedback & coaching",
        duration: 10,
        type: "Discussion",
        notes: "Two-way feedback and development opportunities.",
      },
      {
        title: "Support & next steps",
        duration: 5,
        type: "Action",
        notes: "Agree on support needed and follow-up actions.",
      },
    ],
    prepItems: [
      "Reflect on progress since the last 1:1",
      "Prepare topics, questions, and feedback to discuss",
      "Review your goals and development plan",
    ],
  },
  {
    id: "brainstorm",
    name: "Brainstorm",
    description:
      "Generate creative ideas, cluster themes, and converge on next steps.",
    startTime: "13:00",
    blocks: [
      {
        title: "Problem framing",
        duration: 5,
        type: "Presentation",
        notes: "Clarify the challenge, constraints, and success criteria.",
      },
      {
        title: "Silent ideation",
        duration: 8,
        type: "Discussion",
        notes: "Everyone captures ideas independently before sharing.",
      },
      {
        title: "Idea sharing & clustering",
        duration: 12,
        type: "Discussion",
        notes: "Share ideas, group themes, and build on each other's thinking.",
      },
      {
        title: "Evaluate & vote",
        duration: 8,
        type: "Decision",
        notes: "Dot-vote on promising ideas and select concepts to explore.",
      },
      {
        title: "Next steps",
        duration: 7,
        type: "Action",
        notes: "Assign experiments and owners for follow-up.",
      },
    ],
    prepItems: [
      "Review the problem statement and background",
      "Bring three rough ideas or inspirations",
      "Prepare any research or constraints to share",
    ],
  },
  {
    id: "all-hands",
    name: "All Hands",
    description:
      "Share company updates, celebrate wins, and answer questions openly.",
    startTime: "15:00",
    blocks: [
      {
        title: "Welcome & highlights",
        duration: 5,
        type: "Presentation",
        notes: "Celebrate recent wins and recognize team contributions.",
      },
      {
        title: "Company & product updates",
        duration: 15,
        type: "Presentation",
        notes: "Share strategy, metrics, roadmap, and key changes.",
      },
      {
        title: "Team spotlight",
        duration: 10,
        type: "Presentation",
        notes: "A team shares a project update or learning.",
      },
      {
        title: "Q&A",
        duration: 15,
        type: "Discussion",
        notes: "Collect questions in advance and answer live.",
      },
      {
        title: "Recognition & close",
        duration: 5,
        type: "Action",
        notes: "Share follow-up links and next steps.",
      },
    ],
    prepItems: [
      "Review the pre-read and company metrics",
      "Submit questions before the meeting",
      "Prepare updates for your team's section",
      "Test slides and screen sharing",
    ],
  },
];

export const parseTimeToMinutes = (time) => {
  const match = /^(\d{1,2}):(\d{2})$/.exec(String(time || "").trim());
  if (!match) return 9 * 60;
  const hours = Math.min(Math.max(Number(match[1]) || 0, 0), 23);
  const minutes = Math.min(Math.max(Number(match[2]) || 0, 0), 59);
  return hours * 60 + minutes;
};

export const formatMinutesToTime = (totalMinutes) => {
  const safe = Math.max(0, Math.round(Number(totalMinutes) || 0));
  const normalized = safe % (24 * 60);
  const hours = Math.floor(normalized / 60);
  const minutes = normalized % 60;
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
};

export const addMinutesToTime = (time, minutes) =>
  formatMinutesToTime(parseTimeToMinutes(time) + (Number(minutes) || 0));

export const clampDuration = (duration) => {
  const numeric = Math.round(Number(duration));
  if (!Number.isFinite(numeric)) return 5;
  return Math.min(Math.max(numeric, 1), 600);
};

let idCounter = 0;
export const createAgendaId = (prefix = "item") => {
  idCounter += 1;
  return `${prefix}-${Date.now()}-${idCounter}`;
};

export const createAgendaBlock = (overrides = {}) => ({
  id: createAgendaId("block"),
  title: "New section",
  duration: 10,
  type: "Discussion",
  notes: "",
  startTime: "09:00",
  endTime: "09:10",
  ...overrides,
});

/**
 * Recalculates end times (and subsequent start/end times) from the given index.
 * The block at startIndex keeps its startTime and becomes the anchor.
 */
export const recalculateScheduleFrom = (blocks, startIndex = 0) => {
  if (!Array.isArray(blocks) || blocks.length === 0) return [];

  const safeStartIndex = Math.min(Math.max(startIndex, 0), blocks.length - 1);
  const result = blocks.map((block) => ({
    ...block,
    duration: clampDuration(block.duration),
  }));

  let cursor = parseTimeToMinutes(result[safeStartIndex]?.startTime || "09:00");

  for (let index = safeStartIndex; index < result.length; index += 1) {
    const block = result[index];
    if (index > safeStartIndex) {
      block.startTime = formatMinutesToTime(cursor);
    } else {
      block.startTime = result[safeStartIndex].startTime || "09:00";
      cursor = parseTimeToMinutes(block.startTime);
    }
    const duration = clampDuration(block.duration);
    block.duration = duration;
    block.endTime = formatMinutesToTime(cursor + duration);
    cursor += duration;
  }

  return result;
};

export const recalculateWholeSchedule = (blocks, startTime = "09:00") => {
  if (!Array.isArray(blocks) || blocks.length === 0) return [];
  const anchored = blocks.map((block, index) =>
    index === 0 ? { ...block, startTime } : { ...block },
  );
  return recalculateScheduleFrom(anchored, 0);
};

export const getTotalDuration = (blocks = []) =>
  blocks.reduce((sum, block) => sum + clampDuration(block.duration), 0);

export const getScheduleRange = (blocks = []) => {
  if (!blocks.length) {
    return { startTime: "09:00", endTime: "09:00", totalMinutes: 0 };
  }
  const first = blocks[0];
  const last = blocks[blocks.length - 1];
  return {
    startTime: first.startTime || "09:00",
    endTime:
      last.endTime ||
      addMinutesToTime(first.startTime || "09:00", last.duration),
    totalMinutes: getTotalDuration(blocks),
  };
};

export const buildBlocksFromTemplate = (template, startTime) => {
  if (!template || !Array.isArray(template.blocks)) return [];
  const baseStart = startTime || template.startTime || "09:00";
  const rawBlocks = template.blocks.map((block, index) => ({
    id: createAgendaId(`block-${template.id || "template"}-${index}`),
    title: block.title,
    duration: clampDuration(block.duration),
    type: SECTION_TYPES.includes(block.type) ? block.type : "Discussion",
    notes: block.notes || "",
    startTime: index === 0 ? baseStart : "09:00",
    endTime: "09:00",
  }));
  return recalculateWholeSchedule(rawBlocks, baseStart);
};

export const getDefaultScoreValues = () =>
  SCORE_CRITERIA.reduce((acc, criterion) => {
    acc[criterion.id] = 75;
    return acc;
  }, {});

export const getGradeForScore = (score) => {
  const safe = Math.max(0, Math.min(100, Number(score) || 0));
  if (safe >= 95) return "A+";
  if (safe >= 90) return "A";
  if (safe >= 85) return "A-";
  if (safe >= 80) return "B+";
  if (safe >= 75) return "B";
  if (safe >= 70) return "B-";
  if (safe >= 65) return "C+";
  if (safe >= 60) return "C";
  if (safe >= 55) return "C-";
  return "D";
};

export const getGradeColor = (grade) => {
  if (grade.startsWith("A")) return "#059669";
  if (grade.startsWith("B")) return "#2563eb";
  if (grade.startsWith("C")) return "#d97706";
  return "#dc2626";
};

export const calculateEffectivenessScore = (scores = {}) => {
  const breakdown = SCORE_CRITERIA.map((criterion) => {
    const raw = Number(scores[criterion.id]);
    const score = Number.isFinite(raw) ? Math.min(Math.max(raw, 0), 100) : 0;
    const weightedPoints = score * criterion.weight;
    return {
      ...criterion,
      score,
      weightedPoints,
    };
  });
  const total = breakdown.reduce(
    (sum, criterion) => sum + criterion.weightedPoints,
    0,
  );
  const roundedTotal = Math.round(total * 10) / 10;
  const grade = getGradeForScore(roundedTotal);
  return {
    total: roundedTotal,
    grade,
    breakdown,
  };
};
