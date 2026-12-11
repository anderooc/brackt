-- brackt - Collegiate club volleyball tournament hub
-- Copyright (C) 2026 Andrew Chang
--
-- Add optional location (gym/building label) and directions/notes to courts
-- so hosts can distinguish courts beyond just a name.

ALTER TABLE public.courts
  ADD COLUMN IF NOT EXISTS location text,
  ADD COLUMN IF NOT EXISTS directions text;
