-- Migration: Create sources table
-- Stores source data for study sets (YouTube URLs, uploaded files, pasted text)

CREATE TABLE IF NOT EXISTS public.sources (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  study_set_id UUID REFERENCES public.study_sets(id) ON DELETE CASCADE NOT NULL,
  source_type TEXT NOT NULL CHECK (source_type IN ('youtube', 'file', 'text')),
  url TEXT,
  filename TEXT,
  metadata JSONB,
  segments JSONB,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc', now())
);

-- Enable RLS for sources table
ALTER TABLE public.sources ENABLE ROW LEVEL SECURITY;

-- Policy: Users can read sources for their own study sets
DROP POLICY IF EXISTS "Users can read sources for own study sets" ON public.sources;
CREATE POLICY "Users can read sources for own study sets" ON public.sources
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.study_sets
      WHERE study_sets.id = sources.study_set_id
      AND study_sets.user_id = auth.uid()
    )
  );

-- Policy: Users can insert sources for their own study sets
DROP POLICY IF EXISTS "Users can insert sources for own study sets" ON public.sources;
CREATE POLICY "Users can insert sources for own study sets" ON public.sources
  FOR INSERT WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.study_sets
      WHERE study_sets.id = sources.study_set_id
      AND study_sets.user_id = auth.uid()
    )
  );

-- Policy: Users can update sources for their own study sets
DROP POLICY IF EXISTS "Users can update sources for own study sets" ON public.sources;
CREATE POLICY "Users can update sources for own study sets" ON public.sources
  FOR UPDATE USING (
    EXISTS (
      SELECT 1 FROM public.study_sets
      WHERE study_sets.id = sources.study_set_id
      AND study_sets.user_id = auth.uid()
    )
  );

-- Policy: Users can delete sources for their own study sets
DROP POLICY IF EXISTS "Users can delete sources for own study sets" ON public.sources;
CREATE POLICY "Users can delete sources for own study sets" ON public.sources
  FOR DELETE USING (
    EXISTS (
      SELECT 1 FROM public.study_sets
      WHERE study_sets.id = sources.study_set_id
      AND study_sets.user_id = auth.uid()
    )
  );