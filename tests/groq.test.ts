import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AiError, generateText, isAiConfigured } from "../api/_lib/groq";
import {
  groqTextResponse,
  jsonResponse,
  mockFetch,
  restoreAiEnv,
  snapshotAiEnv,
  useTestAiEnv,
  type AiEnvSnapshot,
} from "./helpers";

let envSnapshot: AiEnvSnapshot;

beforeEach(() => {
  envSnapshot = snapshotAiEnv();
  useTestAiEnv();
});

afterEach(() => {
  restoreAiEnv(envSnapshot);
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

async function expectAiError(promise: Promise<unknown>): Promise<AiError> {
  try {
    await promise;
  } catch (error) {
    expect(error).toBeInstanceOf(AiError);
    return error as AiError;
  }
  throw new Error("Expected generateText to reject with AiError");
}

const SIMPLE_OPTIONS = {
  system: "You are a helpful assistant.",
  messages: [{ role: "user" as const, content: "Hello" }],
};

describe("isAiConfigured", () => {
  it("is true when GROQ_API_KEY is set and false when missing or blank", () => {
    expect(isAiConfigured()).toBe(true);

    process.env.GROQ_API_KEY = "   ";
    expect(isAiConfigured()).toBe(false);

    delete process.env.GROQ_API_KEY;
    expect(isAiConfigured()).toBe(false);
  });
});

describe("generateText request", () => {
  it("calls Groq chat completions with the key only in the Authorization header", async () => {
    const fetchMock = mockFetch(groqTextResponse("Hello from Groq"));
    vi.stubGlobal("fetch", fetchMock);

    const text = await generateText({
      system: "Be concise.",
      messages: [
        { role: "user", content: "Hi" },
        { role: "assistant", content: "Hello!" },
        { role: "user", content: "How are you?" },
      ],
      temperature: 0.4,
      maxOutputTokens: 321,
    });

    expect(text).toBe("Hello from Groq");
    expect(fetchMock).toHaveBeenCalledTimes(1);

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://api.groq.com/openai/v1/chat/completions");
    expect(url).not.toContain("test-key-do-not-leak");
    expect(init.method).toBe("POST");
    expect(init.cache).toBe("no-store");
    expect(init.signal).toBeInstanceOf(AbortSignal);

    const headers = new Headers(init.headers);
    expect(headers.get("Authorization")).toBe("Bearer test-key-do-not-leak");
    expect(headers.get("Content-Type")).toBe("application/json");
    expect(headers.get("Accept")).toBe("application/json");

    const bodyText = String(init.body);
    expect(bodyText).not.toContain("test-key-do-not-leak");
    expect(JSON.parse(bodyText)).toEqual({
      model: "openai/gpt-oss-120b",
      messages: [
        { role: "system", content: "Be concise." },
        { role: "user", content: "Hi" },
        { role: "assistant", content: "Hello!" },
        { role: "user", content: "How are you?" },
      ],
      temperature: 0.4,
      max_completion_tokens: 321,
    });
  });

  it("uses sensible defaults and respects GROQ_MODEL and GROQ_BASE_URL", async () => {
    useTestAiEnv({
      GROQ_MODEL: "llama-3.3-70b-versatile",
      GROQ_BASE_URL: "https://mock.example/v1/",
    });
    const fetchMock = mockFetch(groqTextResponse("ok"));
    vi.stubGlobal("fetch", fetchMock);

    await generateText(SIMPLE_OPTIONS);

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://mock.example/v1/chat/completions");
    const body = JSON.parse(String(init.body)) as Record<string, unknown>;
    expect(body.model).toBe("llama-3.3-70b-versatile");
    expect(body.temperature).toBe(0.7);
    expect(body.max_completion_tokens).toBe(4096);
  });

  it("falls back to the default model when GROQ_MODEL is blank", async () => {
    useTestAiEnv({ GROQ_MODEL: "   " });
    const fetchMock = mockFetch(groqTextResponse("ok"));
    vi.stubGlobal("fetch", fetchMock);

    await generateText(SIMPLE_OPTIONS);

    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect((JSON.parse(String(init.body)) as { model: string }).model).toBe("openai/gpt-oss-120b");
  });

  it("allows HTTP for localhost mock endpoints", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    useTestAiEnv({ GROQ_API_KEY: "local-key", GROQ_BASE_URL: "http://127.0.0.1:8787/v1" });
    const fetchMock = mockFetch(groqTextResponse("ok"));
    vi.stubGlobal("fetch", fetchMock);

    await generateText(SIMPLE_OPTIONS);

    const [url] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("http://127.0.0.1:8787/v1/chat/completions");
    expect(warn).not.toHaveBeenCalled();
  });

  it.each(["http://api.groq.com/openai/v1", "ftp://example.com/v1", "not a url"])(
    "ignores an insecure or invalid GROQ_BASE_URL (%s) and warns",
    async (baseUrl) => {
      const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
      useTestAiEnv({ GROQ_BASE_URL: baseUrl });
      const fetchMock = mockFetch(groqTextResponse("ok"));
      vi.stubGlobal("fetch", fetchMock);

      await generateText(SIMPLE_OPTIONS);

      const [url] = fetchMock.mock.calls[0] as [string, RequestInit];
      expect(url).toBe("https://api.groq.com/openai/v1/chat/completions");
      expect(warn).toHaveBeenCalledOnce();
    },
  );
});

describe("generateText response handling", () => {
  it("trims the reply and ignores extra reasoning fields", async () => {
    vi.stubGlobal(
      "fetch",
      mockFetch(
        jsonResponse({
          choices: [
            {
              message: { role: "assistant", content: "  Answer  ", reasoning: "private chain" },
              finish_reason: "stop",
            },
          ],
        }),
      ),
    );

    await expect(generateText(SIMPLE_OPTIONS)).resolves.toBe("Answer");
  });

  it("joins array-style content parts", async () => {
    vi.stubGlobal(
      "fetch",
      mockFetch(
        jsonResponse({
          choices: [
            {
              message: {
                role: "assistant",
                content: [{ type: "text", text: "Part one. " }, { type: "text", text: "Part two." }],
              },
              finish_reason: "stop",
            },
          ],
        }),
      ),
    );

    await expect(generateText(SIMPLE_OPTIONS)).resolves.toBe("Part one. Part two.");
  });

  it("maps a content-filtered empty reply to AI_BLOCKED", async () => {
    vi.stubGlobal("fetch", mockFetch(groqTextResponse("   ", { finish_reason: "content_filter" })));

    const error = await expectAiError(generateText(SIMPLE_OPTIONS));
    expect(error.code).toBe("AI_BLOCKED");
    expect(error.status).toBe(422);
    expect(error.userMessage).toMatch(/rephrasing/i);
  });

  it("explains a truncated empty reply as AI_UPSTREAM", async () => {
    vi.stubGlobal("fetch", mockFetch(groqTextResponse("", { finish_reason: "length" })));

    const error = await expectAiError(generateText(SIMPLE_OPTIONS));
    expect(error.code).toBe("AI_UPSTREAM");
    expect(error.status).toBe(502);
    expect(error.userMessage).toMatch(/cut off/i);
    expect(error.logDetail).toBe("finish reason length with no text");
  });

  it("maps a missing or blank reply to AI_EMPTY", async () => {
    vi.stubGlobal("fetch", mockFetch(jsonResponse({ choices: [] })));
    let error = await expectAiError(generateText(SIMPLE_OPTIONS));
    expect(error.code).toBe("AI_EMPTY");
    expect(error.status).toBe(502);
    expect(error.logDetail).toBe("no choices");

    vi.stubGlobal("fetch", mockFetch(groqTextResponse("   ")));
    error = await expectAiError(generateText(SIMPLE_OPTIONS));
    expect(error.code).toBe("AI_EMPTY");
    expect(error.status).toBe(502);
  });

  it("maps error payloads, invalid JSON and non-object payloads to AI_UPSTREAM", async () => {
    vi.stubGlobal("fetch", mockFetch(jsonResponse({ error: { message: "bad" } })));
    let error = await expectAiError(generateText(SIMPLE_OPTIONS));
    expect(error.code).toBe("AI_UPSTREAM");
    expect(error.logDetail).toBe("response included an error");

    vi.stubGlobal(
      "fetch",
      mockFetch(new Response("not-json", { status: 200, headers: { "Content-Type": "text/plain" } })),
    );
    error = await expectAiError(generateText(SIMPLE_OPTIONS));
    expect(error.code).toBe("AI_UPSTREAM");
    expect(error.logDetail).toBe("response was not valid JSON");

    vi.stubGlobal("fetch", mockFetch(jsonResponse(["unexpected"])));
    error = await expectAiError(generateText(SIMPLE_OPTIONS));
    expect(error.code).toBe("AI_UPSTREAM");
    expect(error.logDetail).toBe("response was not an object");
  });
});

describe("generateText errors", () => {
  it("reports AI_NOT_CONFIGURED without calling fetch when the key is missing", async () => {
    delete process.env.GROQ_API_KEY;
    const fetchMock = mockFetch(groqTextResponse("never"));
    vi.stubGlobal("fetch", fetchMock);

    const error = await expectAiError(generateText(SIMPLE_OPTIONS));
    expect(error.code).toBe("AI_NOT_CONFIGURED");
    expect(error.status).toBe(503);
    expect(error.userMessage).toContain("GROQ_API_KEY");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each([
    [400, "AI_UPSTREAM", 502, /couldn't process/i],
    [401, "AI_AUTH", 502, /GROQ_API_KEY/],
    [403, "AI_AUTH", 502, /GROQ_API_KEY/],
    [404, "AI_UPSTREAM", 502, /GROQ_MODEL/],
    [413, "AI_UPSTREAM", 502, /too large/i],
    [422, "AI_UPSTREAM", 502, /couldn't process/i],
    [429, "AI_BUSY", 429, /busy/i],
    [500, "AI_UPSTREAM", 502, /trouble/i],
    [503, "AI_UPSTREAM", 502, /trouble/i],
  ])("maps HTTP %i to %s (%i)", async (status, code, expectedStatus, messagePattern) => {
    vi.stubGlobal(
      "fetch",
      mockFetch(
        jsonResponse(
          { error: { message: "upstream details test-key-do-not-leak" } },
          status,
        ),
      ),
    );

    const error = await expectAiError(generateText(SIMPLE_OPTIONS));
    expect(error.code).toBe(code);
    expect(error.status).toBe(expectedStatus);
    expect(error.userMessage).toMatch(messagePattern);
    expect(error.userMessage).not.toContain("test-key-do-not-leak");
    expect(error.userMessage).not.toContain("upstream details");
    expect(error.logDetail).toBe(`upstream HTTP ${status}`);
  });

  it("maps network failures to AI_UNREACHABLE", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new Error("connect ECONNREFUSED 127.0.0.1");
      }),
    );

    const error = await expectAiError(generateText(SIMPLE_OPTIONS));
    expect(error.code).toBe("AI_UNREACHABLE");
    expect(error.status).toBe(502);
    expect(error.userMessage).toMatch(/couldn't reach/i);
    expect(error.logDetail).toBe("network error");
  });

  it("maps timeouts to AI_TIMEOUT", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        const timeout = new Error("The operation timed out");
        timeout.name = "TimeoutError";
        throw timeout;
      }),
    );

    const error = await expectAiError(generateText(SIMPLE_OPTIONS));
    expect(error.code).toBe("AI_TIMEOUT");
    expect(error.status).toBe(504);
    expect(error.userMessage).toMatch(/too long/i);
    expect(error.logDetail).toBe("request timed out");
  });
});
