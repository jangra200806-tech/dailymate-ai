import { describe, expect, it } from "vitest";
import {
  CHAT_STORAGE_KEY,
  DEFAULT_CHAT_TITLE,
  MAX_TITLE_LENGTH,
  addMessageToConversation,
  createConversation,
  createEmptyChatState,
  createMessage,
  deleteConversationFromState,
  deriveTitle,
  getActiveConversation,
  parseChatState,
  sanitizeChatState,
  serializeChatState,
  sortConversations,
  type ChatState,
  type Conversation,
} from "@/lib/chat-store";

function makeConversation(overrides: Partial<Conversation> = {}): Conversation {
  return {
    id: "chat_1",
    title: "First chat",
    createdAt: 1_000,
    updatedAt: 1_000,
    messages: [],
    ...overrides,
  };
}

describe("ids and titles", () => {
  it("creates unique ids with the given prefix", () => {
    const a = createConversation(5);
    const b = createConversation(5);
    expect(a.id).toMatch(/^chat_/);
    expect(a.id).not.toBe(b.id);
    expect(a).toMatchObject({ title: DEFAULT_CHAT_TITLE, createdAt: 5, updatedAt: 5, messages: [] });

    const message = createMessage("user", "Hello", 7);
    expect(message).toMatchObject({ role: "user", content: "Hello", createdAt: 7 });
    expect(message.id).toMatch(/^msg_/);
    expect(createMessage("assistant", "Hi", 8).id).toMatch(/^reply_/);
  });

  it("attaches sanitised sources to assistant messages only", () => {
    const sourced = createMessage("assistant", "Answer", 9, [
      { title: "  Example  ", url: "https://example.com/a", snippet: " Details " },
      { title: "Unsafe", url: "javascript:alert(1)" },
    ]);
    expect(sourced.sources).toEqual([
      { title: "Example", url: "https://example.com/a", snippet: "Details" },
    ]);

    expect(createMessage("assistant", "No sources", 9).sources).toBeUndefined();
    expect(createMessage("assistant", "Only bad", 9, [{ title: "Bad", url: "ftp://x" }]).sources).toBeUndefined();
    expect(
      createMessage("user", "Hello", 9, [{ title: "Ignored", url: "https://example.com" }]).sources,
    ).toBeUndefined();
  });

  it("derives short titles from the first message", () => {
    expect(deriveTitle("  Plan   my\nweek  ")).toBe("Plan my week");
    expect(deriveTitle("   ")).toBe(DEFAULT_CHAT_TITLE);

    const long = "This is a very long first message that should definitely be shortened for the sidebar";
    const title = deriveTitle(long);
    expect(title.length).toBeLessThanOrEqual(MAX_TITLE_LENGTH);
    expect(title.endsWith("…")).toBe(true);
  });
});

describe("conversation mutations", () => {
  it("titles a conversation from its first user message only", () => {
    const base = createConversation(100);
    const withAssistantGreeting = addMessageToConversation(base, createMessage("assistant", "Welcome!", 110));
    expect(withAssistantGreeting.title).toBe(DEFAULT_CHAT_TITLE);
    expect(withAssistantGreeting.updatedAt).toBe(110);

    const withUser = addMessageToConversation(
      withAssistantGreeting,
      createMessage("user", "How do I start a blog?", 120),
    );
    expect(withUser.title).toBe("How do I start a blog?");
    expect(withUser.messages).toHaveLength(2);
    expect(withUser.updatedAt).toBe(120);

    const secondUser = addMessageToConversation(withUser, createMessage("user", "Another question", 130));
    expect(secondUser.title).toBe("How do I start a blog?");
    expect(secondUser.messages).toHaveLength(3);
    expect(withUser.messages).toHaveLength(2); // original not mutated
  });

  it("keeps updatedAt monotonic even for older timestamps", () => {
    const conversation = makeConversation({ updatedAt: 500 });
    const updated = addMessageToConversation(conversation, createMessage("user", "Hi", 100));
    expect(updated.updatedAt).toBe(500);
  });

  it("sorts conversations by most recently updated without mutating input", () => {
    const list = [
      makeConversation({ id: "a", updatedAt: 100 }),
      makeConversation({ id: "c", updatedAt: 300 }),
      makeConversation({ id: "b", updatedAt: 200 }),
    ];
    expect(sortConversations(list).map((c) => c.id)).toEqual(["c", "b", "a"]);
    expect(list.map((c) => c.id)).toEqual(["a", "c", "b"]);
  });

  it("finds the active conversation", () => {
    const state: ChatState = {
      conversations: [makeConversation({ id: "a" }), makeConversation({ id: "b" })],
      activeId: "b",
    };
    expect(getActiveConversation(state)?.id).toBe("b");
    expect(getActiveConversation({ ...state, activeId: null })).toBeUndefined();
    expect(getActiveConversation({ ...state, activeId: "missing" })).toBeUndefined();
  });

  it("deletes a conversation and clears activeId only when it was active", () => {
    const state: ChatState = {
      conversations: [makeConversation({ id: "a" }), makeConversation({ id: "b" })],
      activeId: "a",
    };
    const afterActiveDelete = deleteConversationFromState(state, "a");
    expect(afterActiveDelete.conversations.map((c) => c.id)).toEqual(["b"]);
    expect(afterActiveDelete.activeId).toBeNull();

    const afterOtherDelete = deleteConversationFromState(state, "b");
    expect(afterOtherDelete.conversations.map((c) => c.id)).toEqual(["a"]);
    expect(afterOtherDelete.activeId).toBe("a");
    expect(state.conversations).toHaveLength(2);
  });
});

describe("persistence sanitising", () => {
  it("returns an empty state for anything that is not a stored chat object", () => {
    expect(createEmptyChatState()).toEqual({ conversations: [], activeId: null });
    expect(sanitizeChatState(null)).toEqual({ conversations: [], activeId: null });
    expect(sanitizeChatState("nope")).toEqual({ conversations: [], activeId: null });
    expect(sanitizeChatState({ conversations: "nope" })).toEqual({ conversations: [], activeId: null });
    expect(parseChatState(null)).toEqual({ conversations: [], activeId: null });
    expect(parseChatState("{broken json")).toEqual({ conversations: [], activeId: null });
  });

  it("drops malformed conversations and messages and deduplicates ids", () => {
    const validMessage = {
      id: "m1",
      role: "user",
      content: "Hello",
      createdAt: 10,
      sources: [{ title: "Should be removed", url: "https://example.com/user" }],
    };
    const raw = {
      activeId: "valid",
      conversations: [
        null,
        { id: "no-messages", createdAt: 1, updatedAt: 2, messages: [] },
        {
          id: "valid",
          title: "  My saved chat  ",
          createdAt: 5,
          updatedAt: 20,
          messages: [
            validMessage,
            { ...validMessage }, // duplicate id
            { id: "bad-role", role: "system", content: "x", createdAt: 11 },
            { id: "blank", role: "user", content: "   ", createdAt: 12 },
            { id: "bad-time", role: "assistant", content: "Hi", createdAt: "yesterday" },
            {
              id: "m2",
              role: "assistant",
              content: "Hi there",
              createdAt: 15,
              sources: [
                { title: "  Source one  ", url: "https://example.com/one", snippet: " Useful " },
                { title: "Unsafe", url: "javascript:alert(1)", snippet: "drop me" },
                { title: "Duplicate", url: "https://example.com/one" },
              ],
            },
          ],
        },
        {
          id: "untitled",
          createdAt: 1,
          updatedAt: 3,
          messages: [{ id: "u1", role: "user", content: "Give me a title", createdAt: 2 }],
        },
        {
          id: "valid", // duplicate conversation id
          createdAt: 1,
          updatedAt: 999,
          messages: [{ id: "z", role: "user", content: "duplicate", createdAt: 1 }],
        },
      ],
    };

    const state = sanitizeChatState(raw);
    expect(state.activeId).toBe("valid");
    expect(state.conversations.map((c) => c.id)).toEqual(["valid", "untitled"]);

    const saved = state.conversations.find((c) => c.id === "valid");
    expect(saved?.title).toBe("My saved chat");
    expect(saved?.messages).toEqual([
      { id: "m1", role: "user", content: "Hello", createdAt: 10 },
      {
        id: "m2",
        role: "assistant",
        content: "Hi there",
        createdAt: 15,
        sources: [{ title: "Source one", url: "https://example.com/one", snippet: "Useful" }],
      },
    ]);

    const untitled = state.conversations.find((c) => c.id === "untitled");
    expect(untitled?.title).toBe("Give me a title");
  });

  it("falls back to a null activeId when the saved one is not valid", () => {
    const state = sanitizeChatState({
      activeId: "ghost",
      conversations: [
        {
          id: "real",
          createdAt: 1,
          updatedAt: 1,
          messages: [{ id: "m", role: "user", content: "hi", createdAt: 1 }],
        },
      ],
    });
    expect(state.activeId).toBeNull();
    expect(state.conversations).toHaveLength(1);
  });

  it("round-trips through serialize/parse, keeping sources, and uses the versioned storage key", () => {
    const withUser = addMessageToConversation(
      createConversation(1_000),
      createMessage("user", "Remember me", 1_001),
    );
    const conversation = addMessageToConversation(
      withUser,
      createMessage("assistant", "Saved reply", 1_002, [
        { title: "Saved source", url: "https://example.com/saved", snippet: "Still here" },
      ]),
    );
    const state: ChatState = { conversations: [conversation], activeId: conversation.id };
    const serialized = serializeChatState(state);
    expect(serialized).toContain("Saved source");
    const parsed = parseChatState(serialized);
    expect(parsed).toEqual(state);
    expect(CHAT_STORAGE_KEY).toBe("dailymate.chats.v1");
  });

  it("preserves the web-search flag on assistant messages across persistence", () => {
    const conversation = addMessageToConversation(
      createConversation(10),
      createMessage("user", "Search the web for AI news", 11),
    );
    const replied = addMessageToConversation(
      conversation,
      createMessage(
        "assistant",
        "Here are the latest headlines.",
        12,
        [{ title: "Example", url: "https://example.com/ai", snippet: "Snippet" }],
        true,
      ),
    );
    const state: ChatState = { conversations: [replied], activeId: replied.id };
    const parsed = parseChatState(serializeChatState(state));
    expect(parsed.conversations[0]?.messages[1]?.webSearch).toBe(true);
    expect(parsed.conversations[0]?.messages[0]?.webSearch).toBeUndefined();

    expect(createMessage("assistant", "From memory", 13, undefined, false).webSearch).toBeUndefined();
    expect(createMessage("user", "Question", 14, undefined, true).webSearch).toBeUndefined();
  });

  it("drops invalid web-search flags when restoring history", () => {
    const state = sanitizeChatState({
      conversations: [
        {
          id: "c1",
          title: "Web search",
          createdAt: 1,
          updatedAt: 2,
          messages: [
            { id: "m1", role: "user", content: "Search", createdAt: 1 },
            { id: "m2", role: "assistant", content: "Answer", createdAt: 2, webSearch: "yes" },
            { id: "m3", role: "assistant", content: "Answered", createdAt: 3, webSearch: true },
          ],
        },
      ],
      activeId: "c1",
    });
    const messages = state.conversations[0]?.messages ?? [];
    expect(messages[1]?.webSearch).toBeUndefined();
    expect(messages[2]?.webSearch).toBe(true);
  });
});
