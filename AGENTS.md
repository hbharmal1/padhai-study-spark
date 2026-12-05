## Project rules

- Sign-in is Supabase Auth. Keep authenticated data access scoped to the signed-in user.
- Signed-in pages live under `src/routes/_authenticated/`; its `route.tsx` is the only gate and reads `context.session` from the root `beforeLoad`. Why: one guard, no flashes.
- User data is read and written with the browser Cloud client inside `useQuery`/`useMutation` (helpers in `src/lib/study-sets.ts`), not in route loaders. Why: the client mints the user's token in the browser only; SSR loaders have none.
- Study set choices (languages, levels, file types, limits) and input rules live in `src/lib/study-options.ts`, tested in `src/test/study-options.test.ts`. Why: one source for forms, labels and validation.
- Colors and fonts are tokens in `src/styles.css` (`amber` is the brand accent; shadcn `accent` stays the subtle hover surface). Why: amber hovers would break contrast.
- Theme is next-themes (`ThemeProvider` in `__root.tsx`, `class` on `<html>`); read and change it only through `useTheme` in `src/hooks/use-theme.ts`, which also saves to `profiles.theme`; choices live in `src/lib/theme.ts`. Why: one place handles the pre-paint script, the color fade and account sync.
- Indigo text, links and icons use `text-brand`, not `text-primary` (`primary` is the button fill). Why: the fill indigo is too dark to read on dark surfaces.
- The logo is only rendered through `src/components/brand/logo.tsx`, from the uploaded files (margin trimmed, artwork untouched). Why: the user forbids redrawing, recoloring, stretching or cropping it.
