/** Shared request/response shapes for the /api endpoints. */

export type ChatRole = "user" | "assistant";

export type ChatTurn = {
  role: ChatRole;
  content: string;
};

export type ChatSource = {
  title: string;
  url: string;
  snippet?: string;
};

export type ChatReply = {
  text: string;
  sources: ChatSource[];
};

export type ChatRequestOptions = {
  webSearch?: boolean;
  signal?: AbortSignal;
};

export const WRITING_MODES = ["email", "application", "social", "blog", "grammar"] as const;
export type WritingMode = (typeof WRITING_MODES)[number];

export const TONES = ["professional", "friendly", "formal", "persuasive", "warm", "concise"] as const;
export type Tone = (typeof TONES)[number];

export type WritingPayload = {
  mode: WritingMode;
  tone?: Tone;
  details: string;
  context?: string;
};

export const STUDY_MODES = ["explain", "question", "notes", "practice", "mcq"] as const;
export type StudyMode = (typeof STUDY_MODES)[number];

export const STUDY_LEVELS = ["middle", "high", "college", "exam"] as const;
export type StudyLevel = (typeof STUDY_LEVELS)[number];

export type StudyPayload = {
  mode: StudyMode;
  level: StudyLevel;
  topic: string;
  context?: string;
  count?: number;
};

export const SUMMARY_FOCUS = ["both", "summary", "points", "notes"] as const;
export type SummaryFocus = (typeof SUMMARY_FOCUS)[number];

export type SummaryPayload = {
  text: string;
  focus: SummaryFocus;
};
