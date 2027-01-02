import { describe, expect, it } from "vitest";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";

const API_DIR = resolve(process.cwd(), "api");

function listApiFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const fullPath = join(directory, entry.name);
    return entry.isDirectory() ? listApiFiles(fullPath) : [fullPath];
  });
}

describe("API module imports", () => {
  it("resolves every relative import with an explicit .js extension", () => {
    const problems: string[] = [];

    for (const file of listApiFiles(API_DIR)) {
      if (!file.endsWith(".ts")) continue;

      const source = readFileSync(file, "utf8");
      const specifiers = [...source.matchAll(/\bfrom\s+["']([^"']+)["']/g)].map(
        (match) => match[1],
      );

      for (const specifier of specifiers) {
        if (!specifier.startsWith(".")) continue;
        if (/\.(json|svg|css|woff2?)$/.test(specifier)) continue;

        if (!specifier.endsWith(".js")) {
          problems.push(`${relative(process.cwd(), file)} -> ${specifier} (missing .js)`);
          continue;
        }

        const target = resolve(dirname(file), specifier.replace(/\.js$/, ".ts"));
        if (!existsSync(target)) {
          problems.push(`${relative(process.cwd(), file)} -> ${specifier} (target not found)`);
        }
      }
    }

    expect(problems).toEqual([]);
  });

  it("keeps every AI route on the Groq backend", () => {
    const problems: string[] = [];
    for (const route of ["chat.ts", "study.ts", "summarize.ts", "write.ts"]) {
      const source = readFileSync(join(API_DIR, route), "utf8");
      if (!/_lib\/http\.js/.test(source)) problems.push(`${route} does not use the shared AI helper`);
      if (/gemini/i.test(source)) problems.push(`${route} still references Gemini`);
    }

    const http = readFileSync(join(API_DIR, "_lib", "http.ts"), "utf8");
    if (!/groq\.js/.test(http)) problems.push("http.ts does not use the Groq client");
    if (existsSync(join(API_DIR, "_lib", "gemini.ts"))) problems.push("Gemini helper still exists");

    expect(problems).toEqual([]);
  });
});