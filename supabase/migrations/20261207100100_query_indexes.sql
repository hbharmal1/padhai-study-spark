CREATE INDEX IF NOT EXISTS idx_study_sets_user_created_at
  ON public.study_sets (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_sources_study_set_id
  ON public.sources (study_set_id);
CREATE INDEX IF NOT EXISTS idx_chat_messages_study_set_created_at
  ON public.chat_messages (study_set_id, created_at);
CREATE INDEX IF NOT EXISTS idx_notes_study_set_id
  ON public.notes (study_set_id);
CREATE INDEX IF NOT EXISTS idx_flashcards_study_set_id_lookup
  ON public.flashcards (study_set_id);
CREATE INDEX IF NOT EXISTS idx_quizzes_study_set_id_lookup
  ON public.quizzes (study_set_id);
