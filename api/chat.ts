import { generateText, type ChatMessage } from "./_lib/groq.js";
import { handleAiRequest, HttpError } from "./_lib/http.js";
import {
  buildChatSystemPrompt,
  type ChatSearchContext,
} from "./_lib/prompts.js";
import { buildSearchQuery, searchWeb, type SearchResult } from "./_lib/serp.js";
import { isRecord } from "./_lib/validate.js";

const MAX_MESSAGES = 24;
const MAX_USER_CHARS = 4000;
const MAX_ASSISTANT_CHARS = 8000;

function validationError(message: string): HttpError {
  return new HttpError(400, message, "VALIDATION");
}

function readMessages(body: unknown): ChatMessage[] {
  if (!isRecord(body) || !Array.isArray(body.messages)) {
    throw validationError("Messages are required.");
  }
  if (body.messages.length === 0) {
    throw validationError("Send at least one message.");
  }
  if (body.messages.length > MAX_MESSAGES) {
    throw validationError(
      `Conversations can include at most ${MAX_MESSAGES} messages per request. Start a new chat to continue.`,
    );
  }

  const messages: ChatMessage[] = [];
  for (const item of body.messages) {
    if (!isRecord(item) || (item.role !== "user" && item.role !== "assistant") || typeof item.content !== "string") {
      throw validationError("Each message needs a valid role and text.");
    }
    const content = item.content.trim();
    if (!content) {
      throw validationError("Messages cannot be empty.");
    }
    const max = item.role === "user" ? MAX_USER_CHARS : MAX_ASSISTANT_CHARS;
    if (content.length > max) {
      throw validationError(
        `A ${item.role === "user" ? "message" : "reply"} is too long (limit ${max.toLocaleString("en-US")} characters).`,
      );
    }
    messages.push({ role: item.role, content });
  }

  if (messages.at(-1)?.role !== "user") {
    throw validationError("The last message must be from the user.");
  }

  return messages;
}

function readWebSearch(body: unknown): boolean {
  if (!isRecord(body) || body.webSearch === undefined) return false;
  if (typeof body.webSearch !== "boolean") {
    throw validationError("Web search must be true or false.");
  }
  return body.webSearch;
}

/**
 * POST /api/chat — AI Chat Assistant.
 * Body: { messages: [{ role: "user" | "assistant", content: string }], webSearch?: boolean }
 * Returns: { text: string, sources?: [{ title, url, snippet }] }
 */
export async function POST(request: Request): Promise<Response> {
  return handleAiRequest(request, { limitKey: "chat", maxBytes: 128_000 }, async (body) => {
    const messages = readMessages(body);
    const webSearch = readWebSearch(body);

    let sources: SearchResult[] | undefined;
    let search: ChatSearchContext | undefined;

    if (webSearch) {
      const query = buildSearchQuery(messages.at(-1)?.content ?? "");
      const results = await searchWeb(query);
      sources = results;
      search = { query, results };
    }

    const text = await generateText({
      system: buildChatSystemPrompt(new Date(), search),
      messages,
      temperature: 0.7,
      maxOutputTokens: 4096,
    });

    return sources ? { text, sources } : { text };
  });
}
