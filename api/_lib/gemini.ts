/**
 * Server-only Gemini integration.
 *
 * The API key is read from the server process environment at request time. It
 * is sent only in the `x-goog-api-key` header to the Gemini endpoint and is
 * never returned to the browser, logged, or embedded in error messages.
 */

export type GeminiRole = "user" | "assistant";

export type GeminiMessage = {
  role: GeminiRole;
  content: string;
};

export type GenerateOptions = {
  system: string;
  messages: GeminiMessage[];
  temperature?: number;
  maxOutputTokens?: number;
};

export type GeminiErrorCode =
  | "AI_NOT_CONFIGURED"
  | "AI_TIMEOUT"
  | "AI_UNREACHABLE"
  | "AI_AUTH"
  | "AI_BUSY"
  | "AI_BLOCKED"
  | "AI_EMPTY"
  | "AI_UPSTREAM";

export class GeminiError extends Error {
  readonly code: GeminiErrorCode;
  /** HTTP status this server should return to the browser. */
  readonly status: number;
  /** Safe, friendly message shown to the user. */
  readonly userMessage: string;
  /** Short internal detail for server logs (never contains secrets or user text). */
  readonly logDetail: string;

  constructor(code: GeminiErrorCode, status: number, userMessage: string, logDetail: string) {
    super(logDetail);
    this.name = "GeminiError";
    this.code = code;
    this.status = status;
    this.userMessage = userMessage;
    this.logDetail = logDetail;
  }
}

const DEFAULT_MODEL = "gemini-2.5-flash";
const DEFAULT_BASE_URL = "https://generativelanguage.googleapis.com/v1beta";
const REQUEST_TIMEOUT_MS = 30_000;

type GeminiConfig = {
  apiKey: string;
  model: string;
  baseUrl: string;
};

export function isGeminiConfigured(): boolean {
  return Boolean(process.env.GEMINI_API_KEY?.trim());
}

function resolveBaseUrl(): string {
  const raw = process.env.GEMINI_BASE_URL?.trim();
  if (!raw) return DEFAULT_BASE_URL;

  try {
    const url = new URL(raw);
    const isSecure = url.protocol === "https:";
    const isLocalHttp =
      url.protocol === "http:" && (url.hostname === "localhost" || url.hostname === "127.0.0.1");
    if (isSecure || isLocalHttp) {
      return raw.replace(/\/+$/, "");
    }
  } catch {
    // Fall through to the warning and default below.
  }

  console.warn(
    "[DailyMate] GEMINI_BASE_URL must be HTTPS (localhost HTTP is allowed for testing). Using the default Gemini endpoint.",
  );
  return DEFAULT_BASE_URL;
}

function getConfig(): GeminiConfig | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;

  const model = process.env.GEMINI_MODEL?.trim() || DEFAULT_MODEL;

  return {
    apiKey,
    model,
    baseUrl: resolveBaseUrl(),
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function statusError(status: number): GeminiError {
  if (status === 401 || status === 403) {
    return new GeminiError(
      "AI_AUTH",
      502,
      "The AI service rejected the server's credentials. Check GEMINI_API_KEY and redeploy.",
      `upstream HTTP ${status}`,
    );
  }
  if (status === 429) {
    return new GeminiError(
      "AI_BUSY",
      429,
      "The AI service is busy right now. Please wait a moment and try again.",
      `upstream HTTP ${status}`,
    );
  }
  if (status === 404) {
    return new GeminiError(
      "AI_UPSTREAM",
      502,
      "The configured AI model is not available. Check GEMINI_MODEL and redeploy.",
      `upstream HTTP ${status}`,
    );
  }
  if (status === 400 || status === 422) {
    return new GeminiError(
      "AI_UPSTREAM",
      502,
      "The AI service couldn't process that request. Try rephrasing or shortening it.",
      `upstream HTTP ${status}`,
    );
  }
  return new GeminiError(
    "AI_UPSTREAM",
    502,
    "The AI service is having trouble right now. Please try again in a moment.",
    `upstream HTTP ${status}`,
  );
}

const BLOCKED_FINISH_REASONS = new Set([
  "SAFETY",
  "RECITATION",
  "PROHIBITED_CONTENT",
  "BLOCKLIST",
  "SPII",
  "IMAGE_SAFETY",
]);

function extractText(payload: unknown): string {
  if (!isRecord(payload)) {
    throw new GeminiError(
      "AI_UPSTREAM",
      502,
      "The AI service returned an unexpected response. Please try again.",
      "response was not an object",
    );
  }

  const feedback = payload.promptFeedback;
  if (
    isRecord(feedback) &&
    typeof feedback.blockReason === "string" &&
    feedback.blockReason &&
    feedback.blockReason !== "BLOCK_REASON_UNSPECIFIED"
  ) {
    throw new GeminiError(
      "AI_BLOCKED",
      422,
      "The AI couldn't respond to that request. Try rephrasing it.",
      `prompt blocked (${feedback.blockReason})`,
    );
  }

  const candidates = payload.candidates;
  if (!Array.isArray(candidates) || candidates.length === 0) {
    throw new GeminiError(
      "AI_EMPTY",
      502,
      "The AI returned an empty response. Please try again.",
      "no candidates",
    );
  }

  const candidate: unknown = candidates[0];
  if (!isRecord(candidate)) {
    throw new GeminiError(
      "AI_UPSTREAM",
      502,
      "The AI service returned an unexpected response. Please try again.",
      "candidate was not an object",
    );
  }

  const content = candidate.content;
  const parts = isRecord(content) && Array.isArray(content.parts) ? content.parts : [];
  const text = parts
    .map((part) => (isRecord(part) && part.thought !== true && typeof part.text === "string" ? part.text : ""))
    .join("")
    .trim();

  const finishReason = typeof candidate.finishReason === "string" ? candidate.finishReason : "";

  if (!text) {
    if (BLOCKED_FINISH_REASONS.has(finishReason)) {
      throw new GeminiError(
        "AI_BLOCKED",
        422,
        "The AI couldn't respond to that request. Try rephrasing it.",
        `finish reason ${finishReason}`,
      );
    }
    if (finishReason === "MAX_TOKENS") {
      throw new GeminiError(
        "AI_UPSTREAM",
        502,
        "The AI response was cut off before it finished. Try a shorter or simpler request.",
        "finish reason MAX_TOKENS with no text",
      );
    }
    throw new GeminiError(
      "AI_EMPTY",
      502,
      "The AI returned an empty response. Please try again.",
      `empty text (finish reason ${finishReason || "none"})`,
    );
  }

  return text;
}

/**
 * Ask Gemini to generate a response. Throws a GeminiError on any problem; the
 * HTTP helper converts it into a safe JSON error response.
 */
export async function generateText(options: GenerateOptions): Promise<string> {
  const config = getConfig();
  if (!config) {
    throw new GeminiError(
      "AI_NOT_CONFIGURED",
      503,
      "AI isn't configured yet. Add GEMINI_API_KEY in your Vercel project settings, then redeploy.",
      "missing GEMINI_API_KEY",
    );
  }

  const url = `${config.baseUrl}/models/${encodeURIComponent(config.model)}:generateContent`;

  let response: Response;
  try {
    response = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        "x-goog-api-key": config.apiKey,
      },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: options.system }] },
        contents: options.messages.map((message) => ({
          role: message.role === "assistant" ? "model" : "user",
          parts: [{ text: message.content }],
        })),
        generationConfig: {
          temperature: options.temperature ?? 0.7,
          maxOutputTokens: options.maxOutputTokens ?? 4096,
        },
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch (error) {
    if (error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError")) {
      throw new GeminiError(
        "AI_TIMEOUT",
        504,
        "The AI took too long to respond. Please try again.",
        "request timed out",
      );
    }
    throw new GeminiError(
      "AI_UNREACHABLE",
      502,
      "Couldn't reach the AI service. Please check your connection and try again.",
      "network error",
    );
  }

  if (!response.ok) {
    throw statusError(response.status);
  }

  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    throw new GeminiError(
      "AI_UPSTREAM",
      502,
      "The AI service returned an unexpected response. Please try again.",
      "response was not valid JSON",
    );
  }

  return extractText(payload);
}
