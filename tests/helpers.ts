import { vi } from "vitest";

export const AI_ENV_KEYS = [
  "GROQ_API_KEY",
  "GROQ_MODEL",
  "GROQ_BASE_URL",
  "SERPAPI_KEY",
  "SERPAPI_BASE_URL",
] as const;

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

export function useTestAiEnv(
  overrides: Partial<Record<(typeof AI_ENV_KEYS)[number], string>> = {},
): void {
  delete process.env.GROQ_MODEL;
  delete process.env.GROQ_BASE_URL;
  delete process.env.SERPAPI_KEY;
  delete process.env.SERPAPI_BASE_URL;
  process.env.GROQ_API_KEY = overrides.GROQ_API_KEY ?? "test-key-do-not-leak";
  if (overrides.GROQ_MODEL !== undefined) process.env.GROQ_MODEL = overrides.GROQ_MODEL;
  if (overrides.GROQ_BASE_URL !== undefined) process.env.GROQ_BASE_URL = overrides.GROQ_BASE_URL;
  if (overrides.SERPAPI_KEY !== undefined) process.env.SERPAPI_KEY = overrides.SERPAPI_KEY;
  if (overrides.SERPAPI_BASE_URL !== undefined) {
    process.env.SERPAPI_BASE_URL = overrides.SERPAPI_BASE_URL;
  }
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

export function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

export function groqTextResponse(
  text: string,
  extraChoice: Record<string, unknown> = {},
): Response {
  return jsonResponse({
    id: "chatcmpl-test",
    object: "chat.completion",
    choices: [
      {
        index: 0,
        message: { role: "assistant", content: text },
        finish_reason: "stop",
        ...extraChoice,
      },
    ],
  });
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
