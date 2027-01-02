import type { ChatRole, ChatSource } from "./ai-types";
import { createId } from "./format";
import { sanitizeSources } from "./sources";

export type ChatMessage = {
  id: string;
  role: ChatRole;
  content: string;
  createdAt: number;
  /** Web sources cited by an assistant reply when web search was used. */
  sources?: ChatSource[];
  /** Whether the reply was produced with web search, used when regenerating. */
  webSearch?: boolean;
};

export type Conversation = {
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  messages: ChatMessage[];
};

export type ChatState = {
  conversations: Conversation[];
  activeId: string | null;
};

export const CHAT_STORAGE_KEY = "dailymate.chats.v1";
export const DEFAULT_CHAT_TITLE = "New chat";
export const MAX_TITLE_LENGTH = 44;

export function createEmptyChatState(): ChatState {
  return { conversations: [], activeId: null };
}

export function createConversation(now = Date.now()): Conversation {
  return {
    id: createId("chat"),
    title: DEFAULT_CHAT_TITLE,
    createdAt: now,
    updatedAt: now,
    messages: [],
  };
}

export function createMessage(
  role: ChatRole,
  content: string,
  now = Date.now(),
  sources?: readonly ChatSource[],
  webSearch?: boolean,
): ChatMessage {
  const cleanSources = role === "assistant" ? sanitizeSources(sources) : [];
  return {
    id: createId(role === "user" ? "msg" : "reply"),
    role,
    content,
    createdAt: now,
    ...(cleanSources.length > 0 ? { sources: cleanSources } : {}),
    ...(role === "assistant" && webSearch === true ? { webSearch: true } : {}),
  };
}

/** Turn the first user message into a short, readable conversation title. */
export function deriveTitle(text: string): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (!clean) return DEFAULT_CHAT_TITLE;
  if (clean.length <= MAX_TITLE_LENGTH) return clean;
  return `${clean.slice(0, MAX_TITLE_LENGTH - 1).trimEnd()}…`;
}

export function sortConversations(conversations: readonly Conversation[]): Conversation[] {
  return [...conversations].sort((a, b) => b.updatedAt - a.updatedAt);
}

export function getActiveConversation(state: ChatState): Conversation | undefined {
  if (!state.activeId) return undefined;
  return state.conversations.find((conversation) => conversation.id === state.activeId);
}

export function addMessageToConversation(conversation: Conversation, message: ChatMessage): Conversation {
  const hasUserMessage = conversation.messages.some((m) => m.role === "user");
  const shouldTitle = message.role === "user" && !hasUserMessage;

  return {
    ...conversation,
    title: shouldTitle ? deriveTitle(message.content) : conversation.title,
    updatedAt: Math.max(conversation.updatedAt, message.createdAt),
    messages: [...conversation.messages, message],
  };
}

export function deleteConversationFromState(state: ChatState, id: string): ChatState {
  return {
    conversations: state.conversations.filter((conversation) => conversation.id !== id),
    activeId: state.activeId === id ? null : state.activeId,
  };
}

/* -------------------------------------------------------------------------- */
/* Persistence helpers                                                        */
/* -------------------------------------------------------------------------- */

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readTimestamp(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? value : null;
}

function sanitizeMessage(value: unknown): ChatMessage | null {
  if (!isRecord(value)) return null;
  if (typeof value.id !== "string" || !value.id) return null;
  if (value.role !== "user" && value.role !== "assistant") return null;
  if (typeof value.content !== "string" || !value.content.trim()) return null;
  const createdAt = readTimestamp(value.createdAt);
  if (createdAt === null) return null;

  const sources = value.role === "assistant" ? sanitizeSources(value.sources) : [];
  const webSearch = value.role === "assistant" && value.webSearch === true;
  return {
    id: value.id,
    role: value.role,
    content: value.content,
    createdAt,
    ...(sources.length > 0 ? { sources } : {}),
    ...(webSearch ? { webSearch: true } : {}),
  };
}

function sanitizeConversation(value: unknown): Conversation | null {
  if (!isRecord(value)) return null;
  if (typeof value.id !== "string" || !value.id) return null;

  const createdAt = readTimestamp(value.createdAt);
  const updatedAt = readTimestamp(value.updatedAt);
  if (createdAt === null || updatedAt === null || !Array.isArray(value.messages)) return null;

  const seen = new Set<string>();
  const messages: ChatMessage[] = [];
  for (const item of value.messages) {
    const message = sanitizeMessage(item);
    if (message && !seen.has(message.id)) {
      seen.add(message.id);
      messages.push(message);
    }
  }

  // Empty drafts are not worth restoring.
  if (messages.length === 0) return null;

  const firstUserMessage = messages.find((message) => message.role === "user");
  const title =
    typeof value.title === "string" && value.title.trim()
      ? value.title.trim().slice(0, 80)
      : firstUserMessage
        ? deriveTitle(firstUserMessage.content)
        : DEFAULT_CHAT_TITLE;

  return { id: value.id, title, createdAt, updatedAt, messages };
}

/** Validate unknown parsed JSON and return a safe chat state. */
export function sanitizeChatState(value: unknown): ChatState {
  if (!isRecord(value) || !Array.isArray(value.conversations)) {
    return createEmptyChatState();
  }

  const seen = new Set<string>();
  const conversations: Conversation[] = [];
  for (const item of value.conversations) {
    const conversation = sanitizeConversation(item);
    if (conversation && !seen.has(conversation.id)) {
      seen.add(conversation.id);
      conversations.push(conversation);
    }
  }

  const activeId =
    typeof value.activeId === "string" && seen.has(value.activeId) ? value.activeId : null;

  return { conversations: sortConversations(conversations), activeId };
}

export function parseChatState(raw: string | null): ChatState {
  if (!raw) return createEmptyChatState();
  try {
    return sanitizeChatState(JSON.parse(raw) as unknown);
  } catch {
    return createEmptyChatState();
  }
}

export function serializeChatState(state: ChatState): string {
  return JSON.stringify(state);
}
