import { useCallback, useEffect, useState } from "react";
import { ChatView } from "@/components/chat/ChatView";
import { DashboardView } from "@/components/dashboard/DashboardView";
import { Sidebar } from "@/components/layout/Sidebar";
import { Topbar } from "@/components/layout/Topbar";
import { PlannerView } from "@/components/planner/PlannerView";
import { StudyView } from "@/components/study/StudyView";
import { SummarizerView } from "@/components/summarize/SummarizerView";
import { WritingView } from "@/components/writing/WritingView";
import { useChats } from "@/hooks/useChats";
import { useHashRoute } from "@/hooks/useHashRoute";
import { useTasks } from "@/hooks/useTasks";
import { useTheme } from "@/hooks/useTheme";
import { cn } from "@/lib/cn";
import type { AppRoute } from "@/lib/navigation";

export default function App() {
  const { route, navigate } = useHashRoute();
  const { theme, toggleTheme } = useTheme();
  const chats = useChats();
  const tasks = useTasks();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const { newChat, openChat, deleteChat, sendMessage } = chats;

  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [route]);

  // While the mobile drawer is open: close on Escape and lock page scroll.
  useEffect(() => {
    if (!sidebarOpen) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setSidebarOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    return () => {
      window.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [sidebarOpen]);

  const handleNavigate = useCallback(
    (next: AppRoute) => {
      navigate(next);
      setSidebarOpen(false);
    },
    [navigate],
  );

  const handleNewChat = useCallback(() => {
    newChat();
    navigate("chat");
    setSidebarOpen(false);
  }, [navigate, newChat]);

  const handleOpenChat = useCallback(
    (id: string) => {
      openChat(id);
      navigate("chat");
      setSidebarOpen(false);
    },
    [navigate, openChat],
  );

  const handleAsk = useCallback(
    (prompt: string) => {
      navigate("chat");
      sendMessage(prompt, { newChat: true });
      setSidebarOpen(false);
    },
    [navigate, sendMessage],
  );

  const view = (() => {
    switch (route) {
      case "chat":
        return <ChatView chats={chats} />;
      case "writing":
        return <WritingView />;
      case "planner":
        return <PlannerView tasks={tasks} />;
      case "study":
        return <StudyView />;
      case "summarize":
        return <SummarizerView />;
      case "dashboard":
      default:
        return (
          <DashboardView
            chats={chats}
            tasks={tasks}
            onNavigate={handleNavigate}
            onAsk={handleAsk}
            onOpenChat={handleOpenChat}
          />
        );
    }
  })();

  return (
    <div className="min-h-dvh">
      {/* Hash routing owns #… URLs, so the skip link focuses <main> directly. */}
      <button
        type="button"
        onClick={() => document.getElementById("main")?.focus()}
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[70] focus:rounded-xl focus:bg-brand focus:px-4 focus:py-2 focus:text-sm focus:font-bold focus:text-on-brand focus:shadow-lift"
      >
        Skip to main content
      </button>

      <Sidebar
        open={sidebarOpen}
        route={route}
        conversations={chats.conversations}
        activeChatId={chats.activeId}
        onClose={() => setSidebarOpen(false)}
        onNavigate={handleNavigate}
        onNewChat={newChat}
        onOpenChat={openChat}
        onDeleteChat={deleteChat}
      />

      <div className="flex min-h-dvh flex-col lg:pl-[280px]">
        <Topbar
          route={route}
          sidebarOpen={sidebarOpen}
          theme={theme}
          onMenu={() => setSidebarOpen(true)}
          onNewChat={handleNewChat}
          onToggleTheme={toggleTheme}
        />
        <main
          id="main"
          tabIndex={-1}
          className={cn(
            "outline-none",
            route === "chat" ? "h-[calc(100dvh-4rem)] overflow-hidden" : "flex-1",
          )}
        >
          <div
            key={route}
            className={cn("route-enter", route === "chat" ? "h-full" : "min-h-full")}
          >
            {view}
          </div>
        </main>
      </div>
    </div>
  );
}
