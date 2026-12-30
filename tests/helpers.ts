import { vi } from "vitest";

export const AI_ENV_KEYS = ["GEMINI_API_KEY", "GEMINI_MODEL", "GEMINI_BASE_URL"] as const;

export type AiEnvSnapshot = Record<string, string | undefined>;

export function snapshotAiEnv(): AiEnvSnapshot {
  const snapshot: AiEnvSnapshot = {};
  for (const key of AI_ENV_KEYS) snapshot[key] = process.env[key];
  return snapshot;
}

export function restoreAiEnv(snapshot: AiEnvSnapshot): void {
  for (const key of AI_ENV_KEYS) {
    const value = snapshot[key];
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
}

export function useTestAiEnv(overrides: Partial<Record<(typeof AI_ENV_KEYS)[number], string>> = {}): void {
  delete process.env.GEMINI_MODEL;
  delete process.env.GEMINI_BASE_URL;
  process.env.GEMINI_API_KEY = overrides.GEMINI_API_KEY ?? "test-key-do-not-leak";
  if (overrides.GEMINI_MODEL !== undefined) process.env.GEMINI_MODEL = overrides.GEMINI_MODEL;
  if (overrides.GEMINI_BASE_URL !== undefined) process.env.GEMINI_BASE_URL = overrides.GEMINI_BASE_URL;
}

type RequestOptions = {
  ip?: string;
  rawBody?: string;
  headers?: Record<string, string>;
};

export function makePostRequest(
  path: string,
  body: unknown,
  options: RequestOptions = {},
): Request {
  return new Request(`http://localhost${path}`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-forwarded-for": options.ip ?? "203.0.113.10",
      ...options.headers,
    },
    body: options.rawBody ?? JSON.stringify(body),
  });
}

export function geminiTextResponse(
  text: string,
  extraCandidate: Record<string, unknown> = {},
): Response {
  return new Response(
    JSON.stringify({
      candidates: [
        {
          content: { role: "model", parts: [{ text }] },
          finishReason: "STOP",
          ...extraCandidate,
        },
      ],
    }),
    { status: 200, headers: { "Content-Type": "application/json" } },
  );
}

type FetchArgs = [input: RequestInfo | URL, init?: RequestInit];

/** A typed `fetch` mock returning the provided response(s). */
export function mockFetch(response: Response | (() => Response | Promise<Response>)) {
  return vi.fn(async (..._args: FetchArgs): Promise<Response> => {
    return typeof response === "function" ? response() : response.clone();
  });
}

export async function readJson(response: Response): Promise<Record<string, unknown>> {
  return (await response.json()) as Record<string, unknown>;
}
