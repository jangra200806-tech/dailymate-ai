/**
 * Shared plan types, constants, and validation helpers.
 * Safe to import from both client and server code — no secrets live here.
 */

export const ENERGY_LEVELS = ["low", "steady", "high"] as const;
export type EnergyLevel = (typeof ENERGY_LEVELS)[number];

export const BLOCK_TYPES = ["focus", "admin", "break", "personal"] as const;
export type BlockType = (typeof BLOCK_TYPES)[number];

export const PLAN_SOURCES = ["ai", "demo"] as const;
export type PlanSource = (typeof PLAN_SOURCES)[number];

export const MAX_PRIORITIES = 3;
export const MAX_PRIORITY_LENGTH = 120;
export const MAX_NOTES_LENGTH = 500;
export const MIN_WINDOW_MINUTES = 30;
export const MAX_WINDOW_MINUTES = 18 * 60;
export const MIN_BLOCK_MINUTES = 5;
export const MAX_BLOCK_MINUTES = 240;
export const MAX_PLAN_BLOCKS = 14;

export const DEFAULT_START_TIME = "09:00";
export const DEFAULT_END_TIME = "17:00";
export const DEFAULT_ENERGY: EnergyLevel = "steady";

export const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Every 24-hour time accepted by the API, from 05:00 through 23:30. */
export const TIME_OPTIONS = Array.from({ length: 38 }, (_, index) =>
  minutesToTime(5 * 60 + index * 30),
);

/** Start times offered in the UI: 06:00 through 13:00. */
export const START_TIME_OPTIONS = TIME_OPTIONS.filter(
  (time) => timeToMinutes(time) >= 6 * 60 && timeToMinutes(time) <= 13 * 60,
);

/** End times offered in the UI: 06:30 through 23:30. */
export const END_TIME_OPTIONS = TIME_OPTIONS.filter(
  (time) => timeToMinutes(time) >= 6 * 60 + 30,
);

export const ENERGY_LABELS: Record<EnergyLevel, string> = {
  low: "Low",
  steady: "Steady",
  high: "High",
};

export const BLOCK_TYPE_LABELS: Record<BlockType, string> = {
  focus: "Focus",
  admin: "Admin",
  break: "Break",
  personal: "Reset",
};

export type PlanBlock = {
  start: string;
  end: string;
  title: string;
  detail: string;
  type: BlockType;
};

export type DailyPlan = {
  headline: string;
  summary: string;
  blocks: PlanBlock[];
  focusTip: string;
  dayWin: string;
};

export type PlanRequest = {
  priorities: string[];
  startTime: string;
  endTime: string;
  energy: EnergyLevel;
  notes?: string;
};

export type PlanResponse = {
  plan: DailyPlan;
  source: PlanSource;
};

export type ParseResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: string };

/** A ready-made example used by the "See a sample plan" buttons. */
export const SAMPLE_REQUEST: PlanRequest = {
  priorities: [
    "Outline the client proposal",
    "Prepare for tomorrow's check-in",
    "Take a 30-minute walk",
  ],
  startTime: "09:00",
  endTime: "17:00",
  energy: "steady",
  notes: "I'd like to leave on time for an evening walk.",
};

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Remove control characters and collapse whitespace. Does not truncate. */
export function cleanText(value: string): string {
  return value
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Clean and truncate model output before it reaches the UI. */
export function sanitizeModelText(value: string, maxLength: number): string {
  const cleaned = cleanText(value);
  if (cleaned.length <= maxLength) return cleaned;
  return `${cleaned.slice(0, Math.max(0, maxLength - 1)).trimEnd()}…`;
}

export function timeToMinutes(time: string): number {
  if (!TIME_PATTERN.test(time)) {
    throw new RangeError(`Invalid 24-hour time: ${time}`);
  }
  const [hours, minutes] = time.split(":").map(Number) as [number, number];
  return hours * 60 + minutes;
}

export function minutesToTime(totalMinutes: number): string {
  if (!Number.isInteger(totalMinutes) || totalMinutes < 0 || totalMinutes > 1439) {
    throw new RangeError(`Minutes out of range: ${totalMinutes}`);
  }
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
}

/** 480 -> "8h", 450 -> "7h 30m", 45 -> "45m". */
export function formatDuration(totalMinutes: number): string {
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours === 0) return `${minutes}m`;
  if (minutes === 0) return `${hours}h`;
  return `${hours}h ${minutes}m`;
}

/**
 * Validate and normalize untrusted request JSON before it reaches the planner
 * or the AI provider. Returns user-friendly error messages.
 */
export function parsePlanRequest(value: unknown): ParseResult<PlanRequest> {
  if (!isRecord(value)) {
    return { ok: false, error: "The request body must be a JSON object." };
  }

  if (!Array.isArray(value.priorities)) {
    return { ok: false, error: "Add at least one priority for the day." };
  }

  if (value.priorities.length > MAX_PRIORITIES + 2) {
    return { ok: false, error: "Add no more than three priorities." };
  }

  const cleaned: string[] = [];
  for (const item of value.priorities) {
    if (typeof item !== "string") {
      return { ok: false, error: "Each priority must be text." };
    }
    const text = cleanText(item);
    if (!text) continue;
    if (text.length > MAX_PRIORITY_LENGTH) {
      return {
        ok: false,
        error: `Keep each priority to ${MAX_PRIORITY_LENGTH} characters or fewer.`,
      };
    }
    cleaned.push(text);
  }

  const seen = new Set<string>();
  const priorities = cleaned.filter((priority) => {
    const key = priority.toLocaleLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  if (priorities.length === 0) {
    return { ok: false, error: "Add at least one priority for the day." };
  }
  if (priorities.length > MAX_PRIORITIES) {
    return { ok: false, error: "Add no more than three priorities." };
  }

  const { startTime, endTime, energy, notes } = value;

  if (typeof startTime !== "string" || !TIME_PATTERN.test(startTime)) {
    return { ok: false, error: "Choose a valid start time (HH:MM)." };
  }
  if (typeof endTime !== "string" || !TIME_PATTERN.test(endTime)) {
    return { ok: false, error: "Choose a valid end time (HH:MM)." };
  }

  const duration = timeToMinutes(endTime) - timeToMinutes(startTime);
  if (duration < MIN_WINDOW_MINUTES) {
    return { ok: false, error: "Choose a time window of at least 30 minutes." };
  }
  if (duration > MAX_WINDOW_MINUTES) {
    return { ok: false, error: "Keep your planning window to 18 hours or less." };
  }

  if (
    typeof energy !== "string" ||
    !ENERGY_LEVELS.includes(energy as EnergyLevel)
  ) {
    return { ok: false, error: "Choose an energy level: low, steady, or high." };
  }

  let cleanedNotes: string | undefined;
  if (notes !== undefined && notes !== null) {
    if (typeof notes !== "string") {
      return { ok: false, error: "Notes must be text." };
    }
    const text = cleanText(notes);
    if (text.length > MAX_NOTES_LENGTH) {
      return {
        ok: false,
        error: `Keep notes to ${MAX_NOTES_LENGTH} characters or fewer.`,
      };
    }
    if (text) cleanedNotes = text;
  }

  return {
    ok: true,
    data: {
      priorities,
      startTime,
      endTime,
      energy: energy as EnergyLevel,
      ...(cleanedNotes ? { notes: cleanedNotes } : {}),
    },
  };
}

export function isBlockType(value: unknown): value is BlockType {
  return typeof value === "string" && BLOCK_TYPES.includes(value as BlockType);
}

export function isPlanSource(value: unknown): value is PlanSource {
  return typeof value === "string" && PLAN_SOURCES.includes(value as PlanSource);
}

/**
 * Structural check used by the API route's parser and by the browser before
 * rendering a response. It does not check that blocks cover a specific window.
 */
export function isDailyPlan(value: unknown): value is DailyPlan {
  if (!isRecord(value)) return false;
  const { headline, summary, blocks, focusTip, dayWin } = value;

  if (
    typeof headline !== "string" ||
    !headline.trim() ||
    typeof summary !== "string" ||
    !summary.trim() ||
    typeof focusTip !== "string" ||
    !focusTip.trim() ||
    typeof dayWin !== "string" ||
    !dayWin.trim()
  ) {
    return false;
  }

  if (!Array.isArray(blocks) || blocks.length === 0 || blocks.length > MAX_PLAN_BLOCKS) {
    return false;
  }

  return blocks.every((block) => {
    if (!isRecord(block)) return false;
    const { start, end, title, detail, type } = block;
    if (
      typeof start !== "string" ||
      typeof end !== "string" ||
      !TIME_PATTERN.test(start) ||
      !TIME_PATTERN.test(end) ||
      typeof title !== "string" ||
      !title.trim() ||
      typeof detail !== "string" ||
      !detail.trim() ||
      !isBlockType(type)
    ) {
      return false;
    }
    const length = timeToMinutes(end) - timeToMinutes(start);
    return length >= MIN_BLOCK_MINUTES && length <= MAX_BLOCK_MINUTES;
  });
}

export function isPlanResponse(value: unknown): value is PlanResponse {
  return (
    isRecord(value) &&
    isPlanSource(value.source) &&
    isDailyPlan(value.plan)
  );
}

/**
 * Strictly validate model output and fit it to the requested time window.
 * The schedule must start at startTime, end at endTime, and have no gaps or
 * overlaps. Any formatting issue rejects the whole plan so the caller can
 * fall back to the built-in template planner.
 */
export function normalizeModelPlan(
  value: unknown,
  window: Pick<PlanRequest, "startTime" | "endTime">,
): ParseResult<DailyPlan> {
  const fail = (error: string): ParseResult<DailyPlan> => ({ ok: false, error });

  if (!isRecord(value)) return fail("Plan is not an object.");

  const readText = (field: string, maxLength: number) => {
    const raw = value[field];
    if (typeof raw !== "string") return null;
    const text = sanitizeModelText(raw, maxLength);
    return text.length > 0 ? text : null;
  };

  const headline = readText("headline", 90);
  const summary = readText("summary", 280);
  const focusTip = readText("focusTip", 260);
  const dayWin = readText("dayWin", 220);

  if (!headline || !summary || !focusTip || !dayWin) {
    return fail("Plan is missing one or more summary fields.");
  }

  if (!Array.isArray(value.blocks)) return fail("Plan blocks are missing.");
  if (value.blocks.length === 0 || value.blocks.length > MAX_PLAN_BLOCKS) {
    return fail(`Plan must contain between 1 and ${MAX_PLAN_BLOCKS} blocks.`);
  }

  const windowStart = timeToMinutes(window.startTime);
  const windowEnd = timeToMinutes(window.endTime);
  let cursor = windowStart;
  let hasFocusBlock = false;
  const blocks: PlanBlock[] = [];

  for (const rawBlock of value.blocks) {
    if (!isRecord(rawBlock)) return fail("A plan block is not an object.");

    const { start, end, title, detail, type } = rawBlock;
    if (typeof start !== "string" || !TIME_PATTERN.test(start)) {
      return fail("A plan block has an invalid start time.");
    }
    if (typeof end !== "string" || !TIME_PATTERN.test(end)) {
      return fail("A plan block has an invalid end time.");
    }
    if (!isBlockType(type)) return fail("A plan block has an unknown type.");
    if (typeof title !== "string" || typeof detail !== "string") {
      return fail("A plan block is missing its title or detail.");
    }

    const cleanTitle = sanitizeModelText(title, 80);
    const cleanDetail = sanitizeModelText(detail, 220);
    if (!cleanTitle || !cleanDetail) {
      return fail("A plan block has an empty title or detail.");
    }

    const startMinutes = timeToMinutes(start);
    const endMinutes = timeToMinutes(end);
    if (startMinutes !== cursor) {
      return fail("Plan blocks must be contiguous and start at the window start.");
    }
    if (endMinutes <= startMinutes) {
      return fail("A plan block ends before it starts.");
    }

    const length = endMinutes - startMinutes;
    if (length < MIN_BLOCK_MINUTES || length > MAX_BLOCK_MINUTES) {
      return fail("A plan block has an unrealistic duration.");
    }

    if (type === "focus") hasFocusBlock = true;

    blocks.push({
      start,
      end,
      title: cleanTitle,
      detail: cleanDetail,
      type,
    });
    cursor = endMinutes;
  }

  if (cursor !== windowEnd) {
    return fail("Plan blocks must fill the requested window exactly.");
  }
  if (!hasFocusBlock) return fail("Plan has no focus block.");

  return {
    ok: true,
    data: { headline, summary, blocks, focusTip, dayWin },
  };
}

/** Plain-text version of a plan for the "Copy plan" button. */
export function planToPlainText(plan: DailyPlan): string {
  const lines: string[] = [
    "DailyMate AI — Today's plan",
    "",
    plan.headline,
    plan.summary,
    "",
  ];

  for (const block of plan.blocks) {
    lines.push(
      `${block.start}–${block.end}  ${BLOCK_TYPE_LABELS[block.type].toUpperCase()}  ${block.title}`,
    );
    lines.push(`    ${block.detail}`);
    lines.push("");
  }

  lines.push(`One thing to remember: ${plan.focusTip}`);
  lines.push(`Today's win: ${plan.dayWin}`);
  return lines.join("\n");
}
