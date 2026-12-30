import { describe, expect, it } from "vitest";

import { buildDemoPlan } from "../lib/demo-plan";
import {
  MAX_PLAN_BLOCKS,
  formatDuration,
  isDailyPlan,
  isPlanResponse,
  minutesToTime,
  normalizeModelPlan,
  parsePlanRequest,
  planToPlainText,
  timeToMinutes,
  type DailyPlan,
  type EnergyLevel,
  type PlanRequest,
} from "../lib/plan";
import { checkRateLimit, resetRateLimitStore } from "../lib/rate-limit";

const VALID_REQUEST = {
  priorities: ["Finish the proposal", "Book the dentist", "Take a walk"],
  startTime: "09:00",
  endTime: "17:00",
  energy: "steady",
  notes: "Call at 2pm.",
};

function validModelPlan(): Record<string, unknown> {
  return {
    headline: "A clear, focused day.",
    summary: "Three priorities, spaced with care.",
    blocks: [
      {
        start: "09:00",
        end: "10:15",
        title: "Finish the proposal",
        detail: "Close the extra tabs and write the first draft.",
        type: "focus",
      },
      {
        start: "10:15",
        end: "10:30",
        title: "Step away",
        detail: "Refill your water and stretch.",
        type: "break",
      },
      {
        start: "10:30",
        end: "11:30",
        title: "Book the dentist",
        detail: "Make the call and add the appointment to your calendar.",
        type: "admin",
      },
      {
        start: "11:30",
        end: "15:00",
        title: "Flexible focus",
        detail: "Room for the walk and anything that ran long.",
        type: "focus",
      },
    ],
    focusTip: "Protect the first block.",
    dayWin: "The proposal is drafted.",
  };
}

describe("parsePlanRequest", () => {
  it("accepts and normalizes a valid request", () => {
    const result = parsePlanRequest({
      ...VALID_REQUEST,
      priorities: ["  Finish   the proposal  ", "Book the dentist", "finish the proposal"],
      notes: "  Call at   2pm. ",
    });

    expect(result).toEqual({
      ok: true,
      data: {
        priorities: ["Finish the proposal", "Book the dentist"],
        startTime: "09:00",
        endTime: "17:00",
        energy: "steady",
        notes: "Call at 2pm.",
      },
    });
  });

  it("accepts the minimum 30-minute window and omits empty notes", () => {
    const result = parsePlanRequest({
      priorities: ["One thing"],
      startTime: "09:00",
      endTime: "09:30",
      energy: "low",
      notes: "   ",
    });

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.notes).toBeUndefined();
      expect("notes" in result.data).toBe(false);
    }
  });

  it("accepts the maximum 18-hour window", () => {
    const result = parsePlanRequest({
      priorities: ["One thing"],
      startTime: "05:00",
      endTime: "23:00",
      energy: "high",
    });
    expect(result.ok).toBe(true);
  });

  it.each([
    ["null", null],
    ["an array", []],
    ["missing priorities", { ...VALID_REQUEST, priorities: undefined }],
    ["empty priorities", { ...VALID_REQUEST, priorities: [] }],
    ["blank priorities", { ...VALID_REQUEST, priorities: ["  ", ""] }],
    ["non-text priority", { ...VALID_REQUEST, priorities: ["ok", 42] }],
    ["too many priorities", { ...VALID_REQUEST, priorities: ["a", "b", "c", "d"] }],
    ["a too-long priority", { ...VALID_REQUEST, priorities: ["x".repeat(121)] }],
    ["invalid start", { ...VALID_REQUEST, startTime: "9:00" }],
    ["invalid end", { ...VALID_REQUEST, endTime: "24:00" }],
    ["end before start", { ...VALID_REQUEST, startTime: "17:00", endTime: "09:00" }],
    ["a 29-minute window", { ...VALID_REQUEST, startTime: "09:00", endTime: "09:29" }],
    ["a 19-hour window", { ...VALID_REQUEST, startTime: "04:00", endTime: "23:00" }],
    ["invalid energy", { ...VALID_REQUEST, energy: "medium" }],
    ["non-text notes", { ...VALID_REQUEST, notes: 123 }],
    ["too-long notes", { ...VALID_REQUEST, notes: "x".repeat(501) }],
  ])("rejects %s", (_label, payload) => {
    const result = parsePlanRequest(payload);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.length).toBeGreaterThan(5);
  });
});

describe("normalizeModelPlan", () => {
  const window = { startTime: "09:00", endTime: "15:00" };

  it("accepts a contiguous plan that fills the window", () => {
    const result = normalizeModelPlan(validModelPlan(), window);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.blocks).toHaveLength(4);
      expect(isDailyPlan(result.data)).toBe(true);
      expect(result.data.blocks[0]).toEqual({
        start: "09:00",
        end: "10:15",
        title: "Finish the proposal",
        detail: "Close the extra tabs and write the first draft.",
        type: "focus",
      });
    }
  });

  it("trims and truncates overlong model strings", () => {
    const raw = validModelPlan();
    raw.headline = `  ${"A".repeat(120)}  `;

    const result = normalizeModelPlan(raw, window);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.headline.length).toBeLessThanOrEqual(90);
      expect(result.data.headline.endsWith("…")).toBe(true);
      expect(result.data.headline.startsWith(" ")).toBe(false);
    }
  });

  it.each([
    ["missing headline", (raw: Record<string, unknown>) => { delete raw.headline; }],
    ["empty summary", (raw: Record<string, unknown>) => { raw.summary = "   "; }],
    ["missing blocks", (raw: Record<string, unknown>) => { raw.blocks = []; }],
    [
      "a gap between blocks",
      (raw: Record<string, unknown>) => {
        const blocks = raw.blocks as Array<Record<string, unknown>>;
        blocks[1].start = "10:20";
      },
    ],
    [
      "overlapping blocks",
      (raw: Record<string, unknown>) => {
        const blocks = raw.blocks as Array<Record<string, unknown>>;
        blocks[1].start = "10:00";
      },
    ],
    [
      "a wrong window start",
      (raw: Record<string, unknown>) => {
        const blocks = raw.blocks as Array<Record<string, unknown>>;
        blocks[0].start = "09:15";
      },
    ],
    [
      "a wrong window end",
      (raw: Record<string, unknown>) => {
        const blocks = raw.blocks as Array<Record<string, unknown>>;
        blocks[blocks.length - 1].end = "16:30";
      },
    ],
    [
      "an unknown block type",
      (raw: Record<string, unknown>) => {
        const blocks = raw.blocks as Array<Record<string, unknown>>;
        blocks[0].type = "meeting";
      },
    ],
    [
      "a block that is too short",
      (raw: Record<string, unknown>) => {
        const blocks = raw.blocks as Array<Record<string, unknown>>;
        blocks[1].end = "10:19";
        blocks[2].start = "10:19";
      },
    ],
    [
      "a block that is too long",
      (raw: Record<string, unknown>) => {
        const blocks = raw.blocks as Array<Record<string, unknown>>;
        blocks[3].start = "10:30";
      },
    ],
    [
      "no focus block",
      (raw: Record<string, unknown>) => {
        const blocks = raw.blocks as Array<Record<string, unknown>>;
        blocks[0].type = "admin";
        blocks[3].type = "personal";
      },
    ],
    [
      "non-24-hour time",
      (raw: Record<string, unknown>) => {
        const blocks = raw.blocks as Array<Record<string, unknown>>;
        blocks[0].start = "9:00";
      },
    ],
    [
      "too many blocks",
      (raw: Record<string, unknown>) => {
        raw.blocks = Array.from({ length: MAX_PLAN_BLOCKS + 1 }, () => ({
          start: "09:00",
          end: "09:30",
          title: "x",
          detail: "y",
          type: "focus",
        }));
      },
    ],
  ])("rejects %s", (_label, mutate) => {
    const raw = validModelPlan();
    mutate(raw);
    const result = normalizeModelPlan(raw, window);
    expect(result.ok).toBe(false);
  });
});

describe("buildDemoPlan", () => {
  const priorities = [
    "Outline the proposal",
    "Prepare for the check-in",
    "Take a walk",
  ];
  const energies: EnergyLevel[] = ["low", "steady", "high"];

  it("fills every supported window exactly, for every energy and priority count", () => {
    for (const energy of energies) {
      for (let count = 1; count <= 3; count += 1) {
        for (let duration = 30; duration <= 1050; duration += 30) {
          const startTime = "06:00";
          const endTime = minutesToTime(timeToMinutes(startTime) + duration);
          const request: PlanRequest = {
            priorities: priorities.slice(0, count),
            startTime,
            endTime,
            energy,
          };
          const plan = buildDemoPlan(request);
          const label = `${energy}/${count}/${duration}`;

          expect(plan.blocks.length, label).toBeGreaterThan(0);
          expect(plan.blocks.length, label).toBeLessThanOrEqual(MAX_PLAN_BLOCKS);
          expect(plan.blocks[0]?.start, label).toBe(startTime);
          expect(plan.blocks[plan.blocks.length - 1]?.end, label).toBe(endTime);
          expect(plan.blocks.some((block) => block.type === "focus"), label).toBe(true);
          expect(plan.blocks[0]?.title, label).toBe(priorities[0]);

          let cursor = timeToMinutes(startTime);
          for (const block of plan.blocks) {
            expect(timeToMinutes(block.start), label).toBe(cursor);
            expect(timeToMinutes(block.end), label).toBeGreaterThan(cursor);
            cursor = timeToMinutes(block.end);
            expect(block.title.trim().length, label).toBeGreaterThan(0);
            expect(block.detail.trim().length, label).toBeGreaterThan(0);
          }
          expect(cursor, label).toBe(timeToMinutes(endTime));

          const normalized = normalizeModelPlan(plan, { startTime, endTime });
          expect(normalized.ok, label).toBe(true);
        }
      }
    }
  });

  it("gives a high-energy day a longer first deep-work window than a low-energy day", () => {
    const base = {
      priorities: ["Write the report"],
      startTime: "09:00",
      endTime: "15:00",
    };
    const low = buildDemoPlan({ ...base, energy: "low" });
    const high = buildDemoPlan({ ...base, energy: "high" });
    const firstBlockMinutes = (plan: DailyPlan) => {
      const first = plan.blocks[0];
      return timeToMinutes(first.end) - timeToMinutes(first.start);
    };

    expect(firstBlockMinutes(high)).toBeGreaterThan(firstBlockMinutes(low));
  });
});

describe("helpers", () => {
  it("formats durations", () => {
    expect(formatDuration(30)).toBe("30m");
    expect(formatDuration(60)).toBe("1h");
    expect(formatDuration(450)).toBe("7h 30m");
  });

  it("validates response shapes", () => {
    expect(isPlanResponse({ plan: validModelPlan(), source: "demo" })).toBe(true);
    expect(isPlanResponse({ plan: validModelPlan(), source: "other" })).toBe(false);
    expect(isPlanResponse({ plan: { ...validModelPlan(), blocks: [] }, source: "ai" })).toBe(false);
    expect(isPlanResponse(null)).toBe(false);
  });

  it("turns a plan into copyable plain text", () => {
    const plan = buildDemoPlan({
      priorities: ["Outline the proposal"],
      startTime: "09:00",
      endTime: "12:00",
      energy: "steady",
    });
    const text = planToPlainText(plan);
    expect(text).toContain("DailyMate AI — Today's plan");
    expect(text).toContain("Outline the proposal");
    expect(text).toContain("One thing to remember:");
    expect(text).toContain("Today's win:");
  });
});

describe("checkRateLimit", () => {
  it("allows 12 requests per minute and rejects the 13th", () => {
    resetRateLimitStore();
    const start = 1_000_000;
    for (let request = 0; request < 12; request += 1) {
      expect(checkRateLimit("a", start + request).allowed).toBe(true);
    }

    const blocked = checkRateLimit("a", start + 12);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSeconds).toBeGreaterThanOrEqual(1);
    expect(blocked.retryAfterSeconds).toBeLessThanOrEqual(60);
  });

  it("keeps separate buckets and resets after the window", () => {
    resetRateLimitStore();
    const start = 2_000_000;
    for (let request = 0; request < 12; request += 1) {
      checkRateLimit("a", start);
    }
    expect(checkRateLimit("a", start).allowed).toBe(false);
    expect(checkRateLimit("b", start).allowed).toBe(true);
    expect(checkRateLimit("a", start + 60_000).allowed).toBe(true);
  });
});
