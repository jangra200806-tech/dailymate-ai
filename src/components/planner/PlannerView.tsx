import { useMemo, useRef, useState, type FormEvent } from "react";
import {
  Check,
  ClipboardList,
  ListChecks,
  Pencil,
  Plus,
  Save,
  Trash2,
  X,
} from "lucide-react";
import type { TasksController } from "@/hooks/useTasks";
import { cn } from "@/lib/cn";
import { MAX_TASK_TITLE, type Task, type TaskPriority } from "@/lib/task-store";
import {
  cardClass,
  inputClass,
  labelClass,
  primaryButtonClass,
  secondaryButtonClass,
} from "@/lib/styles";
import { OptionPills, type PillOption } from "../ui/OptionPills";
import { ToolHeader } from "../ui/ToolHeader";

type Props = {
  tasks: TasksController;
};

type Filter = "all" | "open" | "done";
type PriorityFilter = "all" | TaskPriority;

const PRIORITY_OPTIONS: readonly PillOption<TaskPriority>[] = [
  { value: "high", label: "High" },
  { value: "medium", label: "Medium" },
  { value: "low", label: "Low" },
];

const PRIORITY_LEVELS: readonly TaskPriority[] = ["high", "medium", "low"];

const PRIORITY_LABEL: Record<TaskPriority, string> = {
  high: "High",
  medium: "Medium",
  low: "Low",
};

const PRIORITY_DOT: Record<TaskPriority, string> = {
  high: "bg-danger",
  medium: "bg-gold",
  low: "bg-success",
};

const PRIORITY_BADGE: Record<TaskPriority, string> = {
  high: "bg-danger-soft text-danger",
  medium: "bg-gold-soft text-gold",
  low: "bg-brand-soft text-brand-ink",
};

export function PlannerView({ tasks }: Props) {
  const { tasks: allTasks, stats, addTask, toggle, edit, remove, clearCompleted } = tasks;

  const [title, setTitle] = useState("");
  const [priority, setPriority] = useState<TaskPriority>("medium");
  const [filter, setFilter] = useState<Filter>("all");
  const [priorityFilter, setPriorityFilter] = useState<PriorityFilter>("all");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftTitle, setDraftTitle] = useState("");
  const [draftPriority, setDraftPriority] = useState<TaskPriority>("medium");
  const addInputRef = useRef<HTMLInputElement>(null);

  const statusTasks = useMemo(() => {
    if (filter === "open") return allTasks.filter((task) => !task.completed);
    if (filter === "done") return allTasks.filter((task) => task.completed);
    return allTasks;
  }, [allTasks, filter]);

  const visibleTasks = useMemo(
    () =>
      priorityFilter === "all"
        ? statusTasks
        : statusTasks.filter((task) => task.priority === priorityFilter),
    [priorityFilter, statusTasks],
  );

  const filterPriorityCounts = useMemo(() => {
    const counts: Record<TaskPriority, number> = { high: 0, medium: 0, low: 0 };
    for (const task of statusTasks) counts[task.priority] += 1;
    return counts;
  }, [statusTasks]);

  const priorityCounts = useMemo(() => {
    const counts: Record<TaskPriority, { open: number; total: number }> = {
      high: { open: 0, total: 0 },
      medium: { open: 0, total: 0 },
      low: { open: 0, total: 0 },
    };
    for (const task of allTasks) {
      counts[task.priority].total += 1;
      if (!task.completed) counts[task.priority].open += 1;
    }
    return counts;
  }, [allTasks]);

  const percent = stats.total === 0 ? 0 : Math.round((stats.completed / stats.total) * 100);

  const handleAdd = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const clean = title.trim();
    if (!clean) return;
    addTask(clean, priority);
    setTitle("");
    addInputRef.current?.focus();
  };

  const startEdit = (task: Task) => {
    setEditingId(task.id);
    setDraftTitle(task.title);
    setDraftPriority(task.priority);
  };

  const cancelEdit = () => {
    setEditingId(null);
    setDraftTitle("");
  };

  const saveEdit = () => {
    if (!editingId) return;
    const clean = draftTitle.trim();
    if (!clean) return;
    edit(editingId, { title: clean, priority: draftPriority });
    cancelEdit();
  };

  const filters: readonly { value: Filter; label: string; count: number }[] = [
    { value: "all", label: "All", count: stats.total },
    { value: "open", label: "Open", count: stats.open },
    { value: "done", label: "Done", count: stats.completed },
  ];

  const priorityFilterOptions: readonly { value: PriorityFilter; label: string; count: number; dot?: string }[] = [
    { value: "all", label: "All", count: statusTasks.length },
    ...PRIORITY_LEVELS.map((level) => ({
      value: level,
      label: PRIORITY_LABEL[level],
      count: filterPriorityCounts[level],
      dot: PRIORITY_DOT[level],
    })),
  ];

  const emptyTitle =
    allTasks.length === 0
      ? "Your list is wide open"
      : priorityFilter !== "all"
        ? `No ${PRIORITY_LABEL[priorityFilter].toLowerCase()}-priority tasks here`
        : filter === "done"
          ? "Nothing completed yet"
          : filter === "open"
            ? "No open tasks — nice work"
            : "No tasks here";

  const emptyDescription =
    allTasks.length === 0
      ? "Add your first task above. Small, specific tasks are the easiest to start."
      : priorityFilter !== "all"
        ? "Try another priority or status filter, or add a new task above."
        : filter === "done"
          ? "Tick something off and it will land here."
          : filter === "open"
            ? "Review what you've finished under Done, or add a new task above."
            : "Try a different filter.";

  return (
    <div className="mx-auto w-full max-w-6xl px-4 pb-16 pt-7 sm:px-6 sm:pt-9 lg:px-8">
      <ToolHeader
        icon={<ListChecks size={14} aria-hidden="true" />}
        eyebrow="Daily Planner"
        title={
          <>
            Small steps, <em className="italic text-accent">big momentum.</em>
          </>
        }
        description="Capture what matters, sort it by priority and tick things off as you go. Your list is saved automatically in this browser."
      />

      <div className="mt-7 grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-5">
          {/* Add a task */}
          <form
            onSubmit={handleAdd}
            className="panel-card animate-fade-up rounded-[28px] border border-line bg-surface p-5 shadow-soft transition-colors duration-300 hover:border-line-strong sm:p-6"
          >
            <label htmlFor="new-task" className={labelClass}>
              Add a task
            </label>
            <div className="flex flex-col gap-3 sm:flex-row">
              <input
                id="new-task"
                ref={addInputRef}
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                maxLength={MAX_TASK_TITLE}
                autoComplete="off"
                placeholder="What needs to get done?"
                className={cn(inputClass, "flex-1")}
              />
              <button
                type="submit"
                disabled={!title.trim()}
                className={cn(primaryButtonClass, "sm:shrink-0")}
              >
                <Plus size={16} aria-hidden="true" />
                Add task
              </button>
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2">
              <span className="text-[13px] font-bold text-ink-soft">Priority</span>
              <OptionPills
                label="Task priority"
                value={priority}
                options={PRIORITY_OPTIONS}
                onChange={setPriority}
                className="w-full sm:w-auto sm:min-w-[300px]"
              />
            </div>
            <p className="mt-3 text-xs text-muted">
              Press Enter to add. You can edit, re-prioritise or delete any task later.
            </p>
          </form>

          {/* Task list */}
          <section
            aria-labelledby="task-list-heading"
            className="panel-card animate-fade-up rounded-[28px] border border-line bg-surface p-5 shadow-soft transition-colors duration-300 hover:border-line-strong sm:p-6"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 id="task-list-heading" className="text-[17px] font-extrabold tracking-tight text-ink">
                Your tasks
              </h2>
              <div className="flex flex-wrap items-center gap-2">
                <div
                  role="group"
                  aria-label="Filter tasks"
                  className="flex items-center gap-1 rounded-xl border border-line bg-canvas/50 p-1"
                >
                  {filters.map((item) => (
                    <button
                      key={item.value}
                      type="button"
                      aria-pressed={filter === item.value}
                      onClick={() => setFilter(item.value)}
                      className={cn(
                        "inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-bold transition",
                        filter === item.value
                          ? "bg-brand text-on-brand shadow-soft"
                          : "text-ink-soft hover:bg-surface-2 hover:text-ink",
                      )}
                    >
                      {item.label}
                      <span
                        className={cn(
                          "rounded-full px-1.5 text-[10px] font-extrabold",
                          filter === item.value
                            ? "bg-on-brand/15 text-on-brand"
                            : "bg-surface-2 text-muted",
                        )}
                      >
                        {item.count}
                      </span>
                    </button>
                  ))}
                </div>
                {stats.completed > 0 ? (
                  <button type="button" onClick={clearCompleted} className={secondaryButtonClass}>
                    <Trash2 size={13} aria-hidden="true" />
                    Clear done
                  </button>
                ) : null}
              </div>
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-2">
              <span className="text-[11px] font-bold uppercase tracking-[0.12em] text-muted">
                Priority
              </span>
              <div
                role="group"
                aria-label="Filter by priority"
                className="flex flex-wrap items-center gap-1.5"
              >
                {priorityFilterOptions.map((item) => {
                  const active = priorityFilter === item.value;
                  return (
                    <button
                      key={item.value}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setPriorityFilter(item.value)}
                      className={cn(
                        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-bold transition active:scale-[0.97]",
                        active
                          ? "border-brand bg-brand-soft text-brand-ink"
                          : "border-line bg-surface text-muted hover:border-line-strong hover:text-ink",
                      )}
                    >
                      {item.dot ? (
                        <span className={cn("size-1.5 rounded-full", item.dot)} aria-hidden="true" />
                      ) : null}
                      {item.label}
                      <span className="text-[10px] font-extrabold opacity-70">{item.count}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {visibleTasks.length === 0 ? (
              <div className="mt-5 flex flex-col items-center rounded-2xl border border-dashed border-line px-5 py-10 text-center">
                <span className="grid size-12 place-items-center rounded-2xl bg-surface-2 text-muted">
                  <ClipboardList size={22} aria-hidden="true" />
                </span>
                <p className="mt-3 text-sm font-bold text-ink">{emptyTitle}</p>
                <p className="mt-1 max-w-xs text-xs leading-relaxed text-muted">
                  {emptyDescription}
                </p>
              </div>
            ) : (
              <ul className="mt-4 space-y-2">
                {visibleTasks.map((task) => {
                  if (editingId === task.id) {
                    return (
                      <li
                        key={task.id}
                        className="panel-card animate-scale-in rounded-2xl border border-brand/40 bg-surface p-3 shadow-soft"
                      >
                        <form
                          onSubmit={(event) => {
                            event.preventDefault();
                            saveEdit();
                          }}
                          className="space-y-3"
                        >
                          <label htmlFor={`edit-${task.id}`} className="sr-only">
                            Edit task
                          </label>
                          <input
                            id={`edit-${task.id}`}
                            autoFocus
                            value={draftTitle}
                            onChange={(event) => setDraftTitle(event.target.value)}
                            maxLength={MAX_TASK_TITLE}
                            autoComplete="off"
                            onKeyDown={(event) => {
                              if (event.key === "Escape") {
                                event.preventDefault();
                                cancelEdit();
                              }
                            }}
                            className={inputClass}
                          />
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <OptionPills
                              label="Edit priority"
                              value={draftPriority}
                              options={PRIORITY_OPTIONS}
                              onChange={setDraftPriority}
                              className="min-w-[220px] flex-1"
                            />
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={cancelEdit}
                                className={cn(secondaryButtonClass, "px-2.5 py-2")}
                              >
                                <X size={14} aria-hidden="true" />
                                Cancel
                              </button>
                              <button
                                type="submit"
                                disabled={!draftTitle.trim()}
                                className={cn(primaryButtonClass, "px-3.5 py-2 text-[13px]")}
                              >
                                <Save size={14} aria-hidden="true" />
                                Save
                              </button>
                            </div>
                          </div>
                        </form>
                      </li>
                    );
                  }

                  return (
                    <li
                      key={task.id}
                      className={cn(
                        "flex animate-fade-up items-start gap-3 rounded-2xl border px-3 py-3 transition-all duration-200 sm:items-center sm:px-4",
                        task.completed
                          ? "border-line/70 bg-canvas/30"
                          : "border-line bg-canvas/50 hover:border-line-strong hover:bg-canvas/75 hover:shadow-glow-emerald",
                      )}
                    >
                      <button
                        type="button"
                        role="checkbox"
                        aria-checked={task.completed}
                        aria-label={
                          task.completed
                            ? `Mark "${task.title}" as not completed`
                            : `Mark "${task.title}" as completed`
                        }
                        onClick={() => toggle(task.id)}
                        className={cn(
                          "mt-0.5 grid size-5 shrink-0 place-items-center rounded-md border-2 transition active:scale-90 sm:mt-0",
                          task.completed
                            ? "border-brand bg-brand text-on-brand"
                            : "border-line-strong text-transparent hover:border-brand hover:text-brand",
                        )}
                      >
                        <Check size={13} strokeWidth={3} aria-hidden="true" />
                      </button>

                      <div className="min-w-0 flex-1">
                        <p
                          className={cn(
                            "break-words text-sm font-semibold leading-snug",
                            task.completed
                              ? "text-muted line-through decoration-muted/60"
                              : "text-ink",
                          )}
                        >
                          {task.title}
                        </p>
                        <div className="mt-1.5 flex items-center gap-2">
                          <span
                            className={cn(
                              "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider",
                              PRIORITY_BADGE[task.priority],
                            )}
                          >
                            <span
                              className={cn("size-1.5 rounded-full", PRIORITY_DOT[task.priority])}
                              aria-hidden="true"
                            />
                            {PRIORITY_LABEL[task.priority]}
                          </span>
                          {task.completed ? (
                            <span className="text-[11px] font-medium text-muted">Completed</span>
                          ) : null}
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={() => startEdit(task)}
                          aria-label={`Edit task: ${task.title}`}
                          title="Edit task"
                          className="grid size-8 place-items-center rounded-lg text-muted transition hover:bg-surface-2 hover:text-ink active:scale-90"
                        >
                          <Pencil size={14} aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => remove(task.id)}
                          aria-label={`Delete task: ${task.title}`}
                          title="Delete task"
                          className="grid size-8 place-items-center rounded-lg text-muted transition hover:bg-danger-soft hover:text-danger active:scale-90"
                        >
                          <Trash2 size={14} aria-hidden="true" />
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}

            <p className="mt-4 text-center text-[11px] text-muted">
              Saved automatically in this browser · use “Clear done” to tidy up completed tasks.
            </p>
          </section>
        </div>

        {/* Progress sidebar */}
        <aside className="animate-fade-up space-y-5 xl:sticky xl:top-24">
          <div className={cn(cardClass, "p-5 sm:p-6")}>
            <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-muted">
              Today&apos;s progress
            </p>
            <p className="mt-1.5 font-display text-[2.6rem] leading-none text-ink">
              {percent}
              <span className="text-2xl text-muted">%</span>
            </p>
            <p className="mt-1 text-sm text-ink-soft">
              {stats.total === 0
                ? "Add a task to start tracking your day."
                : stats.open === 0
                  ? "Everything done — enjoy the win."
                  : `${stats.open} open · ${stats.completed} done · ${stats.total} total`}
            </p>

            <div
              className="mt-4 h-2.5 overflow-hidden rounded-full bg-surface-2"
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={percent}
              aria-label="Task completion"
            >
              <div
                className="h-full rounded-full bg-gradient-to-r from-brand to-success transition-[width] duration-500"
                style={{ width: `${percent}%` }}
              />
            </div>

            <ul className="mt-5 space-y-2.5">
              {PRIORITY_LEVELS.map((level) => (
                <li key={level} className="flex items-center justify-between gap-3 text-sm">
                  <span className="flex items-center gap-2 font-semibold text-ink-soft">
                    <span
                      className={cn("size-2 rounded-full", PRIORITY_DOT[level])}
                      aria-hidden="true"
                    />
                    {PRIORITY_LABEL[level]} priority
                  </span>
                  <span className="font-bold text-ink">
                    {priorityCounts[level].open}{" "}
                    <span className="font-medium text-muted">
                      open / {priorityCounts[level].total}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          </div>

          <div className="rounded-[22px] border border-gold/30 bg-gold-soft/60 p-4 text-sm leading-relaxed text-ink-soft">
            <span className="font-bold text-ink">Tip:</span> Start with the smallest high-priority
            task. Momentum makes the rest of the list feel lighter.
          </div>
        </aside>
      </div>
    </div>
  );
}
