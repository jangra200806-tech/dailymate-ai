import { MessageCircle, Plus, Sparkles, SquarePen, Trash2, X } from "lucide-react";
import type { Conversation } from "@/lib/chat-store";
import { cn } from "@/lib/cn";
import { NAV_ITEMS, type AppRoute } from "@/lib/navigation";
import { Brand } from "../ui/Logo";

type Props = {
  open: boolean;
  route: AppRoute;
  conversations: readonly Conversation[];
  activeChatId: string | null;
  onClose: () => void;
  onNavigate: (route: AppRoute) => void;
  onNewChat: () => void;
  onOpenChat: (id: string) => void;
  onDeleteChat: (id: string) => void;
};

export function Sidebar({
  open,
  route,
  conversations,
  activeChatId,
  onClose,
  onNavigate,
  onNewChat,
  onOpenChat,
  onDeleteChat,
}: Props) {
  return (
    <>
      {/* Mobile backdrop */}
      <div
        className={cn(
          "fixed inset-0 z-40 bg-black/65 backdrop-blur-sm transition-opacity duration-300 lg:hidden",
          open ? "opacity-100" : "pointer-events-none opacity-0",
        )}
        onClick={onClose}
        aria-hidden="true"
      />

      <aside
        id="app-sidebar"
        aria-label="Main navigation"
        className={cn(
          "sidebar-shell fixed inset-y-0 left-0 z-50 flex w-[280px] max-w-[86vw] flex-col border-r border-sidebar-line text-sidebar-ink shadow-[18px_0_60px_-36px_rgb(0_0_0_/_0.95)] transition-[transform,visibility] duration-300 ease-out lg:translate-x-0 lg:visible",
          open ? "visible translate-x-0 shadow-2xl" : "invisible -translate-x-full",
        )}
      >
        <div className="flex items-center justify-between px-5 pb-1 pt-5">
          <button
            type="button"
            onClick={() => {
              onNavigate("dashboard");
              onClose();
            }}
            className="rounded-xl transition-all duration-200 hover:opacity-95 hover:drop-shadow-[0_0_18px_rgb(255_138_76_/_0.25)] active:scale-[0.98]"
            aria-label="DailyMate AI — go to dashboard"
          >
            <Brand />
          </button>
          <button
            type="button"
            onClick={onClose}
            className="grid size-9 place-items-center rounded-xl text-sidebar-muted transition-all duration-200 hover:bg-sidebar-active hover:text-sidebar-ink lg:hidden"
            aria-label="Close navigation menu"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <div className="px-4 pb-2 pt-4">
          <button
            type="button"
            onClick={() => {
              onNewChat();
              onNavigate("chat");
              onClose();
            }}
            className="group flex w-full items-center justify-between gap-2 rounded-2xl border border-accent/30 bg-accent px-4 py-3 text-sm font-bold text-on-accent shadow-pop transition-all duration-200 hover:-translate-y-px hover:bg-accent-hover hover:shadow-glow-orange active:scale-[0.98]"
          >
            <span className="flex items-center gap-2">
              <SquarePen size={17} aria-hidden="true" />
              New chat
            </span>
            <span className="grid size-6 place-items-center rounded-lg bg-black/10 transition-transform duration-300 group-hover:rotate-90">
              <Plus size={15} aria-hidden="true" />
            </span>
          </button>
        </div>

        <div className="mt-2 flex-1 overflow-y-auto px-3 pb-4">
          <p className="px-3 pb-2 text-[10px] font-bold uppercase tracking-[0.18em] text-sidebar-muted/80">
            Workspace
          </p>
          <nav aria-label="Workspace">
            <ul className="space-y-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = route === item.route;
                return (
                  <li key={item.route}>
                    <button
                      type="button"
                      aria-current={active ? "page" : undefined}
                      onClick={() => {
                        onNavigate(item.route);
                        onClose();
                      }}
                      className={cn(
                        "group flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-[13.5px] font-semibold transition-all duration-200",
                        active
                          ? "bg-sidebar-active text-sidebar-ink shadow-[inset_2px_0_0_var(--accent)]"
                          : "text-sidebar-muted hover:translate-x-0.5 hover:bg-sidebar-active/60 hover:text-sidebar-ink",
                      )}
                    >
                      <Icon
                        size={17}
                        aria-hidden="true"
                        className={cn(
                          "transition-all duration-200",
                          active
                            ? "scale-105 text-accent drop-shadow-[0_0_10px_rgb(255_138_76_/_0.45)]"
                            : "opacity-80 group-hover:text-brand-ink group-hover:opacity-100",
                        )}
                      />
                      <span className="transition-transform duration-200 group-hover:translate-x-0.5">
                        {item.label}
                      </span>
                      {active ? (
                        <span
                          className="ml-auto size-1.5 rounded-full bg-accent shadow-[0_0_12px_rgb(255_138_76_/_0.85)]"
                          aria-hidden="true"
                        />
                      ) : null}
                    </button>
                  </li>
                );
              })}
            </ul>
          </nav>

          <div className="mt-6">
            <div className="flex items-center justify-between px-3 pb-2">
              <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-sidebar-muted/80">
                Recent chats
              </p>
              {conversations.length > 0 ? (
                <span className="rounded-full border border-sidebar-line bg-sidebar-active px-2 py-0.5 text-[10px] font-bold text-sidebar-muted">
                  {conversations.length}
                </span>
              ) : null}
            </div>

            {conversations.length === 0 ? (
              <p className="px-3 text-xs leading-relaxed text-sidebar-muted/80">
                Nothing here yet. Start a chat and it will be saved in this browser.
              </p>
            ) : (
              <ul className="space-y-0.5">
                {conversations.map((conversation) => {
                  const isActive = route === "chat" && activeChatId === conversation.id;
                  return (
                    <li
                      key={conversation.id}
                      className={cn(
                        "group flex items-center rounded-xl transition-all duration-200",
                        isActive
                          ? "bg-sidebar-active shadow-[inset_2px_0_0_var(--accent)]"
                          : "hover:bg-sidebar-active/60",
                      )}
                    >
                      <button
                        type="button"
                        aria-current={isActive ? "page" : undefined}
                        onClick={() => {
                          onOpenChat(conversation.id);
                          onNavigate("chat");
                          onClose();
                        }}
                        className={cn(
                          "flex min-w-0 flex-1 items-center gap-2.5 rounded-xl py-2 pl-3 text-left text-[13px] font-medium transition-all duration-200",
                          isActive
                            ? "text-sidebar-ink"
                            : "text-sidebar-muted group-hover:translate-x-0.5 group-hover:text-sidebar-ink",
                        )}
                      >
                        <MessageCircle
                          size={14}
                          aria-hidden="true"
                          className="shrink-0 text-sidebar-muted/80 transition-colors group-hover:text-brand-ink"
                        />
                        <span className="truncate">{conversation.title}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteChat(conversation.id)}
                        aria-label={`Delete chat: ${conversation.title}`}
                        title="Delete chat"
                        className="mr-1.5 grid size-7 shrink-0 place-items-center rounded-lg text-sidebar-muted opacity-70 transition-all duration-200 hover:bg-red-400/15 hover:text-red-300 focus-visible:opacity-100 sm:opacity-0 sm:group-hover:opacity-100"
                      >
                        <Trash2 size={13} aria-hidden="true" />
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>

        <div className="border-t border-sidebar-line px-5 py-4">
          <div className="flex items-center gap-3">
            <span className="grid size-9 shrink-0 place-items-center rounded-xl border border-success/15 bg-sidebar-2 text-accent shadow-[0_0_22px_-10px_rgb(255_138_76_/_0.55)]">
              <Sparkles size={16} aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="truncate text-[12.5px] font-bold text-sidebar-ink">Private by design</p>
              <p className="truncate text-[11px] text-sidebar-muted">
                Chats &amp; tasks stay in this browser
              </p>
            </div>
          </div>
        </div>
      </aside>
    </>
  );
}
