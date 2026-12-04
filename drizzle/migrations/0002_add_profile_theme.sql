ALTER TABLE public.profiles
  ADD COLUMN theme text
  CONSTRAINT profiles_theme_check CHECK (theme IS NULL OR theme IN ('light', 'dark', 'system'));