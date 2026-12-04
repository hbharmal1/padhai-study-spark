-- Migration: Create notes table
-- Stores generated notes, flashcards, quizzes for study sets

CREATE TABLE IF NOT EXISTS public.notes (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  study_set_id UUID REFERENCES public.study_sets(id) ON DELETE CASCADE NOT NULL,
  note_type TEXT NOT NULL CHECK (note_type IN ('summary', 'flashcard', 'quiz')),
  content JSONB NOT NULL,
  order_index INTEGER DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc', now()),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc', now())
);

-- Enable RLS for notes table
ALTER TABLE public.notes ENABLE ROW LEVEL SECURITY;

-- Policy: Users can read notes for their own study sets
DROP POLICY IF EXISTS "Users can read notes for own study sets" ON public.notes;
CREATE POLICY "Users can read notes for own study sets" ON public.notes
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.study_sets
      WHERE study_sets.id = notes.study_set_id
      AND study_sets.user_id = auth.uid()
    )
  );

-- Policy: Users can insert notes for their own study sets
DROP POLICY IF EXISTS "Users can insert notes for own study sets" ON public.notes;
CREATE POLICY "Users can insert notes for own study sets" ON public.notes
  FOR INSERT WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.study_sets
      WHERE study_sets.id = notes.study_set_id
      AND study_sets.user_id = auth.uid()
    )
  );

-- Policy: Users can update notes for their own study sets
DROP POLICY IF EXISTS "Users can update notes for own study sets" ON public.notes;
CREATE POLICY "Users can update notes for own study sets" ON public.notes
  FOR UPDATE USING (
    EXISTS (
      SELECT 1 FROM public.study_sets
      WHERE study_sets.id = notes.study_set_id
      AND study_sets.user_id = auth.uid()
    )
  );

-- Policy: Users can delete notes for their own study sets
DROP POLICY IF EXISTS "Users can delete notes for own study sets" ON public.notes;
CREATE POLICY "Users can delete notes for own study sets" ON public.notes
  FOR DELETE USING (
    EXISTS (
      SELECT 1 FROM public.study_sets
      WHERE study_sets.id = notes.study_set_id
      AND study_sets.user_id = auth.uid()
    )
  );