ALTER TABLE public.profiles
  ADD COLUMN avatar_path text,
  ADD COLUMN theme text NOT NULL DEFAULT 'dark';

ALTER TABLE public.profiles
  ADD CONSTRAINT profiles_theme_check CHECK (theme IN ('light', 'dark', 'system')),
  ADD CONSTRAINT profiles_avatar_path_check CHECK (avatar_path IS NULL OR (char_length(avatar_path) <= 200 AND avatar_path LIKE id::text || '/%'));

GRANT UPDATE (avatar_path, theme) ON public.profiles TO authenticated;

CREATE POLICY "Users view their own avatar" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'avatars' AND (storage.foldername(name))[1] = (SELECT auth.uid())::text);
CREATE POLICY "Users upload their own avatar" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'avatars' AND (storage.foldername(name))[1] = (SELECT auth.uid())::text);
CREATE POLICY "Users replace their own avatar" ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'avatars' AND (storage.foldername(name))[1] = (SELECT auth.uid())::text)
  WITH CHECK (bucket_id = 'avatars' AND (storage.foldername(name))[1] = (SELECT auth.uid())::text);
CREATE POLICY "Users remove their own avatar" ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'avatars' AND (storage.foldername(name))[1] = (SELECT auth.uid())::text);