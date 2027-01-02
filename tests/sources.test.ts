import { describe, expect, it } from "vitest";
import { getSourceDomain, sanitizeSources } from "@/lib/sources";

describe("sanitizeSources", () => {
  it("returns an empty list for non-array input", () => {
    expect(sanitizeSources(undefined)).toEqual([]);
    expect(sanitizeSources(null)).toEqual([]);
    expect(sanitizeSources("https://example.com")).toEqual([]);
    expect(sanitizeSources({ title: "A", url: "https://example.com" })).toEqual([]);
  });

  it("keeps valid http(s) sources, cleans fields and dedupes by URL", () => {
    const result = sanitizeSources([
      null,
      "string",
      { title: "", url: "https://empty-title.example" },
      { title: "No URL" },
      { title: "Bad scheme", url: "javascript:alert(1)" },
      { title: "Data URL", url: "data:text/html,hi" },
      { title: "Broken", url: "not a url" },
      {
        title: "  First   source  ",
        url: "  https://example.com/a  ",
        snippet: "  Useful\n details  ",
      },
      { title: "Duplicate", url: "https://example.com/a", snippet: "dup" },
      { title: "Second source", url: "http://example.org/b", snippet: "   " },
    ]);

    expect(result).toEqual([
      { title: "First source", url: "https://example.com/a", snippet: "Useful details" },
      { title: "Second source", url: "http://example.org/b" },
    ]);
  });

  it("caps source count at six and field lengths", () => {
    const many = Array.from({ length: 9 }, (_, index) => ({
      title: `T${index}`,
      url: `https://example.com/${index}`,
    }));
    const capped = sanitizeSources(many);
    expect(capped).toHaveLength(6);
    expect(capped.map((source) => source.title)).toEqual(["T0", "T1", "T2", "T3", "T4", "T5"]);

    const [long] = sanitizeSources([
      {
        title: "T".repeat(300),
        url: "https://example.com/long",
        snippet: "S".repeat(500),
      },
    ]);
    expect(long?.title).toHaveLength(200);
    expect(long?.snippet).toHaveLength(400);
  });

  it("drops excessively long URLs", () => {
    const longUrl = `https://example.com/${"a".repeat(2100)}`;
    expect(sanitizeSources([{ title: "Too long", url: longUrl }])).toEqual([]);
  });
});

describe("getSourceDomain", () => {
  it("returns the hostname without www and handles invalid URLs", () => {
    expect(getSourceDomain("https://www.example.com/path?q=1")).toBe("example.com");
    expect(getSourceDomain("https://news.sub.example.org/story")).toBe("news.sub.example.org");
    expect(getSourceDomain("not a url")).toBe("");
  });
});
