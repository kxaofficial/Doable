"use client";

import { useState, useCallback, useEffect } from "react";
import { usePathname } from "next/navigation";
import { AuthProvider } from "@/providers/auth-provider";
import { AuthGuard } from "@/components/auth-guard";
import { DashboardSidebar } from "@/components/dashboard/sidebar";
import { Footer } from "@/components/dashboard/footer";
import { trackInAppNavigation } from "@/lib/back-navigation";
import { Menu } from "lucide-react";

// Pages that render their own back control at the top. The floating
// hamburger must not sit above it on those pages — the page's own back
// button is the way back, and the drawer stays reachable from the pages
// it leads to. (Every page under /admin has a back control; so does
// every marketplace listing detail page.)
const PAGES_WITH_OWN_BACK = new Set([
  "/settings",
  "/billing",
  "/workspace-settings",
  "/ai-settings/callback",
]);

function pageHasOwnBack(pathname: string | null): boolean {
  if (!pathname) return false;
  if (PAGES_WITH_OWN_BACK.has(pathname)) return true;
  if (pathname === "/admin" || pathname.startsWith("/admin/")) return true;
  if (pathname.startsWith("/marketplace/")) return true;
  return false;
}

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const closeSidebar = useCallback(() => setMobileSidebarOpen(false), []);
  const pathname = usePathname();
  const showMenuButton = !pageHasOwnBack(pathname);

  // Track in-app navigation depth so pages' back controls can tell
  // "came from another page in the app" apart from a direct landing.
  useEffect(() => {
    if (pathname) trackInAppNavigation(pathname);
  }, [pathname]);

  return (
    <AuthProvider>
      <AuthGuard>
        <div className="flex h-screen overflow-hidden bg-background">
          {/* Mobile overlay */}
          {mobileSidebarOpen && (
            <div
              className="fixed inset-0 z-40 bg-foreground/45 md:hidden"
              onClick={closeSidebar}
            />
          )}

          {/* Sidebar: always visible on md+, slide-over on mobile */}
          <div
            className={`
              fixed inset-y-0 left-0 z-40 w-[260px] transform transition-transform duration-200 ease-in-out md:relative md:translate-x-0 md:transition-none [&_aside>a]:pl-5
              ${mobileSidebarOpen ? "translate-x-0" : "-translate-x-full"}
            `}
          >
            <DashboardSidebar onNavigate={closeSidebar} />
          {/* Close button: right side of the open side panel (mobile only) */}
          <button
            onClick={() => setMobileSidebarOpen(false)}
            className="absolute right-3 top-4 z-10 flex h-9 w-9 items-center justify-center rounded-lg bg-card border border-border text-foreground md:hidden"
            aria-label="Close menu"
          >
            <Menu className="h-5 w-5" />
          </button>
          </div>

          {/* Main Content Area */}
          <div className="relative flex flex-1 flex-col overflow-y-auto min-w-0 overflow-x-hidden">
            {/* Mobile menu button: scrolls away with the page, never floats over content.
                Hidden on pages that provide their own back control (see PAGES_WITH_OWN_BACK). */}
          {showMenuButton && (
            <button
              onClick={() => setMobileSidebarOpen(true)}
              className="absolute left-3 top-3 z-30 flex h-9 w-9 items-center justify-center rounded-lg bg-card border border-border text-foreground md:hidden"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>
          )}
          <main className={`flex-1 min-w-0 md:pt-0 ${showMenuButton ? "pt-16" : "pt-4"}`}>{children}</main>
            <Footer />
          </div>
        </div>
      </AuthGuard>
    </AuthProvider>
  );
}
