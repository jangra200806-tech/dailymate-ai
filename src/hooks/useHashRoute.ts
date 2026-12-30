import { useCallback, useEffect, useState } from "react";
import { parseRouteFromHash, routeToHash, type AppRoute } from "@/lib/navigation";

/**
 * Tiny hash-based router (#/chat, #/planner, …). Hash routing needs no server
 * rewrites and keeps deep links shareable on any static host.
 */
export function useHashRoute() {
  const [route, setRoute] = useState<AppRoute>(() => parseRouteFromHash(window.location.hash));

  useEffect(() => {
    const handleChange = () => setRoute(parseRouteFromHash(window.location.hash));
    window.addEventListener("hashchange", handleChange);
    return () => window.removeEventListener("hashchange", handleChange);
  }, []);

  const navigate = useCallback((next: AppRoute) => {
    const target = routeToHash(next);
    if (window.location.hash === target) {
      setRoute(next);
      return;
    }
    window.location.hash = target;
  }, []);

  return { route, navigate };
}
