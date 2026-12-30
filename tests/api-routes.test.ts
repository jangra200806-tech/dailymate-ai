import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as chatPOST } from "../api/chat";
import { POST as studyPOST } from "../api/study";
import { POST as summarizePOST } from "../api/summarize";
import { POST as writePOST } from "../api/write";
import { resetRateLimitStore } from "../api/_lib/rate-limit";
import {
  geminiTextResponse,
  makePostRequest,
  mockFetch,
  readJson,
  restoreAiEnv,
  snapshotAiEnv,
  useTestAiEnv,
  type AiEnvSnapshot,
} from "./helpers";

let envSnapshot: AiEnvSnapshot;

beforeEach(() => {
  envSnapshot = snapshotAiEnv();
  useTestAiEnv();
  resetRateLimitStore();
});

afterEach(() => {
  restoreAiEnv(envSnapshot);
  vi.unstubAllGlobals();
});

function lastGeminiBody(fetchMock: ReturnType<typeof mockFetch>): string {
  const call = fetchMock.mock.calls.at(-1) as [string, RequestInit] | undefined;
  if (!call) throw new Error("fetch was not called");
  return String(call[1].body);
}

describe("POST /api/chat", () => {
  it("returns the model reply as JSON with no-store headers", async () => {
    const fetchMock = mockFetch(geminiTextResponse("Hello! How can I help today?"));
    vi.stubGlobal("fetch", fetchMock);

    const response = await chatPOST(
      makePostRequest("/api/chat", {
        messages: [
          { role: "user", content: "Hi there" },
          { role: "assistant", content: "Hello!" },
          { role: "user", content: "What can you do?" },
        ],
      }),
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(response.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(await readJson(response)).toEqual({ text: "Hello! How can I help today?" });

    const sent = JSON.parse(lastGeminiBody(fetchMock)) as {
      systemInstruction: { parts: { text: string }[] };
      contents: { role: string; parts: { text: string }[] }[];
    };
    expect(sent.systemInstruction.parts[0]?.text).toContain("DailyMate AI");
    expect(sent.contents).toEqual([
      { role: "user", parts: [{ text: "Hi there" }] },
      { role: "model", parts: [{ text: "Hello!" }] },
      { role: "user", parts: [{ text: "What can you do?" }] },
    ]);
  });

  it("trims message content before sending it to Gemini", async () => {
    const fetchMock = mockFetch(geminiTextResponse("ok"));
    vi.stubGlobal("fetch", fetchMock);

    const response = await chatPOST(
      makePostRequest("/api/chat", { messages: [{ role: "user", content: "  padded  " }] }),
    );
    expect(response.status).toBe(200);
    const sent = JSON.parse(lastGeminiBody(fetchMock)) as {
      contents: { parts: { text: string }[] }[];
    };
    expect(sent.contents[0]?.parts[0]?.text).toBe("padded");
  });

  it.each([
    ["missing messages", {}],
    ["non-array messages", { messages: "hi" }],
    ["empty messages", { messages: [] }],
    ["invalid role", { messages: [{ role: "system", content: "hi" }] }],
    ["assistant last", { messages: [{ role: "assistant", content: "hi" }] }],
    ["missing content", { messages: [{ role: "user" }] }],
    ["blank content", { messages: [{ role: "user", content: "   " }] }],
    ["body is an array", []],
  ])("rejects invalid input: %s", async (_label, body) => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const response = await chatPOST(makePostRequest("/api/chat", body));
    expect(response.status).toBe(400);
    const payload = await readJson(response);
    expect(typeof payload.error).toBe("string");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("rejects too many messages and over-long user messages", async () => {
    const many = Array.from({ length: 25 }, () => ({ role: "user", content: "hello" }));
    const tooMany = await chatPOST(makePostRequest("/api/chat", { messages: many }));
    expect(tooMany.status).toBe(400);
    expect((await readJson(tooMany)).error).toMatch(/at most 24/i);

    const tooLong = await chatPOST(
      makePostRequest("/api/chat", { messages: [{ role: "user", content: "a".repeat(4001) }] }),
    );
    expect(tooLong.status).toBe(400);
    expect((await readJson(tooLong)).error).toMatch(/too long/i);
  });

  it("rejects malformed JSON, empty bodies and oversized payloads", async () => {
    const malformed = await chatPOST(
      makePostRequest("/api/chat", null, { rawBody: "{not valid json" }),
    );
    expect(malformed.status).toBe(400);
    expect((await readJson(malformed)).error).toMatch(/valid JSON/i);

    const empty = await chatPOST(makePostRequest("/api/chat", null, { rawBody: "   " }));
    expect(empty.status).toBe(400);

    const oversized = await chatPOST(
      makePostRequest("/api/chat", null, {
        rawBody: JSON.stringify({ messages: [{ role: "user", content: "a".repeat(140_000) }] }),
      }),
    );
    expect(oversized.status).toBe(413);
    expect((await readJson(oversized)).code).toBe("PAYLOAD_TOO_LARGE");
  });

  it("returns 503 with setup guidance when GEMINI_API_KEY is missing", async () => {
    delete process.env.GEMINI_API_KEY;
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const response = await chatPOST(
      makePostRequest("/api/chat", { messages: [{ role: "user", content: "Hello" }] }),
    );

    expect(response.status).toBe(503);
    const payload = await readJson(response);
    expect(payload.code).toBe("AI_NOT_CONFIGURED");
    expect(String(payload.error)).toContain("GEMINI_API_KEY");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("returns a safe 502 when the upstream AI service fails and never leaks secrets", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.stubGlobal(
      "fetch",
      mockFetch(new Response(JSON.stringify({ error: { message: "secret upstream detail" } }), { status: 500 })),
    );

    const response = await chatPOST(
      makePostRequest("/api/chat", { messages: [{ role: "user", content: "Hello" }] }),
    );

    expect(response.status).toBe(502);
    const payload = await readJson(response);
    expect(payload.code).toBe("AI_UPSTREAM");
    expect(JSON.stringify(payload)).not.toContain("test-key-do-not-leak");
    expect(JSON.stringify(payload)).not.toContain("secret upstream detail");
    expect(errorSpy).toHaveBeenCalledWith("[DailyMate] chat: AI_UPSTREAM (upstream HTTP 500).");
  });

  it("surfaces upstream rate limits as 429 AI_BUSY", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.stubGlobal("fetch", mockFetch(new Response("{}", { status: 429 })));

    const response = await chatPOST(
      makePostRequest("/api/chat", { messages: [{ role: "user", content: "Hello" }] }),
    );
    expect(response.status).toBe(429);
    expect((await readJson(response)).code).toBe("AI_BUSY");
  });

  it("rate limits repeated requests per IP with Retry-After", async () => {
    vi.stubGlobal("fetch", mockFetch(geminiTextResponse("ok")));
    const ip = "198.51.100.77";

    for (let index = 0; index < 30; index += 1) {
      const response = await chatPOST(
        makePostRequest("/api/chat", { messages: [{ role: "user", content: "Hello" }] }, { ip }),
      );
      expect(response.status).toBe(200);
    }

    const limited = await chatPOST(
      makePostRequest("/api/chat", { messages: [{ role: "user", content: "Hello" }] }, { ip }),
    );
    expect(limited.status).toBe(429);
    expect(limited.headers.get("Retry-After")).toMatch(/^\d+$/);
    expect((await readJson(limited)).code).toBe("RATE_LIMITED");

    // A different visitor is unaffected.
    const otherVisitor = await chatPOST(
      makePostRequest("/api/chat", { messages: [{ role: "user", content: "Hello" }] }, { ip: "198.51.100.78" }),
    );
    expect(otherVisitor.status).toBe(200);
  });
});

describe("POST /api/write", () => {
  it("generates an email and forwards mode, tone, details and context", async () => {
    const fetchMock = mockFetch(geminiTextResponse("Subject: Following up\n\nHi Priya..."));
    vi.stubGlobal("fetch", fetchMock);

    const response = await writePOST(
      makePostRequest("/api/write", {
        mode: "email",
        tone: "friendly",
        details: "Follow up about the proposal and suggest a short call.",
        context: "Priya is the marketing lead at Acme.",
      }),
    );

    expect(response.status).toBe(200);
    expect(await readJson(response)).toEqual({ text: "Subject: Following up\n\nHi Priya..." });

    const sent = JSON.parse(lastGeminiBody(fetchMock)) as {
      systemInstruction: { parts: { text: string }[] };
      contents: { parts: { text: string }[] }[];
      generationConfig: { temperature: number };
    };
    expect(sent.systemInstruction.parts[0]?.text).toContain("writing assistant");
    const prompt = sent.contents[0]?.parts[0]?.text ?? "";
    expect(prompt).toContain("ready-to-send email");
    expect(prompt).toContain("Tone: friendly");
    expect(prompt).toContain("Follow up about the proposal and suggest a short call.");
    expect(prompt).toContain("Priya is the marketing lead at Acme.");
    expect(sent.generationConfig.temperature).toBe(0.75);
  });

  it("accepts grammar corrections without a tone and uses a lower temperature", async () => {
    const fetchMock = mockFetch(geminiTextResponse("Corrected text\n\n## What I changed\n- Fixed spelling"));
    vi.stubGlobal("fetch", fetchMock);

    const response = await writePOST(
      makePostRequest("/api/write", {
        mode: "grammar",
        details: "Their going to the store tomorow.",
      }),
    );

    expect(response.status).toBe(200);
    const sent = JSON.parse(lastGeminiBody(fetchMock)) as {
      contents: { parts: { text: string }[] }[];
      generationConfig: { temperature: number };
    };
    const prompt = sent.contents[0]?.parts[0]?.text ?? "";
    expect(prompt).toContain("What I changed");
    expect(prompt).toContain("Their going to the store tomorow.");
    expect(prompt).not.toContain("Tone:");
    expect(sent.generationConfig.temperature).toBe(0.3);
  });

  it.each([
    ["invalid mode", { mode: "poem", details: "Write me something nice." }],
    ["invalid tone", { mode: "email", tone: "sarcastic", details: "Follow up about the proposal." }],
    ["missing details", { mode: "email", tone: "friendly" }],
    ["details too short", { mode: "blog", details: "abc" }],
    ["context too long", { mode: "email", details: "Follow up about the proposal.", context: "x".repeat(2001) }],
    ["non-object body", "email"],
  ])("rejects invalid input: %s", async (_label, body) => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const response = await writePOST(makePostRequest("/api/write", body));
    expect(response.status).toBe(400);
    expect((await readJson(response)).code).toBe("VALIDATION");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("supports every writing mode", async () => {
    vi.stubGlobal("fetch", mockFetch(geminiTextResponse("ok")));
    for (const mode of ["email", "application", "social", "blog", "grammar"]) {
      const response = await writePOST(
        makePostRequest("/api/write", { mode, details: "Enough detail for the writer." }),
      );
      expect(response.status).toBe(200);
    }
  });
});

describe("POST /api/study", () => {
  it("explains a topic at the requested level with context", async () => {
    const fetchMock = mockFetch(geminiTextResponse("## The big idea\n..."));
    vi.stubGlobal("fetch", fetchMock);

    const response = await studyPOST(
      makePostRequest("/api/study", {
        mode: "explain",
        level: "college",
        topic: "Photosynthesis",
        context: "Chapter 4 of the biology textbook.",
      }),
    );

    expect(response.status).toBe(200);
    expect(await readJson(response)).toEqual({ text: "## The big idea\n..." });
    const sent = JSON.parse(lastGeminiBody(fetchMock)) as {
      systemInstruction: { parts: { text: string }[] };
      contents: { parts: { text: string }[] }[];
    };
    expect(sent.systemInstruction.parts[0]?.text).toContain("study helper");
    const prompt = sent.contents[0]?.parts[0]?.text ?? "";
    expect(prompt).toContain("college / university");
    expect(prompt).toContain("Photosynthesis");
    expect(prompt).toContain("Chapter 4 of the biology textbook.");
    expect(prompt).toContain("The big idea");
    expect(prompt).toContain("Quick recap");
  });

  it("uses the question wording for the question mode", async () => {
    const fetchMock = mockFetch(geminiTextResponse("Final answer: 9.8 m/s²"));
    vi.stubGlobal("fetch", fetchMock);

    const response = await studyPOST(
      makePostRequest("/api/study", {
        mode: "question",
        topic: "Why do objects fall at the same rate in a vacuum?",
      }),
    );
    expect(response.status).toBe(200);
    const prompt =
      (JSON.parse(lastGeminiBody(fetchMock)) as { contents: { parts: { text: string }[] }[] }).contents[0]
        ?.parts[0]?.text ?? "";
    expect(prompt).toContain("Final answer:");
    expect(prompt).toContain("high school");
  });

  it("defaults practice sets to 6 questions and accepts a custom count", async () => {
    const fetchMock = mockFetch(geminiTextResponse("1. Question one"));
    vi.stubGlobal("fetch", fetchMock);

    const defaultCount = await studyPOST(
      makePostRequest("/api/study", { mode: "practice", topic: "Quadratic equations" }),
    );
    expect(defaultCount.status).toBe(200);
    expect(lastGeminiBody(fetchMock)).toContain("Create 6 practice questions");
    expect(lastGeminiBody(fetchMock)).toContain("## Answer key");

    const customCount = await studyPOST(
      makePostRequest("/api/study", { mode: "practice", topic: "Quadratic equations", count: 8 }),
    );
    expect(customCount.status).toBe(200);
    expect(lastGeminiBody(fetchMock)).toContain("Create 8 practice questions");
  });

  it("ignores count for non-practice modes", async () => {
    vi.stubGlobal("fetch", mockFetch(geminiTextResponse("notes")));
    const response = await studyPOST(
      makePostRequest("/api/study", { mode: "notes", topic: "Cell division", count: 999 }),
    );
    expect(response.status).toBe(200);
  });

  it.each([
    ["invalid mode", { mode: "essay", topic: "Cell division" }],
    ["invalid level", { mode: "explain", level: "kindergarten", topic: "Cell division" }],
    ["topic too short", { mode: "explain", topic: "ab" }],
    ["missing topic", { mode: "explain" }],
    ["count out of range", { mode: "practice", topic: "Algebra basics", count: 20 }],
    ["count not an integer", { mode: "practice", topic: "Algebra basics", count: 4.5 }],
    ["context too long", { mode: "explain", topic: "Algebra basics", context: "x".repeat(4001) }],
  ])("rejects invalid input: %s", async (_label, body) => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const response = await studyPOST(makePostRequest("/api/study", body));
    expect(response.status).toBe(400);
    expect((await readJson(response)).code).toBe("VALIDATION");
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("POST /api/summarize", () => {
  const article =
    "Remote work has reshaped how teams collaborate across time zones. Companies that document decisions clearly report fewer misunderstandings and faster onboarding.";

  it("summarizes with summary and key points by default", async () => {
    const fetchMock = mockFetch(geminiTextResponse("## Summary\nRemote work...\n\n## Key points\n- ..."));
    vi.stubGlobal("fetch", fetchMock);

    const response = await summarizePOST(makePostRequest("/api/summarize", { text: article }));

    expect(response.status).toBe(200);
    expect(await readJson(response)).toEqual({
      text: "## Summary\nRemote work...\n\n## Key points\n- ...",
    });
    const sent = JSON.parse(lastGeminiBody(fetchMock)) as {
      systemInstruction: { parts: { text: string }[] };
      contents: { parts: { text: string }[] }[];
      generationConfig: { temperature: number };
    };
    expect(sent.systemInstruction.parts[0]?.text).toContain("summarizer");
    const prompt = sent.contents[0]?.parts[0]?.text ?? "";
    expect(prompt).toContain("<text>");
    expect(prompt).toContain(article);
    expect(prompt).toContain("## Summary");
    expect(prompt).toContain("## Key points");
    expect(sent.generationConfig.temperature).toBe(0.3);
  });

  it("supports short-summary-only and key-points-only styles", async () => {
    const fetchMock = mockFetch(geminiTextResponse("ok"));
    vi.stubGlobal("fetch", fetchMock);

    await summarizePOST(makePostRequest("/api/summarize", { text: article, focus: "summary" }));
    const summaryPrompt =
      (JSON.parse(lastGeminiBody(fetchMock)) as { contents: { parts: { text: string }[] }[] }).contents[0]
        ?.parts[0]?.text ?? "";
    expect(summaryPrompt).toContain("2–4 sentences");
    expect(summaryPrompt).not.toContain("## Key points");

    await summarizePOST(makePostRequest("/api/summarize", { text: article, focus: "points" }));
    const pointsPrompt =
      (JSON.parse(lastGeminiBody(fetchMock)) as { contents: { parts: { text: string }[] }[] }).contents[0]
        ?.parts[0]?.text ?? "";
    expect(pointsPrompt).toContain("## Key points");
    expect(pointsPrompt).not.toContain("## Summary");
  });

  it("trims surrounding whitespace from the text", async () => {
    const fetchMock = mockFetch(geminiTextResponse("ok"));
    vi.stubGlobal("fetch", fetchMock);

    await summarizePOST(makePostRequest("/api/summarize", { text: `  \n${article}\n  ` }));
    const sent = JSON.parse(lastGeminiBody(fetchMock)) as {
      contents: { parts: { text: string }[] }[];
    };
    expect(sent.contents[0]?.parts[0]?.text).toContain(`<text>\n${article}\n</text>`);
  });

  it.each([
    ["missing text", {}],
    ["text too short", { text: "Too short to summarize." }],
    ["non-string text", { text: 12345 }],
    ["text too long", { text: "a".repeat(15_001) }],
    ["invalid focus", { text: "A sufficiently long piece of text for summarizing.", focus: "bullets" }],
  ])("rejects invalid input: %s", async (_label, body) => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const response = await summarizePOST(makePostRequest("/api/summarize", body));
    expect(response.status).toBe(400);
    expect((await readJson(response)).code).toBe("VALIDATION");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("rejects oversized raw bodies before validation", async () => {
    const response = await summarizePOST(
      makePostRequest("/api/summarize", null, { rawBody: JSON.stringify({ text: "x".repeat(80_001) }) }),
    );
    expect(response.status).toBe(413);
  });
});
