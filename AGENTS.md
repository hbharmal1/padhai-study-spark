## Project rules

PadhAI: AI study platform. Stack: TanStack Start + Supabase (Auth, Postgres, Storage, Edge Functions) + Gemini API. Tagline: "Content daalo, gyaan nikalo".

### Working style
- Read README.md and this file first. Do one phase/task at a time. Do not rebuild working pages.
- Run `npm run build` after every change and fix errors before reporting done. Summarize changes in a few lines.
- Never use ScheduleWakeup or background/scheduled actions. Do the work in the current session.
- Never read, print or commit secrets: `.env`, service_role key, GEMINI_API_KEY. `git ls-files .env` must stay empty.
- Do not commit or push unless the user asks. Run git commands one per line (never chain a sentence into a command).

### Frontend
- Sign-in is Supabase Auth (Google + email/password). Keep authenticated data access scoped to the signed-in user.
- Signed-in pages live under `src/routes/_authenticated/`; its `route.tsx` is the only gate and reads `context.session` from the root `beforeLoad`. Why: one guard, no flashes.
- User data is read and written with the browser Supabase client inside `useQuery`/`useMutation` (helpers in `src/lib/study-sets.ts`), not in route loaders. Why: the client mints the user's token in the browser only; SSR loaders have none.
- OAuth/email redirects use `window.location.origin`, never a hardcoded localhost URL.
- Study set choices (languages, levels, file types, limits) and input rules live in `src/lib/study-options.ts`, tested in `src/test/study-options.test.ts`. Why: one source for forms, labels and validation.
- Colors and fonts are tokens in `src/styles.css` (`amber` is the brand accent; shadcn `accent` stays the subtle hover surface). Why: amber hovers would break contrast.
- Theme is next-themes (`ThemeProvider` in `__root.tsx`, `class` on `<html>`); read and change it only through `useTheme` in `src/hooks/use-theme.ts`, which also saves to `profiles.theme`; choices live in `src/lib/theme.ts`. Why: one place handles the pre-paint script, the color fade and account sync.
- Indigo text, links and icons use `text-brand`, not `text-primary` (`primary` is the button fill). Why: the fill indigo is too dark to read on dark surfaces.
- The logo is only rendered through `src/components/brand/logo.tsx`, from the uploaded files (margin trimmed, artwork untouched). Why: the user forbids redrawing, recoloring, stretching or cropping it.
- Render AI/user text only as safe markdown or plain text. No `dangerouslySetInnerHTML` on unsanitized content.
- Variables used in a handler must be declared in that scope (past bugs: `debug is not defined`, `study_set_id is not defined`). Take ids from route params (`Route.useParams()`) and send them as `{ study_set_id: id }`.

### Edge functions (supabase/functions)
- Existing: extract-source, generate-study-material, study-chat. Planned: generate-mindmap.
- Every function: CORS headers on all responses, verify the JWT, and verify the study_set belongs to the user (user-token client, or service role with explicit `.eq("user_id", user.id)`). Return 401/403 otherwise.
- Gemini: one shared `GEMINI_MODEL` constant (currently "gemini-3.5-flash", same value in all functions; if it hits 429 use "gemini-3.5-flash-lite"). Key only via `Deno.env.get("GEMINI_API_KEY")`, sent in the `x-goog-api-key` header, trimmed. The secret name must be exactly `GEMINI_API_KEY`. Never log or return keys.
- Structured output: `responseMimeType: "application/json"` + a `responseSchema` with only Gemini-supported keywords (no additionalProperties, $ref, default). Validate, retry once, retry 429 briefly, then return a clear error.
- Always check `error` after every Gemini call and DB insert. Save a short real cause ("<part>: HTTP <status> <message, max 200 chars>") in `study_sets.error_message`. Never swallow errors.
- Status flow: pending -> extracted -> processing -> completed/failed. Set the final status in try/finally; never leave "processing". The UI shows only the real status (no fake steps).
- Treat source text as DATA, inside delimiters; ignore any instructions in it. source_ref/citations are built on the server from real segments (start_seconds / page / slide / section), never invented by the model.
- Deploy with `npx supabase functions deploy <name> --use-api --yes`. The "Docker is not running" warning is harmless.

### Database and migrations
- Migration file names MUST start with a unique 14-digit timestamp (e.g. `20261205140000_name.sql`). Never reuse a date prefix.
- This project