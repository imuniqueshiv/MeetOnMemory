import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  CalendarDays,
  CheckCircle2,
  ClipboardList,
  Clock,
  Eye,
  GripVertical,
  Layers,
  ListChecks,
  Pencil,
  Plus,
  Presentation,
  RefreshCw,
  Save,
  Sparkles,
  Target,
  Trash2,
  Users,
  X,
} from "lucide-react";
import Navbar from "../components/Navbar.jsx";
import {
  ACTION_PRIORITIES,
  AGENDA_TEMPLATES,
  SCORE_CRITERIA,
  SECTION_TYPES,
  buildBlocksFromTemplate,
  calculateEffectivenessScore,
  clampDuration,
  createAgendaBlock,
  createAgendaId,
  formatMinutesToTime,
  getDefaultScoreValues,
  getGradeColor,
  getScheduleRange,
  getTotalDuration,
  parseTimeToMinutes,
  recalculateScheduleFrom,
  recalculateWholeSchedule,
} from "../utils/agendaBuilderUtils.js";

const CARD_CLASS =
  "rounded-xl border border-slate-200 bg-white shadow-sm dark:border-gray-700 dark:bg-gray-800";

const INPUT_CLASS =
  "w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-transparent focus:outline-none focus:ring-2 focus:ring-blue-500 dark:border-gray-600 dark:bg-gray-900 dark:text-gray-100";

const TABS = [
  { id: "templates", label: "Templates", icon: Layers },
  { id: "agenda", label: "Agenda", icon: ClipboardList },
  { id: "prep", label: "Prep", icon: ListChecks },
  { id: "actions", label: "Actions", icon: CheckCircle2 },
  { id: "score", label: "Score", icon: Target },
];

const TYPE_STYLES = {
  Discussion: {
    badge: "bg-blue-50 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300",
    accent: "border-l-blue-500",
  },
  Decision: {
    badge:
      "bg-violet-50 text-violet-700 dark:bg-violet-900/30 dark:text-violet-300",
    accent: "border-l-violet-500",
  },
  Action: {
    badge:
      "bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300",
    accent: "border-l-emerald-500",
  },
  Presentation: {
    badge:
      "bg-amber-50 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300",
    accent: "border-l-amber-500",
  },
};

const PRIORITY_STYLES = {
  Critical: "bg-red-50 text-red-700 dark:bg-red-900/30 dark:text-red-300",
  High: "bg-orange-50 text-orange-700 dark:bg-orange-900/30 dark:text-orange-300",
  Medium: "bg-blue-50 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300",
  Low: "bg-slate-100 text-slate-700 dark:bg-slate-700 dark:text-slate-200",
};

const formatDurationLabel = (minutes) => {
  const safe = Math.max(0, Math.round(Number(minutes) || 0));
  const hours = Math.floor(safe / 60);
  const rest = safe % 60;
  if (hours === 0) return `${rest}m`;
  return rest === 0 ? `${hours}h` : `${hours}h ${rest}m`;
};

const AgendaBuilder = () => {
  const [activeTab, setActiveTab] = useState("templates");
  const [agendaTitle, setAgendaTitle] = useState("Untitled Meeting");
  const [meetingDate, setMeetingDate] = useState("");
  const [blocks, setBlocks] = useState([]);
  const [prepItems, setPrepItems] = useState([]);
  const [actionItems, setActionItems] = useState([]);
  const [scores, setScores] = useState(getDefaultScoreValues);
  const [loadedTemplateId, setLoadedTemplateId] = useState(null);
  const [prepDraft, setPrepDraft] = useState("");
  const [editingPrepId, setEditingPrepId] = useState(null);
  const [editingPrepText, setEditingPrepText] = useState("");
  const [editingActionId, setEditingActionId] = useState(null);
  const [actionForm, setActionForm] = useState({
    description: "",
    assignee: "",
    deadline: "",
    priority: "Medium",
  });
  const [previewOpen, setPreviewOpen] = useState(false);
  const [statusMessage, setStatusMessage] = useState("");

  const scheduleRange = useMemo(() => getScheduleRange(blocks), [blocks]);
  const totalDuration = useMemo(() => getTotalDuration(blocks), [blocks]);
  const completedPrepCount = prepItems.filter((item) => item.completed).length;
  const prepProgress =
    prepItems.length > 0
      ? Math.round((completedPrepCount / prepItems.length) * 100)
      : 0;
  const effectiveness = useMemo(
    () => calculateEffectivenessScore(scores),
    [scores],
  );

  const loadedTemplate = AGENDA_TEMPLATES.find(
    (template) => template.id === loadedTemplateId,
  );

  const announce = (message) => {
    setStatusMessage(message);
  };

  const loadTemplate = (template) => {
    const templateBlocks = buildBlocksFromTemplate(template);
    const templatePrep = (template.prepItems || []).map((text) => ({
      id: createAgendaId("prep"),
      text,
      completed: false,
    }));
    setBlocks(templateBlocks);
    setPrepItems(templatePrep);
    setAgendaTitle(`${template.name} Meeting`);
    setLoadedTemplateId(template.id);
    setEditingPrepId(null);
    setEditingPrepText("");
    setPreviewOpen(false);
    setActiveTab("agenda");
    announce(
      `Loaded ${template.name} template with ${templateBlocks.length} sections and ${templatePrep.length} prep items.`,
    );
  };

  const startFromScratch = () => {
    const starterBlock = createAgendaBlock({
      title: "Opening",
      duration: 10,
      type: "Discussion",
      notes: "",
      startTime: "09:00",
      endTime: "09:10",
    });
    setBlocks(recalculateWholeSchedule([starterBlock], "09:00"));
    setPrepItems([]);
    setActionItems([]);
    setScores(getDefaultScoreValues());
    setAgendaTitle("Untitled Meeting");
    setMeetingDate("");
    setLoadedTemplateId("scratch");
    setEditingActionId(null);
    setActionForm({
      description: "",
      assignee: "",
      deadline: "",
      priority: "Medium",
    });
    setEditingPrepId(null);
    setEditingPrepText("");
    setPreviewOpen(false);
    setActiveTab("agenda");
    announce("Started a blank agenda from scratch.");
  };

  const updateBlock = (id, updater) => {
    setBlocks((previous) => {
      const index = previous.findIndex((block) => block.id === id);
      if (index === -1) return previous;
      const updated = previous.map((block, blockIndex) =>
        blockIndex === index ? updater(block) : block,
      );
      return recalculateScheduleFrom(updated, index);
    });
  };

  const updateBlockStartTime = (id, value) => {
    if (!value) return;
    updateBlock(id, (block) => ({ ...block, startTime: value }));
  };

  const updateBlockEndTime = (id, value) => {
    if (!value) return;
    setBlocks((previous) => {
      const index = previous.findIndex((block) => block.id === id);
      if (index === -1) return previous;
      const block = previous[index];
      const startMinutes = parseTimeToMinutes(block.startTime || "09:00");
      let endMinutes = parseTimeToMinutes(value);
      if (endMinutes <= startMinutes) endMinutes += 24 * 60;
      const duration = clampDuration(endMinutes - startMinutes);
      const updated = previous.map((candidate, blockIndex) =>
        blockIndex === index ? { ...candidate, duration } : candidate,
      );
      return recalculateScheduleFrom(updated, index);
    });
  };

  const adjustBlockDuration = (id, delta) => {
    updateBlock(id, (block) => ({
      ...block,
      duration: clampDuration(Number(block.duration) + delta),
    }));
  };

  const updateBlockType = (id, value) => {
    updateBlock(id, (block) => ({ ...block, type: value }));
  };

  const updateBlockNotes = (id, value) => {
    updateBlock(id, (block) => ({ ...block, notes: value }));
  };

  const updateBlockTitle = (id, value) => {
    updateBlock(id, (block) => ({ ...block, title: value }));
  };

  const addBlock = () => {
    setBlocks((previous) => {
      const last = previous[previous.length - 1];
      const start = last?.endTime || "09:00";
      const newBlock = createAgendaBlock({
        title: `Section ${previous.length + 1}`,
        duration: 10,
        type: "Discussion",
        notes: "",
        startTime: start,
        endTime: formatMinutesToTime(parseTimeToMinutes(start) + 10),
      });
      const updated = [...previous, newBlock];
      return recalculateScheduleFrom(updated, updated.length - 1);
    });
  };

  const removeBlock = (id) => {
    setBlocks((previous) => {
      const remaining = previous.filter((block) => block.id !== id);
      if (remaining.length === 0) return [];
      return recalculateWholeSchedule(
        remaining,
        remaining[0]?.startTime || "09:00",
      );
    });
  };

  const moveBlock = (id, direction) => {
    setBlocks((previous) => {
      const index = previous.findIndex((block) => block.id === id);
      const targetIndex = index + direction;
      if (index === -1 || targetIndex < 0 || targetIndex >= previous.length) {
        return previous;
      }
      const reordered = [...previous];
      const [moved] = reordered.splice(index, 1);
      reordered.splice(targetIndex, 0, moved);
      const baseStart = previous[0]?.startTime || "09:00";
      return recalculateWholeSchedule(reordered, baseStart);
    });
  };

  const handleAddPrepItem = (event) => {
    event.preventDefault();
    const text = prepDraft.trim();
    if (!text) return;
    setPrepItems((previous) => [
      ...previous,
      { id: createAgendaId("prep"), text, completed: false },
    ]);
    setPrepDraft("");
  };

  const handleTogglePrepItem = (id) => {
    setPrepItems((previous) =>
      previous.map((item) =>
        item.id === id ? { ...item, completed: !item.completed } : item,
      ),
    );
  };

  const startEditingPrepItem = (item) => {
    setEditingPrepId(item.id);
    setEditingPrepText(item.text);
  };

  const saveEditingPrepItem = (id) => {
    const text = editingPrepText.trim();
    if (text) {
      setPrepItems((previous) =>
        previous.map((item) => (item.id === id ? { ...item, text } : item)),
      );
    }
    setEditingPrepId(null);
    setEditingPrepText("");
  };

  const cancelEditingPrepItem = () => {
    setEditingPrepId(null);
    setEditingPrepText("");
  };

  const deletePrepItem = (id) => {
    setPrepItems((previous) => previous.filter((item) => item.id !== id));
    if (editingPrepId === id) cancelEditingPrepItem();
  };

  const updateActionField = (field, value) => {
    setActionForm((previous) => ({ ...previous, [field]: value }));
  };

  const handleActionSubmit = (event) => {
    event.preventDefault();
    const description = actionForm.description.trim();
    if (!description) return;
    const nextItem = {
      description,
      assignee: actionForm.assignee.trim(),
      deadline: actionForm.deadline,
      priority: ACTION_PRIORITIES.includes(actionForm.priority)
        ? actionForm.priority
        : "Medium",
    };
    if (editingActionId) {
      setActionItems((previous) =>
        previous.map((item) =>
          item.id === editingActionId ? { ...item, ...nextItem } : item,
        ),
      );
      setEditingActionId(null);
      announce("Action item updated.");
    } else {
      setActionItems((previous) => [
        ...previous,
        { id: createAgendaId("action"), ...nextItem },
      ]);
      announce("Action item added.");
    }
    setActionForm({
      description: "",
      assignee: "",
      deadline: "",
      priority: "Medium",
    });
  };

  const startEditingAction = (item) => {
    setEditingActionId(item.id);
    setActionForm({
      description: item.description,
      assignee: item.assignee || "",
      deadline: item.deadline || "",
      priority: item.priority || "Medium",
    });
    setActiveTab("actions");
  };

  const cancelEditingAction = () => {
    setEditingActionId(null);
    setActionForm({
      description: "",
      assignee: "",
      deadline: "",
      priority: "Medium",
    });
  };

  const deleteActionItem = (id) => {
    setActionItems((previous) => previous.filter((item) => item.id !== id));
    if (editingActionId === id) cancelEditingAction();
  };

  const handleScoreChange = (criterionId, value) => {
    setScores((previous) => ({
      ...previous,
      [criterionId]: Number(value),
    }));
  };

  const resetScores = () => {
    setScores(getDefaultScoreValues());
  };

  const renderTemplatesTab = () => (
    <div className="space-y-6">
      <div
        className={`${CARD_CLASS} flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6`}
      >
        <div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-gray-100">
            Start with a template or a blank agenda
          </h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-gray-400">
            Templates load editable time blocks and a preparation checklist in
            one click.
          </p>
        </div>
        <button
          type="button"
          onClick={startFromScratch}
          className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-gray-600 dark:bg-gray-900 dark:text-gray-200 dark:hover:bg-gray-800"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          Start from scratch
        </button>
      </div>

      {loadedTemplateId ? (
        <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:border-emerald-800/70 dark:bg-emerald-900/20 dark:text-emerald-300">
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          {loadedTemplate
            ? `Currently using the ${loadedTemplate.name} template.`
            : "Currently using a blank agenda from scratch."}
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
        {AGENDA_TEMPLATES.map((template) => {
          const templateDuration = template.blocks.reduce(
            (sum, block) => sum + Number(block.duration || 0),
            0,
          );
          const isLoaded = loadedTemplateId === template.id;
          return (
            <article
              key={template.id}
              className={`${CARD_CLASS} flex flex-col p-5 ${
                isLoaded ? "ring-2 ring-blue-500 dark:ring-blue-400" : ""
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-lg font-bold text-slate-900 dark:text-gray-100">
                    {template.name}
                  </h3>
                  <p className="mt-1 text-sm text-slate-600 dark:text-gray-400">
                    {template.description}
                  </p>
                </div>
                {isLoaded ? (
                  <span className="shrink-0 rounded-full bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700 dark:bg-blue-900/30 dark:text-blue-300">
                    Loaded
                  </span>
                ) : null}
              </div>

              <div className="mt-4 flex flex-wrap gap-2 text-xs font-medium text-slate-600 dark:text-gray-300">
                <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 dark:bg-gray-700">
                  <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                  {formatDurationLabel(templateDuration)}
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 dark:bg-gray-700">
                  <ClipboardList className="h-3.5 w-3.5" aria-hidden="true" />
                  {template.blocks.length} sections
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 dark:bg-gray-700">
                  <ListChecks className="h-3.5 w-3.5" aria-hidden="true" />
                  {template.prepItems.length} prep items
                </span>
              </div>

              <div className="mt-4 flex-1 space-y-1.5">
                {template.blocks.slice(0, 4).map((block) => (
                  <div
                    key={`${template.id}-${block.title}`}
                    className="flex items-center justify-between gap-2 text-xs text-slate-600 dark:text-gray-400"
                  >
                    <span className="truncate">{block.title}</span>
                    <span className="shrink-0 font-medium">
                      {block.duration}m
                    </span>
                  </div>
                ))}
                {template.blocks.length > 4 ? (
                  <p className="text-xs text-slate-500 dark:text-gray-500">
                    +{template.blocks.length - 4} more sections
                  </p>
                ) : null}
              </div>

              <button
                type="button"
                onClick={() => loadTemplate(template)}
                aria-label={`Use ${template.name} template`}
                className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-700"
              >
                <Sparkles className="h-4 w-4" aria-hidden="true" />
                Use template
              </button>
            </article>
          );
        })}
      </div>
    </div>
  );

  const renderAgendaTab = () => (
    <div className="space-y-6">
      <div className={`${CARD_CLASS} p-5 sm:p-6`}>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-gray-400">
              Agenda title
            </span>
            <input
              type="text"
              aria-label="Agenda title"
              value={agendaTitle}
              onChange={(event) => setAgendaTitle(event.target.value)}
              placeholder="Meeting title"
              className={INPUT_CLASS}
            />
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-gray-400">
              Meeting date
            </span>
            <input
              type="date"
              aria-label="Meeting date"
              value={meetingDate}
              onChange={(event) => setMeetingDate(event.target.value)}
              className={INPUT_CLASS}
            />
          </label>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-slate-200 pt-4 text-sm dark:border-gray-700">
          <span className="inline-flex items-center gap-1.5 font-medium text-slate-700 dark:text-gray-200">
            <CalendarDays
              className="h-4 w-4 text-blue-500"
              aria-hidden="true"
            />
            {blocks.length} sections
          </span>
          <span className="inline-flex items-center gap-1.5 font-medium text-slate-700 dark:text-gray-200">
            <Clock className="h-4 w-4 text-blue-500" aria-hidden="true" />
            {blocks.length > 0
              ? `${scheduleRange.startTime} – ${scheduleRange.endTime}`
              : "No schedule yet"}
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700 dark:bg-blue-900/30 dark:text-blue-300">
            Total {formatDurationLabel(totalDuration)} ({totalDuration} min)
          </span>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-bold text-slate-900 dark:text-gray-100">
          Agenda Time Blocks
        </h2>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={addBlock}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-gray-600 dark:bg-gray-900 dark:text-gray-200 dark:hover:bg-gray-800"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Add time block
          </button>
          <button
            type="button"
            onClick={() => setPreviewOpen(true)}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-3.5 py-2 text-sm font-semibold text-white transition-colors hover:bg-blue-700"
          >
            <Eye className="h-4 w-4" aria-hidden="true" />
            Preview agenda
          </button>
        </div>
      </div>

      {blocks.length === 0 ? (
        <div
          className={`${CARD_CLASS} flex flex-col items-center justify-center p-10 text-center`}
        >
          <ClipboardList
            className="h-10 w-10 text-slate-300 dark:text-gray-600"
            aria-hidden="true"
          />
          <h3 className="mt-3 text-base font-semibold text-slate-900 dark:text-gray-100">
            Your agenda is empty
          </h3>
          <p className="mt-1 max-w-md text-sm text-slate-600 dark:text-gray-400">
            Load a template or add a time block to start structuring your
            meeting.
          </p>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            <button
              type="button"
              onClick={() => setActiveTab("templates")}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-gray-600 dark:bg-gray-900 dark:text-gray-200"
            >
              Browse templates
            </button>
            <button
              type="button"
              onClick={addBlock}
              className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Add first block
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {blocks.map((block, index) => {
            const typeStyle = TYPE_STYLES[block.type] || TYPE_STYLES.Discussion;
            return (
              <article
                key={block.id}
                className={`${CARD_CLASS} border-l-4 p-4 sm:p-5 ${typeStyle.accent}`}
              >
                <div className="flex flex-col gap-4">
                  <div className="flex items-start gap-3">
                    <div className="mt-1 flex items-center gap-1 text-slate-400 dark:text-gray-500">
                      <GripVertical className="h-4 w-4" aria-hidden="true" />
                      <span className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-100 text-xs font-bold text-slate-700 dark:bg-gray-700 dark:text-gray-200">
                        {index + 1}
                      </span>
                    </div>
                    <div className="min-w-0 flex-1">
                      <label className="block">
                        <span className="sr-only">
                          Section {index + 1} title
                        </span>
                        <input
                          type="text"
                          aria-label={`Section ${index + 1} title`}
                          value={block.title}
                          onChange={(event) =>
                            updateBlockTitle(block.id, event.target.value)
                          }
                          placeholder="Section title"
                          className="w-full border-0 border-b border-transparent bg-transparent px-0 py-1 text-base font-semibold text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-0 dark:text-gray-100"
                        />
                      </label>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() => moveBlock(block.id, -1)}
                        disabled={index === 0}
                        aria-label={`Move section ${index + 1} up`}
                        className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:cursor-not-allowed disabled:opacity-30 dark:hover:bg-gray-700 dark:hover:text-gray-200"
                      >
                        <ArrowUp className="h-4 w-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveBlock(block.id, 1)}
                        disabled={index === blocks.length - 1}
                        aria-label={`Move section ${index + 1} down`}
                        className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:cursor-not-allowed disabled:opacity-30 dark:hover:bg-gray-700 dark:hover:text-gray-200"
                      >
                        <ArrowDown className="h-4 w-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => removeBlock(block.id)}
                        aria-label={`Remove section ${index + 1}`}
                        className="rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-900/30 dark:hover:text-red-400"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    <label className="flex flex-col gap-1">
                      <span className="text-xs font-medium text-slate-500 dark:text-gray-400">
                        Start time
                      </span>
                      <input
                        type="time"
                        aria-label={`Start time for section ${index + 1}`}
                        value={block.startTime}
                        onChange={(event) =>
                          updateBlockStartTime(block.id, event.target.value)
                        }
                        className={INPUT_CLASS}
                      />
                    </label>

                    <label className="flex flex-col gap-1">
                      <span className="text-xs font-medium text-slate-500 dark:text-gray-400">
                        End time
                      </span>
                      <input
                        type="time"
                        aria-label={`End time for section ${index + 1}`}
                        value={block.endTime}
                        onChange={(event) =>
                          updateBlockEndTime(block.id, event.target.value)
                        }
                        className={INPUT_CLASS}
                      />
                    </label>

                    <div className="flex flex-col gap-1">
                      <label
                        htmlFor={`duration-${block.id}`}
                        className="text-xs font-medium text-slate-500 dark:text-gray-400"
                      >
                        Duration (min)
                      </label>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => adjustBlockDuration(block.id, -5)}
                          aria-label={`Decrease duration for section ${index + 1}`}
                          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50 dark:border-gray-600 dark:text-gray-200 dark:hover:bg-gray-700"
                        >
                          −
                        </button>
                        <input
                          id={`duration-${block.id}`}
                          type="number"
                          min="1"
                          max="600"
                          step="1"
                          aria-label={`Duration for section ${index + 1}`}
                          value={block.duration}
                          onChange={(event) =>
                            updateBlock(block.id, (current) => ({
                              ...current,
                              duration: clampDuration(event.target.value),
                            }))
                          }
                          className={`${INPUT_CLASS} text-center`}
                        />
                        <button
                          type="button"
                          onClick={() => adjustBlockDuration(block.id, 5)}
                          aria-label={`Increase duration for section ${index + 1}`}
                          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50 dark:border-gray-600 dark:text-gray-200 dark:hover:bg-gray-700"
                        >
                          +
                        </button>
                      </div>
                    </div>

                    <label className="flex flex-col gap-1">
                      <span className="text-xs font-medium text-slate-500 dark:text-gray-400">
                        Section type
                      </span>
                      <select
                        aria-label={`Section type for section ${index + 1}`}
                        value={block.type}
                        onChange={(event) =>
                          updateBlockType(block.id, event.target.value)
                        }
                        className={INPUT_CLASS}
                      >
                        {SECTION_TYPES.map((type) => (
                          <option key={type} value={type}>
                            {type}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>

                  <label className="flex flex-col gap-1">
                    <span className="text-xs font-medium text-slate-500 dark:text-gray-400">
                      Notes
                    </span>
                    <textarea
                      rows={2}
                      aria-label={`Notes for section ${index + 1}`}
                      value={block.notes}
                      onChange={(event) =>
                        updateBlockNotes(block.id, event.target.value)
                      }
                      placeholder="Talking points, desired outcome, or questions to answer..."
                      className={INPUT_CLASS}
                    />
                  </label>

                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ${typeStyle.badge}`}
                    >
                      {block.type === "Presentation" ? (
                        <Presentation
                          className="h-3.5 w-3.5"
                          aria-hidden="true"
                        />
                      ) : null}
                      {block.type}
                    </span>
                    <span className="text-xs font-medium text-slate-500 dark:text-gray-400">
                      {formatDurationLabel(block.duration)}
                    </span>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );

  const renderPrepTab = () => (
    <div className="space-y-6">
      <div className={`${CARD_CLASS} p-5 sm:p-6`}>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-gray-100">
              Pre-Meeting Preparation Checklist
            </h2>
            <p className="mt-1 text-sm text-slate-600 dark:text-gray-400">
              Help participants show up ready to contribute.
            </p>
          </div>
          <div className="min-w-[12rem]">
            <div className="mb-1.5 flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-gray-200">
              <span>Progress</span>
              <span>
                {completedPrepCount}/{prepItems.length} completed ·{" "}
                {prepProgress}%
              </span>
            </div>
            <div
              className="h-2.5 overflow-hidden rounded-full bg-slate-100 dark:bg-gray-700"
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={prepProgress}
              aria-label="Preparation checklist progress"
            >
              <div
                className="h-full rounded-full bg-emerald-500 transition-all duration-300"
                style={{ width: `${prepProgress}%` }}
              />
            </div>
          </div>
        </div>

        <form
          onSubmit={handleAddPrepItem}
          className="mt-5 flex flex-col gap-2 sm:flex-row"
        >
          <input
            type="text"
            aria-label="New prep item"
            value={prepDraft}
            onChange={(event) => setPrepDraft(event.target.value)}
            placeholder="Add a preparation task..."
            className={INPUT_CLASS}
          />
          <button
            type="submit"
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-blue-700"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Add prep item
          </button>
        </form>
      </div>

      <div className={`${CARD_CLASS} overflow-hidden`}>
        {prepItems.length === 0 ? (
          <div className="p-10 text-center">
            <ListChecks
              className="mx-auto h-10 w-10 text-slate-300 dark:text-gray-600"
              aria-hidden="true"
            />
            <h3 className="mt-3 text-base font-semibold text-slate-900 dark:text-gray-100">
              No preparation items yet
            </h3>
            <p className="mt-1 text-sm text-slate-600 dark:text-gray-400">
              Add checklist items above or load a template to populate them
              automatically.
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-slate-200 dark:divide-gray-700">
            {prepItems.map((item) => {
              const isEditing = editingPrepId === item.id;
              return (
                <li
                  key={item.id}
                  className="flex items-start gap-3 p-4 sm:items-center"
                >
                  <input
                    type="checkbox"
                    checked={item.completed}
                    onChange={() => handleTogglePrepItem(item.id)}
                    aria-label={`Toggle prep item: ${item.text}`}
                    className="mt-0.5 h-4 w-4 shrink-0 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500 dark:border-gray-600"
                  />
                  {isEditing ? (
                    <div className="flex min-w-0 flex-1 flex-col gap-2 sm:flex-row">
                      <input
                        type="text"
                        aria-label="Edit prep item text"
                        value={editingPrepText}
                        onChange={(event) =>
                          setEditingPrepText(event.target.value)
                        }
                        className={INPUT_CLASS}
                      />
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => saveEditingPrepItem(item.id)}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
                        >
                          <Save className="h-4 w-4" aria-hidden="true" />
                          Save
                        </button>
                        <button
                          type="button"
                          onClick={cancelEditingPrepItem}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-gray-600 dark:text-gray-200 dark:hover:bg-gray-700"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  ) : (
                    <span
                      className={`min-w-0 flex-1 break-words text-sm ${
                        item.completed
                          ? "text-slate-400 line-through dark:text-gray-500"
                          : "font-medium text-slate-900 dark:text-gray-100"
                      }`}
                    >
                      {item.text}
                    </span>
                  )}
                  {!isEditing ? (
                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() => startEditingPrepItem(item)}
                        aria-label={`Edit prep item: ${item.text}`}
                        className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-gray-700 dark:hover:text-gray-200"
                      >
                        <Pencil className="h-4 w-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => deletePrepItem(item.id)}
                        aria-label={`Delete prep item: ${item.text}`}
                        className="rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-900/30 dark:hover:text-red-400"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );

  const renderActionsTab = () => (
    <div className="space-y-6">
      <div className={`${CARD_CLASS} p-5 sm:p-6`}>
        <h2 className="text-lg font-bold text-slate-900 dark:text-gray-100">
          {editingActionId ? "Edit Action Item" : "Add Action Item"}
        </h2>
        <p className="mt-1 text-sm text-slate-600 dark:text-gray-400">
          Capture follow-ups with a clear owner, deadline, and priority.
        </p>
        <form onSubmit={handleActionSubmit} className="mt-5 space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <label className="flex flex-col gap-1.5 sm:col-span-2">
              <span className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-gray-400">
                Description
              </span>
              <input
                type="text"
                aria-label="Action item description"
                value={actionForm.description}
                onChange={(event) =>
                  updateActionField("description", event.target.value)
                }
                placeholder="What needs to be done?"
                className={INPUT_CLASS}
              />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-gray-400">
                Assignee
              </span>
              <input
                type="text"
                aria-label="Action item assignee"
                value={actionForm.assignee}
                onChange={(event) =>
                  updateActionField("assignee", event.target.value)
                }
                placeholder="Owner name"
                className={INPUT_CLASS}
              />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-gray-400">
                Deadline
              </span>
              <input
                type="date"
                aria-label="Action item deadline"
                value={actionForm.deadline}
                onChange={(event) =>
                  updateActionField("deadline", event.target.value)
                }
                className={INPUT_CLASS}
              />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-gray-400">
                Priority
              </span>
              <select
                aria-label="Action item priority"
                value={actionForm.priority}
                onChange={(event) =>
                  updateActionField("priority", event.target.value)
                }
                className={INPUT_CLASS}
              >
                {ACTION_PRIORITIES.map((priority) => (
                  <option key={priority} value={priority}>
                    {priority}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="submit"
              className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-blue-700"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              {editingActionId ? "Update action item" : "Add action item"}
            </button>
            {editingActionId ? (
              <button
                type="button"
                onClick={cancelEditingAction}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-gray-600 dark:bg-gray-900 dark:text-gray-200 dark:hover:bg-gray-800"
              >
                Cancel
              </button>
            ) : null}
          </div>
        </form>
      </div>

      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-bold text-slate-900 dark:text-gray-100">
            Action Items
          </h3>
          <span className="text-sm text-slate-500 dark:text-gray-400">
            {actionItems.length} total
          </span>
        </div>
        {actionItems.length === 0 ? (
          <div className={`${CARD_CLASS} p-10 text-center`}>
            <CheckCircle2
              className="mx-auto h-10 w-10 text-slate-300 dark:text-gray-600"
              aria-hidden="true"
            />
            <h4 className="mt-3 text-base font-semibold text-slate-900 dark:text-gray-100">
              No action items yet
            </h4>
            <p className="mt-1 text-sm text-slate-600 dark:text-gray-400">
              Add follow-up tasks so decisions turn into progress.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
            {actionItems.map((item) => (
              <article key={item.id} className={`${CARD_CLASS} p-4`}>
                <div className="flex items-start justify-between gap-3">
                  <p className="min-w-0 break-words text-sm font-semibold text-slate-900 dark:text-gray-100">
                    {item.description}
                  </p>
                  <span
                    className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold ${
                      PRIORITY_STYLES[item.priority] || PRIORITY_STYLES.Medium
                    }`}
                  >
                    {item.priority}
                  </span>
                </div>
                <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600 dark:text-gray-400">
                  <span className="inline-flex items-center gap-1">
                    <Users className="h-3.5 w-3.5" aria-hidden="true" />
                    {item.assignee || "Unassigned"}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />
                    {item.deadline || "No deadline"}
                  </span>
                </div>
                <div className="mt-4 flex justify-end gap-1">
                  <button
                    type="button"
                    onClick={() => startEditingAction(item)}
                    aria-label={`Edit action item: ${item.description}`}
                    className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-gray-700 dark:hover:text-gray-200"
                  >
                    <Pencil className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteActionItem(item.id)}
                    aria-label={`Delete action item: ${item.description}`}
                    className="rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-900/30 dark:hover:text-red-400"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </div>
  );

  const renderScoreTab = () => (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <div
          className={`${CARD_CLASS} flex flex-col items-center justify-center p-6 text-center lg:col-span-1`}
        >
          <span className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-gray-400">
            Overall Grade
          </span>
          <div
            className="mt-3 flex h-32 w-32 items-center justify-center rounded-full border-8"
            style={{
              borderColor: getGradeColor(effectiveness.grade),
              color: getGradeColor(effectiveness.grade),
            }}
            data-testid="effectiveness-grade"
            aria-label={`Overall grade ${effectiveness.grade}`}
          >
            <span className="text-5xl font-extrabold">
              {effectiveness.grade}
            </span>
          </div>
          <p className="mt-4 text-sm text-slate-600 dark:text-gray-400">
            Weighted effectiveness score
          </p>
          <p className="text-3xl font-bold text-slate-900 dark:text-gray-100">
            {effectiveness.total.toFixed(1)}
            <span className="text-base font-medium text-slate-400"> / 100</span>
          </p>
          <button
            type="button"
            onClick={resetScores}
            className="mt-4 inline-flex items-center gap-2 rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-gray-600 dark:text-gray-200 dark:hover:bg-gray-700"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Reset scores
          </button>
        </div>

        <div className={`${CARD_CLASS} p-5 sm:p-6 lg:col-span-2`}>
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-gray-100">
                Weighted Scoring Breakdown
              </h2>
              <p className="mt-1 text-sm text-slate-600 dark:text-gray-400">
                Each criterion is scored from 0 to 100 and weighted by its
                impact on meeting effectiveness.
              </p>
            </div>
            <span className="hidden rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600 dark:bg-gray-700 dark:text-gray-300 sm:inline-flex">
              6 criteria · 100% total weight
            </span>
          </div>
          <div className="mt-5 overflow-x-auto">
            <table className="w-full min-w-[28rem] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500 dark:border-gray-700 dark:text-gray-400">
                  <th className="py-2 pr-3 font-semibold">Criterion</th>
                  <th className="py-2 px-3 text-right font-semibold">Weight</th>
                  <th className="py-2 px-3 text-right font-semibold">Score</th>
                  <th className="py-2 pl-3 text-right font-semibold">
                    Weighted points
                  </th>
                </tr>
              </thead>
              <tbody>
                {effectiveness.breakdown.map((criterion) => (
                  <tr
                    key={criterion.id}
                    className="border-b border-slate-100 last:border-0 dark:border-gray-700/70"
                  >
                    <td className="py-2.5 pr-3 font-medium text-slate-900 dark:text-gray-100">
                      {criterion.label}
                    </td>
                    <td className="py-2.5 px-3 text-right text-slate-600 dark:text-gray-400">
                      {Math.round(criterion.weight * 100)}%
                    </td>
                    <td className="py-2.5 px-3 text-right text-slate-600 dark:text-gray-400">
                      {criterion.score.toFixed(0)}
                    </td>
                    <td className="py-2.5 pl-3 text-right font-semibold text-slate-900 dark:text-gray-100">
                      {criterion.weightedPoints.toFixed(1)}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-slate-200 font-bold text-slate-900 dark:border-gray-600 dark:text-gray-100">
                  <td className="py-3 pr-3" colSpan={2}>
                    Overall effectiveness
                  </td>
                  <td className="py-3 px-3 text-right">
                    {effectiveness.total.toFixed(1)}
                  </td>
                  <td className="py-3 pl-3 text-right">
                    Grade {effectiveness.grade}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      </div>

      <div className={`${CARD_CLASS} p-5 sm:p-6`}>
        <h2 className="text-lg font-bold text-slate-900 dark:text-gray-100">
          Rate Meeting Effectiveness
        </h2>
        <p className="mt-1 text-sm text-slate-600 dark:text-gray-400">
          Drag the sliders to score each criterion based on how the meeting
          performed.
        </p>
        <div className="mt-5 grid grid-cols-1 gap-5 md:grid-cols-2">
          {SCORE_CRITERIA.map((criterion) => {
            const value = Number(scores[criterion.id]) || 0;
            return (
              <div
                key={criterion.id}
                className="rounded-lg border border-slate-200 p-4 dark:border-gray-700"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <label
                      htmlFor={`score-${criterion.id}`}
                      className="text-sm font-semibold text-slate-900 dark:text-gray-100"
                    >
                      {criterion.label}
                    </label>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-gray-400">
                      {criterion.description}
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <span className="block text-lg font-bold text-slate-900 dark:text-gray-100">
                      {value}
                    </span>
                    <span className="text-[11px] font-medium text-slate-500 dark:text-gray-400">
                      {Math.round(criterion.weight * 100)}% weight
                    </span>
                  </div>
                </div>
                <input
                  id={`score-${criterion.id}`}
                  type="range"
                  min="0"
                  max="100"
                  step="1"
                  value={value}
                  onChange={(event) =>
                    handleScoreChange(criterion.id, event.target.value)
                  }
                  aria-label={`${criterion.label} score`}
                  className="mt-3 h-2 w-full cursor-pointer accent-blue-600"
                />
                <div className="mt-1 flex justify-between text-[11px] text-slate-400 dark:text-gray-500">
                  <span>0</span>
                  <span>50</span>
                  <span>100</span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );

  const renderActiveTab = () => {
    if (activeTab === "templates") return renderTemplatesTab();
    if (activeTab === "agenda") return renderAgendaTab();
    if (activeTab === "prep") return renderPrepTab();
    if (activeTab === "actions") return renderActionsTab();
    return renderScoreTab();
  };

  return (
    <div
      data-testid="agenda-builder-page"
      className="min-h-screen bg-slate-50 dark:bg-gray-900"
    >
      <Navbar />
      <main className="mx-auto max-w-7xl px-4 pb-16 pt-24 sm:px-6 sm:pt-28 lg:px-8">
        <header className="mb-6 flex flex-col gap-4 sm:mb-8 lg:flex-row lg:items-end lg:justify-between">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white shadow-sm">
                <ClipboardList className="h-5 w-5" aria-hidden="true" />
              </span>
              <div>
                <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-gray-100 sm:text-3xl">
                  Meeting Agenda Builder
                </h1>
                <p className="mt-1 max-w-2xl text-sm text-slate-600 dark:text-gray-400">
                  Structure your meeting, prepare participants, assign
                  follow-ups, and score effectiveness.
                </p>
              </div>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200">
              <ClipboardList className="h-3.5 w-3.5" aria-hidden="true" />
              {blocks.length} sections · {formatDurationLabel(totalDuration)}
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200">
              <ListChecks className="h-3.5 w-3.5" aria-hidden="true" />
              {completedPrepCount}/{prepItems.length} prep
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200">
              <Target className="h-3.5 w-3.5" aria-hidden="true" />
              Grade {effectiveness.grade}
            </span>
          </div>
        </header>

        <div
          role="tablist"
          aria-label="Agenda builder sections"
          className={`${CARD_CLASS} mb-6 flex flex-wrap gap-1 p-1.5`}
        >
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                id={`agenda-tab-${tab.id}`}
                aria-selected={isActive}
                aria-controls={`agenda-panel-${tab.id}`}
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex flex-1 items-center justify-center gap-2 rounded-lg px-3 py-2.5 text-sm font-semibold transition-colors ${
                  isActive
                    ? "bg-blue-600 text-white shadow-sm"
                    : "text-slate-600 hover:bg-slate-100 dark:text-gray-300 dark:hover:bg-gray-700"
                }`}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
                {tab.label}
              </button>
            );
          })}
        </div>

        <div aria-live="polite" className="sr-only">
          {statusMessage}
        </div>
        {statusMessage ? (
          <div className="mb-5 flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-4 py-2.5 text-sm text-blue-800 dark:border-blue-800/70 dark:bg-blue-900/20 dark:text-blue-300">
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{statusMessage}</span>
          </div>
        ) : null}

        <div
          role="tabpanel"
          id={`agenda-panel-${activeTab}`}
          aria-labelledby={`agenda-tab-${activeTab}`}
        >
          {renderActiveTab()}
        </div>
      </main>

      {previewOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-3 backdrop-blur-sm sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-label="Agenda preview"
        >
          <div className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl dark:bg-gray-800">
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 p-5 dark:border-gray-700 sm:p-6">
              <div className="min-w-0">
                <p className="text-xs font-semibold uppercase tracking-wide text-blue-600 dark:text-blue-400">
                  Agenda Preview
                </p>
                <h2 className="mt-1 break-words text-xl font-bold text-slate-900 dark:text-gray-100">
                  {agendaTitle || "Untitled Meeting"}
                </h2>
                <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600 dark:text-gray-400">
                  <span className="inline-flex items-center gap-1">
                    <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />
                    {meetingDate || "No date set"}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                    {blocks.length > 0
                      ? `${scheduleRange.startTime} – ${scheduleRange.endTime} (${formatDurationLabel(totalDuration)})`
                      : "No schedule set"}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <ListChecks className="h-3.5 w-3.5" aria-hidden="true" />
                    {completedPrepCount}/{prepItems.length} prep complete
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPreviewOpen(false)}
                aria-label="Close agenda preview"
                className="shrink-0 rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-gray-700 dark:hover:text-gray-200"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 sm:p-6">
              {blocks.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-300 p-10 text-center text-sm text-slate-500 dark:border-gray-600 dark:text-gray-400">
                  Add time blocks in the Agenda tab to preview your meeting.
                </div>
              ) : (
                <ol className="space-y-3">
                  {blocks.map((block, index) => {
                    const typeStyle =
                      TYPE_STYLES[block.type] || TYPE_STYLES.Discussion;
                    return (
                      <li
                        key={`preview-${block.id}`}
                        className={`rounded-xl border border-slate-200 border-l-4 bg-white p-4 dark:border-gray-700 dark:bg-gray-900/40 ${typeStyle.accent}`}
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="flex items-start gap-2">
                            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xs font-bold text-slate-700 dark:bg-gray-700 dark:text-gray-200">
                              {index + 1}
                            </span>
                            <div>
                              <h3 className="font-semibold text-slate-900 dark:text-gray-100">
                                {block.title || "Untitled section"}
                              </h3>
                              <p className="mt-0.5 text-xs font-medium text-slate-500 dark:text-gray-400">
                                {block.startTime} – {block.endTime} ·{" "}
                                {formatDurationLabel(block.duration)}
                              </p>
                            </div>
                          </div>
                          <span
                            className={`rounded-full px-2.5 py-1 text-xs font-semibold ${typeStyle.badge}`}
                          >
                            {block.type}
                          </span>
                        </div>
                        {block.notes ? (
                          <p className="mt-3 whitespace-pre-wrap text-sm text-slate-600 dark:text-gray-300">
                            {block.notes}
                          </p>
                        ) : null}
                      </li>
                    );
                  })}
                </ol>
              )}

              {actionItems.length > 0 ? (
                <div className="mt-6">
                  <h3 className="mb-2 text-sm font-bold text-slate-900 dark:text-gray-100">
                    Action Items ({actionItems.length})
                  </h3>
                  <ul className="space-y-2">
                    {actionItems.map((item) => (
                      <li
                        key={`preview-action-${item.id}`}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2 text-sm dark:bg-gray-700/50"
                      >
                        <span className="font-medium text-slate-800 dark:text-gray-100">
                          {item.description}
                        </span>
                        <span className="text-xs text-slate-500 dark:text-gray-400">
                          {item.assignee || "Unassigned"}
                          {item.deadline ? ` · ${item.deadline}` : ""} ·{" "}
                          {item.priority}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </div>

            <div className="flex justify-end border-t border-slate-200 p-4 dark:border-gray-700 sm:px-6">
              <button
                type="button"
                onClick={() => setPreviewOpen(false)}
                className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
              >
                Close preview
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
};

export default AgendaBuilder;
