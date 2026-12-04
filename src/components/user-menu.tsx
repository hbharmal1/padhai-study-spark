import { Link } from "@tanstack/react-router";
import { LogOut, Settings, UserCog } from "lucide-react";

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useEffect, useState } from "react";
import { useAuthActions } from "@/hooks/use-auth-actions";
import { supabase } from "@/integrations/supabase/client";

export function UserMenu() {
  const [user, setUser] = useState<import("@supabase/supabase-js").User | null>(null);
  const signOut = useAuthActions().signOut;

  // Initialize session on mount
  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      setUser(session?.user ?? null);
    });

    // Also get initial session
    supabase.auth.getSession().then(({ data }) => {
      setUser(data?.session?.user ?? null);
    });

    return () => subscription.unsubscribe();
  }, []);

  const label = user?.user_metadata?.full_name ?? user?.user_metadata?.name ?? user?.email ?? "Your account";
  const initialLetter = (user?.user_metadata?.full_name ?? user?.user_metadata?.name ?? user?.email ?? "U").charAt(0).toUpperCase();
  const avatarUrl = user?.user_metadata?.avatar_url ?? user?.user_metadata?.picture ?? null;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label="Account menu"
        className="cursor-pointer rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      >
        <Avatar className="size-9">
          {avatarUrl ? <AvatarImage src={avatarUrl} alt="" /> : null}
          <AvatarFallback className="bg-secondary text-sm font-semibold text-secondary-foreground">
            {initialLetter}
          </AvatarFallback>
        </Avatar>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60">
        <DropdownMenuLabel className="truncate font-medium">{label}</DropdownMenuLabel>
        {user?.email && !user?.user_metadata?.full_name && !user?.user_metadata?.name ? (
          <p className="truncate px-2 pb-1.5 text-xs text-muted-foreground">{user.email}</p>
        ) : null}
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link to="/settings">
            <Settings aria-hidden="true" /> Settings
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={signOut}>
          <UserCog aria-hidden="true" /> Manage account
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={signOut}>
          <LogOut aria-hidden="true" /> Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}