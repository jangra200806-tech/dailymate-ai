import { generateText } from "./_lib/groq.js";
import { handleAiRequest, HttpError } from "./_lib/http.js";
import {
  TONES,
  WRITING_FIELD_LABELS,
  WRITING_MODES,
  buildWritingPrompt,
  type Tone,
  type WritingMode,
} from "./_lib/prompts.js";
import { isRecord, readEnum, readOptionalString, readString } from "./_lib/validate.js";

/**
 * POST /api/write — Writing Assistant.
 * Body: { mode, tone?, details, context? }
 * Returns: { text: string }
 */
export async function POST(request: Request): Promise<Response> {
  return handleAiRequest(request, { limitKey: "write", maxBytes: 32_000 }, async (body) => {
    if (!isRecord(body)) {
      throw new HttpError(400, "Request body must be a JSON object.", "VALIDATION");
    }

    const mode: WritingMode = readEnum(body.mode, WRITING_MODES, { label: "Writing type" });

    // Tone is not meaningful for grammar corrections, so it is optional there.
    const tone: Tone =
      mode === "grammar"
        ? "professional"
        : readEnum(body.tone, TONES, { label: "Tone", fallback: "professional" });

    const details = readString(body.details, {
      label: WRITING_FIELD_LABELS[mode],
      min: 5,
      max: 6000,
    });
    const context = readOptionalString(body.context, { label: "Extra context", max: 2000 });

    const { system, prompt } = buildWritingPrompt({ mode, tone, details, context });

    const text = await generateText({
      system,
      messages: [{ role: "user", content: prompt }],
      temperature: mode === "grammar" ? 0.3 : 0.75,
      maxOutputTokens: 4096,
    });

    return { text };
  });
}
