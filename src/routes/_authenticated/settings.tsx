import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { LogOut, UserCog } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useAuthActions } from "@/hooks/use-auth-actions";
import { useTheme } from "@/hooks/use-theme";
import { LANGUAGES, type Language } from "@/lib/study-options";
import { profileQuery, saveProfile } from "@/lib/study-sets";
import { THEME_OPTIONS, isTheme } from "@/lib/theme";

export const Route = createFileRoute("/_authenticated/settings")({
  head: () => ({ meta: [{ title: "Settings — PadhAI" }] }),
  component: Settings,
});

function isLanguage(value: string | undefined): value is Language {
  return LANGUAGES.some((l) => l.value === value);
}

function Settings() {
  const { user } = Route.useRouteContext();
  const queryClient = useQueryClient();
  const { theme, setTheme } = useTheme();
  const { signOut, openAccount } = useAuthActions();
  const { data: profile, isPending } = useQuery(profileQuery(user.id));
  const [displayName, setDisplayName] = useState("");
  const [language, setLanguage] = useState<Language>("english");
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (isPending || loaded) return;
    setDisplayName(profile?.display_name ?? user.user_metadata?.full_name ?? user.user_metadata?.name ?? "");
    if (isLanguage(profile?.preferred_language)) setLanguage(profile.preferred_language);
    setLoaded(true);
  }, [isPending, loaded, profile, user.user_metadata?.full_name, user.user_metadata?.name]);

  const save = useMutation({
    mutationFn: () => saveProfile(user.id, { displayName: displayName.trim(), preferredLanguage: language }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["profile", user.id] });
      toast.success("Settings saved.");
    },
    onError: (error) => toast.error(error.message),
  });

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!save.isPending) save.mutate();
  };

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <h1 className="text-3xl font-bold tracking-tight text-foreground">Settings</h1>

      <section aria-labelledby="profile-heading" className="rounded-2xl border border-border bg-card p-5 sm:p-6">
        <h2 id="profile-heading" className="text-lg font-semibold text-foreground">Profile</h2>
        <form onSubmit={onSubmit} className="mt-5 space-y-5">
          <div className="space-y-2">
            <Label htmlFor="display-name">Display name</Label>
            <Input
              id="display-name"
              value={displayName}
              maxLength={80}
              autoComplete="name"
              disabled={!loaded}
              onChange={(event) => setDisplayName(event.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="preferred-language">Preferred language</Label>
            <Select value={language} disabled={!loaded} onValueChange={(value) => setLanguage(value as Language)}>
              <SelectTrigger id="preferred-language" className="w-full sm:w-60">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {LANGUAGES.map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <Button type="submit" disabled={!loaded || save.isPending}>
            {save.isPending ? "Saving…" : "Save changes"}
          </Button>
        </form>
      </section>

      <section aria-labelledby="appearance-heading" className="rounded-2xl border border-border bg-card p-5 sm:p-6">
        <h2 id="appearance-heading" className="text-lg font-semibold text-foreground">Appearance</h2>
        <p className="mt-1 text-sm text-muted-foreground">Saved to your account, so it follows you on every device.</p>
        <RadioGroup
          aria-labelledby="appearance-heading"
          value={theme}
          onValueChange={(value) => {
            if (isTheme(value)) setTheme(value);
          }}
          className="mt-4 gap-3"
        >
          {THEME_OPTIONS.map((option) => (
            <div key={option.value} className="flex items-center gap-3">
              <RadioGroupItem id={`theme-${option.value}`} value={option.value} />
              <Label htmlFor={`theme-${option.value}`} className="font-normal">
                {option.label}
                {option.value === "system" ? " (follow device setting)" : ""}
              </Label>
            </div>
          ))}
        </RadioGroup>
      </section>

      <section aria-labelledby="account-heading" className="rounded-2xl border border-border bg-card p-5 sm:p-6">
        <h2 id="account-heading" className="text-lg font-semibold text-foreground">Account</h2>
        <p className="mt-1 break-all text-sm text-muted-foreground">
          {user.email ? `Signed in as ${user.email}` : "You are signed in."}
        </p>
        <div className="mt-5 flex flex-col gap-3 sm:flex-row">
          <Button type="button" variant="outline" onClick={openAccount}>
            <UserCog aria-hidden="true" /> Manage account
          </Button>
          <Button type="button" variant="outline" onClick={signOut}>
            <LogOut aria-hidden="true" /> Sign out
          </Button>
        </div>
      </section>
    </div>
  );
}
