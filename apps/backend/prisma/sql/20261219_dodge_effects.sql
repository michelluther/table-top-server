-- Effect codes for Ausweichen I/II/III (#59, PR 3): the app calculates the
-- Ausweichen value from them. The columns exist since 20261218.
--
-- Run once against the database, e.g.:
--   sqlite3 dsa_cockpit.sqlite3 < apps/backend/prisma/sql/20261219_dodge_effects.sql

-- Stop at the first error, so a failed statement cannot be followed by COMMIT.
.bail on

BEGIN;

CREATE TEMP TABLE effect (ability TEXT NOT NULL, code TEXT NOT NULL);
INSERT INTO effect VALUES
  ('Ausweichen I', 'dodge_1'),
  ('Ausweichen II', 'dodge_2'),
  ('Ausweichen III', 'dodge_3');

-- Abort if a name does not resolve, or an SF already has another effect:
-- the NOT NULL violation stops the script.
CREATE TEMP TABLE unresolved (name TEXT NOT NULL);
INSERT INTO unresolved
SELECT CASE WHEN (SELECT COUNT(*) FROM dsa_starter_specialability
                   WHERE name = e.ability AND (effect IS NULL OR effect = e.code)) = 1
            THEN 'ok' ELSE NULL END
  FROM effect e;

UPDATE dsa_starter_specialability
   SET effect = (SELECT code FROM effect WHERE ability = dsa_starter_specialability.name)
 WHERE name IN (SELECT ability FROM effect);

DROP TABLE unresolved;
DROP TABLE effect;

COMMIT;
