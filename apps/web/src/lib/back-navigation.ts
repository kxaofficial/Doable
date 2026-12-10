"use client";

import { useCallback } from "react";
import { useRouter } from "next/navigation";

/**
 * History-aware back navigation for the dashboard shell.
 *
 * Back controls should return the user to the page they actually came
 * from (router.back()), not jump to a hardcoded destination. The only
 * exception is a direct landing: when there is no earlier in-app page,
 * back would leave the app, so the control falls back to the section's
 * parent page instead.
 *
 * "In-app history" is tracked explicitly: the dashboard layout calls
 * trackInAppNavigation() on every route change, and the depth is kept in
 * sessionStorage (per tab). Raw window.history.length is NOT a reliable
 * signal — it also counts pages visited before the app was opened.
 */
const DEPTH_KEY = "doable:nav-depth";
const LAST_PATH_KEY = "doable:nav-last-path";

/** Record a route change inside the app shell. Called by the dashboard layout. */
export function trackInAppNavigation(pathname: string) {
  try {
    // A reload re-runs the layout effect with the same pathname — that is
    // not a new navigation, so don't count it.
    if (sessionStorage.getItem(LAST_PATH_KEY) === pathname) return;
    const depth = Number(sessionStorage.getItem(DEPTH_KEY) ?? "0") || 0;
    sessionStorage.setItem(DEPTH_KEY, String(depth + 1));
    sessionStorage.setItem(LAST_PATH_KEY, pathname);
  } catch {
    /* storage unavailable — back controls will use their fallback */
  }
}

function hasInAppHistory(): boolean {
  try {
    return (Number(sessionStorage.getItem(DEPTH_KEY) ?? "0") || 0) > 1;
  } catch {
    return false;
  }
}

type RouterLike = { back(): void; push(href: string): void };

/**
 * Navigate to the previous in-app page, or to `fallback` (the section's
 * parent page) when the user landed directly on the current page.
 * For use in click handlers where a router is already in scope.
 */
export function backOrPush(router: RouterLike, fallback: string) {
  if (hasInAppHistory()) router.back();
  else router.push(fallback);
}

/** Hook form of backOrPush for components without a router in scope. */
export function useBackNavigation(fallback: string) {
  const router = useRouter();
  return useCallback(() => backOrPush(router, fallback), [router, fallback]);
}
