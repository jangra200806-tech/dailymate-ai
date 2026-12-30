import { generateText, type GeminiMessage } from "./_lib/gemini";
import { handleAiRequest, HttpError } from "./_lib/http";
import { buildChatSystemPrompt } from "./_lib/prompts";
import { isRecord } from "./_lib/validate";

const MAX_MESSAGES = 24;
const MAX_USER_CHARS = 4000;
const MAX_ASSISTANT_CHARS = 8000;

function validationError(message: string): HttpError {
  return new HttpError(400, message, "VALIDATION");
}

function readMessages(body: unknown): GeminiMessage[] {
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

  const messages: GeminiMessage[] = [];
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

/**
 * POST /api/chat — AI Chat Assistant.
 * Body: { messages: [{ role: "user" | "assistant", content: string }] }
 * Returns: { text: string }
 */
export async function POST(request: Request): Promise<Response> {
  return handleAiRequest(request, { limitKey: "chat", maxBytes: 128_000 }, async (body) => {
    const messages = readMessages(body);

    const text = await generateText({
      system: buildChatSystemPrompt(),
      messages,
      temperature: 0.7,
      maxOutputTokens: 4096,
    });

    return { text };
  });
}
