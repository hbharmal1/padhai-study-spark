import { Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";

import { Logo } from "@/components/brand/logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";

export function SiteHeader() {
  const [session, setSession] = useState<import("@supabase/supabase-js").Session | null>(null);

  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session);
    });

    // Get initial session
    supabase.auth.getSession().then(({ data }) => {
      setSession(data?.session ?? null);
    });

    return () => subscription.unsubscribe();
  }, []);

  return (
    <header className="sticky top-0 z-40 border-b border-border bg-background/85 backdrop-blur-md h-20">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-3 focus:z-50 focus:rounded-md focus:bg-primary focus:px-3 focus:py-2 focus:text-primary-foreground"
      >
        Skip to content
      </a>
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
        <Link to="/" className="shrink-0 rounded-md focus-visible:outline-2 focus-visible:outline-ring">
          <Logo variant="responsive" size="nav" />
        </Link>
        <nav aria-label="Main" className="flex items-center gap-2 sm:gap-2 hidden md:block">
          <Button asChild variant="ghost" size="lg" className="text-base font-medium h-10 px-5">
            <Link to="/pricing">Pricing</Link>
          </Button>
          <ThemeToggle className="h-10 w-10" />
          {session ? (
            <Button asChild size="lg" className="text-base font-medium h-10 px-5">
              <Link to="/dashboard">Dashboard</Link>
            </Button>
          ) : (
            <>
              <Button asChild variant="ghost" size="lg" className="text-base font-medium h-10 px-5">
                <Link to="/auth">Log in</Link>
              </Button>
              <Button asChild size="lg" className="text-base font-medium h-10 px-5">
                <Link to="/auth" search={{ mode: "signup" }}>
                  Sign up
                </Link>
              </Button>
            </>
          )}
        </nav>
        {/* Hamburger menu for mobile */}
        <Button
          asChild
          type="button"
          variant="ghost"
          aria-label="Open menu"
          className="md:hidden p-2"
          onClick={() => {
            // Toggle mobile menu visibility
            const nav = document.querySelector('nav[aria-label="Main"]') as HTMLElement;
            if (nav) {
              nav.classList.toggle("hidden");
              nav.classList.toggle("sm:block");
            }
          }}
        >
          <svg
            viewBox="0 0 24 24"
            aria-hidden="true"
            className="size-6"
          >
            <path fill="none" stroke="currentColor" strokeWidth={2} d="M3 6h18M3 12h18M3 18h18" />
          </svg>
        </Button>
      </div>
    </header>
  );
}