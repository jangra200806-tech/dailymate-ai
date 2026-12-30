import { afterEach, describe, expect, it, vi } from "vitest";
import {
  ApiError,
  isAbortError,
  requestChatReply,
  requestStudy,
  requestSummary,
  requestWriting,
} from "@/lib/api";

afterEach(() => {
  vi.unstubAllGlobals();
});

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function stubFetch(implementation: (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>) {
  const mock = vi.fn(implementation);
  vi.stubGlobal("fetch", mock);
  return mock;
}

describe("AI request helpers", () => {
  it("posts chat messages and returns the reply text", async () => {
    const fetchMock = stubFetch(async () => jsonResponse({ text: "Hello from Gemini" }));
    const messages = [{ role: "user" as const, content: "Hi" }];

    const reply = await requestChatReply(messages);

    expect(reply).toBe("Hello from Gemini");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/api/chat");
    expect(init.method).toBe("POST");
    expect(init.headers).toEqual({
      "Content-Type": "application/json",
      Accept: "application/json",
    });
    expect(JSON.parse(String(init.body))).toEqual({ messages });
    expect(init.body).not.toContain("GEMINI");
  });

  it("targets the right endpoints and forwards AbortSignals", async () => {
    const fetchMock = stubFetch(async () => jsonResponse({ text: "ok" }));
    const controller = new AbortController();

    await requestWriting(
      { mode: "email", tone: "friendly", details: "Say hello to the team." },
      controller.signal,
    );
    await requestStudy(
      { mode: "practice", level: "high", topic: "Algebra", count: 6 },
      controller.signal,
    );
    await requestSummary({ text: "A sufficiently long passage to summarize safely.", focus: "both" }, controller.signal);

    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([
      "/api/write",
      "/api/study",
      "/api/summarize",
    ]);
    for (const [, init] of fetchMock.mock.calls as [string, RequestInit][]) {
      expect(init.signal).toBe(controller.signal);
    }
  });
});

describe("error handling", () => {
  it("throws an ApiError with the server message, status and code", async () => {
    stubFetch(async () =>
      jsonResponse({ error: "The AI service is busy right now.", code: "AI_BUSY" }, 429),
    );

    const error = await requestChatReply([{ role: "user", content: "Hi" }]).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({
      message: "The AI service is busy right now.",
      status: 429,
      code: "AI_BUSY",
    });
  });

  it("falls back to a friendly message when an error response is not JSON", async () => {
    stubFetch(async () => new Response("<html>Bad gateway</html>", { status: 502 }));

    const error = await requestSummary({ text: "Long enough text for a summary request.", focus: "both" }).catch(
      (e: unknown) => e,
    );
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({
      message: "Something went wrong. Please try again.",
      status: 502,
      code: undefined,
    });
  });

  it("reports network failures as ApiError NETWORK", async () => {
    stubFetch(async () => {
      throw new TypeError("Failed to fetch");
    });

    const error = await requestStudy({ mode: "explain", level: "high", topic: "Cells" }).catch(
      (e: unknown) => e,
    );
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 0, code: "NETWORK" });
    expect((error as ApiError).message).toMatch(/connection/i);
  });

  it("rethrows abort errors untouched so callers can ignore them", async () => {
    const abortError = new DOMException("The operation was aborted.", "AbortError");
    stubFetch(async () => {
      throw abortError;
    });

    const error = await requestChatReply([{ role: "user", content: "Hi" }]).catch((e: unknown) => e);
    expect(error).toBe(abortError);
    expect(error).not.toBeInstanceOf(ApiError);
    expect(isAbortError(error)).toBe(true);
  });

  it("recognises abort errors safely", () => {
    expect(isAbortError(new DOMException("aborted", "AbortError"))).toBe(true);
    expect(isAbortError({ name: "AbortError" })).toBe(true);
    expect(isAbortError(new Error("boom"))).toBe(false);
    expect(isAbortError(null)).toBe(false);
    expect(isAbortError("AbortError")).toBe(false);
  });

  it("rejects empty or malformed success payloads", async () => {
    stubFetch(async () => jsonResponse({ text: "   " }));
    const empty = await requestChatReply([{ role: "user", content: "Hi" }]).catch((e: unknown) => e);
    expect(empty).toBeInstanceOf(ApiError);
    expect(empty).toMatchObject({ status: 502, code: "EMPTY_RESPONSE" });

    stubFetch(async () => jsonResponse(["not", "an", "object"]));
    const bad = await requestChatReply([{ role: "user", content: "Hi" }]).catch((e: unknown) => e);
    expect(bad).toBeInstanceOf(ApiError);
    expect(bad).toMatchObject({ status: 502, code: "BAD_RESPONSE" });
  });
});
