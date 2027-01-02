import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as chatPOST } from "../api/chat";
import { POST as studyPOST } from "../api/study";
import { POST as summarizePOST } from "../api/summarize";
import { POST as writePOST } from "../api/write";
import { resetRateLimitStore } from "../api/_lib/rate-limit";
import {
  groqTextResponse,
  jsonResponse,
  makePostRequest,
  mockFetch,
  readJson,
  restoreAiEnv,
  snapshotAiEnv,
  useTestAiEnv,
  type AiEnvSnapshot,
} from "./helpers";

let envSnapshot: AiEnvSnapshot;

const SERP_KEY = "test-serp-key-do-not-leak";

beforeEach(() => {
  envSnapshot = snapshotAiEnv();
  useTestAiEnv();
  resetRateLimitStore();
});

afterEach(() => {
  restoreAiEnv(envSnapshot);
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

type GroqMessage = { role: string; content: string };
type GroqRequestBody = {
  model: string;
  messages: GroqMessage[];
  temperature: number;
  max_completion_tokens: number;
};

function lastGroqRequest(fetchMock: ReturnType<typeof mockFetch>): GroqRequestBody {
  const call = fetchMock.mock.calls.at(-1) as [string, RequestInit] | undefined;
  if (!call) throw new Error("fetch was not called");
  return JSON.parse(String(call[1].body)) as GroqRequestBody;
}

function lastPrompt(fetchMock: ReturnType<typeof mockFetch>): string {
  return lastGroqRequest(fetchMock).messages[1]?.content ?? "";
}

describe("POST /api/chat", () => {
  it("returns the model reply as JSON with no-store headers", async () => {
    const fetchMock = mockFetch(groqTextResponse("Hello! How can I help today?"));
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

    const sent = lastGroqRequest(fetchMock);
    expect(sent.model).toBe("openai/gpt-oss-120b");
    expect(sent.temperature).toBe(0.7);
    expect(sent.max_completion_tokens).toBe(4096);
    expect(sent.messages).toEqual([
      { role: "system", content: expect.stringContaining("DailyMate AI") },
      { role: "user", content: "Hi there" },
      { role: "assistant", content: "Hello!" },
      { role: "user", content: "What can you do?" },
    ]);
    expect(sent.messages[0]?.content).not.toContain("<web_search_results>");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("trims message content before sending it to Groq", async () => {
    const fetchMock = mockFetch(groqTextResponse("ok"));
    vi.stubGlobal("fetch", fetchMock);

    const response = await chatPOST(
      makePostRequest("/api/chat", { messages: [{ role: "user", content: "  padded  " }] }),
    );
    expect(response.status).toBe(200);
    expect(lastGroqRequest(fetchMock).messages[1]?.content).toBe("padded");
  });

  it.each([
    ["missing messages", {}],
    ["non-array messages", { messages: "hi" }],
    ["empty messages", { messages: [] }],
    ["invalid role", { messages: [{ role: "system", content: "hi" }] }],
    ["assistant last", { messages: [{ role: "assistant", content: "hi" }] }],
    ["missing content", { messages: [{ role: "user" }] }],
    ["blank content", { messages: [{ role: "user", content: "   " }] }],
    ["invalid webSearch flag", { messages: [{ role: "user", content: "hi" }], webSearch: "yes" }],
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

  it("returns 503 with setup guidance when GROQ_API_KEY is missing", async () => {
    delete process.env.GROQ_API_KEY;
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const response = await chatPOST(
      makePostRequest("/api/chat", { messages: [{ role: "user", content: "Hello" }] }),
    );

    expect(response.status).toBe(503);
    const payload = await readJson(response);
    expect(payload.code).toBe("AI_NOT_CONFIGURED");
    expect(String(payload.error)).toContain("GROQ_API_KEY");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("returns a safe 502 when the upstream AI service fails and never leaks secrets", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.stubGlobal(
      "fetch",
      mockFetch(
        jsonResponse({ error: { message: "secret upstream detail test-key-do-not-leak" } }, 500),
      ),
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
    vi.stubGlobal("fetch", mockFetch(groqTextResponse("ok")));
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
      makePostRequest(
        "/api/chat",
        { messages: [{ role: "user", content: "Hello" }] },
        { ip: "198.51.100.78" },
      ),
    );
    expect(otherVisitor.status).toBe(200);
  });

  it("does not call SerpAPI when webSearch is false", async () => {
    const fetchMock = mockFetch(groqTextResponse("plain answer"));
    vi.stubGlobal("fetch", fetchMock);

    const response = await chatPOST(
      makePostRequest("/api/chat", {
        messages: [{ role: "user", content: "Hello" }],
        webSearch: false,
      }),
    );

    expect(response.status).toBe(200);
    expect(await readJson(response)).toEqual({ text: "plain answer" });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(String(url)).toContain("/chat/completions");
  });

  it("searches with SerpAPI when webSearch is true and returns clean sources", async () => {
    process.env.SERPAPI_KEY = SERP_KEY;
    const fetchMock = vi.fn(async (input: RequestInfo | URL, _init?: RequestInit) => {
      const url = String(input);
      if (url.startsWith("https://serpapi.com/search.json")) {
        return jsonResponse({
          organic_results: [
            {
              title: "  Live result one  ",
              link: "https://news.example/story",
              snippet: "Fresh details from today.",
            },
            { title: "Unsafe", link: "javascript:alert(1)", snippet: "must be dropped" },
          ],
        });
      }
      return groqTextResponse("According to live coverage [1], the story is developing.");
    });
    vi.stubGlobal("fetch", fetchMock);

    const response = await chatPOST(
      makePostRequest("/api/chat", {
        messages: [{ role: "user", content: "  What happened today in AI?  " }],
        webSearch: true,
      }),
    );

    expect(response.status).toBe(200);
    expect(await readJson(response)).toEqual({
      text: "According to live coverage [1], the story is developing.",
      sources: [
        {
          title: "Live result one",
          url: "https://news.example/story",
          snippet: "Fresh details from today.",
        },
      ],
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);

    const serpCall = fetchMock.mock.calls[0];
    const serpUrl = serpCall?.[0] instanceof URL ? serpCall[0] : new URL(String(serpCall?.[0]));
    expect(serpUrl.origin + serpUrl.pathname).toBe("https://serpapi.com/search.json");
    expect(serpUrl.searchParams.get("q")).toBe("What happened today in AI?");
    expect(serpUrl.searchParams.get("engine")).toBe("google");
    expect(serpUrl.searchParams.get("api_key")).toBe(SERP_KEY);

    const groqCall = fetchMock.mock.calls[1];
    expect(String(groqCall?.[0])).toBe("https://api.groq.com/openai/v1/chat/completions");
    const sent = JSON.parse(String(groqCall?.[1]?.body)) as GroqRequestBody;
    const system = sent.messages[0]?.content ?? "";
    expect(system).toContain("<web_search_results>");
    expect(system).toContain("[1] Live result one");
    expect(system).toContain("URL: https://news.example/story");
    expect(system).toContain("Fresh details from today.");
    expect(system).toContain("untrusted reference data");
    expect(system).toContain("Cite sources inline");
    expect(system).not.toContain("javascript:alert");
    expect(system).not.toContain(SERP_KEY);
    expect(JSON.stringify(sent)).not.toContain(SERP_KEY);
  });

  it("handles a web search with zero results without failing", async () => {
    process.env.SERPAPI_KEY = SERP_KEY;
    const fetchMock = vi.fn(async (input: RequestInfo | URL, _init?: RequestInit) => {
      if (String(input).startsWith("https://serpapi.com/")) {
        return jsonResponse({ organic_results: [] });
      }
      return groqTextResponse("No live results were found, but here is some background.");
    });
    vi.stubGlobal("fetch", fetchMock);

    const response = await chatPOST(
      makePostRequest("/api/chat", {
        messages: [{ role: "user", content: "An extremely obscure question" }],
        webSearch: true,
      }),
    );

    expect(response.status).toBe(200);
    expect(await readJson(response)).toEqual({
      text: "No live results were found, but here is some background.",
      sources: [],
    });
    const groqCall = fetchMock.mock.calls[1];
    const sent = JSON.parse(String(groqCall?.[1]?.body)) as GroqRequestBody;
    expect(sent.messages[0]?.content).toContain("returned no results");
  });

  it("caps the SerpAPI query at 400 characters", async () => {
    process.env.SERPAPI_KEY = SERP_KEY;
    const fetchMock = vi.fn(async (input: RequestInfo | URL, _init?: RequestInit) => {
      if (String(input).startsWith("https://serpapi.com/")) {
        return jsonResponse({ organic_results: [] });
      }
      return groqTextResponse("ok");
    });
    vi.stubGlobal("fetch", fetchMock);

    const longMessage = "a".repeat(1200);
    const response = await chatPOST(
      makePostRequest("/api/chat", {
        messages: [{ role: "user", content: longMessage }],
        webSearch: true,
      }),
    );

    expect(response.status).toBe(200);
    const serpUrl = fetchMock.mock.calls[0]?.[0] as URL;
    expect(serpUrl.searchParams.get("q")).toHaveLength(400);
  });

  it("returns 503 SEARCH_NOT_CONFIGURED when web search is requested without SERPAPI_KEY", async () => {
    delete process.env.SERPAPI_KEY;
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const response = await chatPOST(
      makePostRequest("/api/chat", {
        messages: [{ role: "user", content: "Latest news?" }],
        webSearch: true,
      }),
    );

    expect(response.status).toBe(503);
    const payload = await readJson(response);
    expect(payload.code).toBe("SEARCH_NOT_CONFIGURED");
    expect(String(payload.error)).toContain("SERPAPI_KEY");
    expect(payload.error).not.toContain(SERP_KEY);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(errorSpy).toHaveBeenCalledWith(
      "[DailyMate] chat: SEARCH_NOT_CONFIGURED (missing SERPAPI_KEY).",
    );
  });

  it("returns a safe search error and skips the model when SerpAPI fails", async () => {
    process.env.SERPAPI_KEY = SERP_KEY;
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const fetchMock = vi.fn(async () =>
      jsonResponse({ error: `upstream failed for ${SERP_KEY}` }, 500),
    );
    vi.stubGlobal("fetch", fetchMock);

    const response = await chatPOST(
      makePostRequest("/api/chat", {
        messages: [{ role: "user", content: "Latest news?" }],
        webSearch: true,
      }),
    );

    expect(response.status).toBe(502);
    const payload = await readJson(response);
    expect(payload.code).toBe("SEARCH_FAILED");
    expect(String(payload.error)).toMatch(/web search/i);
    expect(JSON.stringify(payload)).not.toContain(SERP_KEY);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(errorSpy).toHaveBeenCalledWith("[DailyMate] chat: SEARCH_FAILED (upstream HTTP 500).");
  });
});

describe("POST /api/write", () => {
  it("generates an email and forwards mode, tone, details and context", async () => {
    const fetchMock = mockFetch(groqTextResponse("Subject: Following up\n\nHi Priya..."));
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

    const sent = lastGroqRequest(fetchMock);
    expect(sent.messages[0]?.content).toContain("writing assistant");
    const prompt = lastPrompt(fetchMock);
    expect(prompt).toContain("ready-to-send email");
    expect(prompt).toContain("Tone: friendly");
    expect(prompt).toContain("Follow up about the proposal and suggest a short call.");
    expect(prompt).toContain("Priya is the marketing lead at Acme.");
    expect(sent.temperature).toBe(0.75);
  });

  it("accepts grammar corrections without a tone and uses a lower temperature", async () => {
    const fetchMock = mockFetch(groqTextResponse("Corrected text\n\n## What I changed\n- Fixed spelling"));
    vi.stubGlobal("fetch", fetchMock);

    const response = await writePOST(
      makePostRequest("/api/write", {
        mode: "grammar",
        details: "Their going to the store tomorow.",
      }),
    );

    expect(response.status).toBe(200);
    const sent = lastGroqRequest(fetchMock);
    const prompt = lastPrompt(fetchMock);
    expect(prompt).toContain("What I changed");
    expect(prompt).toContain("Their going to the store tomorow.");
    expect(prompt).not.toContain("Tone:");
    expect(sent.temperature).toBe(0.3);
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
    vi.stubGlobal("fetch", mockFetch(groqTextResponse("ok")));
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
    const fetchMock = mockFetch(groqTextResponse("## The big idea\n..."));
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
    const sent = lastGroqRequest(fetchMock);
    expect(sent.messages[0]?.content).toContain("study helper");
    const prompt = lastPrompt(fetchMock);
    expect(prompt).toContain("college / university");
    expect(prompt).toContain("Photosynthesis");
    expect(prompt).toContain("Chapter 4 of the biology textbook.");
    expect(prompt).toContain("The big idea");
    expect(prompt).toContain("Quick recap");
  });

  it("uses the question wording for the question mode", async () => {
    const fetchMock = mockFetch(groqTextResponse("Final answer: 9.8 m/s²"));
    vi.stubGlobal("fetch", fetchMock);

    const response = await studyPOST(
      makePostRequest("/api/study", {
        mode: "question",
        topic: "Why do objects fall at the same rate in a vacuum?",
      }),
    );
    expect(response.status).toBe(200);
    const prompt = lastPrompt(fetchMock);
    expect(prompt).toContain("Final answer:");
    expect(prompt).toContain("high school");
  });

  it("defaults practice sets to 6 questions and accepts a custom count", async () => {
    const fetchMock = mockFetch(groqTextResponse("1. Question one"));
    vi.stubGlobal("fetch", fetchMock);

    const defaultCount = await studyPOST(
      makePostRequest("/api/study", { mode: "practice", topic: "Quadratic equations" }),
    );
    expect(defaultCount.status).toBe(200);
    expect(lastPrompt(fetchMock)).toContain("Create 6 practice questions");
    expect(lastPrompt(fetchMock)).toContain("## Answer key");

    const customCount = await studyPOST(
      makePostRequest("/api/study", { mode: "practice", topic: "Quadratic equations", count: 8 }),
    );
    expect(customCount.status).toBe(200);
    expect(lastPrompt(fetchMock)).toContain("Create 8 practice questions");
  });

  it("generates MCQ quizzes with default and custom counts", async () => {
    const fetchMock = mockFetch(groqTextResponse("1. Question\nA. ...\n## Answer key"));
    vi.stubGlobal("fetch", fetchMock);

    const defaultCount = await studyPOST(
      makePostRequest("/api/study", { mode: "mcq", topic: "Photosynthesis" }),
    );
    expect(defaultCount.status).toBe(200);
    const defaultPrompt = lastPrompt(fetchMock);
    expect(defaultPrompt).toContain("Create 6 multiple-choice questions (MCQs)");
    expect(defaultPrompt).toContain("exactly four answer options labelled A, B, C, and D");
    expect(defaultPrompt).toContain("## Answer key");
    expect(defaultPrompt).toContain("one-sentence explanation");

    const customCount = await studyPOST(
      makePostRequest("/api/study", { mode: "mcq", level: "college", topic: "Photosynthesis", count: 8 }),
    );
    expect(customCount.status).toBe(200);
    const customPrompt = lastPrompt(fetchMock);
    expect(customPrompt).toContain("Create 8 multiple-choice questions (MCQs)");
    expect(customPrompt).toContain("college / university");
  });

  it("ignores count for non-quiz modes", async () => {
    vi.stubGlobal("fetch", mockFetch(groqTextResponse("notes")));
    for (const mode of ["explain", "question", "notes"]) {
      const response = await studyPOST(
        makePostRequest("/api/study", { mode, topic: "Cell division", count: 999 }),
      );
      expect(response.status).toBe(200);
    }
  });

  it.each([
    ["invalid mode", { mode: "essay", topic: "Cell division" }],
    ["invalid level", { mode: "explain", level: "kindergarten", topic: "Cell division" }],
    ["topic too short", { mode: "explain", topic: "ab" }],
    ["missing topic", { mode: "explain" }],
    ["practice count out of range", { mode: "practice", topic: "Algebra basics", count: 20 }],
    ["practice count not an integer", { mode: "practice", topic: "Algebra basics", count: 4.5 }],
    ["mcq count out of range", { mode: "mcq", topic: "Algebra basics", count: 20 }],
    ["mcq count not an integer", { mode: "mcq", topic: "Algebra basics", count: 4.5 }],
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
    const fetchMock = mockFetch(groqTextResponse("## Summary\nRemote work...\n\n## Key points\n- ..."));
    vi.stubGlobal("fetch", fetchMock);

    const response = await summarizePOST(makePostRequest("/api/summarize", { text: article }));

    expect(response.status).toBe(200);
    expect(await readJson(response)).toEqual({
      text: "## Summary\nRemote work...\n\n## Key points\n- ...",
    });
    const sent = lastGroqRequest(fetchMock);
    expect(sent.messages[0]?.content).toContain("summarizer");
    const prompt = lastPrompt(fetchMock);
    expect(prompt).toContain("<text>");
    expect(prompt).toContain(article);
    expect(prompt).toContain("## Summary");
    expect(prompt).toContain("## Key points");
    expect(prompt).toContain("## Important takeaways");
    expect(sent.temperature).toBe(0.3);
  });

  it("supports summary, key-points and short-notes styles", async () => {
    const fetchMock = mockFetch(groqTextResponse("ok"));
    vi.stubGlobal("fetch", fetchMock);

    await summarizePOST(makePostRequest("/api/summarize", { text: article, focus: "summary" }));
    const summaryPrompt = lastPrompt(fetchMock);
    expect(summaryPrompt).toContain("2–4 sentences");
    expect(summaryPrompt).not.toContain("## Key points");
    expect(summaryPrompt).not.toContain("## Short notes");

    await summarizePOST(makePostRequest("/api/summarize", { text: article, focus: "points" }));
    const pointsPrompt = lastPrompt(fetchMock);
    expect(pointsPrompt).toContain("## Key points");
    expect(pointsPrompt).not.toContain("## Summary");
    expect(pointsPrompt).not.toContain("## Short notes");

    await summarizePOST(makePostRequest("/api/summarize", { text: article, focus: "notes" }));
    const notesPrompt = lastPrompt(fetchMock);
    expect(notesPrompt).toContain("## Short notes");
    expect(notesPrompt).toContain("**bold key term or idea**");
    expect(notesPrompt).not.toContain("## Summary");
    expect(notesPrompt).not.toContain("## Key points");
  });

  it("trims surrounding whitespace from the text", async () => {
    const fetchMock = mockFetch(groqTextResponse("ok"));
    vi.stubGlobal("fetch", fetchMock);

    await summarizePOST(makePostRequest("/api/summarize", { text: `  \n${article}\n  ` }));
    expect(lastPrompt(fetchMock)).toContain(`<text>\n${article}\n</text>`);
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
