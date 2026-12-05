-- Migration: Fix RLS INSERT policies and add user_id defaults
-- The code inserts without user_id, relying on column defaults.
-- Policies must allow INSERT when user_id = auth.uid() (via default).

-- ============================================
-- 1. study_sets: add DEFAULT auth.uid() to user_id
-- ============================================
ALTER TABLE public.study_sets
ALTER COLUMN user_id SET DEFAULT auth.uid();

-- Recreate INSERT policy to be explicit (works with default)
DROP POLICY IF EXISTS "Users can create own study sets" ON public.study_sets;
CREATE POLICY "Users can create own study sets" ON public.study_sets
  FOR INSERT WITH CHECK (auth.uid() = user_id);

-- ============================================
-- 2. sources: add DEFAULT auth.uid() to user_id
-- ============================================
ALTER TABLE public.sources
ALTER COLUMN user_id SET DEFAULT auth.uid();

-- Add direct user_id policies for simpler/clearer checks
DROP POLICY IF EXISTS "Users can read own sources" ON public.sources;
CREATE POLICY "Users can read own sources" ON public.sources
  FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can insert own sources" ON public.sources;
CREATE POLICY "Users can insert own sources" ON public.sources
  FOR INSERT WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can update own sources" ON public.sources;
CREATE POLICY "Users can update own sources" ON public.sources
  FOR UPDATE USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can delete own sources" ON public.sources;
CREATE POLICY "Users can delete own sources" ON public.sources
  FOR DELETE USING (auth.uid() = user_id);

-- ============================================
-- 3. notes: add DEFAULT auth.uid() to user_id
-- ============================================
ALTER TABLE public.notes
ALTER COLUMN user_id SET DEFAULT auth.uid();

-- Add direct user_id policies
DROP POLICY IF EXISTS "Users can read own notes" ON public.notes;
CREATE POLICY "Users can read own notes" ON public.notes
  FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can insert own notes" ON public.notes;
CREATE POLICY "Users can insert own notes" ON public.notes
  FOR INSERT WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can update own notes" ON public.notes;
CREATE POLICY "Users can update own notes" ON public.notes
  FOR UPDATE USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can delete own notes" ON public.notes;
CREATE POLICY "Users can delete own notes" ON public.notes
  FOR DELETE USING (auth.uid() = user_id);

-- ============================================
-- 4. flashcards: add DEFAULT auth.uid() to user_id
-- ============================================
ALTER TABLE public.flashcards
ALTER COLUMN user_id SET DEFAULT auth.uid();

-- Policies already use auth.uid() = user_id - just ensure INSERT policy is correct
DROP POLICY IF EXISTS "Users can insert own flashcards" ON public.flashcards;
CREATE POLICY "Users can insert own flashcards" ON public.flashcards
  FOR INSERT WITH CHECK (auth.uid() = user_id);

-- ============================================
-- 5. quizzes: add DEFAULT auth.uid() to user_id
-- ============================================
ALTER TABLE public.quizzes
ALTER COLUMN user_id SET DEFAULT auth.uid();

DROP POLICY IF EXISTS "Users can insert own quizzes" ON public.quizzes;
CREATE POLICY "Users can insert own quizzes" ON public.quizzes
  FOR INSERT WITH CHECK (auth.uid() = user_id);

-- ============================================
-- 6. quiz_attempts: add DEFAULT auth.uid() to user_id
-- ============================================
ALTER TABLE public.quiz_attempts
ALTER COLUMN user_id SET DEFAULT auth.uid();

DROP POLICY IF EXISTS "Users can insert own quiz attempts" ON public.quiz_attempts;
CREATE POLICY "Users can insert own quiz attempts" ON public.quiz_attempts
  FOR INSERT WITH CHECK (auth.uid() = user_id);

-- ============================================
-- 7. chat_messages: add DEFAULT auth.uid() to user_id
-- ============================================
ALTER TABLE public.chat_messages
ALTER COLUMN user_id SET DEFAULT auth.uid();

DROP POLICY IF EXISTS "Users can insert own chat messages" ON public.chat_messages;
CREATE POLICY "Users can insert own chat messages" ON public.chat_messages
  FOR INSERT WITH CHECK (auth.uid() = user_id);

-- ============================================
-- 8. mind_maps: add DEFAULT auth.uid() to user_id
-- ============================================
ALTER TABLE public.mind_maps
ALTER COLUMN user_id SET DEFAULT auth.uid();

DROP POLICY IF EXISTS "Users can insert own mind maps" ON public.mind_maps;
CREATE POLICY "Users can insert own mind maps" ON public.mind_maps
  FOR INSERT WITH CHECK (auth.uid() = user_id);

-- ============================================
-- 9. flashcard_sessions: add DEFAULT auth.uid() to user_id
-- ============================================
ALTER TABLE public.flashcard_sessions
ALTER COLUMN user_id SET DEFAULT auth.uid();

DROP POLICY IF EXISTS "Users can insert own flashcard sessions" ON public.flashcard_sessions;
CREATE POLICY "Users can insert own flashcard sessions" ON public.flashcard_sessions
  FOR INSERT WITH CHECK (auth.uid() = user_id);