import { describe, expect, it } from "vitest";
import {
  createId,
  formatClock,
  formatToday,
  greetingForHour,
  relativeTime,
  truncate,
} from "@/lib/format";

describe("createId", () => {
  it("adds the prefix and produces unique values", () => {
    const ids = new Set(Array.from({ length: 20 }, () => createId("task")));
    expect(ids.size).toBe(20);
    for (const id of ids) expect(id.startsWith("task_")).toBe(true);
  });
});

describe("truncate", () => {
  it("leaves short text untouched and shortens long text with an ellipsis", () => {
    expect(truncate("Hello", 10)).toBe("Hello");
    expect(truncate("Hello world", 11)).toBe("Hello world");
    const shortened = truncate("Hello world, how are you?", 12);
    expect(shortened.length).toBeLessThanOrEqual(12);
    expect(shortened.endsWith("…")).toBe(true);
  });
});

describe("relativeTime", () => {
  const now = 1_800_000_000_000;
  const second = 1_000;
  const minute = 60 * second;
  const hour = 60 * minute;

  it("formats recent timestamps in words", () => {
    expect(relativeTime(now, now)).toBe("Just now");
    expect(relativeTime(now + 5_000, now)).toBe("Just now"); // future clock skew
    expect(relativeTime(now - 45 * second, now)).toBe("Just now");
    expect(relativeTime(now - minute, now)).toBe("1m ago");
    expect(relativeTime(now - 59 * minute, now)).toBe("59m ago");
    expect(relativeTime(now - hour, now)).toBe("1h ago");
    expect(relativeTime(now - 23 * hour, now)).toBe("23h ago");
    expect(relativeTime(now - 24 * hour, now)).toBe("Yesterday");
    expect(relativeTime(now - 47 * hour, now)).toBe("Yesterday");
  });

  it("falls back to a short date for older timestamps", () => {
    const older = relativeTime(now - 5 * 24 * hour, now);
    expect(older).not.toBe("Yesterday");
    expect(older).not.toMatch(/ago|Just now/);
    expect(older.length).toBeGreaterThan(2);
  });
});

describe("greetingForHour", () => {
  it.each([
    [0, "Good evening"],
    [4, "Good evening"],
    [5, "Good morning"],
    [11, "Good morning"],
    [12, "Good afternoon"],
    [16, "Good afternoon"],
    [17, "Good evening"],
    [23, "Good evening"],
  ])("hour %i → %s", (hour, expected) => {
    expect(greetingForHour(hour)).toBe(expected);
  });
});

describe("date/time formatters", () => {
  it("returns non-empty strings", () => {
    expect(formatClock(1_800_000_000_000).length).toBeGreaterThan(2);
    expect(formatToday().length).toBeGreaterThan(2);
  });
});
