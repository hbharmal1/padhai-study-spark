<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Project rules

- Sign-in is Lovable Auth (`lovable.auth`); never call `supabase.auth`. Why: Cloud only stores data here, and RLS reads the Lovable Auth user id.
- Signed-in pages live under `src/routes/_authenticated/`; its `route.tsx` is the only gate and reads `context.session` from the root `beforeLoad`. Why: one guard, no flashes.
- User data is read and written with the browser Cloud client inside `useQuery`/`useMutation` (helpers in `src/lib/study-sets.ts`), not in route loaders. Why: the client mints the user's token in the browser only; SSR loaders have none.
- Study set choices (languages, levels, file types, limits) and input rules live in `src/lib/study-options.ts`, tested in `src/test/study-options.test.ts`. Why: one source for forms, labels and validation.
- Colors and fonts are tokens in `src/styles.css` (`amber` is the brand accent; shadcn `accent` stays the subtle hover surface). Why: amber hovers would break contrast.
- Theme is next-themes (`ThemeProvider` in `__root.tsx`, `class` on `<html>`); read and change it only through `useTheme` in `src/hooks/use-theme.ts`, which also saves to `profiles.theme`; choices live in `src/lib/theme.ts`. Why: one place handles the pre-paint script, the color fade and account sync.
- Indigo text, links and icons use `text-brand`, not `text-primary` (`primary` is the button fill). Why: the fill indigo is too dark to read on dark surfaces.
- The logo is only rendered through `src/components/brand/logo.tsx`, from the uploaded files (margin trimmed, artwork untouched). Why: the user forbids redrawing, recoloring, stretching or cropping it.
