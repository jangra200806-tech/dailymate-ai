import type {
  BlockType,
  DailyPlan,
  EnergyLevel,
  PlanBlock,
  PlanRequest,
} from "./plan";
import { MAX_PLAN_BLOCKS, minutesToTime, timeToMinutes } from "./plan";

/**
 * Built-in "Smart template" planner.
 *
 * This runs on the server whenever no AI key is configured, or as a safe
 * fallback if the AI provider is unavailable or returns an invalid plan.
 * It is deterministic, never calls an external service, and always fills the
 * requested time window exactly.
 */

type EnergyProfile = {
  primary: number;
  secondary: number;
  tertiary: number;
  admin: number;
};

const ENERGY_PROFILES: Record<EnergyLevel, EnergyProfile> = {
  low: { primary: 45, secondary: 30, tertiary: 25, admin: 20 },
  steady: { primary: 60, secondary: 45, tertiary: 40, admin: 25 },
  high: { primary: 75, secondary: 60, tertiary: 50, admin: 25 },
};

const COPY: Record<
  EnergyLevel,
  { headline: string; summary: string; focusTip: string }
> = {
  low: {
    headline: "A gentler day, paced around what matters.",
    summary:
      "A lighter rhythm with realistic focus windows, soft edges, and room to recharge.",
    focusTip:
      "Start with the smallest possible first step. Momentum matters more than intensity today.",
  },
  steady: {
    headline: "A steady day, built around what matters.",
    summary:
      "A balanced rhythm with clear focus windows, breathing room, and a realistic finish.",
    focusTip:
      "Protect your first focus block. If a distraction can wait, let it wait.",
  },
  high: {
    headline: "A focused day, with room to move.",
    summary:
      "A purposeful rhythm that puts your best energy to work early and leaves space for the day to breathe.",
    focusTip:
      "Put the hardest part of your top priority in the first block. The rest of the day will feel lighter for it.",
  },
};

function roundToFive(value: number): number {
  return Math.max(5, Math.round(value / 5) * 5);
}

export function buildDemoPlan(input: PlanRequest): DailyPlan {
  const { priorities, startTime, endTime, energy } = input;
  const start = timeToMinutes(startTime);
  const end = timeToMinutes(endTime);
  const duration = end - start;

  const primary = priorities[0];
  const secondary = priorities[1];
  const tertiary = priorities[2];

  const profile = ENERGY_PROFILES[energy];
  const scale = duration >= 420 ? 1.25 : duration >= 240 ? 1.1 : 1;

  const primaryTarget = Math.min(90, roundToFive(profile.primary * scale));
  const secondaryTarget = Math.min(75, roundToFive(profile.secondary * scale));
  const tertiaryTarget = Math.min(60, roundToFive(profile.tertiary * scale));
  const adminTarget = roundToFive(profile.admin * Math.min(scale, 1.2));
  const breakAfterFocus = duration >= 300 ? 15 : 10;
  const resetTarget = duration >= 420 ? 45 : 30;

  let cursor = start;
  let remaining = duration;
  const blocks: PlanBlock[] = [];

  const pushBlock = (
    type: BlockType,
    title: string,
    detail: string,
    target: number,
  ): boolean => {
    if (remaining <= 0) return false;

    let length = Math.min(remaining, Math.max(1, Math.floor(target)));
    // Never leave a tiny orphan fragment at the end of a block sequence.
    if (remaining - length > 0 && remaining - length < 15) {
      length = remaining;
    }
    if (length <= 0) return false;

    blocks.push({
      start: minutesToTime(cursor),
      end: minutesToTime(cursor + length),
      title,
      detail,
      type,
    });
    cursor += length;
    remaining -= length;
    return true;
  };

  const pushBreak = (target: number): boolean => {
    // Only take a break if a useful activity can still follow it.
    if (remaining - target < 25) return false;
    return pushBlock(
      "break",
      "Step away",
      "Stretch, refill your water, and let your attention reset before the next block.",
      target,
    );
  };

  // 1. Give the top priority the clearest window of the day.
  pushBlock(
    "focus",
    primary,
    "The first and clearest window goes to your top priority. Close the extra tabs, silence notifications, and start here.",
    primaryTarget,
  );

  pushBreak(breakAfterFocus);

  // 2. Make room for a second priority, or continue the first while it is fresh.
  if (secondary) {
    pushBlock(
      "focus",
      secondary,
      "A dedicated window for what else matters today. Keep the scope small enough to finish or clearly advance it.",
      secondaryTarget,
    );
  } else {
    pushBlock(
      "focus",
      `${primary} — part two`,
      "Stay with your top priority while the thread is fresh. Pick up exactly where you left off.",
      secondaryTarget,
    );
  }

  pushBreak(10);

  // 3. Fit in a third priority, or clear small tasks when there are only one or two.
  if (tertiary) {
    pushBlock(
      "focus",
      tertiary,
      "A realistic slot for your third priority. If the day runs short, this is the one you can move without guilt.",
      tertiaryTarget,
    );
  } else {
    pushBlock(
      "admin",
      "Clear the small stuff",
      "Batch replies, tiny decisions, and quick tasks so they stop competing for your attention.",
      adminTarget,
    );
  }

  // 4. A proper pause before the flexible part of the day.
  pushBlock(
    "personal",
    "Reset & recharge",
    "Step away properly — eat, walk, or simply rest your eyes. The pause is part of the plan, not a reward you have to earn.",
    resetTarget,
  );

  // 5. Fill any remaining time with flexible focus, then close the loop.
  // Every block stays within MAX_BLOCK_MINUTES (240), and the whole plan
  // stays within MAX_PLAN_BLOCKS (14), even for an 18-hour window.
  if (remaining >= 40) {
    const CLOSE_MINUTES = 20;
    const SHORT_BREAK_MINUTES = 10;
    let plan: { chunks: number; breaks: number; flexibleMinutes: number } | null = null;

    // Prefer as many breaks as fit within the block budget. Fewer breaks are
    // used for shorter tails (for example, a 235-minute tail is one focus
    // block plus the close, with the earlier recharge block still in place).
    for (let breaks = 4; breaks >= 0; breaks -= 1) {
      const flexibleMinutes =
        remaining - CLOSE_MINUTES - breaks * SHORT_BREAK_MINUTES;
      if (flexibleMinutes <= 0) continue;

      const chunks = Math.ceil(flexibleMinutes / 240);
      if (breaks > chunks - 1) continue;
      if (blocks.length + chunks + breaks + 1 > MAX_PLAN_BLOCKS) continue;

      plan = { chunks, breaks, flexibleMinutes };
      break;
    }

    if (plan) {
      const { chunks, breaks, flexibleMinutes } = plan;
      // Evenly sized chunks; the first `remainder` chunks get one extra minute.
      const baseLength = Math.floor(flexibleMinutes / chunks);
      const remainder = flexibleMinutes % chunks;

      // Distribute the breaks across the gaps between flexible chunks.
      const breakAfter = new Set<number>();
      for (let index = 1; index <= breaks; index += 1) {
        breakAfter.add(Math.round((index * chunks) / (breaks + 1)));
      }

      for (let index = 0; index < chunks; index += 1) {
        pushBlock(
          "focus",
          "Flexible focus",
          "Room for unfinished work, a curveball, or getting ahead on tomorrow. Let the day breathe here.",
          baseLength + (index < remainder ? 1 : 0),
        );
        if (breakAfter.has(index + 1)) pushBreak(SHORT_BREAK_MINUTES);
      }
    }
  }

  if (remaining >= 20) {
    pushBlock(
      "admin",
      "Close the loop",
      "Note what moved forward, choose tomorrow's first step, and shut down with a clear head.",
      20,
    );
  }

  // Safety net: absorb any leftover minutes into the final block.
  if (remaining > 0) {
    const lastBlock = blocks[blocks.length - 1];
    if (lastBlock) {
      lastBlock.end = minutesToTime(timeToMinutes(lastBlock.end) + remaining);
      cursor += remaining;
      remaining = 0;
    }
  }

  const voice = COPY[energy];

  return {
    headline: voice.headline,
    summary: voice.summary,
    blocks,
    focusTip: voice.focusTip,
    dayWin: `By the end of today, “${primary}” has moved forward — and that's a day well spent.`,
  };
}
