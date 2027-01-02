import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  SearchError,
  buildSearchQuery,
  isSearchConfigured,
  searchWeb,
} from "../api/_lib/serp";
import {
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

const SERP_KEY = "test-serp-key-do-not-leak";

function withSerpKey(baseUrl?: string): void {
  process.env.SERPAPI_KEY = SERP_KEY;
  if (baseUrl !== undefined) process.env.SERPAPI_BASE_URL = baseUrl;
}

async function expectSearchError(promise: Promise<unknown>): Promise<SearchError> {
  try {
    await promise;
  } catch (error) {
    expect(error).toBeInstanceOf(SearchError);
    return error as SearchError;
  }
  throw new Error("Expected searchWeb to reject with SearchError");
}

describe("isSearchConfigured and query building", () => {
  it("is true only when SERPAPI_KEY is set", () => {
    expect(isSearchConfigured()).toBe(false);

    process.env.SERPAPI_KEY = SERP_KEY;
    expect(isSearchConfigured()).toBe(true);

    process.env.SERPAPI_KEY = "   ";
    expect(isSearchConfigured()).toBe(false);

    delete process.env.SERPAPI_KEY;
    expect(isSearchConfigured()).toBe(false);
  });

  it("collapses whitespace, trims and caps the search query", () => {
    expect(buildSearchQuery("  latest   AI\nnews  ")).toBe("latest AI news");
    expect(buildSearchQuery("a".repeat(500))).toHaveLength(400);
    expect(buildSearchQuery("")).toBe("");
  });
});

describe("searchWeb", () => {
  it("returns an error without calling fetch when SERPAPI_KEY is missing", async () => {
    const fetchMock = mockFetch(jsonResponse({ organic_results: [] }));
    vi.stubGlobal("fetch", fetchMock);

    const error = await expectSearchError(searchWeb("latest news"));
    expect(error.code).toBe("SEARCH_NOT_CONFIGURED");
    expect(error.status).toBe(503);
    expect(error.userMessage).toContain("SERPAPI_KEY");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("calls the SerpAPI Google endpoint with server-side credentials", async () => {
    withSerpKey();
    const fetchMock = mockFetch(
      jsonResponse({
        organic_results: [
          { position: 1, title: "  First result  ", link: "  https://example.com/a  ", snippet: "  First snippet  " },
          { position: 2, title: "Second result", link: "http://example.org/b", snippet: "Second snippet" },
        ],
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const results = await searchWeb("  latest   AI news ");

    expect(results).toEqual([
      { title: "First result", url: "https://example.com/a", snippet: "First snippet" },
      { title: "Second result", url: "http://example.org/b", snippet: "Second snippet" },
    ]);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [input, init] = fetchMock.mock.calls[0] as [URL, RequestInit];
    const url = input instanceof URL ? input : new URL(String(input));
    expect(url.origin + url.pathname).toBe("https://serpapi.com/search.json");
    expect(url.searchParams.get("engine")).toBe("google");
    expect(url.searchParams.get("q")).toBe("latest AI news");
    expect(url.searchParams.get("hl")).toBe("en");
    expect(url.searchParams.get("gl")).toBe("us");
    expect(url.searchParams.get("safe")).toBe("active");
    expect(url.searchParams.get("api_key")).toBe(SERP_KEY);
    expect(init.method).toBe("GET");
    expect(init.cache).toBe("no-store");
    expect(init.signal).toBeInstanceOf(AbortSignal);
    expect(new Headers(init.headers).get("Accept")).toBe("application/json");
  });

  it("sanitises results: drops unsafe links, duplicates and junk, caps at five", async () => {
    withSerpKey();
    const longTitle = `  ${"T".repeat(250)}  `;
    const longSnippet = `  ${"S".repeat(450)}  `;
    const fetchMock = mockFetch(
      jsonResponse({
        organic_results: [
          null,
          "not-an-object",
          { title: "", link: "https://empty-title.example", snippet: "x" },
          { title: "Bad protocol", link: "javascript:alert(1)", snippet: "x" },
          { title: "FTP link", link: "ftp://example.com/file", snippet: "x" },
          { title: "Broken link", link: "not a url", snippet: "x" },
          { title: "Good one", link: "https://good.example/1", snippet: "One" },
          { title: "Duplicate", link: "  https://good.example/1  ", snippet: "Dup" },
          { title: "Good two", link: "https://good.example/2", snippet: "Two" },
          { title: "Good three", link: "https://good.example/3" },
          { title: "Good four", link: "https://good.example/4", snippet: "Four" },
          { title: "Good five", link: "https://good.example/5", snippet: "Five" },
          { title: "Good six", link: "https://good.example/6", snippet: "Six" },
          { title: longTitle, link: "https://good.example/7", snippet: longSnippet },
        ],
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const results = await searchWeb("test");

    expect(results).toHaveLength(5);
    expect(results.map((result) => result.url)).toEqual([
      "https://good.example/1",
      "https://good.example/2",
      "https://good.example/3",
      "https://good.example/4",
      "https://good.example/5",
    ]);
    expect(results[2]).toEqual({ title: "Good three", url: "https://good.example/3", snippet: "" });
  });

  it("truncates overly long titles and snippets", async () => {
    withSerpKey();
    vi.stubGlobal(
      "fetch",
      mockFetch(
        jsonResponse({
          organic_results: [
            {
              title: "T".repeat(300),
              link: "https://example.com/long",
              snippet: "S".repeat(600),
            },
          ],
        }),
      ),
    );

    const [result] = await searchWeb("long fields");
    expect(result?.title).toHaveLength(200);
    expect(result?.snippet).toHaveLength(400);
  });

  it("returns an empty list when there are no organic results", async () => {
    withSerpKey();
    vi.stubGlobal("fetch", mockFetch(jsonResponse({ organic_results: [] })));
    await expect(searchWeb("obscure query")).resolves.toEqual([]);

    vi.stubGlobal("fetch", mockFetch(jsonResponse({ answer_box: { answer: "42" } })));
    await expect(searchWeb("another query")).resolves.toEqual([]);

    vi.stubGlobal("fetch", mockFetch(jsonResponse({ organic_results: "not-an-array" })));
    await expect(searchWeb("another query")).resolves.toEqual([]);
  });

  it("uses a custom HTTPS base URL or localhost HTTP for testing", async () => {
    withSerpKey("https://mock.example/api/");
    let fetchMock = mockFetch(jsonResponse({ organic_results: [] }));
    vi.stubGlobal("fetch", fetchMock);

    await searchWeb("test");
    let input = fetchMock.mock.calls[0]?.[0] as URL;
    expect(input.origin + input.pathname).toBe("https://mock.example/api/search.json");

    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    withSerpKey("http://localhost:8787/serpapi");
    fetchMock = mockFetch(jsonResponse({ organic_results: [] }));
    vi.stubGlobal("fetch", fetchMock);

    await searchWeb("test");
    input = fetchMock.mock.calls[0]?.[0] as URL;
    expect(input.origin + input.pathname).toBe("http://localhost:8787/serpapi/search.json");
    expect(warn).not.toHaveBeenCalled();
  });

  it("falls back to SerpAPI when SERPAPI_BASE_URL is insecure or invalid", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    withSerpKey("http://serpapi.com");
    const fetchMock = mockFetch(jsonResponse({ organic_results: [] }));
    vi.stubGlobal("fetch", fetchMock);

    await searchWeb("test");

    const input = fetchMock.mock.calls[0]?.[0] as URL;
    expect(input.origin + input.pathname).toBe("https://serpapi.com/search.json");
    expect(warn).toHaveBeenCalledOnce();
  });
});

describe("searchWeb errors", () => {
  it.each([
    [401, "SEARCH_AUTH", 502, /SERPAPI_KEY/],
    [403, "SEARCH_AUTH", 502, /SERPAPI_KEY/],
    [429, "SEARCH_BUSY", 429, /busy/i],
    [500, "SEARCH_FAILED", 502, /isn't available/i],
    [503, "SEARCH_FAILED", 502, /isn't available/i],
  ])("maps HTTP %i to %s (%i)", async (status, code, expectedStatus, messagePattern) => {
    withSerpKey();
    vi.stubGlobal(
      "fetch",
      mockFetch(jsonResponse({ error: `bad upstream ${SERP_KEY}` }, status)),
    );

    const error = await expectSearchError(searchWeb("test"));
    expect(error.code).toBe(code);
    expect(error.status).toBe(expectedStatus);
    expect(error.userMessage).toMatch(messagePattern);
    expect(error.userMessage).not.toContain(SERP_KEY);
    expect(error.logDetail).toBe(`upstream HTTP ${status}`);
  });

  it("maps an error field in a 200 response to SEARCH_FAILED without leaking it", async () => {
    withSerpKey();
    vi.stubGlobal(
      "fetch",
      mockFetch(jsonResponse({ error: `Invalid API key ${SERP_KEY}` })),
    );

    const error = await expectSearchError(searchWeb("test"));
    expect(error.code).toBe("SEARCH_FAILED");
    expect(error.status).toBe(502);
    expect(error.logDetail).toBe("upstream returned an error");
    expect(error.userMessage).not.toContain(SERP_KEY);
    expect(error.userMessage).not.toContain("Invalid API key");
  });

  it("maps invalid JSON and non-object responses to SEARCH_FAILED", async () => {
    withSerpKey();
    vi.stubGlobal(
      "fetch",
      mockFetch(new Response("<html>oops</html>", { status: 200, headers: { "Content-Type": "text/html" } })),
    );
    let error = await expectSearchError(searchWeb("test"));
    expect(error.code).toBe("SEARCH_FAILED");
    expect(error.logDetail).toBe("response was not valid JSON");

    vi.stubGlobal("fetch", mockFetch(jsonResponse(["unexpected"])));
    error = await expectSearchError(searchWeb("test"));
    expect(error.code).toBe("SEARCH_FAILED");
    expect(error.logDetail).toBe("response was not an object");
  });

  it("maps network failures to SEARCH_UNREACHABLE", async () => {
    withSerpKey();
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new Error(`socket hang up ${SERP_KEY}`);
      }),
    );

    const error = await expectSearchError(searchWeb("test"));
    expect(error.code).toBe("SEARCH_UNREACHABLE");
    expect(error.status).toBe(502);
    expect(error.logDetail).toBe("network error");
    expect(error.userMessage).not.toContain(SERP_KEY);
  });

  it("maps timeouts to SEARCH_TIMEOUT", async () => {
    withSerpKey();
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        const timeout = new Error("timed out");
        timeout.name = "TimeoutError";
        throw timeout;
      }),
    );

    const error = await expectSearchError(searchWeb("test"));
    expect(error.code).toBe("SEARCH_TIMEOUT");
    expect(error.status).toBe(504);
    expect(error.logDetail).toBe("request timed out");
  });
});
