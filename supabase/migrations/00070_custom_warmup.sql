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

-- Hosts can define a custom per-team hitting/serving warmup used by the
-- on-court timer and auto-scheduling reserved window.
ALTER TYPE public.warmup_format ADD VALUE IF NOT EXISTS 'custom';

ALTER TABLE public.tournaments
  ADD COLUMN IF NOT EXISTS warmup_hitting_minutes integer,
  ADD COLUMN IF NOT EXISTS warmup_serving_minutes integer;

COMMENT ON COLUMN public.tournaments.warmup_hitting_minutes IS
  'Per-team hitting minutes when warmup_format is custom.';
COMMENT ON COLUMN public.tournaments.warmup_serving_minutes IS
  'Per-team serving minutes when warmup_format is custom.';
