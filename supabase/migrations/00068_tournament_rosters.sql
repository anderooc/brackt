-- brackt - Collegiate club volleyball tournament hub
-- Copyright (C) 2026 Andrew Chang
--
-- Tournament-scoped rosters: captains confirm who's going for an event
-- without rewriting the reusable club team.

ALTER TABLE public.registrations
  ADD COLUMN IF NOT EXISTS roster_confirmed_at timestamptz,
  ADD COLUMN IF NOT EXISTS roster_confirmed_by_user_id uuid
    REFERENCES public.users(id) ON DELETE SET NULL;

CREATE TABLE IF NOT EXISTS public.tournament_roster_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  registration_id uuid NOT NULL REFERENCES public.registrations(id) ON DELETE CASCADE,
  tournament_id uuid NOT NULL REFERENCES public.tournaments(id) ON DELETE CASCADE,
  team_id uuid NOT NULL REFERENCES public.teams(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  role public.team_member_role NOT NULL DEFAULT 'player',
  jersey_number integer,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT tournament_roster_members_jersey_number_range
    CHECK (
      jersey_number IS NULL
      OR (jersey_number >= 0 AND jersey_number <= 99)
    )
);

CREATE UNIQUE INDEX IF NOT EXISTS tournament_roster_members_registration_user_unique
  ON public.tournament_roster_members (registration_id, user_id);

CREATE UNIQUE INDEX IF NOT EXISTS tournament_roster_members_registration_jersey_unique
  ON public.tournament_roster_members (registration_id, jersey_number)
  WHERE jersey_number IS NOT NULL;

CREATE INDEX IF NOT EXISTS tournament_roster_members_tournament_id_idx
  ON public.tournament_roster_members (tournament_id);

CREATE INDEX IF NOT EXISTS tournament_roster_members_team_id_idx
  ON public.tournament_roster_members (team_id);

CREATE INDEX IF NOT EXISTS tournament_roster_members_user_id_idx
  ON public.tournament_roster_members (user_id);

CREATE INDEX IF NOT EXISTS registrations_roster_confirmed_by_user_id_idx
  ON public.registrations (roster_confirmed_by_user_id);

-- Backfill: copy club rosters onto every existing registration.
INSERT INTO public.tournament_roster_members (
  registration_id,
  tournament_id,
  team_id,
  user_id,
  role,
  jersey_number
)
SELECT
  r.id,
  r.tournament_id,
  r.team_id,
  tm.user_id,
  tm.role,
  tm.jersey_number
FROM public.registrations r
JOIN public.team_members tm ON tm.team_id = r.team_id
ON CONFLICT (registration_id, user_id) DO NOTHING;

ALTER TABLE public.tournament_roster_members ENABLE ROW LEVEL SECURITY;

REVOKE ALL PRIVILEGES ON TABLE public.tournament_roster_members FROM anon, authenticated;

-- Event participation for chat/match visibility uses the tournament roster
-- (who's going), not the full club roster.
CREATE OR REPLACE FUNCTION app_private.current_user_can_access_tournament_chat(
  target_tournament_id uuid
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT EXISTS (
    SELECT 1
    FROM public.users u
    JOIN public.tournaments t ON t.id = target_tournament_id
    WHERE u.auth_id = (SELECT auth.uid()::text)
      AND u.disabled_at IS NULL
      AND (
        t.organizer_id = u.id
        OR u.role = 'admin'
        OR EXISTS (
          SELECT 1
          FROM public.tournament_staff ts
          WHERE ts.tournament_id = t.id
            AND ts.user_id = u.id
        )
        OR EXISTS (
          SELECT 1
          FROM public.school_members sm
          WHERE sm.school_id = t.host_school_id
            AND sm.user_id = u.id
            AND sm.role IN ('president', 'officer')
        )
        OR EXISTS (
          SELECT 1
          FROM public.registrations r
          JOIN public.tournament_roster_members trm
            ON trm.registration_id = r.id
          WHERE r.tournament_id = t.id
            AND trm.user_id = u.id
            AND r.status IN ('confirmed', 'checked_in')
        )
      )
  );
$function$;
