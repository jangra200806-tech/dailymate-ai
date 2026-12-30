import { useState } from "react";
import {
  ArrowRight,
  ArrowUp,
  Check,
  CircleCheck,
  Clock,
  ListTodo,
  MessageSquareText,
  Sparkles,
  type LucideIcon,
} from "lucide-react";
import type { ChatsController } from "@/hooks/useChats";
import type { TasksController } from "@/hooks/useTasks";
import { cn } from "@/lib/cn";
import { formatToday, greetingForHour, relativeTime } from "@/lib/format";
import { NAV_ITEMS, type AppRoute } from "@/lib/navigation";
import type { TaskPriority } from "@/lib/task-store";

type Props = {
  chats: ChatsController;
  tasks: TasksController;
  onNavigate: (route: AppRoute) => void;
  onAsk: (prompt: string) => void;
  onOpenChat: (id: string) => void;
};

const TOOL_DESCRIPTIONS: Record<AppRoute, string> = {
  dashboard: "Your day at a glance",
  chat: "Ask anything, anytime",
  writing: "Draft emails, applications, captions and blog posts — or polish grammar in seconds.",
  planner: "Capture tasks, rank them by priority and tick them off. Saved automatically in this browser.",
  study: "Get clear explanations, tidy study notes and practice questions tailored to your level.",
  summarize: "Paste a long article or set of notes and get a crisp summary with the key points pulled out.",
};

const PRIORITY_BADGE: Record<TaskPriority, string> = {
  high: "bg-danger-soft text-danger",
  medium: "bg-gold-soft text-gold",
  low: "bg-brand-soft text-brand-ink",
};

function StatCard({
  icon: Icon,
  label,
  value,
  tint,
  onClick,
}: {
  icon: LucideIcon;
  label: string;
  value: number;
  tint: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="group flex flex-col items-start gap-2 rounded-[22px] border border-line bg-surface p-4 text-left shadow-soft transition hover:-translate-y-0.5 hover:border-line-strong hover:shadow-lift sm:flex-row sm:items-center sm:gap-4 sm:p-5"
    >
      <span
        className={cn(
          "grid size-10 shrink-0 place-items-center rounded-xl transition-transform duration-300 group-hover:scale-105",
          tint,
        )}
      >
        <Icon size={18} aria-hidden="true" />
      </span>
      <span className="min-w-0">
        <span className="block text-2xl font-extrabold leading-none tracking-tight text-ink sm:text-[28px]">
          {value}
        </span>
        <span className="mt-1 block text-[10.5px] font-bold uppercase tracking-[0.12em] text-muted sm:text-[11px]">
          {label}
        </span>
      </span>
    </button>
  );
}

export function DashboardView({ chats, tasks, onNavigate, onAsk, onOpenChat }: Props) {
  const [quickAsk, setQuickAsk] = useState("");

  const greeting = greetingForHour(new Date().getHours());
  const recentChats = chats.conversations.slice(0, 4);
  const openTasks = tasks.tasks.filter((task) => !task.completed);
  const focusTasks = openTasks.slice(0, 4);
  const { stats } = tasks;
  const percent = stats.total === 0 ? 0 : Math.round((stats.completed / stats.total) * 100);

  const submitQuickAsk = () => {
    const text = quickAsk.trim();
    if (!text) return;
    setQuickAsk("");
    onAsk(text);
  };

  return (
    <div className="mx-auto w-full max-w-6xl px-4 pb-16 pt-7 sm:px-6 sm:pt-9 lg:px-8">
      <h1 className="sr-only">Dashboard</h1>

      {/* Hero */}
      <section className="relative animate-fade-up overflow-hidden rounded-[32px] border border-line bg-surface p-6 shadow-soft sm:p-8 lg:p-10">
        <span
          className="pointer-events-none absolute -right-16 -top-24 size-72 rounded-full bg-accent/12 blur-3xl"
          aria-hidden="true"
        />
        <span
          className="pointer-events-none absolute -bottom-24 left-1/4 size-64 rounded-full bg-brand/10 blur-3xl"
          aria-hidden="true"
        />
        <div className="relative">
          <p className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.18em] text-brand-ink">
            <Sparkles size={13} aria-hidden="true" />
            {formatToday()}
          </p>
          <h2 className="mt-3 max-w-2xl font-display text-[2.45rem] leading-[1.04] tracking-[-0.01em] text-ink sm:text-5xl lg:text-[3.4rem]">
            {greeting}.{" "}
            <em className="italic text-accent">What should we get done today?</em>
          </h2>
          <p className="mt-3 max-w-xl text-[15px] leading-relaxed text-ink-soft sm:text-base">
            One calm workspace for thinking, writing, planning and learning — powered by Google
            Gemini and shaped around your day.
          </p>

          <form
            onSubmit={(event) => {
              event.preventDefault();
              submitQuickAsk();
            }}
            className="mt-6 flex max-w-2xl items-center gap-2 rounded-[22px] border border-line bg-canvas/60 p-1.5 pl-4 shadow-soft transition focus-within:border-brand/60 focus-within:ring-4 focus-within:ring-brand/10"
          >
            <label htmlFor="quick-ask" className="sr-only">
              Ask DailyMate anything
            </label>
            <input
              id="quick-ask"
              value={quickAsk}
              onChange={(event) => setQuickAsk(event.target.value)}
              maxLength={4000}
              placeholder="Ask anything — plan my day, draft an email, explain a concept…"
              className="min-w-0 flex-1 bg-transparent py-2.5 text-[15px] text-ink placeholder:text-muted focus:outline-none focus-visible:outline-none"
            />
            <button
              type="submit"
              disabled={!quickAsk.trim()}
              aria-label="Ask DailyMate"
              className="inline-flex shrink-0 items-center gap-1.5 rounded-2xl bg-brand px-4 py-2.5 text-sm font-bold text-on-brand shadow-pop transition hover:bg-brand-hover active:scale-95 disabled:bg-surface-2 disabled:text-muted disabled:shadow-none"
            >
              <span className="hidden sm:inline">Ask DailyMate</span>
              <ArrowUp size={16} strokeWidth={2.4} aria-hidden="true" />
            </button>
          </form>
        </div>
      </section>

      {/* Stats */}
      <section
        aria-label="Workspace at a glance"
        className="mt-5 grid animate-fade-up grid-cols-3 gap-3 sm:gap-4"
        style={{ animationDelay: "70ms" }}
      >
        <StatCard
          icon={MessageSquareText}
          label="Conversations"
          value={chats.conversations.length}
          tint="bg-accent-soft text-accent"
          onClick={() => onNavigate("chat")}
        />
        <StatCard
          icon={ListTodo}
          label="Open tasks"
          value={stats.open}
          tint="bg-gold-soft text-gold"
          onClick={() => onNavigate("planner")}
        />
        <StatCard
          icon={CircleCheck}
          label="Completed"
          value={stats.completed}
          tint="bg-success-soft text-success"
          onClick={() => onNavigate("planner")}
        />
      </section>

      {/* Workspace tools */}
      <section className="mt-10" aria-labelledby="tools-heading">
        <div className="mb-4 flex items-end justify-between gap-3">
          <div>
            <h2 id="tools-heading" className="font-display text-[1.9rem] leading-none text-ink">
              Your workspace
            </h2>
            <p className="mt-2 text-sm text-ink-soft">Five everyday tools, one quiet place.</p>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {/* Featured AI Chat card */}
          <button
            type="button"
            onClick={() => onNavigate("chat")}
            className="group relative flex flex-col overflow-hidden rounded-[28px] border border-brand-hover bg-brand p-6 text-left text-on-brand shadow-lift transition duration-300 hover:-translate-y-0.5 sm:col-span-2 sm:p-7 xl:col-span-2"
          >
            <span
              className="pointer-events-none absolute -right-12 -top-16 size-56 rounded-full bg-accent/30 blur-3xl transition-transform duration-500 group-hover:scale-110"
              aria-hidden="true"
            />
            <span
              className="pointer-events-none absolute -bottom-20 -left-10 size-48 rounded-full bg-gold/15 blur-3xl"
              aria-hidden="true"
            />
            <div className="relative flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.16em]">
                <Sparkles size={12} aria-hidden="true" />
                Most loved
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.16em]">
                <MessageSquareText size={12} aria-hidden="true" />
                AI Chat
              </span>
            </div>
            <h3 className="relative mt-3 max-w-md font-display text-[2rem] leading-[1.05] sm:text-[2.4rem]">
              Think out loud with <em className="italic text-[#f6c3a0]">DailyMate.</em>
            </h3>
            <p className="relative mt-2 max-w-sm text-sm leading-relaxed text-on-brand/80">
              Brainstorm ideas, untangle problems, plan your week or learn something new — with real
              answers from Google Gemini and full conversation history.
            </p>
            <div className="relative mt-5 flex flex-wrap items-center gap-3">
              <span className="inline-flex items-center gap-1.5 rounded-xl bg-accent px-4 py-2.5 text-[13px] font-bold text-on-accent shadow-pop transition group-hover:bg-accent-hover">
                Start a conversation
                <ArrowRight
                  size={15}
                  aria-hidden="true"
                  className="transition-transform group-hover:translate-x-0.5"
                />
              </span>
              <span className="text-xs font-semibold text-on-brand/70">History stays in this browser</span>
            </div>

            {/* Decorative chat bubbles (desktop only) */}
            <div
              className="pointer-events-none absolute bottom-7 right-6 hidden w-52 flex-col gap-2 lg:flex"
              aria-hidden="true"
            >
              <div className="ml-auto max-w-full rounded-2xl rounded-br-md bg-[#fbf6ea] px-3 py-2 text-[12px] font-semibold text-brand shadow-soft">
                Plan my week around 3 big goals
              </div>
              <div className="max-w-full rounded-2xl rounded-bl-md border border-white/10 bg-white/10 px-3 py-2 text-[12px] leading-snug text-on-brand/90 backdrop-blur">
                Here&apos;s a realistic plan with deep-work blocks…
              </div>
            </div>
          </button>

          {/* Other tools */}
          {NAV_ITEMS.filter((item) => item.route !== "chat").map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.route}
                type="button"
                onClick={() => onNavigate(item.route)}
                className="group flex flex-col rounded-[28px] border border-line bg-surface p-5 text-left shadow-soft transition duration-300 hover:-translate-y-0.5 hover:border-line-strong hover:shadow-lift sm:p-6"
              >
                <div className="flex items-start justify-between gap-3">
                  <span
                    className={cn(
                      "grid size-11 place-items-center rounded-2xl transition-transform duration-300 group-hover:scale-105",
                      item.tint,
                    )}
                  >
                    <Icon size={19} aria-hidden="true" />
                  </span>
                  <span className="grid size-8 place-items-center rounded-full border border-line text-muted transition group-hover:border-brand group-hover:bg-brand group-hover:text-on-brand">
                    <ArrowRight size={15} aria-hidden="true" />
                  </span>
                </div>
                <h3 className="mt-4 text-[17px] font-extrabold tracking-tight text-ink">{item.label}</h3>
                <p className="mt-1 text-[13.5px] leading-relaxed text-ink-soft">
                  {TOOL_DESCRIPTIONS[item.route]}
                </p>
              </button>
            );
          })}
        </div>
      </section>

      {/* Recent chats + Today's focus */}
      <section className="mt-8 grid gap-5 lg:grid-cols-2">
        <div className="rounded-[28px] border border-line bg-surface p-5 shadow-soft sm:p-6">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-[17px] font-extrabold tracking-tight text-ink">Recent conversations</h2>
            <button
              type="button"
              onClick={() => onNavigate("chat")}
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-bold text-brand-ink transition hover:bg-surface-2"
            >
              Open chat
              <ArrowRight size={13} aria-hidden="true" />
            </button>
          </div>

          {recentChats.length === 0 ? (
            <div className="mt-4 flex flex-col items-center rounded-2xl border border-dashed border-line px-5 py-8 text-center">
              <span className="grid size-11 place-items-center rounded-2xl bg-surface-2 text-muted">
                <MessageSquareText size={19} aria-hidden="true" />
              </span>
              <p className="mt-3 text-sm font-bold text-ink">No conversations yet</p>
              <p className="mt-1 max-w-xs text-xs leading-relaxed text-muted">
                Ask your first question and it will show up here — only in this browser.
              </p>
              <button
                type="button"
                onClick={() => onNavigate("chat")}
                className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-brand px-3.5 py-2 text-xs font-bold text-on-brand transition hover:bg-brand-hover active:scale-95"
              >
                Start a chat
                <ArrowRight size={13} aria-hidden="true" />
              </button>
            </div>
          ) : (
            <ul className="mt-3 space-y-1">
              {recentChats.map((conversation) => (
                <li key={conversation.id}>
                  <button
                    type="button"
                    onClick={() => onOpenChat(conversation.id)}
                    className="group flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left transition hover:bg-surface-2"
                  >
                    <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-accent-soft text-accent">
                      <MessageSquareText size={16} aria-hidden="true" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-bold text-ink">
                        {conversation.title}
                      </span>
                      <span className="mt-0.5 flex items-center gap-1.5 text-[11px] text-muted">
                        <Clock size={11} aria-hidden="true" />
                        {relativeTime(conversation.updatedAt)} · {conversation.messages.length}{" "}
                        {conversation.messages.length === 1 ? "message" : "messages"}
                      </span>
                    </span>
                    <ArrowRight
                      size={15}
                      aria-hidden="true"
                      className="shrink-0 text-muted opacity-0 transition group-hover:translate-x-0.5 group-hover:opacity-100"
                    />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="rounded-[28px] border border-line bg-surface p-5 shadow-soft sm:p-6">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-[17px] font-extrabold tracking-tight text-ink">Today&apos;s focus</h2>
            <button
              type="button"
              onClick={() => onNavigate("planner")}
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-bold text-brand-ink transition hover:bg-surface-2"
            >
              Open planner
              <ArrowRight size={13} aria-hidden="true" />
            </button>
          </div>

          <div className="mt-4 flex items-center gap-3">
            <div
              className="h-2 flex-1 overflow-hidden rounded-full bg-surface-2"
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={percent}
              aria-label="Task completion"
            >
              <div
                className="h-full rounded-full bg-gradient-to-r from-brand to-accent transition-[width] duration-500"
                style={{ width: `${percent}%` }}
              />
            </div>
            <span className="shrink-0 text-xs font-bold text-ink-soft">
              {stats.completed}/{stats.total} done
            </span>
          </div>

          {focusTasks.length === 0 ? (
            <div className="mt-4 flex flex-col items-center rounded-2xl border border-dashed border-line px-5 py-8 text-center">
              <span className="grid size-11 place-items-center rounded-2xl bg-success-soft text-success">
                <CircleCheck size={19} aria-hidden="true" />
              </span>
              <p className="mt-3 text-sm font-bold text-ink">
                {stats.total === 0 ? "No tasks for today yet" : "Everything is done"}
              </p>
              <p className="mt-1 max-w-xs text-xs leading-relaxed text-muted">
                {stats.total === 0
                  ? "Add your first task and DailyMate will keep it safe in this browser."
                  : "Beautiful work. Add another task whenever you're ready."}
              </p>
              <button
                type="button"
                onClick={() => onNavigate("planner")}
                className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-brand px-3.5 py-2 text-xs font-bold text-on-brand transition hover:bg-brand-hover active:scale-95"
              >
                {stats.total === 0 ? "Add a task" : "Open planner"}
                <ArrowRight size={13} aria-hidden="true" />
              </button>
            </div>
          ) : (
            <ul className="mt-3 space-y-2">
              {focusTasks.map((task) => (
                <li
                  key={task.id}
                  className="flex items-center gap-3 rounded-2xl border border-line bg-canvas/40 px-3 py-2.5"
                >
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={false}
                    aria-label={`Mark "${task.title}" as complete`}
                    onClick={() => tasks.toggle(task.id)}
                    className="grid size-5 shrink-0 place-items-center rounded-md border-2 border-line-strong text-transparent transition hover:border-brand hover:text-brand active:scale-90"
                  >
                    <Check size={13} strokeWidth={3} aria-hidden="true" />
                  </button>
                  <span className="min-w-0 flex-1 truncate text-sm font-medium text-ink">
                    {task.title}
                  </span>
                  <span
                    className={cn(
                      "shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider",
                      PRIORITY_BADGE[task.priority],
                    )}
                  >
                    {task.priority}
                  </span>
                </li>
              ))}
              {openTasks.length > focusTasks.length ? (
                <li className="pt-1 text-center text-xs font-semibold text-muted">
                  +{openTasks.length - focusTasks.length} more in the planner
                </li>
              ) : null}
            </ul>
          )}
        </div>
      </section>
    </div>
  );
}
