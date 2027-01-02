import { generateText } from "./_lib/groq.js";
import { handleAiRequest, HttpError } from "./_lib/http.js";
import { SUMMARY_FOCUS, buildSummaryPrompt, type SummaryFocus } from "./_lib/prompts.js";
import { isRecord, readEnum, readString } from "./_lib/validate.js";

const MIN_TEXT_LENGTH = 30;
const MAX_TEXT_LENGTH = 15_000;

/**
 * POST /api/summarize — Text Summarizer.
 * Body: { text, focus? }
 * Returns: { text: string }
 */
export async function POST(request: Request): Promise<Response> {
  return handleAiRequest(request, { limitKey: "summarize", maxBytes: 80_000 }, async (body) => {
    if (!isRecord(body)) {
      throw new HttpError(400, "Request body must be a JSON object.", "VALIDATION");
    }

    const text = readString(body.text, {
      label: "Text to summarize",
      min: MIN_TEXT_LENGTH,
      max: MAX_TEXT_LENGTH,
    });
    const focus: SummaryFocus = readEnum(body.focus, SUMMARY_FOCUS, {
      label: "Summary style",
      fallback: "both",
    });

    const { system, prompt } = buildSummaryPrompt({ text, focus });

    const result = await generateText({
      system,
      messages: [{ role: "user", content: prompt }],
      temperature: 0.3,
      maxOutputTokens: 3072,
    });

    return { text: result };
  });
}
