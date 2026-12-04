import { Link } from "@tanstack/react-router";

import { Logo } from "@/components/brand/logo";

export function SiteFooter() {
  return (
    <footer className="border-t border-border bg-card">
      <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-10 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div>
          <Logo size="footer" />
          <p className="mt-2 text-sm text-muted-foreground">Content daalo, gyaan nikalo.</p>
        </div>
        <nav aria-label="Footer" className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
          <Link to="/" className="text-muted-foreground hover:text-foreground">
            Home
          </Link>
          <Link to="/pricing" className="text-muted-foreground hover:text-foreground">
            Pricing
          </Link>
          <Link to="/auth" className="text-muted-foreground hover:text-foreground">
            Log in
          </Link>
        </nav>
        <p className="text-sm text-muted-foreground">© 2026 PadhAI</p>
      </div>
    </footer>
  );
}
