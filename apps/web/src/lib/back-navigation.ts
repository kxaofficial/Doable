"use client";

import { useCallback } from "react";
import { useRouter } from "next/navigation";

/**
 * In-app back navigation for the dashboard shell.
 *
 * Back controls should return the user to the previous IN-APP page, not
 * jump to a hardcoded destination — and not replay raw browser history.
 * Raw browser history (router.back()) is NOT safe here: after an external
 * round-trip such as the Stripe billing portal or checkout, the previous
 * browser-history entry is the external site itself, so router.back()
 * sends the user back to Stripe, which returns them here — a loop.
 *
 * Instead, the visited in-app paths are tracked explicitly: the dashboard
 * layout calls trackInAppNavigation() on every route change, and the path
 * stack is kept in sessionStorage (per tab). backOrPush() pops the current
 * page off that stack and navigates (router.push) to the new top — the
 * previous in-app page — or to the caller's fallback when the stack has
 * no earlier in-app page (a direct landing).
 */
const STACK_KEY = "doable:nav-stack";
const MAX_STACK_LENGTH = 50;

/** Read the in-app path stack. Corrupt or missing data reads as empty. */
function readStack(): string[] {
  try {
    const raw = sessionStorage.getItem(STACK_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((p): p is string => typeof p === "string");
  } catch {
    return [];
  }
}

function writeStack(stack: string[]) {
  try {
    sessionStorage.setItem(STACK_KEY, JSON.stringify(stack));
  } catch {
    /* storage unavailable — back controls will use their fallback */
  }
}

/** Record a route change inside the app shell. Called by the dashboard layout. */
export function trackInAppNavigation(pathname: string) {
  const stack = readStack();
  // A reload, or returning to this same page from an external round-trip
  // (e.g. Stripe returns to /billing), re-runs the layout effect with the
  // same pathname — that is not a new navigation, so don't push a
  // duplicate on top of the stack.
  if (stack[stack.length - 1] === pathname) return;
  stack.push(pathname);
  // Cap the stack so a long session doesn't grow it without bound.
  while (stack.length > MAX_STACK_LENGTH) stack.shift();
  writeStack(stack);
}

type RouterLike = { push(href: string): void };

/**
 * Navigate to the previous in-app page, or to `fallback` (the section's
 * parent page) when the user landed directly on the current page.
 * For use in click handlers where a router is already in scope.
 *
 * Never uses router.back(): browser history may point at an external
 * site (Stripe) after a round-trip away from the app.
 */
export function backOrPush(router: RouterLike, fallback: string) {
  const stack = readStack();
  // Drop the current page (the stack top) — what remains on top is the
  // previous in-app page, if there is one.
  stack.pop();
  const target = stack[stack.length - 1];
  writeStack(stack);
  // When the target page mounts, trackInAppNavigation() sees it is
  // already the stack top and leaves the rest of the stack intact, so
  // repeated Back presses keep walking the in-app history.
  router.push(target ?? fallback);
}

/** Hook form of backOrPush for components without a router in scope. */
export function useBackNavigation(fallback: string) {
  const router = useRouter();
  return useCallback(() => backOrPush(router, fallback), [router, fallback]);
}

