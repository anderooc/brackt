-- brackt - Collegiate club volleyball tournament hub
-- Copyright (C) 2026 Andrew Chang
--
-- Security follow-ups: track ADMIN_EMAILS bootstrap grants, and lock down
-- Storage so browser roles cannot read/write private objects directly.

ALTER TABLE public.users
  ADD COLUMN IF NOT EXISTS admin_via_bootstrap boolean NOT NULL DEFAULT false;

-- ---------------------------------------------------------------------------
-- Storage: service role bypasses RLS; deny browser clients on private buckets.
-- ---------------------------------------------------------------------------

-- tournament-waivers: private PDFs — no anon/authenticated access
DROP POLICY IF EXISTS "tournament_waivers_deny_all" ON storage.objects;
CREATE POLICY "tournament_waivers_deny_all"
  ON storage.objects
  AS RESTRICTIVE
  FOR ALL
  TO anon, authenticated
  USING (bucket_id <> 'tournament-waivers')
  WITH CHECK (bucket_id <> 'tournament-waivers');

-- profile-avatars: public read is fine via public bucket URLs; block writes
-- from browser clients (uploads go through the trusted server / service role).
DROP POLICY IF EXISTS "profile_avatars_public_read" ON storage.objects;
CREATE POLICY "profile_avatars_public_read"
  ON storage.objects
  FOR SELECT
  TO public
  USING (bucket_id = 'profile-avatars');

DROP POLICY IF EXISTS "profile_avatars_deny_writes" ON storage.objects;
CREATE POLICY "profile_avatars_deny_writes"
  ON storage.objects
  AS RESTRICTIVE
  FOR INSERT
  TO anon, authenticated
  WITH CHECK (bucket_id <> 'profile-avatars');

DROP POLICY IF EXISTS "profile_avatars_deny_updates" ON storage.objects;
CREATE POLICY "profile_avatars_deny_updates"
  ON storage.objects
  AS RESTRICTIVE
  FOR UPDATE
  TO anon, authenticated
  USING (bucket_id <> 'profile-avatars')
  WITH CHECK (bucket_id <> 'profile-avatars');

DROP POLICY IF EXISTS "profile_avatars_deny_deletes" ON storage.objects;
CREATE POLICY "profile_avatars_deny_deletes"
  ON storage.objects
  AS RESTRICTIVE
  FOR DELETE
  TO anon, authenticated
  USING (bucket_id <> 'profile-avatars');
