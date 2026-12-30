import { NextResponse } from "next/server";

import { generateAiPlan, isAiConfigured } from "@/lib/ai-plan";
import { buildDemoPlan } from "@/lib/demo-plan";
import { parsePlanRequest, type PlanResponse } from "@/lib/plan";
import { checkRateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_BODY_BYTES = 10_000;

function noStoreJson(body: unknown, init?: ResponseInit): NextResponse {
  const response = NextResponse.json(body, init);
  response.headers.set("Cache-Control", "no-store");
  return response;
}

function getClientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  return request.headers.get("x-real-ip")?.trim() || "unknown";
}

export async function POST(request: Request): Promise<NextResponse> {
  const rateLimit = checkRateLimit(`plan:${getClientIp(request)}`);
  if (!rateLimit.allowed) {
    return noStoreJson(
      { error: "You're planning quickly! Please wait a moment and try again." },
      {
        status: 429,
        headers: { "Retry-After": String(rateLimit.retryAfterSeconds) },
      },
    );
  }

  const declaredLength = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(declaredLength) && declaredLength > MAX_BODY_BYTES) {
    return noStoreJson({ error: "Request is too large." }, { status: 413 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return noStoreJson({ error: "Request body must be valid JSON." }, { status: 400 });
  }

  const parsed = parsePlanRequest(body);
  if (!parsed.ok) {
    return noStoreJson({ error: parsed.error }, { status: 400 });
  }

  const input = parsed.data;
  let response: PlanResponse | null = null;

  if (isAiConfigured()) {
    try {
      const plan = await generateAiPlan(input);
      response = { plan, source: "ai" };
    } catch (error) {
      // Never include secrets or raw provider payloads in logs or responses.
      const reason = error instanceof Error ? error.message : "Unknown error";
      console.error(`[DailyMate] AI plan failed; using Smart template instead. ${reason}`);
    }
  }

  if (!response) {
    response = { plan: buildDemoPlan(input), source: "demo" };
  }

  return noStoreJson(response);
}
