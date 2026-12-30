import { describe, expect, it } from "vitest";
import {
  MAX_TASK_TITLE,
  TASK_STORAGE_KEY,
  addTask,
  cleanTaskTitle,
  clearCompletedTasks,
  createTask,
  deleteTask,
  isTaskPriority,
  parseTasks,
  sanitizeTasks,
  serializeTasks,
  sortTasks,
  taskStats,
  toggleTask,
  updateTask,
  type Task,
} from "@/lib/task-store";

function task(overrides: Partial<Task> = {}): Task {
  return {
    id: "t1",
    title: "Task",
    priority: "medium",
    completed: false,
    createdAt: 100,
    completedAt: null,
    ...overrides,
  };
}

describe("creating and cleaning tasks", () => {
  it("recognises valid priorities", () => {
    expect(isTaskPriority("high")).toBe(true);
    expect(isTaskPriority("medium")).toBe(true);
    expect(isTaskPriority("low")).toBe(true);
    expect(isTaskPriority("urgent")).toBe(false);
    expect(isTaskPriority(null)).toBe(false);
  });

  it("cleans titles: collapses whitespace, trims and caps the length", () => {
    expect(cleanTaskTitle("  Write \n  the   report  ")).toBe("Write the report");
    expect(cleanTaskTitle("a".repeat(200))).toHaveLength(MAX_TASK_TITLE);
  });

  it("creates open tasks with unique ids", () => {
    const first = createTask("  Plan the week ", "high", 123);
    const second = createTask("Plan the week", "high", 123);
    expect(first).toEqual({
      id: first.id,
      title: "Plan the week",
      priority: "high",
      completed: false,
      createdAt: 123,
      completedAt: null,
    });
    expect(first.id).not.toBe(second.id);
  });
});

describe("task list operations", () => {
  it("adds without mutating the original list", () => {
    const original: Task[] = [task()];
    const next = addTask(original, task({ id: "t2" }));
    expect(original).toHaveLength(1);
    expect(next.map((t) => t.id)).toEqual(["t1", "t2"]);
  });

  it("toggles completion and records/clears completedAt", () => {
    const list = [task(), task({ id: "t2" })];
    const completed = toggleTask(list, "t1", 5_000);
    expect(completed[0]).toMatchObject({ completed: true, completedAt: 5_000 });
    expect(completed[1]).toEqual(list[1]);
    expect(list[0]?.completed).toBe(false);

    const reopened = toggleTask(completed, "t1", 9_000);
    expect(reopened[0]).toMatchObject({ completed: false, completedAt: null });
  });

  it("updates title and priority, ignoring blank titles and unknown ids", () => {
    const list = [task()];
    const updated = updateTask(list, "t1", { title: "  New title ", priority: "high" });
    expect(updated[0]).toMatchObject({ title: "New title", priority: "high" });
    expect(list[0]?.title).toBe("Task");

    expect(updateTask(list, "t1", { title: "   " })[0]?.title).toBe("Task");
    expect(updateTask(list, "t1", { priority: "low" })[0]?.priority).toBe("low");
    expect(updateTask(list, "missing", { title: "Nope" })).toEqual(list);
  });

  it("deletes single tasks and clears completed ones", () => {
    const list = [
      task({ id: "a", completed: true, completedAt: 10 }),
      task({ id: "b" }),
      task({ id: "c", completed: true, completedAt: 20 }),
    ];
    expect(deleteTask(list, "b").map((t) => t.id)).toEqual(["a", "c"]);
    expect(deleteTask(list, "missing").map((t) => t.id)).toEqual(["a", "b", "c"]);
    expect(clearCompletedTasks(list).map((t) => t.id)).toEqual(["b"]);
    expect(list).toHaveLength(3);
  });
});

describe("sorting and stats", () => {
  it("orders open tasks by priority then age, and completed tasks newest-first", () => {
    const list = [
      task({ id: "done-old", completed: true, completedAt: 50, createdAt: 1 }),
      task({ id: "low-old", priority: "low", createdAt: 10 }),
      task({ id: "high-new", priority: "high", createdAt: 30 }),
      task({ id: "high-old", priority: "high", createdAt: 20 }),
      task({ id: "medium", priority: "medium", createdAt: 5 }),
      task({ id: "done-new", completed: true, completedAt: 80, createdAt: 1 }),
    ];
    expect(sortTasks(list).map((t) => t.id)).toEqual([
      "high-old",
      "high-new",
      "medium",
      "low-old",
      "done-new",
      "done-old",
    ]);
    expect(list.map((t) => t.id)[0]).toBe("done-old"); // not mutated
  });

  it("computes task statistics", () => {
    const stats = taskStats([
      task({ id: "a", priority: "high" }),
      task({ id: "b", priority: "high" }),
      task({ id: "c", priority: "low", completed: true, completedAt: 10 }),
      task({ id: "d", priority: "medium", completed: true, completedAt: 11 }),
    ]);
    expect(stats).toEqual({ total: 4, completed: 2, open: 2, highPriorityOpen: 2 });
    expect(taskStats([])).toEqual({ total: 0, completed: 0, open: 0, highPriorityOpen: 0 });
  });
});

describe("persistence sanitising", () => {
  it("returns an empty list for non-array input", () => {
    expect(sanitizeTasks(null)).toEqual([]);
    expect(sanitizeTasks({ tasks: [] })).toEqual([]);
    expect(parseTasks(null)).toEqual([]);
    expect(parseTasks("{broken")).toEqual([]);
  });

  it("drops malformed tasks, deduplicates ids and normalises fields", () => {
    const result = sanitizeTasks([
      null,
      "task",
      { id: "", title: "No id", priority: "low", completed: false, createdAt: 1 },
      { id: "a", title: "   ", priority: "low", completed: false, createdAt: 1 },
      { id: "b", title: "Bad priority", priority: "urgent", completed: false, createdAt: 1 },
      { id: "c", title: "Bad completed", priority: "low", completed: "yes", createdAt: 1 },
      { id: "d", title: "Bad createdAt", priority: "low", completed: false, createdAt: "today" },
      {
        id: "e",
        title: "  Finish   the report ",
        priority: "high",
        completed: true,
        createdAt: 10,
        completedAt: null,
      },
      {
        id: "f",
        title: "Second task",
        priority: "medium",
        completed: true,
        createdAt: 20,
        completedAt: 25,
      },
      {
        id: "g",
        title: "Open task",
        priority: "low",
        completed: false,
        createdAt: 30,
        completedAt: 99,
      },
      {
        id: "e",
        title: "Duplicate id",
        priority: "low",
        completed: false,
        createdAt: 40,
      },
    ]);

    expect(result).toEqual([
      {
        id: "e",
        title: "Finish the report",
        priority: "high",
        completed: true,
        createdAt: 10,
        completedAt: 10,
      },
      {
        id: "f",
        title: "Second task",
        priority: "medium",
        completed: true,
        createdAt: 20,
        completedAt: 25,
      },
      {
        id: "g",
        title: "Open task",
        priority: "low",
        completed: false,
        createdAt: 30,
        completedAt: null,
      },
    ]);
  });

  it("round-trips through serialize/parse and uses the versioned storage key", () => {
    const list = [task({ id: "t1", title: "Saved task", priority: "high" })];
    expect(parseTasks(serializeTasks(list))).toEqual(list);
    expect(TASK_STORAGE_KEY).toBe("dailymate.tasks.v1");
  });
});
