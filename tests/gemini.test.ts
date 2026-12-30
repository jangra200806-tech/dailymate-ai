import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GeminiError, generateText, isGeminiConfigured } from "../api/_lib/gemini";
import {
  geminiTextResponse,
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
});

async function expectGeminiError(promise: Promise<unknown>): Promise<GeminiError> {
  try {
    await promise;
  } catch (error) {
    expect(error).toBeInstanceOf(GeminiError);
    return error as GeminiError;
  }
  throw new Error("Expected generateText to reject with GeminiError");
}

describe("isGeminiConfigured", () => {
  it("is true when the key is set and false when missing or blank", () => {
    expect(isGeminiConfigured()).toBe(true);

    process.env.GEMINI_API_KEY = "   ";
    expect(isGeminiConfigured()).toBe(false);

    delete process.env.GEMINI_API_KEY;
    expect(isGeminiConfigured()).toBe(false);
  });
});

describe("generateText request building", () => {
  it("calls the Gemini generateContent endpoint with server-side auth header", async () => {
    const fetchMock = mockFetch(geminiTextResponse("  Hello there  "));
    vi.stubGlobal("fetch", fetchMock);

    const text = await generateText({
      system: "Be a helpful assistant.",
      messages: [
        { role: "user", content: "Hi" },
        { role: "assistant", content: "Hello!" },
        { role: "user", content: "How are you?" },
      ],
      temperature: 0.4,
      maxOutputTokens: 321,
    });

    expect(text).toBe("Hello there");
    expect(fetchMock).toHaveBeenCalledTimes(1);

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent",
    );
    expect(url).not.toContain("test-key-do-not-leak");
    expect(init.method).toBe("POST");
    expect(init.cache).toBe("no-store");

    const headers = init.headers as Record<string, string>;
    expect(headers["x-goog-api-key"]).toBe("test-key-do-not-leak");
    expect(headers["Content-Type"]).toBe("application/json");

    const body = JSON.parse(String(init.body)) as {
      systemInstruction: { parts: { text: string }[] };
      contents: { role: string; parts: { text: string }[] }[];
      generationConfig: { temperature: number; maxOutputTokens: number };
    };
    expect(body.systemInstruction.parts[0]?.text).toBe("Be a helpful assistant.");
    expect(body.contents).toEqual([
      { role: "user", parts: [{ text: "Hi" }] },
      { role: "model", parts: [{ text: "Hello!" }] },
      { role: "user", parts: [{ text: "How are you?" }] },
    ]);
    expect(body.generationConfig).toEqual({ temperature: 0.4, maxOutputTokens: 321 });
  });

  it("uses sensible defaults for model, temperature and token limit", async () => {
    const fetchMock = mockFetch(geminiTextResponse("ok"));
    vi.stubGlobal("fetch", fetchMock);

    await generateText({
      system: "System",
      messages: [{ role: "user", content: "Hi" }],
    });

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toContain("/models/gemini-2.5-flash:generateContent");
    const body = JSON.parse(String(init.body)) as {
      generationConfig: { temperature: number; maxOutputTokens: number };
    };
    expect(body.generationConfig).toEqual({ temperature: 0.7, maxOutputTokens: 4096 });
  });

  it("respects GEMINI_MODEL and an HTTPS GEMINI_BASE_URL", async () => {
    process.env.GEMINI_MODEL = "gemini-custom-test";
    process.env.GEMINI_BASE_URL = "https://gemini.example.test/v1beta/";
    const fetchMock = mockFetch(geminiTextResponse("ok"));
    vi.stubGlobal("fetch", fetchMock);

    await generateText({ system: "S", messages: [{ role: "user", content: "Hi" }] });

    const [url] = fetchMock.mock.calls[0] as [string];
    expect(url).toBe("https://gemini.example.test/v1beta/models/gemini-custom-test:generateContent");
  });

  it("allows plain HTTP only for localhost mock endpoints", async () => {
    process.env.GEMINI_BASE_URL = "http://127.0.0.1:8787/v1beta";
    const fetchMock = mockFetch(geminiTextResponse("ok"));
    vi.stubGlobal("fetch", fetchMock);

    await generateText({ system: "S", messages: [{ role: "user", content: "Hi" }] });
    const [url] = fetchMock.mock.calls[0] as [string];
    expect(url).toBe("http://127.0.0.1:8787/v1beta/models/gemini-2.5-flash:generateContent");
  });

  it("ignores insecure or malformed GEMINI_BASE_URL values and falls back to Google", async () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    process.env.GEMINI_BASE_URL = "http://evil.example.test/v1beta";
    const fetchMock = mockFetch(geminiTextResponse("ok"));
    vi.stubGlobal("fetch", fetchMock);

    await generateText({ system: "S", messages: [{ role: "user", content: "Hi" }] });
    const [url] = fetchMock.mock.calls[0] as [string];
    expect(url.startsWith("https://generativelanguage.googleapis.com/v1beta/models/")).toBe(true);
    expect(warnSpy).toHaveBeenCalled();

    process.env.GEMINI_BASE_URL = "not a url";
    await generateText({ system: "S", messages: [{ role: "user", content: "Hi" }] });
    const [secondUrl] = fetchMock.mock.calls[1] as [string];
    expect(secondUrl.startsWith("https://generativelanguage.googleapis.com/v1beta/models/")).toBe(true);
  });
});

describe("generateText response parsing", () => {
  it("joins multiple text parts and skips internal thought parts", async () => {
    vi.stubGlobal(
      "fetch",
      mockFetch(
        new Response(
          JSON.stringify({
            candidates: [
              {
                content: {
                  role: "model",
                  parts: [
                    { text: "internal reasoning", thought: true },
                    { text: "Hello " },
                    { text: "world" },
                  ],
                },
                finishReason: "STOP",
              },
            ],
          }),
          { status: 200 },
        ),
      ),
    );

    const text = await generateText({ system: "S", messages: [{ role: "user", content: "Hi" }] });
    expect(text).toBe("Hello world");
  });

  it("throws AI_NOT_CONFIGURED without calling the network when the key is missing", async () => {
    delete process.env.GEMINI_API_KEY;
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const error = await expectGeminiError(
      generateText({ system: "S", messages: [{ role: "user", content: "Hi" }] }),
    );

    expect(error.code).toBe("AI_NOT_CONFIGURED");
    expect(error.status).toBe(503);
    expect(error.userMessage).toContain("GEMINI_API_KEY");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("reports blocked prompts from promptFeedback", async () => {
    vi.stubGlobal(
      "fetch",
      mockFetch(
        new Response(
          JSON.stringify({ promptFeedback: { blockReason: "SAFETY" }, candidates: [] }),
          { status: 200 },
        ),
      ),
    );

    const error = await expectGeminiError(
      generateText({ system: "S", messages: [{ role: "user", content: "Hi" }] }),
    );
    expect(error.code).toBe("AI_BLOCKED");
    expect(error.status).toBe(422);
    expect(error.logDetail).toContain("SAFETY");
  });

  it.each(["SAFETY", "PROHIBITED_CONTENT", "RECITATION", "BLOCKLIST"])(
    "maps blocked finish reason %s with no text to AI_BLOCKED",
    async (finishReason) => {
      vi.stubGlobal(
        "fetch",
        mockFetch(
          new Response(JSON.stringify({ candidates: [{ finishReason, content: { parts: [] } }] }), {
            status: 200,
          }),
        ),
      );

      const error = await expectGeminiError(
        generateText({ system: "S", messages: [{ role: "user", content: "Hi" }] }),
      );
      expect(error.code).toBe("AI_BLOCKED");
      expect(error.status).toBe(422);
    },
  );

  it("maps MAX_TOKENS with no text to AI_UPSTREAM with a helpful message", async () => {
    vi.stubGlobal(
      "fetch",
      mockFetch(
        new Response(
          JSON.stringify({ candidates: [{ finishReason: "MAX_TOKENS", content: { parts: [] } }] }),
          { status: 200 },
        ),
      ),
    );

    const error = await expectGeminiError(
      generateText({ system: "S", messages: [{ role: "user", content: "Hi" }] }),
    );
    expect(error.code).toBe("AI_UPSTREAM");
    expect(error.status).toBe(502);
    expect(error.userMessage).toMatch(/cut off|shorter/i);
  });

  it.each([
    ["empty candidates", { candidates: [] }],
    ["no text in parts", { candidates: [{ content: { parts: [] }, finishReason: "STOP" }] }],
    ["whitespace only", { candidates: [{ content: { parts: [{ text: "   " }] } }] }],
  ])("throws AI_EMPTY for %s", async (_label, payload) => {
    vi.stubGlobal("fetch", mockFetch(new Response(JSON.stringify(payload), { status: 200 })));

    const error = await expectGeminiError(
      generateText({ system: "S", messages: [{ role: "user", content: "Hi" }] }),
    );
    expect(error.code).toBe("AI_EMPTY");
    expect(error.status).toBe(502);
  });

  it("handles malformed JSON and non-object payloads", async () => {
    vi.stubGlobal("fetch", mockFetch(new Response("<html>bad gateway</html>", { status: 200 })));
    const first = await expectGeminiError(
      generateText({ system: "S", messages: [{ role: "user", content: "Hi" }] }),
    );
    expect(first.code).toBe("AI_UPSTREAM");

    vi.stubGlobal("fetch", mockFetch(new Response(JSON.stringify(["nope"]), { status: 200 })));
    const second = await expectGeminiError(
      generateText({ system: "S", messages: [{ role: "user", content: "Hi" }] }),
    );
    expect(second.code).toBe("AI_UPSTREAM");
  });
});

describe("generateText upstream error mapping", () => {
  it.each([
    [400, "AI_UPSTREAM", 502],
    [401, "AI_AUTH", 502],
    [403, "AI_AUTH", 502],
    [404, "AI_UPSTREAM", 502],
    [429, "AI_BUSY", 429],
    [500, "AI_UPSTREAM", 502],
    [503, "AI_UPSTREAM", 502],
  ])("maps upstream HTTP %i to %s (%i)", async (upstreamStatus, code, status) => {
    vi.stubGlobal(
      "fetch",
      mockFetch(
        new Response(JSON.stringify({ error: { message: "upstream details", status: "ERR" } }), {
          status: upstreamStatus,
        }),
      ),
    );

    const error = await expectGeminiError(
      generateText({ system: "S", messages: [{ role: "user", content: "Hi" }] }),
    );
    expect(error.code).toBe(code);
    expect(error.status).toBe(status);
    expect(error.logDetail).toBe(`upstream HTTP ${upstreamStatus}`);
    expect(error.userMessage).not.toContain("test-key-do-not-leak");
    expect(error.userMessage).not.toContain("upstream details");
  });

  it("maps network failures to AI_UNREACHABLE", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new TypeError("fetch failed");
      }),
    );

    const error = await expectGeminiError(
      generateText({ system: "S", messages: [{ role: "user", content: "Hi" }] }),
    );
    expect(error.code).toBe("AI_UNREACHABLE");
    expect(error.status).toBe(502);
  });

  it("maps timeouts to AI_TIMEOUT", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new DOMException("The operation timed out.", "TimeoutError");
      }),
    );

    const error = await expectGeminiError(
      generateText({ system: "S", messages: [{ role: "user", content: "Hi" }] }),
    );
    expect(error.code).toBe("AI_TIMEOUT");
    expect(error.status).toBe(504);
  });
});
