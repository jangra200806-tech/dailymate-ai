import { useEffect, useRef, useState } from "react";
import {
  ArrowUp,
  CalendarRange,
  CircleAlert,
  Globe,
  Lightbulb,
  Lock,
  PenLine,
  RefreshCw,
  Sparkles,
  Square,
  type LucideIcon,
} from "lucide-react";
import type { ChatsController } from "@/hooks/useChats";
import type { ChatMessage } from "@/lib/chat-store";
import { cn } from "@/lib/cn";
import { formatClock, greetingForHour } from "@/lib/format";
import { getSourceDomain } from "@/lib/sources";
import { CopyButton } from "../ui/CopyButton";
import { Logo } from "../ui/Logo";
import { Markdown } from "../ui/Markdown";
import { TypingDots } from "../ui/TypingDots";

const MAX_MESSAGE_CHARS = 4000;
const EMPTY_MESSAGES: ChatMessage[] = [];

type Suggestion = {
  icon: LucideIcon;
  label: string;
  prompt: string;
  tint: string;
};

const SUGGESTIONS: readonly Suggestion[] = [
  {
    icon: Lightbulb,
    label: "Explain a tricky idea",
    tint: "bg-gold-soft text-gold",
    prompt:
      "Explain how large language models work in simple terms, using a real-world analogy and three common misconceptions to avoid.",
  },
  {
    icon: PenLine,
    label: "Draft a follow-up email",
    tint: "bg-accent-soft text-accent",
    prompt:
      "Write a short, friendly follow-up email to a client who hasn't replied to my proposal in a week. Ask if they have questions and suggest a quick call.",
  },
  {
    icon: CalendarRange,
    label: "Build a 7-day study plan",
    tint: "bg-brand-soft text-brand-ink",
    prompt:
      "Create a practical 7-day study plan for a beginner learning Python for 45 minutes a day. Give one clear goal and one small practice task for each day.",
  },
  {
    icon: Sparkles,
    label: "Polish a clumsy sentence",
    tint: "bg-success-soft text-success",
    prompt:
      'Rewrite this sentence to be clearer and more confident, and explain the biggest improvement in one sentence: "I just wanted to quickly reach out to see if maybe we could possibly discuss the project."',
  },
];

function ChatEmptyState({ onPick }: { onPick: (prompt: string) => void }) {
  const greeting = greetingForHour(new Date().getHours());

  return (
    <div className="mx-auto flex min-h-full w-full max-w-3xl flex-col items-center justify-center px-4 py-10 sm:px-6 sm:py-14">
      <h1 className="sr-only">AI Chat Assistant</h1>
      <div className="relative grid size-[72px] animate-fade-up place-items-center">
        <span className="absolute inset-0 rounded-[24px] border border-dashed border-success/35" />
        <span
          className="absolute inset-[7px] rounded-[18px] border border-success/25 bg-[linear-gradient(135deg,#12251e_0%,#0d1916_70%)] shadow-[0_18px_50px_-20px_rgba(79,168,138,0.5)]"
          aria-hidden="true"
        />
        <Logo size={44} className="relative rounded-xl bg-transparent text-success" />
      </div>
      <p
        className="mt-6 animate-fade-up text-[11px] font-bold uppercase tracking-[0.2em] text-accent"
        style={{ animationDelay: "60ms" }}
      >
        DailyMate AI · {greeting}
      </p>
      <h2
        className="mt-2 max-w-xl animate-fade-up text-center font-display text-[2.1rem] leading-[1.08] text-ink min-[380px]:text-[2.35rem] sm:text-[3.1rem]"
        style={{ animationDelay: "90ms" }}
      >
        What shall we <em className="italic text-accent">make of today?</em>
      </h2>
      <p
        className="mt-3 max-w-lg animate-fade-up text-center text-[15px] leading-relaxed text-ink-soft"
        style={{ animationDelay: "130ms" }}
      >
        Ask anything, think out loud, or start from an idea below. I&apos;m here for quick answers
        and big plans alike.
      </p>

      <div className="mt-8 grid w-full gap-3 sm:grid-cols-2">
        {SUGGESTIONS.map((suggestion, index) => {
          const Icon = suggestion.icon;
          return (
            <button
              key={suggestion.label}
              type="button"
              onClick={() => onPick(suggestion.prompt)}
              className={cn(
                "panel-card group flex animate-fade-up items-start gap-3 rounded-2xl border border-line bg-surface p-4 text-left shadow-soft transition-all duration-300 hover:-translate-y-0.5 active:scale-[0.99]",
                index % 2 === 0
                  ? "hover:border-accent/30 hover:shadow-glow-orange"
                  : "hover:border-success/30 hover:shadow-glow-emerald",
              )}
              style={{ animationDelay: `${170 + index * 55}ms` }}
            >
              <span
                className={cn(
                  "grid size-9 shrink-0 place-items-center rounded-xl transition-transform duration-300 group-hover:scale-105",
                  suggestion.tint,
                )}
              >
                <Icon size={17} aria-hidden="true" />
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-bold text-ink">{suggestion.label}</span>
                <span className="mt-1 line-clamp-2 block text-[13px] leading-relaxed text-ink-soft">
                  {suggestion.prompt}
                </span>
              </span>
            </button>
          );
        })}
      </div>

      <p className="mt-6 flex items-center gap-1.5 text-[11px] font-semibold text-muted">
        <Lock size={12} aria-hidden="true" />
        Conversations are saved only in this browser.
      </p>
    </div>
  );
}

function AssistantAvatar() {
  return (
    <div className="mt-0.5 hidden size-9 shrink-0 place-items-center rounded-2xl border border-success/20 bg-surface text-success shadow-soft sm:grid">
      <Logo size={26} className="rounded-lg bg-transparent text-success" />
    </div>
  );
}

function SourceList({ sources }: { sources: NonNullable<ChatMessage["sources"]> }) {
  return (
    <div className="mt-3 border-t border-line/80 pt-3">
      <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.12em] text-muted">
        <Globe size={12} aria-hidden="true" />
        Sources
      </p>
      <ol className="mt-2 grid gap-2">
        {sources.map((source, index) => (
          <li key={source.url} className="flex min-w-0 gap-2 text-[13px] leading-snug">
            <span className="shrink-0 pt-px font-bold text-accent">{index + 1}.</span>
            <div className="min-w-0">
              <a
                href={source.url}
                target="_blank"
                rel="noopener noreferrer nofollow"
                className="break-words font-semibold text-ink underline decoration-line-strong/80 underline-offset-2 transition hover:text-brand-ink hover:decoration-brand"
              >
                {source.title}
              </a>
              <span className="ml-1.5 whitespace-nowrap text-[11px] text-muted">
                {getSourceDomain(source.url)}
              </span>
              {source.snippet ? (
                <p className="mt-0.5 line-clamp-2 break-words text-xs leading-relaxed text-ink-soft">
                  {source.snippet}
                </p>
              ) : null}
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}

type MessageBubbleProps = {
  message: ChatMessage;
  canRegenerate: boolean;
  isReplying: boolean;
  onRegenerate: () => void;
};

function MessageBubble({ message, canRegenerate, isReplying, onRegenerate }: MessageBubbleProps) {
  if (message.role === "user") {
    return (
      <div className="flex animate-fade-up justify-end">
        <div className="user-bubble max-w-[88%] rounded-[24px] rounded-br-lg px-4 py-3 text-[15px] leading-relaxed text-on-brand shadow-pop sm:max-w-[80%] sm:px-5">
          <p className="whitespace-pre-wrap break-words">{message.content}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="ai-response-enter flex gap-3">
      <AssistantAvatar />
      <div className="min-w-0 flex-1">
        <div className="mb-1.5 flex items-center gap-2 sm:mb-2">
          <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-brand-ink">
            DailyMate
          </span>
          <span className="text-[11px] text-muted">{formatClock(message.createdAt)}</span>
        </div>
        <div className="panel-card rounded-[24px] rounded-tl-lg border border-line bg-surface px-4 py-3.5 shadow-soft sm:px-5 sm:py-4">
          <Markdown content={message.content} />
          {message.sources && message.sources.length > 0 ? (
            <SourceList sources={message.sources} />
          ) : null}
        </div>
        <div className="mt-1.5 flex flex-wrap items-center gap-1">
          <CopyButton text={message.content} label="Copy" />
          {canRegenerate ? (
            <button
              type="button"
              onClick={onRegenerate}
              disabled={isReplying}
              className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-semibold text-muted transition hover:bg-surface-2 hover:text-ink active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-transparent disabled:hover:text-muted"
            >
              <RefreshCw size={13} aria-hidden="true" />
              Regenerate
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}

function TypingRow({ label, searching }: { label: string; searching: boolean }) {
  return (
    <div className="flex animate-fade-in gap-3" role="status">
      <AssistantAvatar />
      <div className="min-w-0">
        <div className="mb-1.5 flex items-center gap-2 sm:mb-2">
          <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-brand-ink">
            DailyMate
          </span>
        </div>
        <div className="panel-card inline-flex max-w-full items-center gap-2.5 rounded-[24px] rounded-tl-lg border border-success/20 bg-surface px-4 py-3.5 text-ink-soft shadow-soft">
          {searching ? (
            <Globe size={15} className="shrink-0 text-accent" aria-hidden="true" />
          ) : (
            <TypingDots className="text-accent" />
          )}
          <span className="text-sm font-medium">{label}</span>
        </div>
      </div>
    </div>
  );
}

function ChatErrorRow({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="flex animate-fade-up gap-3" role="alert">
      <AssistantAvatar />
      <div className="min-w-0 flex-1">
        <div className="rounded-[24px] rounded-tl-lg border border-danger/25 bg-danger-soft/70 px-4 py-3.5 shadow-soft sm:px-5">
          <p className="flex items-center gap-2 text-sm font-bold text-ink">
            <CircleAlert size={16} className="text-danger" aria-hidden="true" />
            I couldn&apos;t finish that reply
          </p>
          <p className="mt-1.5 text-sm leading-relaxed text-ink-soft">{message}</p>
          <button
            type="button"
            onClick={onRetry}
            className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-ink px-3.5 py-2 text-xs font-bold text-canvas transition-all duration-200 hover:opacity-90 hover:shadow-glow-emerald active:scale-95"
          >
            <RefreshCw size={13} aria-hidden="true" />
            Try again
          </button>
        </div>
      </div>
    </div>
  );
}

type ComposerProps = {
  isReplying: boolean;
  webSearch: boolean;
  onToggleWebSearch: () => void;
  onSend: (text: string) => void;
  onStop: () => void;
};

function ChatComposer({
  isReplying,
  webSearch,
  onToggleWebSearch,
  onSend,
  onStop,
}: ComposerProps) {
  const [value, setValue] = useState("");
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 200)}px`;
  }, [value]);

  const submit = () => {
    const text = value.trim();
    if (!text || isReplying) return;
    onSend(text);
    setValue("");
    requestAnimationFrame(() => textareaRef.current?.focus());
  };

  return (
    <div className="shrink-0 border-t border-line/70 bg-canvas/85 backdrop-blur-xl">
      <div className="mx-auto w-full max-w-3xl px-4 pb-4 pt-3 sm:px-6 sm:pb-5">
        <form
          onSubmit={(event) => {
            event.preventDefault();
            submit();
          }}
          className="panel-card rounded-[26px] border border-line bg-surface p-2 shadow-lift transition-all duration-300 focus-within:border-brand/50 focus-within:shadow-glow-orange focus-within:ring-4 focus-within:ring-brand/10"
        >
          <div className="flex items-end gap-2 pl-2">
            <label htmlFor="chat-input" className="sr-only">
              Message DailyMate
            </label>
            <textarea
              id="chat-input"
              ref={textareaRef}
              rows={1}
              value={value}
              maxLength={MAX_MESSAGE_CHARS}
              onChange={(event) => setValue(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
                  event.preventDefault();
                  submit();
                }
              }}
              placeholder={
                webSearch ? "Ask DailyMate with live web search…" : "Message DailyMate…"
              }
              className="max-h-[200px] min-h-[44px] min-w-0 flex-1 resize-none bg-transparent py-3 text-[15px] leading-relaxed text-ink placeholder:text-muted focus:outline-none focus-visible:outline-none"
            />
            {isReplying ? (
              <button
                type="button"
                onClick={onStop}
                aria-label="Stop generating"
                title="Stop generating"
                className="grid size-11 shrink-0 place-items-center rounded-2xl border border-line-strong bg-surface-2 text-ink transition-all duration-200 hover:border-accent/50 hover:text-accent hover:shadow-glow-orange active:scale-95"
              >
                <Square size={13} fill="currentColor" aria-hidden="true" />
              </button>
            ) : (
              <button
                type="submit"
                disabled={!value.trim()}
                aria-label="Send message"
                title="Send message"
                className="grid size-11 shrink-0 place-items-center rounded-2xl bg-brand text-on-brand shadow-pop transition-all duration-200 hover:bg-brand-hover hover:shadow-glow-orange active:scale-95 disabled:bg-surface-2 disabled:text-muted disabled:shadow-none"
              >
                <ArrowUp size={19} strokeWidth={2.4} aria-hidden="true" />
              </button>
            )}
          </div>
          <div className="mt-1 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-t border-line/70 px-1.5 pb-0.5 pt-1.5">
            <button
              type="button"
              role="switch"
              aria-checked={webSearch}
              onClick={onToggleWebSearch}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-semibold transition active:scale-[0.97]",
                webSearch
                  ? "bg-brand-soft text-brand-ink"
                  : "text-muted hover:bg-surface-2 hover:text-ink",
              )}
            >
              <Globe size={14} aria-hidden="true" />
              Web search
              <span
                className={cn(
                  "ml-0.5 rounded px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide",
                  webSearch ? "bg-brand text-on-brand" : "bg-surface-2 text-muted",
                )}
              >
                {webSearch ? "On" : "Off"}
              </span>
            </button>
            <span className="text-[11px] text-muted">
              {webSearch
                ? "Live results via SerpAPI — sources will be shown."
                : "Optional live sources when you need fresh info."}
            </span>
          </div>
        </form>
        <p className="mt-2 text-center text-[11px] text-muted">
          Enter to send · Shift + Enter for a new line · DailyMate can make mistakes, so double-check
          important details.
        </p>
      </div>
    </div>
  );
}

export function ChatView({ chats }: { chats: ChatsController }) {
  const {
    activeConversation,
    isReplying,
    webSearchPending,
    regeneratingId,
    error,
    sendMessage,
    regenerate,
    retry,
    stop,
  } = chats;
  const [webSearch, setWebSearch] = useState(false);

  const messages = activeConversation?.messages ?? EMPTY_MESSAGES;
  const activeId = activeConversation?.id ?? "draft";
  const messageCount = messages.length;
  const lastMessageId = messages.at(-1)?.id ?? "";
  const lastMessage = messages.at(-1);
  const lastAssistantId = lastMessage?.role === "assistant" ? lastMessage.id : null;
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = scrollRef.current;
    if (!container) return;
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    container.scrollTo({
      top: container.scrollHeight,
      behavior: reduceMotion ? "auto" : "smooth",
    });
  }, [activeId, messageCount, lastMessageId, isReplying, error]);

  const typingLabel = webSearchPending
    ? "Searching the web and thinking…"
    : regeneratingId
      ? "Regenerating reply…"
      : "Thinking…";

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div
        ref={scrollRef}
        className="min-h-0 flex-1 overflow-y-auto"
        role={messages.length > 0 ? "log" : undefined}
        aria-label={messages.length > 0 ? "Chat messages" : undefined}
        aria-live="polite"
      >
        {messages.length === 0 ? (
          <ChatEmptyState onPick={(prompt) => sendMessage(prompt, { webSearch })} />
        ) : (
          <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 pb-6 pt-6 sm:px-6 sm:pt-8">
            <h1 className="sr-only">AI Chat Assistant</h1>
            {messages.map((message) => (
              <MessageBubble
                key={message.id}
                message={message}
                canRegenerate={message.id === lastAssistantId}
                isReplying={isReplying}
                onRegenerate={() => regenerate()}
              />
            ))}
            {isReplying ? (
              <TypingRow label={typingLabel} searching={webSearchPending} />
            ) : null}
            {error && !isReplying ? <ChatErrorRow message={error} onRetry={retry} /> : null}
          </div>
        )}
      </div>

      <ChatComposer
        isReplying={isReplying}
        webSearch={webSearch}
        onToggleWebSearch={() => setWebSearch((prev) => !prev)}
        onSend={(text) => sendMessage(text, { webSearch })}
        onStop={stop}
      />
    </div>
  );
}
