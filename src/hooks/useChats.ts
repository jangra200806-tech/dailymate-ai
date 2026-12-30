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

  const abortRef = useRef<AbortController | null>(null);
  const busyRef = useRef(false);
  const failedTurnsRef = useRef<ChatTurn[] | null>(null);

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

  const conversations = useMemo(() => sortConversations(state.conversations), [state.conversations]);
  const activeConversation = useMemo(() => getActiveConversation(state), [state]);

  /** Cancel any in-flight reply immediately so a new action can start right away. */
  const cancelActive = useCallback(() => {
    const controller = abortRef.current;
    if (controller) {
      abortRef.current = null;
      busyRef.current = false;
      controller.abort();
    }
    failedTurnsRef.current = null;
    setIsReplying(false);
  }, []);

  const runReply = useCallback(async (chatId: string, turns: ChatTurn[]) => {
    if (busyRef.current) return;

    busyRef.current = true;
    const controller = new AbortController();
    abortRef.current = controller;
    failedTurnsRef.current = null;
    setError(null);
    setIsReplying(true);

    try {
      const text = await requestChatReply(turns, controller.signal);
      const assistantMessage = createMessage("assistant", text);
      setState((prev) => ({
        ...prev,
        conversations: prev.conversations.map((conversation) =>
          conversation.id === chatId
            ? addMessageToConversation(conversation, assistantMessage)
            : conversation,
        ),
      }));
    } catch (err) {
      if (isAbortError(err)) return;
      failedTurnsRef.current = turns;
      setError(err instanceof ApiError ? err.message : "Something went wrong. Please try again.");
    } finally {
      // Only the request that is still current may reset shared state. If the
      // user stopped or switched chats, cancelActive already cleaned up.
      if (abortRef.current === controller) {
        abortRef.current = null;
        busyRef.current = false;
        setIsReplying(false);
      }
    }
  }, []);

  const sendMessage = useCallback(
    (rawText: string, options?: { newChat?: boolean }) => {
      const text = rawText.trim().slice(0, MAX_USER_CHARS);
      if (!text || busyRef.current) return;

      const now = Date.now();
      const userMessage = createMessage("user", text, now);
      const active = getActiveConversation(state);
      const shouldCreate = !active || (options?.newChat === true && active.messages.length > 0);
      const base = shouldCreate ? createConversation(now) : active;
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

      void runReply(updated.id, turns);
    },
    [runReply, state],
  );

  /** Resend the last user message after an error. */
  const retry = useCallback(() => {
    const turns = failedTurnsRef.current;
    const chatId = state.activeId;
    if (!turns || !chatId || busyRef.current) return;
    void runReply(chatId, turns);
  }, [runReply, state.activeId]);

  /** Stop the reply that is currently being generated. */
  const stop = useCallback(() => {
    cancelActive();
    setError(null);
  }, [cancelActive]);

  const newChat = useCallback(() => {
    cancelActive();
    setError(null);
    setState((prev) => ({ ...prev, activeId: null }));
  }, [cancelActive]);

  const openChat = useCallback(
    (id: string) => {
      cancelActive();
      setError(null);
      setState((prev) =>
        prev.conversations.some((conversation) => conversation.id === id)
          ? { ...prev, activeId: id }
          : prev,
      );
    },
    [cancelActive],
  );

  const deleteChat = useCallback(
    (id: string) => {
      if (state.activeId === id) {
        cancelActive();
        setError(null);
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
    error,
    sendMessage,
    retry,
    stop,
    newChat,
    openChat,
    deleteChat,
  };
}

export type ChatsController = ReturnType<typeof useChats>;
