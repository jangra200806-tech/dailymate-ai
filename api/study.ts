import { generateText } from "./_lib/groq.js";
import { handleAiRequest, HttpError } from "./_lib/http.js";
import {
  STUDY_LEVELS,
  STUDY_MODES,
  buildStudyPrompt,
  type StudyLevel,
  type StudyMode,
} from "./_lib/prompts.js";
import { isRecord, readEnum, readInteger, readOptionalString, readString } from "./_lib/validate.js";

/**
 * POST /api/study — Study Helper.
 * Body: { mode, level?, topic, context?, count? }
 * Returns: { text: string }
 */
export async function POST(request: Request): Promise<Response> {
  return handleAiRequest(request, { limitKey: "study", maxBytes: 48_000 }, async (body) => {
    if (!isRecord(body)) {
      throw new HttpError(400, "Request body must be a JSON object.", "VALIDATION");
    }

    const mode: StudyMode = readEnum(body.mode, STUDY_MODES, { label: "Study mode" });
    const level: StudyLevel = readEnum(body.level, STUDY_LEVELS, {
      label: "Study level",
      fallback: "high",
    });

    const topic = readString(body.topic, {
      label:
        mode === "question"
          ? "Study question"
          : mode === "mcq"
            ? "MCQ topic"
            : mode === "practice"
              ? "Practice topic"
              : "Topic",
      min: 3,
      max: 4000,
    });
    const context = readOptionalString(body.context, { label: "Course context", max: 4000 });

    const count =
      mode === "practice" || mode === "mcq"
        ? readInteger(body.count, { label: "Number of questions", min: 3, max: 10, fallback: 6 })
        : undefined;

    const { system, prompt } = buildStudyPrompt({ mode, level, topic, context, count });

    const text = await generateText({
      system,
      messages: [{ role: "user", content: prompt }],
      temperature: 0.5,
      maxOutputTokens: 4096,
    });

    return { text };
  });
}
