import { createFileRoute, Link, Outlet, redirect } from "@tanstack/react-router";
import { LayoutDashboard, Plus } from "lucide-react";
import { useEffect } from "react";
import { useNavigate } from "@tanstack/react-router";

import { Logo } from "@/components/brand/logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import { UserMenu } from "@/components/user-menu";

export const Route = createFileRoute("/_authenticated")({
  beforeLoad: ({ context }) => {
    // On SSR, we don't have the session. Return user from context if available,
    // otherwise the client-side check in AppLayout will handle it.
    return { user: context.session?.user ?? null };
  },
  head: () => ({ meta: [{ name: "robots", content: "noindex" }] }),
  component: AppLayout,
});

function AppLayout() {
  const { user } = Route.useRouteContext();
  const navigate = useNavigate();

  // Client-side auth guard - redirect if no user after hydration
  useEffect(() => {
    if (user === null) {
      navigate({ to: "/auth", replace: true });
    }
  }, [user, navigate]);

  // Don't render anything until auth check is done
  if (user === null) {
    return null;
  }

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <header className="sticky top-0 z-40 border-b border-border bg-background/85 backdrop-blur-md">
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-3 focus:z-50 focus:rounded-md focus:bg-primary focus:px-3 focus:py-2 focus:text-primary-foreground"
        >
          Skip to content
        </a>
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-4">
            <Link to="/dashboard" className="shrink-0 rounded-md">
              <Logo variant="responsive" size="nav" />
            </Link>
            <nav aria-label="App" className="hidden items-center gap-1 sm:flex">
              <Button asChild variant="ghost" size="sm">
                <Link to="/dashboard" activeProps={{ className: "bg-accent text-accent-foreground" }}>
                  <LayoutDashboard aria-hidden="true" /> Dashboard
                </Link>
              </Button>
            </nav>
          </div>
          <div className="flex items-center gap-1 sm:gap-2">
            <Button asChild variant="ghost" size="icon" className="sm:hidden">
              <Link to="/dashboard" aria-label="Dashboard">
                <LayoutDashboard aria-hidden="true" />
              </Link>
            </Button>
            <Button asChild size="sm">
              <Link to="/create">
                <Plus aria-hidden="true" />
                <span className="hidden sm:inline">New Study Set</span>
                <span className="sm:hidden">New</span>
              </Link>
            </Button>
            <ThemeToggle />
            <UserMenu />
          </div>
        </div>
      </header>
      <main id="main" className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6 sm:py-10">
        <Outlet />
      </main>
    </div>
  );
}