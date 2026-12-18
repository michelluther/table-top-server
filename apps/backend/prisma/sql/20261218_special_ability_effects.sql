-- Effect codes for the Sonderfertigkeiten the app calculates (#59, PR 2):
-- Rüstungsgewöhnung I/II (BE), Kampfreflexe (INI), Waffenspezialisierung
-- (AT/PA or FK of one weapon), Hammerfaust / Unauer Schule (AT/PA of Raufen
-- or Ringen) and Talentspezialisierung (TaW in the special field).
--
-- Columns are added in place, so the heroes' SFs keep pointing at the same rows.
--
-- Run once against the database, e.g.:
--   sqlite3 dsa_cockpit.sqlite3 < apps/backend/prisma/sql/20261218_special_ability_effects.sql

-- Stop at the first error, so a failed statement cannot be followed by COMMIT.
.bail on

BEGIN;

ALTER TABLE "dsa_starter_specialability" ADD COLUMN "effect" TEXT;
ALTER TABLE "dsa_starter_specialability" ADD COLUMN "effect_skill_id" INTEGER
  CONSTRAINT "dsa_starter_specialability_effect_skill_id_fkey"
  REFERENCES "dsa_starter_skill" ("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

CREATE TEMP TABLE effect (ability TEXT NOT NULL, code TEXT NOT NULL, skill TEXT);
INSERT INTO effect VALUES
  ('Rüstungsgewöhnung I', 'armor_familiarity_1', NULL),
  ('Rüstungsgewöhnung II', 'armor_familiarity_2', NULL),
  ('Kampfreflexe', 'combat_reflexes', NULL),
  ('Waffenspezialisierung', 'weapon_specialization', NULL),
  ('Waffenlose Kampftechnik: Hammerfaust', 'unarmed_technique', 'Raufen'),
  ('Waffenlose Kampftechnik: Unauer Schule', 'unarmed_technique', 'Ringen'),
  ('Talentspezialisierung', 'talent_specialization', NULL);

-- Abort if an SF or talent name does not resolve: the NOT NULL violation stops the script.
CREATE TEMP TABLE unresolved (name TEXT NOT NULL);
INSERT INTO unresolved
SELECT CASE WHEN (SELECT COUNT(*) FROM dsa_starter_specialability WHERE name = e.ability) = 1
             AND (e.skill IS NULL OR (SELECT COUNT(*) FROM dsa_starter_skill WHERE name = e.skill) = 1)
            THEN 'ok' ELSE NULL END
  FROM effect e;

UPDATE dsa_starter_specialability
   SET effect = (SELECT code FROM effect WHERE ability = dsa_starter_specialability.name),
       effect_skill_id = (SELECT s.id FROM effect e JOIN dsa_starter_skill s ON s.name = e.skill
                           WHERE e.ability = dsa_starter_specialability.name)
 WHERE name IN (SELECT ability FROM effect);

DROP TABLE unresolved;
DROP TABLE effect;

COMMIT;
