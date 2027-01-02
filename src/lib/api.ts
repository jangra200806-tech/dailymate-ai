import type {
  ChatReply,
  ChatRequestOptions,
  ChatTurn,
  StudyPayload,
  SummaryPayload,
  WritingPayload,
} from "./ai-types";
import { sanitizeSources } from "./sources";

export class ApiError extends Error {
  readonly status: number;
  readonly code?: string;

  constructor(message: string, status = 0, code?: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}

export function isAbortError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "name" in error &&
    (error as { name?: unknown }).name === "AbortError"
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

async function postJson<T>(path: string, body: unknown, signal?: AbortSignal): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(body),
      signal,
    });
  } catch (error) {
    if (isAbortError(error)) throw error;
    throw new ApiError("Couldn't reach the server. Check your connection and try again.", 0, "NETWORK");
  }

  let payload: unknown = null;
  try {
    payload = await response.json();
  } catch {
    // Non-JSON error page (for example a platform error) — handled below.
  }

  if (!response.ok) {
    const code = isRecord(payload) && typeof payload.code === "string" ? payload.code : undefined;
    if (import.meta.env.DEV) {
      console.error(`[DailyMate] ${path} failed: ${response.status}${code ? ` (${code})` : ""}`);
    }
    const message =
      isRecord(payload) && typeof payload.error === "string" && payload.error.trim()
        ? payload.error
        : "Something went wrong. Please try again.";
    throw new ApiError(message, response.status, code);
  }

  if (!isRecord(payload)) {
    throw new ApiError("The server returned an unexpected response. Please try again.", 502, "BAD_RESPONSE");
  }

  return payload as T;
}

async function requestText(path: string, body: unknown, signal?: AbortSignal): Promise<string> {
  const payload = await postJson<{ text?: unknown }>(path, body, signal);
  if (typeof payload.text !== "string" || !payload.text.trim()) {
    throw new ApiError("The AI returned an empty response. Please try again.", 502, "EMPTY_RESPONSE");
  }
  return payload.text;
}

export async function requestChatReply(
  messages: ChatTurn[],
  options: ChatRequestOptions = {},
): Promise<ChatReply> {
  const body: { messages: ChatTurn[]; webSearch?: boolean } = { messages };
  if (options.webSearch) body.webSearch = true;

  const payload = await postJson<{ text?: unknown; sources?: unknown }>(
    "/api/chat",
    body,
    options.signal,
  );

  if (typeof payload.text !== "string" || !payload.text.trim()) {
    throw new ApiError("The AI returned an empty response. Please try again.", 502, "EMPTY_RESPONSE");
  }

  return {
    text: payload.text,
    sources: sanitizeSources(payload.sources),
  };
}

export function requestWriting(body: WritingPayload, signal?: AbortSignal): Promise<string> {
  return requestText("/api/write", body, signal);
}

export function requestStudy(body: StudyPayload, signal?: AbortSignal): Promise<string> {
  return requestText("/api/study", body, signal);
}

export function requestSummary(body: SummaryPayload, signal?: AbortSignal): Promise<string> {
  return requestText("/api/summarize", body, signal);
}
