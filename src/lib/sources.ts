import type { ChatSource } from "./ai-types";

const MAX_SOURCES = 6;
const MAX_TITLE_CHARS = 200;
const MAX_SNIPPET_CHARS = 400;
const MAX_URL_CHARS = 2048;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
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

/**
 * Keep only safe, well-formed http(s) sources. Used for both fresh API
 * responses and chat history restored from browser storage.
 */
export function sanitizeSources(value: unknown): ChatSource[] {
  if (!Array.isArray(value)) return [];

  const seen = new Set<string>();
  const sources: ChatSource[] = [];

  for (const item of value) {
    if (sources.length >= MAX_SOURCES) break;
    if (!isRecord(item)) continue;
    if (typeof item.title !== "string" || typeof item.url !== "string") continue;

    const title = item.title.replace(/\s+/g, " ").trim().slice(0, MAX_TITLE_CHARS);
    const url = item.url.trim();
    if (!title || !isHttpUrl(url) || seen.has(url)) continue;

    const snippet =
      typeof item.snippet === "string"
        ? item.snippet.replace(/\s+/g, " ").trim().slice(0, MAX_SNIPPET_CHARS)
        : "";

    seen.add(url);
    sources.push(snippet ? { title, url, snippet } : { title, url });
  }

  return sources;
}

/** Short, readable hostname for displaying a source link. */
export function getSourceDomain(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./i, "");
  } catch {
    return "";
  }
}
