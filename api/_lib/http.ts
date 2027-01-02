import { AiError } from "./groq.js";
import { checkRateLimit } from "./rate-limit.js";
import { SearchError } from "./serp.js";

/** An expected, client-safe HTTP error (validation, payload size, etc.). */
export class HttpError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, message: string, code = "BAD_REQUEST") {
    super(message);
    this.name = "HttpError";
    this.status = status;
    this.code = code;
  }
}

type JsonInit = {
  status?: number;
  headers?: Record<string, string>;
};

export function jsonResponse(body: unknown, init: JsonInit = {}): Response {
  return new Response(JSON.stringify(body), {
    status: init.status ?? 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      ...init.headers,
    },
  });
}

function errorResponse(status: number, error: string, code: string, headers?: Record<string, string>): Response {
  return jsonResponse({ error, code }, { status, headers });
}

export function getClientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  return request.headers.get("x-real-ip")?.trim() || "unknown";
}

const TOO_LARGE_MESSAGE = "That request is too large. Please shorten your input and try again.";

async function readJsonBody(request: Request, maxBytes: number): Promise<unknown> {
  const declared = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(declared) && declared > maxBytes) {
    throw new HttpError(413, TOO_LARGE_MESSAGE, "PAYLOAD_TOO_LARGE");
  }

  let raw: string;
  try {
    raw = await request.text();
  } catch {
    throw new HttpError(400, "Request body could not be read.", "BAD_REQUEST");
  }

  if (new TextEncoder().encode(raw).length > maxBytes) {
    throw new HttpError(413, TOO_LARGE_MESSAGE, "PAYLOAD_TOO_LARGE");
  }

  if (!raw.trim()) {
    throw new HttpError(400, "Request body is empty.", "BAD_REQUEST");
  }

  try {
    return JSON.parse(raw) as unknown;
  } catch {
    throw new HttpError(400, "Request body must be valid JSON.", "BAD_REQUEST");
  }
}

export type AiRouteOptions = {
  /** Used for rate-limit bucket names and log prefixes. */
  limitKey: string;
  maxBytes?: number;
  limit?: number;
  windowMs?: number;
};

/**
 * Shared wrapper for AI endpoints: rate limiting, safe JSON parsing, input
 * validation errors, Groq/SerpAPI error mapping, and secret-free logging.
 */
export async function handleAiRequest(
  request: Request,
  options: AiRouteOptions,
  run: (body: unknown) => Promise<Record<string, unknown>>,
): Promise<Response> {
  const rate = checkRateLimit(
    `${options.limitKey}:${getClientIp(request)}`,
    { limit: options.limit ?? 30, windowMs: options.windowMs ?? 60_000 },
  );

  if (!rate.allowed) {
    return errorResponse(
      429,
      "You're going a little fast. Please wait a moment and try again.",
      "RATE_LIMITED",
      { "Retry-After": String(rate.retryAfterSeconds) },
    );
  }

  try {
    const body = await readJsonBody(request, options.maxBytes ?? 48_000);
    const result = await run(body);
    return jsonResponse(result);
  } catch (error) {
    if (error instanceof HttpError) {
      return errorResponse(error.status, error.message, error.code);
    }
    if (error instanceof AiError || error instanceof SearchError) {
      // Only safe, pre-approved internal details are logged — never keys or user text.
      console.error(`[DailyMate] ${options.limitKey}: ${error.code} (${error.logDetail}).`);
      return errorResponse(error.status, error.userMessage, error.code);
    }
    console.error(
      `[DailyMate] ${options.limitKey}: unexpected error (${error instanceof Error ? error.name : "unknown"}).`,
    );
    return errorResponse(500, "Something went wrong on our side. Please try again.", "INTERNAL");
  }
}
