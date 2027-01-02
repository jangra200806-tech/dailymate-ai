import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ApiError, isAbortError, requestChatReply } from "@/lib/api";
import type { ChatTurn } from "@/lib/ai-types";
import {
  CHAT_STORAGE_KEY,
  addMessageToConversation,
  createConversation,
  createEmptyChatState,
  createMessage,
  deleteConversationFromState,
  getActiveConversation,
  parseChatState,
  serializeChatState,
  sortConversations,
  type ChatState,
  type Conversation,
} from "@/lib/chat-store";

/** The API accepts at most 24 messages per request. */
const MAX_HISTORY_TURNS = 24;
const MAX_USER_CHARS = 4000;

type FailedAttempt = {
  turns: ChatTurn[];
  webSearch: boolean;
  replaceMessageId?: string;
};

type PendingMessage = {
  chatId: string;
  messageId: string;
  turns: ChatTurn[];
  webSearch: boolean;
};

type ReplyOptions = {
  webSearch?: boolean;
  replaceMessageId?: string;
  pendingMessageId?: string;
};

function readInitialState(): ChatState {
  try {
    return parseChatState(window.localStorage.getItem(CHAT_STORAGE_KEY));
  } catch {
    return createEmptyChatState();
  }
}

function toTurns(conversation: Conversation): ChatTurn[] {
  const clipped = conversation.messages.slice(-MAX_HISTORY_TURNS);
  while (clipped.length > 0 && clipped[0]?.role !== "user") clipped.shift();
  return clipped.map(({ role, content }) => ({ role, content }));
}

export function useChats() {
  const [state, setState] = useState<ChatState>(readInitialState);
  const [isReplying, setIsReplying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [webSearchPending, setWebSearchPending] = useState(false);
  const [regeneratingId, setRegeneratingId] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const busyRef = useRef(false);
  const failedAttemptRef = useRef<FailedAttempt | null>(null);
  const pendingRef = useRef<PendingMessage | null>(null);
  const initialStateRef = useRef<ChatState | null>(null);
  if (initialStateRef.current === null) initialStateRef.current = state;

  // Persist history to this browser only.
  useEffect(() => {
    try {
      window.localStorage.setItem(CHAT_STORAGE_KEY, serializeChatState(state));
    } catch {
      // Storage full or unavailable — the in-memory conversation still works.
    }
  }, [state]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  // Restoring a conversation can leave the last turn unanswered if a reply was
  // in flight. Offer a retry instead of a dangling user message.
  useEffect(() => {
    const active = getActiveConversation(initialStateRef.current!);
    const last = active?.messages.at(-1);
    if (active && last?.role === "user") {
      failedAttemptRef.current = { turns: toTurns(active), webSearch: false };
      setError("Your last message hasn't been answered. Try again or send a new message.");
    }
  }, []);

  const conversations = useMemo(() => sortConversations(state.conversations), [state.conversations]);
  const activeConversation = useMemo(() => getActiveConversation(state), [state]);

  const abortRequest = useCallback(() => {
    const controller = abortRef.current;
    if (!controller) return;
    abortRef.current = null;
    busyRef.current = false;
    controller.abort();
  }, []);

  const revertPendingUser = useCallback((pending: PendingMessage) => {
    setState((prev) => {
      const conversation = prev.conversations.find((item) => item.id === pending.chatId);
      if (!conversation) return prev;
      const last = conversation.messages.at(-1);
      if (!last || last.id !== pending.messageId || last.role !== "user") return prev;

      const messages = conversation.messages.slice(0, -1);
      if (messages.length === 0) {
        return {
          ...prev,
          conversations: prev.conversations.filter((item) => item.id !== pending.chatId),
          activeId: prev.activeId === pending.chatId ? null : prev.activeId,
        };
      }

      return {
        ...prev,
        conversations: prev.conversations.map((item) =>
          item.id === pending.chatId ? { ...item, messages } : item,
        ),
      };
    });
  }, []);

  /** Cancel any in-flight reply immediately so a new action can start right away. */
  const cancelActive = useCallback(
    (options: { revertPendingUser?: boolean; message?: string } = {}) => {
      abortRequest();
      const pending = pendingRef.current;
      if (options.revertPendingUser && pending) {
        pendingRef.current = null;
        revertPendingUser(pending);
      }
      failedAttemptRef.current = null;
      setIsReplying(false);
      setWebSearchPending(false);
      setRegeneratingId(null);
      setError(options.message ?? null);
    },
    [abortRequest, revertPendingUser],
  );

  const runReply = useCallback(
    async (chatId: string, turns: ChatTurn[], options: ReplyOptions = {}) => {
      if (busyRef.current) return;

      const webSearch = options.webSearch === true;
      const replaceMessageId = options.replaceMessageId;
      const pendingMessageId = options.pendingMessageId ?? null;
      if (!pendingMessageId) pendingRef.current = null;

      busyRef.current = true;
      const controller = new AbortController();
      abortRef.current = controller;
      failedAttemptRef.current = null;
      setError(null);
      setIsReplying(true);
      setWebSearchPending(webSearch);
      setRegeneratingId(replaceMessageId ?? null);

      try {
        const reply = await requestChatReply(turns, {
          signal: controller.signal,
          webSearch,
        });
        const assistantMessage = createMessage(
          "assistant",
          reply.text,
          Date.now(),
          reply.sources,
          webSearch,
        );

        if (
          pendingMessageId &&
          pendingRef.current?.chatId === chatId &&
          pendingRef.current.messageId === pendingMessageId
        ) {
          pendingRef.current = null;
        }

        setState((prev) => ({
          ...prev,
          conversations: prev.conversations.map((conversation) => {
            if (conversation.id !== chatId) return conversation;

            // Regenerating keeps the old reply visible until a new one succeeds.
            if (
              replaceMessageId &&
              conversation.messages.some(
                (message) => message.id === replaceMessageId && message.role === "assistant",
              )
            ) {
              return {
                ...conversation,
                updatedAt: Math.max(conversation.updatedAt, assistantMessage.createdAt),
                messages: conversation.messages.map((message) =>
                  message.id === replaceMessageId ? assistantMessage : message,
                ),
              };
            }

            return addMessageToConversation(conversation, assistantMessage);
          }),
        }));
      } catch (err) {
        if (isAbortError(err)) return;
        if (
          pendingMessageId &&
          pendingRef.current?.chatId === chatId &&
          pendingRef.current.messageId === pendingMessageId
        ) {
          pendingRef.current = null;
        }
        failedAttemptRef.current = {
          turns,
          webSearch,
          ...(replaceMessageId ? { replaceMessageId } : {}),
        };
        setError(err instanceof ApiError ? err.message : "Something went wrong. Please try again.");
      } finally {
        // Only the request that is still current may reset shared state. If the
        // user stopped or switched chats, cancelActive already cleaned up.
        if (abortRef.current === controller) {
          abortRef.current = null;
          busyRef.current = false;
          setIsReplying(false);
          setWebSearchPending(false);
          setRegeneratingId(null);
          if (
            pendingMessageId &&
            pendingRef.current?.chatId === chatId &&
            pendingRef.current.messageId === pendingMessageId
          ) {
            pendingRef.current = null;
          }
        }
      }
    },
    [],
  );

  const sendMessage = useCallback(
    (rawText: string, options?: { newChat?: boolean; webSearch?: boolean }) => {
      const text = rawText.trim().slice(0, MAX_USER_CHARS);
      if (!text || busyRef.current) return;

      const now = Date.now();
      const userMessage = createMessage("user", text, now);
      const active = getActiveConversation(state);
      const shouldCreate = !active || (options?.newChat === true && active.messages.length > 0);
      let base = shouldCreate ? createConversation(now) : active;
      if (!shouldCreate && base) {
        // A stopped or failed attempt can leave a trailing user message with no
        // reply. Replace it instead of stacking two user turns in one conversation.
        while (base.messages.at(-1)?.role === "user") {
          base = { ...base, messages: base.messages.slice(0, -1) };
        }
      }
      const updated = addMessageToConversation(base, userMessage);
      const turns = toTurns(updated);

      setState((prev) => {
        const exists = prev.conversations.some((conversation) => conversation.id === updated.id);
        return {
          activeId: updated.id,
          conversations: exists
            ? prev.conversations.map((c) => (c.id === updated.id ? updated : c))
            : [updated, ...prev.conversations],
        };
      });

      pendingRef.current = {
        chatId: updated.id,
        messageId: userMessage.id,
        turns,
        webSearch: options?.webSearch === true,
      };

      void runReply(updated.id, turns, {
        webSearch: options?.webSearch,
        pendingMessageId: userMessage.id,
      });
    },
    [runReply, state],
  );

  /** Ask the model for a different version of the latest assistant reply. */
  const regenerate = useCallback(
    (options?: { webSearch?: boolean }) => {
      if (busyRef.current) return;
      const active = getActiveConversation(state);
      if (!active) return;

      const last = active.messages.at(-1);
      if (!last || last.role !== "assistant") return;

      const prefix: Conversation = { ...active, messages: active.messages.slice(0, -1) };
      if (prefix.messages.at(-1)?.role !== "user") return;

      const turns = toTurns(prefix);
      if (turns.length === 0) return;

      // Regenerating keeps the original search setting unless the caller overrides it.
      const webSearch = options?.webSearch ?? last.webSearch === true;
      void runReply(active.id, turns, {
        webSearch,
        replaceMessageId: last.id,
      });
    },
    [runReply, state],
  );

  /** Resend the last failed request (including its web-search setting). */
  const retry = useCallback(() => {
    const attempt = failedAttemptRef.current;
    const chatId = state.activeId;
    if (!attempt || !chatId || busyRef.current) return;
    void runReply(chatId, attempt.turns, {
      webSearch: attempt.webSearch,
      replaceMessageId: attempt.replaceMessageId,
    });
  }, [runReply, state.activeId]);

  /** Stop the reply that is currently being generated. */
  const stop = useCallback(() => {
    const pending = pendingRef.current;
    const controller = abortRef.current;
    if (!controller && !pending) {
      failedAttemptRef.current = null;
      setError(null);
      return;
    }

    abortRequest();
    setIsReplying(false);
    setWebSearchPending(false);
    setRegeneratingId(null);

    if (pending) {
      pendingRef.current = null;
      failedAttemptRef.current = {
        turns: pending.turns,
        webSearch: pending.webSearch,
      };
      setError("Reply stopped. Try again or send a new message.");
    } else {
      failedAttemptRef.current = null;
      setError(null);
    }
  }, [abortRequest]);

  const newChat = useCallback(() => {
    cancelActive({ revertPendingUser: true });
    setState((prev) => ({ ...prev, activeId: null }));
  }, [cancelActive]);

  const openChat = useCallback(
    (id: string) => {
      if (id === state.activeId) return;

      cancelActive({ revertPendingUser: true });
      const conversation = state.conversations.find((item) => item.id === id);
      const last = conversation?.messages.at(-1);

      if (conversation && last?.role === "user") {
        failedAttemptRef.current = { turns: toTurns(conversation), webSearch: false };
        setError("Your last message hasn't been answered. Try again or send a new message.");
      } else {
        failedAttemptRef.current = null;
        setError(null);
      }

      setState((prev) => (conversation ? { ...prev, activeId: id } : prev));
    },
    [cancelActive, state.activeId, state.conversations],
  );

  const deleteChat = useCallback(
    (id: string) => {
      if (state.activeId === id) {
        cancelActive({ revertPendingUser: true });
      }
      setState((prev) => deleteConversationFromState(prev, id));
    },
    [cancelActive, state.activeId],
  );

  return {
    conversations,
    activeConversation,
    activeId: state.activeId,
    isReplying,
    webSearchPending,
    regeneratingId,
    error,
    sendMessage,
    regenerate,
    retry,
    stop,
    newChat,
    openChat,
    deleteChat,
  };
}

export type ChatsController = ReturnType<typeof useChats>;
