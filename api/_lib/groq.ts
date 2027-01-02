/**
 * Server-only Groq integration (OpenAI-compatible Chat Completions).
 *
 * The API key is read from the server process environment at request time. It
 * is sent only in the `Authorization` header to the Groq endpoint and is never
 * returned to the browser, logged, or embedded in error messages.
 */

export type ChatRole = "user" | "assistant";

export type ChatMessage = {
  role: ChatRole;
  content: string;
};

export type GenerateOptions = {
  system: string;
  messages: ChatMessage[];
  temperature?: number;
  maxOutputTokens?: number;
};

export type AiErrorCode =
  | "AI_NOT_CONFIGURED"
  | "AI_TIMEOUT"
  | "AI_UNREACHABLE"
  | "AI_AUTH"
  | "AI_BUSY"
  | "AI_BLOCKED"
  | "AI_EMPTY"
  | "AI_UPSTREAM";

export class AiError extends Error {
  readonly code: AiErrorCode;
  /** HTTP status this server should return to the browser. */
  readonly status: number;
  /** Safe, friendly message shown to the user. */
  readonly userMessage: string;
  /** Short internal detail for server logs (never contains secrets or user text). */
  readonly logDetail: string;

  constructor(code: AiErrorCode, status: number, userMessage: string, logDetail: string) {
    super(logDetail);
    this.name = "AiError";
    this.code = code;
    this.status = status;
    this.userMessage = userMessage;
    this.logDetail = logDetail;
  }
}

const DEFAULT_MODEL = "openai/gpt-oss-120b";
const DEFAULT_BASE_URL = "https://api.groq.com/openai/v1";
const REQUEST_TIMEOUT_MS = 30_000;

type GroqConfig = {
  apiKey: string;
  model: string;
  baseUrl: string;
};

export function isAiConfigured(): boolean {
  return Boolean(process.env.GROQ_API_KEY?.trim());
}

function resolveBaseUrl(): string {
  const raw = process.env.GROQ_BASE_URL?.trim();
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
    "[DailyMate] GROQ_BASE_URL must be HTTPS (localhost HTTP is allowed for testing). Using the default Groq endpoint.",
  );
  return DEFAULT_BASE_URL;
}

function getConfig(): GroqConfig | null {
  const apiKey = process.env.GROQ_API_KEY?.trim();
  if (!apiKey) return null;

  const model = process.env.GROQ_MODEL?.trim() || DEFAULT_MODEL;

  return {
    apiKey,
    model,
    baseUrl: resolveBaseUrl(),
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function statusError(status: number): AiError {
  if (status === 401 || status === 403) {
    return new AiError(
      "AI_AUTH",
      502,
      "The AI service rejected the server's credentials. Check GROQ_API_KEY and redeploy.",
      `upstream HTTP ${status}`,
    );
  }
  if (status === 429) {
    return new AiError(
      "AI_BUSY",
      429,
      "The AI service is busy right now. Please wait a moment and try again.",
      `upstream HTTP ${status}`,
    );
  }
  if (status === 404) {
    return new AiError(
      "AI_UPSTREAM",
      502,
      "The configured AI model is not available. Check GROQ_MODEL and redeploy.",
      `upstream HTTP ${status}`,
    );
  }
  if (status === 413) {
    return new AiError(
      "AI_UPSTREAM",
      502,
      "That request is too large for the AI model. Try shortening your input.",
      `upstream HTTP ${status}`,
    );
  }
  if (status === 400 || status === 422) {
    return new AiError(
      "AI_UPSTREAM",
      502,
      "The AI service couldn't process that request. Try rephrasing or shortening it.",
      `upstream HTTP ${status}`,
    );
  }
  return new AiError(
    "AI_UPSTREAM",
    502,
    "The AI service is having trouble right now. Please try again in a moment.",
    `upstream HTTP ${status}`,
  );
}

const BLOCKED_FINISH_REASONS = new Set(["content_filter", "safety", "blocklist"]);

function extractText(payload: unknown): string {
  if (!isRecord(payload)) {
    throw new AiError(
      "AI_UPSTREAM",
      502,
      "The AI service returned an unexpected response. Please try again.",
      "response was not an object",
    );
  }

  if (payload.error !== undefined && payload.error !== null) {
    throw new AiError(
      "AI_UPSTREAM",
      502,
      "The AI service returned an unexpected response. Please try again.",
      "response included an error",
    );
  }

  const choices = payload.choices;
  if (!Array.isArray(choices) || choices.length === 0) {
    throw new AiError(
      "AI_EMPTY",
      502,
      "The AI returned an empty response. Please try again.",
      "no choices",
    );
  }

  const choice: unknown = choices[0];
  if (!isRecord(choice)) {
    throw new AiError(
      "AI_UPSTREAM",
      502,
      "The AI service returned an unexpected response. Please try again.",
      "choice was not an object",
    );
  }

  const message = choice.message;
  let rawText = "";
  if (isRecord(message)) {
    if (typeof message.content === "string") {
      rawText = message.content;
    } else if (Array.isArray(message.content)) {
      rawText = message.content
        .map((part) => (isRecord(part) && typeof part.text === "string" ? part.text : ""))
        .join("");
    }
  }
  const text = rawText.trim();
  const finishReason = typeof choice.finish_reason === "string" ? choice.finish_reason : "";

  if (!text) {
    if (BLOCKED_FINISH_REASONS.has(finishReason)) {
      throw new AiError(
        "AI_BLOCKED",
        422,
        "The AI couldn't respond to that request. Try rephrasing it.",
        `finish reason ${finishReason}`,
      );
    }
    if (finishReason === "length") {
      throw new AiError(
        "AI_UPSTREAM",
        502,
        "The AI response was cut off before it finished. Try a shorter or simpler request.",
        "finish reason length with no text",
      );
    }
    throw new AiError(
      "AI_EMPTY",
      502,
      "The AI returned an empty response. Please try again.",
      `empty text (finish reason ${finishReason || "none"})`,
    );
  }

  return text;
}

/**
 * Ask Groq to generate a response. Throws an AiError on any problem; the HTTP
 * helper converts it into a safe JSON error response.
 */
export async function generateText(options: GenerateOptions): Promise<string> {
  const config = getConfig();
  if (!config) {
    throw new AiError(
      "AI_NOT_CONFIGURED",
      503,
      "AI isn't configured yet. Add GROQ_API_KEY in your Vercel project settings, then redeploy.",
      "missing GROQ_API_KEY",
    );
  }

  const url = `${config.baseUrl}/chat/completions`;
  const messages: Record<string, string>[] = [
    { role: "system", content: options.system },
    ...options.messages.map((message) => ({ role: message.role, content: message.content })),
  ];

  let response: Response;
  try {
    response = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        Authorization: `Bearer ${config.apiKey}`,
      },
      body: JSON.stringify({
        model: config.model,
        messages,
        temperature: options.temperature ?? 0.7,
        max_completion_tokens: options.maxOutputTokens ?? 4096,
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch (error) {
    if (error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError")) {
      throw new AiError(
        "AI_TIMEOUT",
        504,
        "The AI took too long to respond. Please try again.",
        "request timed out",
      );
    }
    throw new AiError(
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
    throw new AiError(
      "AI_UPSTREAM",
      502,
      "The AI service returned an unexpected response. Please try again.",
      "response was not valid JSON",
    );
  }

  return extractText(payload);
}
