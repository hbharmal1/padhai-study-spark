-- Migration: Create study_sets table
-- Stores study set metadata (title, language, difficulty, status, sources)

CREATE TABLE IF NOT EXISTS public.study_sets (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  title TEXT NOT NULL,
  language TEXT DEFAULT 'english' NOT NULL,
  summary_level TEXT DEFAULT 'quick' NOT NULL,
  difficulty TEXT DEFAULT 'medium' NOT NULL,
  status TEXT DEFAULT 'pending' NOT NULL,
  error_message TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc', now()),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc', now())
);

-- Enable RLS for study_sets table
ALTER TABLE public.study_sets ENABLE ROW LEVEL SECURITY;

-- Policy: Users can read their own study sets
DROP POLICY IF EXISTS "Users can read own study sets" ON public.study_sets;
CREATE POLICY "Users can read own study sets" ON public.study_sets
  FOR SELECT USING (auth.uid() = user_id);

-- Policy: Users can create their own study sets
DROP POLICY IF EXISTS "Users can create own study sets" ON public.study_sets;
CREATE POLICY "Users can create own study sets" ON public.study_sets
  FOR INSERT WITH CHECK (auth.uid() = user_id);

-- Policy: Users can update their own study sets
DROP POLICY IF EXISTS "Users can update own study sets" ON public.study_sets;
CREATE POLICY "Users can update own study sets" ON public.study_sets
  FOR UPDATE USING (auth.uid() = user_id);

-- Policy: Users can delete their own study sets
DROP POLICY IF EXISTS "Users can delete own study sets" ON public.study_sets;
CREATE POLICY "Users can delete own study sets" ON public.study_sets
  FOR DELETE USING (auth.uid() = user_id);