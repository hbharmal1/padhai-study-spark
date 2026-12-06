DO $$
DECLARE
  duplicate_row RECORD;
  suffix_number integer;
  candidate text;
BEGIN
  FOR duplicate_row IN
    SELECT id, user_id, title, created_at, duplicate_number
    FROM (
      SELECT id, user_id, title, created_at,
        row_number() OVER (
          PARTITION BY user_id, lower(btrim(title))
          ORDER BY created_at, id
        ) AS duplicate_number
      FROM public.study_sets
    ) ranked
    WHERE duplicate_number > 1
    ORDER BY user_id, created_at, id
  LOOP
    suffix_number := duplicate_row.duplicate_number;
    candidate := btrim(duplicate_row.title) || ' (' || suffix_number || ')';
    WHILE EXISTS (
      SELECT 1 FROM public.study_sets
      WHERE user_id = duplicate_row.user_id
        AND id <> duplicate_row.id
        AND lower(btrim(title)) = lower(btrim(candidate))
    ) LOOP
      suffix_number := suffix_number + 1;
      candidate := btrim(duplicate_row.title) || ' (' || suffix_number || ')';
    END LOOP;
    UPDATE public.study_sets SET title = candidate WHERE id = duplicate_row.id;
  END LOOP;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS idx_study_sets_user_normalized_title
  ON public.study_sets (user_id, lower(btrim(title)));
