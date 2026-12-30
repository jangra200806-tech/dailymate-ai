import { createId } from "./format";

export type TaskPriority = "high" | "medium" | "low";

export type Task = {
  id: string;
  title: string;
  priority: TaskPriority;
  completed: boolean;
  createdAt: number;
  completedAt: number | null;
};

export type TaskStats = {
  total: number;
  completed: number;
  open: number;
  highPriorityOpen: number;
};

export const TASK_STORAGE_KEY = "dailymate.tasks.v1";
export const MAX_TASK_TITLE = 140;
export const TASK_PRIORITIES: readonly TaskPriority[] = ["high", "medium", "low"];

const PRIORITY_WEIGHT: Record<TaskPriority, number> = { high: 0, medium: 1, low: 2 };

export function isTaskPriority(value: unknown): value is TaskPriority {
  return value === "high" || value === "medium" || value === "low";
}

export function cleanTaskTitle(title: string): string {
  return title.replace(/\s+/g, " ").trim().slice(0, MAX_TASK_TITLE);
}

export function createTask(title: string, priority: TaskPriority, now = Date.now()): Task {
  return {
    id: createId("task"),
    title: cleanTaskTitle(title),
    priority,
    completed: false,
    createdAt: now,
    completedAt: null,
  };
}

export function addTask(tasks: readonly Task[], task: Task): Task[] {
  return [...tasks, task];
}

export function toggleTask(tasks: readonly Task[], id: string, now = Date.now()): Task[] {
  return tasks.map((task) => {
    if (task.id !== id) return task;
    const completed = !task.completed;
    return { ...task, completed, completedAt: completed ? now : null };
  });
}

export type TaskPatch = {
  title?: string;
  priority?: TaskPriority;
};

export function updateTask(tasks: readonly Task[], id: string, patch: TaskPatch): Task[] {
  return tasks.map((task) => {
    if (task.id !== id) return task;
    const nextTitle =
      patch.title === undefined ? task.title : cleanTaskTitle(patch.title) || task.title;
    return {
      ...task,
      title: nextTitle,
      priority: patch.priority ?? task.priority,
    };
  });
}

export function deleteTask(tasks: readonly Task[], id: string): Task[] {
  return tasks.filter((task) => task.id !== id);
}

export function clearCompletedTasks(tasks: readonly Task[]): Task[] {
  return tasks.filter((task) => !task.completed);
}

/** Open tasks first (highest priority on top), then completed tasks (newest first). */
export function sortTasks(tasks: readonly Task[]): Task[] {
  return [...tasks].sort((a, b) => {
    if (a.completed !== b.completed) return a.completed ? 1 : -1;
    if (!a.completed) {
      const byPriority = PRIORITY_WEIGHT[a.priority] - PRIORITY_WEIGHT[b.priority];
      if (byPriority !== 0) return byPriority;
      return a.createdAt - b.createdAt;
    }
    return (b.completedAt ?? b.createdAt) - (a.completedAt ?? a.createdAt);
  });
}

export function taskStats(tasks: readonly Task[]): TaskStats {
  let completed = 0;
  let highPriorityOpen = 0;
  for (const task of tasks) {
    if (task.completed) completed += 1;
    else if (task.priority === "high") highPriorityOpen += 1;
  }
  return {
    total: tasks.length,
    completed,
    open: tasks.length - completed,
    highPriorityOpen,
  };
}

/* -------------------------------------------------------------------------- */
/* Persistence helpers                                                        */
/* -------------------------------------------------------------------------- */

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Validate unknown parsed JSON and return a safe list of tasks. */
export function sanitizeTasks(value: unknown): Task[] {
  if (!Array.isArray(value)) return [];

  const seen = new Set<string>();
  const tasks: Task[] = [];

  for (const item of value) {
    if (!isRecord(item)) continue;
    if (typeof item.id !== "string" || !item.id || seen.has(item.id)) continue;
    if (typeof item.title !== "string") continue;
    const title = cleanTaskTitle(item.title);
    if (!title) continue;
    if (!isTaskPriority(item.priority)) continue;
    if (typeof item.completed !== "boolean") continue;
    if (typeof item.createdAt !== "number" || !Number.isFinite(item.createdAt)) continue;

    const completedAt =
      typeof item.completedAt === "number" && Number.isFinite(item.completedAt)
        ? item.completedAt
        : null;

    seen.add(item.id);
    tasks.push({
      id: item.id,
      title,
      priority: item.priority,
      completed: item.completed,
      createdAt: item.createdAt,
      completedAt: item.completed ? (completedAt ?? item.createdAt) : null,
    });
  }

  return tasks;
}

export function parseTasks(raw: string | null): Task[] {
  if (!raw) return [];
  try {
    return sanitizeTasks(JSON.parse(raw) as unknown);
  } catch {
    return [];
  }
}

export function serializeTasks(tasks: readonly Task[]): string {
  return JSON.stringify(tasks);
}
