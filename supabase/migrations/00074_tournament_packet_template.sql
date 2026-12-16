-- PDF layout template for downloadable tournament packets
ALTER TABLE tournaments
  ADD COLUMN IF NOT EXISTS packet_template text NOT NULL DEFAULT 'center_court';

ALTER TABLE tournaments
  DROP CONSTRAINT IF EXISTS tournaments_packet_template_check;

ALTER TABLE tournaments
  ADD CONSTRAINT tournaments_packet_template_check
  CHECK (packet_template IN ('center_court', 'match_day', 'clean_sheet'));
