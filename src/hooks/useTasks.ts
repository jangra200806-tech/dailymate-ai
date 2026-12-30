import { useCallback, useEffect, useMemo, useState } from "react";
import {
  TASK_STORAGE_KEY,
  addTask as addTaskToList,
  clearCompletedTasks,
  createTask,
  deleteTask as deleteTaskFromList,
  parseTasks,
  serializeTasks,
  sortTasks,
  taskStats,
  toggleTask as toggleTaskInList,
  updateTask as updateTaskInList,
  type Task,
  type TaskPatch,
  type TaskPriority,
} from "@/lib/task-store";

function readInitialTasks(): Task[] {
  try {
    return parseTasks(window.localStorage.getItem(TASK_STORAGE_KEY));
  } catch {
    return [];
  }
}

export function useTasks() {
  const [tasks, setTasks] = useState<Task[]>(readInitialTasks);

  useEffect(() => {
    try {
      window.localStorage.setItem(TASK_STORAGE_KEY, serializeTasks(tasks));
    } catch {
      // Storage unavailable — tasks still work for this session.
    }
  }, [tasks]);

  const addTask = useCallback((title: string, priority: TaskPriority) => {
    const trimmed = title.trim();
    if (!trimmed) return;
    setTasks((prev) => addTaskToList(prev, createTask(trimmed, priority)));
  }, []);

  const toggle = useCallback((id: string) => {
    setTasks((prev) => toggleTaskInList(prev, id));
  }, []);

  const edit = useCallback((id: string, patch: TaskPatch) => {
    setTasks((prev) => updateTaskInList(prev, id, patch));
  }, []);

  const remove = useCallback((id: string) => {
    setTasks((prev) => deleteTaskFromList(prev, id));
  }, []);

  const clearCompleted = useCallback(() => {
    setTasks((prev) => clearCompletedTasks(prev));
  }, []);

  const sorted = useMemo(() => sortTasks(tasks), [tasks]);
  const stats = useMemo(() => taskStats(tasks), [tasks]);

  return {
    tasks: sorted,
    stats,
    addTask,
    toggle,
    edit,
    remove,
    clearCompleted,
  };
}

export type TasksController = ReturnType<typeof useTasks>;
