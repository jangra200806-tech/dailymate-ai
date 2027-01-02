import { Menu, Moon, SquarePen, Sun } from "lucide-react";
import type { Theme } from "@/hooks/useTheme";
import { ROUTE_META, type AppRoute } from "@/lib/navigation";

type Props = {
  route: AppRoute;
  sidebarOpen: boolean;
  theme: Theme;
  onMenu: () => void;
  onNewChat: () => void;
  onToggleTheme: () => void;
};

export function Topbar({ route, sidebarOpen, theme, onMenu, onNewChat, onToggleTheme }: Props) {
  const meta = ROUTE_META[route];

  return (
    <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center justify-between gap-3 border-b border-line/70 bg-canvas/75 px-4 shadow-[0_12px_32px_-26px_rgb(0_0_0_/_0.9)] backdrop-blur-xl sm:px-6 lg:px-8">
      <div className="flex min-w-0 items-center gap-3">
        <button
          type="button"
          onClick={onMenu}
          className="grid size-10 shrink-0 place-items-center rounded-xl border border-line bg-surface text-ink-soft shadow-soft transition-all duration-200 hover:border-success/35 hover:text-ink hover:shadow-glow-emerald lg:hidden"
          aria-label="Open navigation menu"
          aria-controls="app-sidebar"
          aria-expanded={sidebarOpen}
        >
          <Menu size={19} aria-hidden="true" />
        </button>
        <div className="min-w-0">
          <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-muted">{meta.eyebrow}</p>
          <p className="truncate text-[15px] font-bold text-ink">{meta.title}</p>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-2">
        <button
          type="button"
          onClick={onNewChat}
          className="hidden items-center gap-1.5 rounded-xl border border-line bg-surface px-3 py-2 text-[13px] font-semibold text-ink-soft shadow-soft transition-all duration-200 hover:border-accent/35 hover:bg-surface-2 hover:text-ink hover:shadow-glow-orange active:scale-95 sm:inline-flex"
        >
          <SquarePen size={15} aria-hidden="true" />
          New chat
        </button>
        <button
          type="button"
          onClick={onToggleTheme}
          className="grid size-10 place-items-center rounded-xl border border-line bg-surface text-ink-soft shadow-soft transition-all duration-200 hover:border-success/35 hover:bg-surface-2 hover:text-ink hover:shadow-glow-emerald active:scale-95"
          aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
          title={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
        >
          {theme === "dark" ? (
            <Sun size={17} aria-hidden="true" />
          ) : (
            <Moon size={17} aria-hidden="true" />
          )}
        </button>
      </div>
    </header>
  );
}
