CREATE TABLE IF NOT EXISTS public.generation_chunks (
  study_set_id UUID NOT NULL REFERENCES public.study_sets(id) ON DELETE CASCADE,
  level INTEGER NOT NULL CHECK (level >= 0),
  chunk_index INTEGER NOT NULL CHECK (chunk_index >= 0),
  content TEXT,
  summary TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  PRIMARY KEY (study_set_id, level, chunk_index),
  CHECK (content IS NOT NULL OR summary IS NOT NULL)
);

ALTER TABLE public.generation_chunks ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.generation_chunks FROM anon, authenticated;
GRANT ALL ON public.generation_chunks TO service_role;

-- Only the service-role Edge Function can access these temporary summaries.
-- Browser roles receive no policies for this table.
