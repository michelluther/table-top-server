-- Talent Behinderung (eBE) becomes an executable rule instead of free text:
--
--   be_mode 'none'        not hindered
--   be_mode 'formula'     eBE = max(0, be_factor * BE + be_offset)
--   be_mode 'situational' the master decides (Sinnenschärfe, Wildnisleben)
--
-- Replaces dsa_starter_skill.behinderung, whose text had drifted
-- ('-' and 'n.a.', 'BEx2' and 'BE*2'). Also adds a signed per-hero BE
-- adjustment for load and Rüstungsgewöhnung, which are not modelled yet.
--
-- Run once against the database, e.g.:
--   sqlite3 dsa_cockpit.sqlite3 < apps/backend/prisma/sql/20261216_structured_talent_encumbrance.sql

-- Stop at the first error, so a failed check cannot be followed by COMMIT.
.bail on

BEGIN;

ALTER TABLE dsa_starter_skill ADD COLUMN be_mode TEXT NOT NULL DEFAULT 'none';
ALTER TABLE dsa_starter_skill ADD COLUMN be_factor INTEGER NOT NULL DEFAULT 0;
ALTER TABLE dsa_starter_skill ADD COLUMN be_offset INTEGER NOT NULL DEFAULT 0;
ALTER TABLE dsa_starter_skill ADD COLUMN be_note TEXT;

ALTER TABLE dsa_starter_character ADD COLUMN behinderung_modifier INTEGER NOT NULL DEFAULT 0;

-- Every text in use on 2026-12-16. Anything else stays 'none' and is caught by
-- the check below, which aborts the migration.
UPDATE dsa_starter_skill SET be_mode = 'formula', be_factor = 1, be_offset = 0
 WHERE behinderung = 'BE';
UPDATE dsa_starter_skill SET be_mode = 'formula', be_factor = 1, be_offset = 0, be_note = 'beim Entfesseln'
 WHERE behinderung = 'BE (beim entfesseln)';
UPDATE dsa_starter_skill SET be_mode = 'formula', be_factor = 2, be_offset = 0
 WHERE behinderung IN ('BEx2', 'BE*2');
UPDATE dsa_starter_skill SET be_mode = 'formula', be_factor = 1, be_offset = -CAST(substr(behinderung, 4) AS INTEGER)
 WHERE behinderung IN ('BE-1', 'BE-2', 'BE-3', 'BE-4');
UPDATE dsa_starter_skill SET be_mode = 'situational'
 WHERE behinderung IN ('situationsabhängig', 'je nach Situation');

-- Abort if a text was not recognised: the NOT NULL violation stops the script.
CREATE TEMP TABLE unrecognised_behinderung (text TEXT NOT NULL);
INSERT INTO unrecognised_behinderung
SELECT CASE WHEN behinderung IN ('-', 'n.a.') THEN 'ok' ELSE NULL END
  FROM dsa_starter_skill
 WHERE be_mode = 'none';
DROP TABLE unrecognised_behinderung;

-- Corrections to the Basisregelwerk (Kampftalente, Kampf S. 129ff.):
--   Armbrust BE–5 (was BE-2), Stäbe BE–2 (was BE-3),
--   Zweihandwaffen (its weapon is the Streitaxt, a Zweihand-Hiebwaffe) BE–3 (was BE-4).
UPDATE dsa_starter_skill SET be_offset = -5 WHERE name = 'Armbrust';
UPDATE dsa_starter_skill SET be_offset = -2 WHERE name = 'Stäbe';
UPDATE dsa_starter_skill SET be_offset = -3 WHERE name = 'Zweihandwaffen';

ALTER TABLE dsa_starter_skill DROP COLUMN behinderung;

COMMIT;
