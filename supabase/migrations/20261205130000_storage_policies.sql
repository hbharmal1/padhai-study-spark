-- Migration: Ensure study-files storage bucket and RLS policies exist
-- Idempotent: drops policies first, then recreates them
-- Bucket is private; users can only access files under their own user_id folder

-- Create the storage bucket if not exists
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'study-files',
  'study-files',
  false,
  20971520, -- 20 MB
  ARRAY[
    'application/pdf',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'text/plain'
  ]
)
ON CONFLICT (id) DO NOTHING;

-- Enable RLS on storage.objects (already enabled by default in Supabase)
-- ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;

-- Policy: Users can read their own files
DROP POLICY IF EXISTS "Users can read own study files" ON storage.objects;
CREATE POLICY "Users can read own study files" ON storage.objects
  FOR SELECT USING (
    bucket_id = 'study-files'
    AND auth.uid()::text = (storage.foldername(name))[1]
  );

-- Policy: Users can upload their own files
DROP POLICY IF EXISTS "Users can upload own study files" ON storage.objects;
CREATE POLICY "Users can upload own study files" ON storage.objects
  FOR INSERT WITH CHECK (
    bucket_id = 'study-files'
    AND auth.uid()::text = (storage.foldername(name))[1]
  );

-- Policy: Users can update their own files
DROP POLICY IF EXISTS "Users can update own study files" ON storage.objects;
CREATE POLICY "Users can update own study files" ON storage.objects
  FOR UPDATE USING (
    bucket_id = 'study-files'
    AND auth.uid()::text = (storage.foldername(name))[1]
  );

-- Policy: Users can delete their own files
DROP POLICY IF EXISTS "Users can delete own study files" ON storage.objects;
CREATE POLICY "Users can delete own study files" ON storage.objects
  FOR DELETE USING (
    bucket_id = 'study-files'
    AND auth.uid()::text = (storage.foldername(name))[1]
  );