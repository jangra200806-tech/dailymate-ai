/**
 * Server-only SerpAPI integration for optional real-time web search.
 *
 * SERPAPI_KEY never leaves the server. It is added only to the outgoing search
 * URL and is never returned to the browser, logged, or embedded in errors.
 */

export type SearchResult = {
  title: string;
  url: string;
  snippet: string;
};

export type SearchErrorCode =
  | "SEARCH_NOT_CONFIGURED"
  | "SEARCH_TIMEOUT"
  | "SEARCH_UNREACHABLE"
  | "SEARCH_AUTH"
  | "SEARCH_BUSY"
  | "SEARCH_FAILED";

export class SearchError extends Error {
  readonly code: SearchErrorCode;
  /** HTTP status this server should return to the browser. */
  readonly status: number;
  /** Safe, friendly message shown to the user. */
  readonly userMessage: string;
  /** Short internal detail for server logs (never contains secrets or user text). */
  readonly logDetail: string;

  constructor(code: SearchErrorCode, status: number, userMessage: string, logDetail: string) {
    super(logDetail);
    this.name = "SearchError";
    this.code = code;
    this.status = status;
    this.userMessage = userMessage;
    this.logDetail = logDetail;
  }
}

const DEFAULT_BASE_URL = "https://serpapi.com";
const REQUEST_TIMEOUT_MS = 10_000;
const MAX_RESULTS = 5;
const MAX_QUERY_CHARS = 400;
const MAX_URL_CHARS = 2048;
const MAX_TITLE_CHARS = 200;
const MAX_SNIPPET_CHARS = 400;

export function isSearchConfigured(): boolean {
  return Boolean(process.env.SERPAPI_KEY?.trim());
}

/** Normalise a chat message into a compact, bounded search query. */
export function buildSearchQuery(text: string): string {
  return text.replace(/\s+/g, " ").trim().slice(0, MAX_QUERY_CHARS);
}

function resolveBaseUrl(): string {
  const raw = process.env.SERPAPI_BASE_URL?.trim();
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
    "[DailyMate] SERPAPI_BASE_URL must be HTTPS (localhost HTTP is allowed for testing). Using the default SerpAPI endpoint.",
  );
  return DEFAULT_BASE_URL;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function statusError(status: number): SearchError {
  if (status === 401 || status === 403) {
    return new SearchError(
      "SEARCH_AUTH",
      502,
      "Web search rejected the server's credentials. Check SERPAPI_KEY and redeploy.",
      `upstream HTTP ${status}`,
    );
  }
  if (status === 429) {
    return new SearchError(
      "SEARCH_BUSY",
      429,
      "Web search is busy right now. Please wait a moment and try again.",
      `upstream HTTP ${status}`,
    );
  }
  return new SearchError(
    "SEARCH_FAILED",
    502,
    "Web search isn't available right now. Turn it off and try again in a moment.",
    `upstream HTTP ${status}`,
  );
}

function isHttpUrl(value: string): boolean {
  if (value.length > MAX_URL_CHARS) return false;
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:";
  } catch {
    return false;
  }
}

function extractResults(payload: unknown): SearchResult[] {
  if (!isRecord(payload)) {
    throw new SearchError(
      "SEARCH_FAILED",
      502,
      "Web search returned an unexpected response. Turn it off and try again.",
      "response was not an object",
    );
  }

  if (payload.error !== undefined && payload.error !== null && payload.error !== "") {
    throw new SearchError(
      "SEARCH_FAILED",
      502,
      "Web search couldn't complete that search. Try rephrasing your question or turn web search off.",
      "upstream returned an error",
    );
  }

  const rawResults = Array.isArray(payload.organic_results) ? payload.organic_results : [];
  const results: SearchResult[] = [];
  const seen = new Set<string>();

  for (const item of rawResults) {
    if (results.length >= MAX_RESULTS) break;
    if (!isRecord(item)) continue;

    const title = typeof item.title === "string" ? item.title.trim().slice(0, MAX_TITLE_CHARS) : "";
    const link = typeof item.link === "string" ? item.link.trim() : "";
    const snippet =
      typeof item.snippet === "string" ? item.snippet.trim().slice(0, MAX_SNIPPET_CHARS) : "";

    if (!title || !isHttpUrl(link) || seen.has(link)) continue;
    seen.add(link);
    results.push({ title, url: link, snippet });
  }

  return results;
}

/**
 * Search the web with SerpAPI's Google engine. Returns up to five clean results
 * (possibly none) or throws a SearchError mapped to a safe JSON response.
 */
export async function searchWeb(query: string): Promise<SearchResult[]> {
  const apiKey = process.env.SERPAPI_KEY?.trim();
  if (!apiKey) {
    throw new SearchError(
      "SEARCH_NOT_CONFIGURED",
      503,
      "Web search isn't configured yet. Add SERPAPI_KEY in your Vercel project settings, then redeploy — or turn web search off and try again.",
      "missing SERPAPI_KEY",
    );
  }

  const url = new URL(`${resolveBaseUrl()}/search.json`);
  url.searchParams.set("engine", "google");
  url.searchParams.set("q", buildSearchQuery(query));
  url.searchParams.set("hl", "en");
  url.searchParams.set("gl", "us");
  url.searchParams.set("safe", "active");
  url.searchParams.set("api_key", apiKey);

  let response: Response;
  try {
    response = await fetch(url, {
      method: "GET",
      headers: { Accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch (error) {
    if (error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError")) {
      throw new SearchError(
        "SEARCH_TIMEOUT",
        504,
        "Web search took too long. Please try again, or turn web search off.",
        "request timed out",
      );
    }
    throw new SearchError(
      "SEARCH_UNREACHABLE",
      502,
      "Couldn't reach web search right now. Check your connection or turn web search off and try again.",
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
    throw new SearchError(
      "SEARCH_FAILED",
      502,
      "Web search returned an unexpected response. Turn it off and try again.",
      "response was not valid JSON",
    );
  }

  return extractResults(payload);
}
