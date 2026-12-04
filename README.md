# Padhai Study Spark

Build "PadhAI", an AI study platform. Tagline: "Content daalo, gyaan nikalo".

Stack: React + Vite + Tailwind + shadcn/ui + Lovable Cloud.

Brand: Primary Indigo #4F46E5, Accent Amber #F59E0B, background #F8FAFC,

dark #0F172A, text #1E293B, border #E2E8F0, font Inter.

Use the uploaded logo as-is (do not redraw). Compact wordmark: "Padh" normal + "AI" bold amber.

Pages: Landing (hero "Stop Making Notes. Start Understanding.", features,

how it works, languages, final CTA, footer), Pricing (Free vs Pro, display only,

"Coming Soon"), Login/Signup (email + Google), Dashboard, Create Study Set,

Processing, Study Workspace, Settings.

Dashboard: welcome, New Study Set button, study set cards (title, source type,

language, status, date), search, rename, delete, empty state.

Create Study Set: tabs for YouTube link / Upload files (PDF, PPTX, DOCX, TXT) /

Paste text. Selectors: Language (English/Hindi/Marathi), Summary level

(ELI5/Quick/Detailed), Difficulty (Easy/Medium/Hard), title field.

Button "Generate Study Material" (disable after click to prevent duplicates).

Study Workspace tabs: Notes, Flashcards, Quiz, AI Chat, Mind Map (empty states for now).

Database tables with RLS so each user sees only their own data:

profiles, study_sets (title, language, summary_level, difficulty, status,

error_message), sources (study_set_id, source_type, url, filename, metadata,

segments jsonb), notes, flashcards, quizzes, quiz_attempts, chat_messages,

mind_maps, flashcard_sessions.

Light/dark mode, fully mobile responsive, accessible, no billing, no admin panel.

This project was built with [Lovable](https://lovable.dev).

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/5d828074-bf7e-4785-a0cb-592e717b4d02).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
