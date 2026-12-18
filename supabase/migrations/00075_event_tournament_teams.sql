-- Event-only teams scoped to a single tournament (hidden from club directory).
ALTER TABLE teams
  ADD COLUMN IF NOT EXISTS event_tournament_id uuid
    REFERENCES tournaments (id) ON DELETE CASCADE;

CREATE INDEX IF NOT EXISTS teams_event_tournament_id_idx
  ON teams (event_tournament_id)
  WHERE event_tournament_id IS NOT NULL;
