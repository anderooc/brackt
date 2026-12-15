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

-- Custom warmup phases are stored as whole seconds so hosts can set
-- values like 3:30 in the same timer setup inputs.
ALTER TABLE public.tournaments
  RENAME COLUMN warmup_hitting_minutes TO warmup_hitting_seconds;

ALTER TABLE public.tournaments
  RENAME COLUMN warmup_serving_minutes TO warmup_serving_seconds;

UPDATE public.tournaments
SET
  warmup_hitting_seconds = warmup_hitting_seconds * 60
WHERE warmup_hitting_seconds IS NOT NULL;

UPDATE public.tournaments
SET
  warmup_serving_seconds = warmup_serving_seconds * 60
WHERE warmup_serving_seconds IS NOT NULL;

COMMENT ON COLUMN public.tournaments.warmup_hitting_seconds IS
  'Per-team hitting duration in seconds when warmup_format is custom.';
COMMENT ON COLUMN public.tournaments.warmup_serving_seconds IS
  'Per-team (or shared) serving duration in seconds when warmup_format is custom.';
