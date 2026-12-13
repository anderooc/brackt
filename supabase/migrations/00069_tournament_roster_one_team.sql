-- brackt - Collegiate club volleyball tournament hub
-- Copyright (C) 2026 Andrew Chang
--
-- A player may only appear on one event roster per tournament.

-- Keep the earliest row when a user was seeded onto multiple teams.
DELETE FROM public.tournament_roster_members AS duplicate
USING public.tournament_roster_members AS keeper
WHERE duplicate.tournament_id = keeper.tournament_id
  AND duplicate.user_id = keeper.user_id
  AND duplicate.id <> keeper.id
  AND (
    duplicate.created_at > keeper.created_at
    OR (
      duplicate.created_at = keeper.created_at
      AND duplicate.id > keeper.id
    )
  );

CREATE UNIQUE INDEX IF NOT EXISTS tournament_roster_members_tournament_user_unique
  ON public.tournament_roster_members (tournament_id, user_id);
