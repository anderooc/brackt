-- Track when hosts explicitly save payment / waiver / packet settings
-- so the early checklist can mark those configure steps done.
ALTER TABLE tournaments
  ADD COLUMN IF NOT EXISTS payment_settings_saved_at timestamptz,
  ADD COLUMN IF NOT EXISTS waiver_settings_saved_at timestamptz,
  ADD COLUMN IF NOT EXISTS packet_settings_saved_at timestamptz;

-- Existing tournaments that already turned features on (or wrote packet notes)
-- count as configured so checklist does not regress.
UPDATE tournaments
SET payment_settings_saved_at = COALESCE(updated_at, now())
WHERE payment_settings_saved_at IS NULL
  AND (
    payment_enabled = true
    OR payment_first_team_fee_cents IS NOT NULL
  );

UPDATE tournaments
SET waiver_settings_saved_at = COALESCE(updated_at, now())
WHERE waiver_settings_saved_at IS NULL
  AND waiver_enabled = true;

UPDATE tournaments
SET packet_settings_saved_at = COALESCE(updated_at, now())
WHERE packet_settings_saved_at IS NULL
  AND packet_notes IS NOT NULL
  AND btrim(packet_notes) <> '';
