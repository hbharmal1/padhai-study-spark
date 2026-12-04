CREATE POLICY "study_files_select_own" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'study-files' AND (storage.foldername(name))[1] = (select auth.uid())::text);
CREATE POLICY "study_files_insert_own" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'study-files' AND (storage.foldername(name))[1] = (select auth.uid())::text);
CREATE POLICY "study_files_delete_own" ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'study-files' AND (storage.foldername(name))[1] = (select auth.uid())::text);