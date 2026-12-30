import {
  FileText,
  GraduationCap,
  LayoutDashboard,
  ListChecks,
  MessageSquareText,
  PenLine,
  type LucideIcon,
} from "lucide-react";

export type AppRoute = "dashboard" | "chat" | "writing" | "planner" | "study" | "summarize";

export const APP_ROUTES: readonly AppRoute[] = [
  "dashboard",
  "chat",
  "writing",
  "planner",
  "study",
  "summarize",
];

export type NavItem = {
  route: AppRoute;
  label: string;
  description: string;
  icon: LucideIcon;
  tint: string;
};

export const NAV_ITEMS: readonly NavItem[] = [
  {
    route: "dashboard",
    label: "Dashboard",
    description: "Your day at a glance",
    icon: LayoutDashboard,
    tint: "bg-brand-soft text-brand-ink",
  },
  {
    route: "chat",
    label: "AI Chat",
    description: "Ask anything, anytime",
    icon: MessageSquareText,
    tint: "bg-accent-soft text-accent",
  },
  {
    route: "writing",
    label: "Writing",
    description: "Emails, posts and polish",
    icon: PenLine,
    tint: "bg-gold-soft text-gold",
  },
  {
    route: "planner",
    label: "Daily Planner",
    description: "Tasks that actually get done",
    icon: ListChecks,
    tint: "bg-success-soft text-success",
  },
  {
    route: "study",
    label: "Study Helper",
    description: "Learn anything, step by step",
    icon: GraduationCap,
    tint: "bg-brand-soft text-brand-ink",
  },
  {
    route: "summarize",
    label: "Summarizer",
    description: "Long text, short answers",
    icon: FileText,
    tint: "bg-accent-soft text-accent",
  },
];

export const ROUTE_META: Record<AppRoute, { title: string; eyebrow: string }> = {
  dashboard: { title: "Dashboard", eyebrow: "Workspace" },
  chat: { title: "AI Chat", eyebrow: "Assistant" },
  writing: { title: "Writing Assistant", eyebrow: "Create" },
  planner: { title: "Daily Planner", eyebrow: "Organize" },
  study: { title: "Study Helper", eyebrow: "Learn" },
  summarize: { title: "Text Summarizer", eyebrow: "Distill" },
};

export function isAppRoute(value: string): value is AppRoute {
  return (APP_ROUTES as readonly string[]).includes(value);
}

/** "#/chat" → "chat", "" or unknown → "dashboard". */
export function parseRouteFromHash(hash: string): AppRoute {
  const first = hash.replace(/^#\/?/, "").split(/[/?]/)[0] ?? "";
  const name = first || "dashboard";
  return isAppRoute(name) ? name : "dashboard";
}

export function routeToHash(route: AppRoute): string {
  return route === "dashboard" ? "#/" : `#/${route}`;
}
