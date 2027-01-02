import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv, type Plugin } from "vite";

const API_ROUTES = new Set(["chat", "write", "study", "summarize"]);

/**
 * In production Vercel turns every file in /api into a serverless function.
 * `vite dev` doesn't know about that, so this tiny middleware forwards
 * /api/<route> requests to the same handlers for local development.
 */
function localApiPlugin(): Plugin {
  return {
    name: "dailymate-local-api",
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        if (!req.url) return next();

        const url = new URL(req.url, "http://localhost");
        const match = url.pathname.match(/^\/api\/([a-z]+)\/?$/);
        if (!match) return next();

        const route = match[1];

        if (!API_ROUTES.has(route)) {
          res.statusCode = 404;
          res.setHeader("Content-Type", "application/json; charset=utf-8");
          res.end(JSON.stringify({ error: "Not found.", code: "NOT_FOUND" }));
          return;
        }

        if (req.method !== "POST") {
          res.statusCode = 405;
          res.setHeader("Content-Type", "application/json; charset=utf-8");
          res.setHeader("Allow", "POST");
          res.end(JSON.stringify({ error: "Method not allowed. Use POST.", code: "METHOD_NOT_ALLOWED" }));
          return;
        }

        try {
          const mod = (await server.ssrLoadModule(`/api/${route}.ts`)) as {
            POST?: (request: Request) => Promise<Response>;
          };
          const handler = mod.POST;
          if (typeof handler !== "function") {
            res.statusCode = 404;
            res.end(JSON.stringify({ error: "Not found.", code: "NOT_FOUND" }));
            return;
          }

          const headers = new Headers();
          for (const [key, value] of Object.entries(req.headers)) {
            if (typeof value === "string") headers.set(key, value);
            else if (Array.isArray(value)) headers.set(key, value.join(", "));
          }

          const chunks: Buffer[] = [];
          for await (const chunk of req) {
            chunks.push(typeof chunk === "string" ? Buffer.from(chunk) : (chunk as Buffer));
          }

          const request = new Request(url.toString(), {
            method: "POST",
            headers,
            body: Buffer.concat(chunks),
          });

          const response = await handler(request);
          res.statusCode = response.status;
          response.headers.forEach((value, key) => res.setHeader(key, value));
          res.end(Buffer.from(await response.arrayBuffer()));
        } catch (error) {
          console.error(
            "[local-api] request failed:",
            error instanceof Error ? error.message : "unknown error",
          );
          res.statusCode = 500;
          res.setHeader("Content-Type", "application/json; charset=utf-8");
          res.end(JSON.stringify({ error: "Local API middleware error.", code: "LOCAL_API_ERROR" }));
        }
      });
    },
  };
}

export default defineConfig(({ mode }) => {
  // Make server-side env vars from .env / .env.local available through
  // process.env when API handlers run in the local dev middleware. These keys
  // are never exposed to the client bundle (no VITE_ prefix).
  const env = loadEnv(mode, process.cwd(), "");
  for (const key of [
    "GROQ_API_KEY",
    "GROQ_MODEL",
    "GROQ_BASE_URL",
    "SERPAPI_KEY",
    "SERPAPI_BASE_URL",
  ]) {
    if (env[key] && !process.env[key]) {
      process.env[key] = env[key];
    }
  }

  return {
    plugins: [react(), tailwindcss(), localApiPlugin()],
    resolve: {
      alias: {
        "@": fileURLToPath(new URL("./src", import.meta.url)),
      },
    },
    server: {
      port: 3000,
    },
    preview: {
      port: 4173,
    },
  };
});
