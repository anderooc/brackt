-- brackt - Collegiate club volleyball tournament hub
-- Copyright (C) 2026 Andrew Chang
--
-- This program is free software: you can redistribute it and/or modify
-- it under the terms of the GNU General Public License as published by
-- the Free Software Foundation, either version 3 of the License, or
-- (at your option) any later version.
--
-- This program is distributed in the hope that it will be useful,
-- but WITHOUT ANY WARRANTY; without even the implied warranty of
-- MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
-- GNU General Public License for more details.
--
-- You should have received a copy of the GNU General Public License
-- along with this program.  If not, see <https://www.gnu.org/licenses/>.

-- Keep the earliest captain on each team; demote any extras to player.
WITH ranked AS (
  SELECT
    id,
    row_number() OVER (
      PARTITION BY team_id
      ORDER BY created_at ASC, id ASC
    ) AS captain_rank
  FROM public.team_members
  WHERE role = 'captain'
)
UPDATE public.team_members AS tm
SET role = 'player'
FROM ranked
WHERE tm.id = ranked.id
  AND ranked.captain_rank > 1;

CREATE UNIQUE INDEX IF NOT EXISTS team_members_one_captain_per_team
  ON public.team_members (team_id)
  WHERE role = 'captain';
