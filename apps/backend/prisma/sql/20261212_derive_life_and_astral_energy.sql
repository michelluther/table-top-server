-- Max LE and AE are derived from the attributes instead of being stored:
--
--   max LE = round((KO + KO + KK) / 2) + life_modifier + life_bought          (bought <= KO/2)
--   max AE = round((MU + IN + CH) / 2) + magic_energy_modifier + magic_energy_bought  (bought <= CH)
--
-- Replaces the stored totals dsa_starter_character.life and .magic_energy,
-- which were never updated when KO/KK (or MU/IN/CH) were raised.
--
-- Run once against the database, e.g.:
--   sqlite3 dsa_cockpit.sqlite3 < apps/backend/prisma/sql/20261212_derive_life_and_astral_energy.sql

BEGIN;

ALTER TABLE dsa_starter_character ADD COLUMN life_modifier INTEGER NOT NULL DEFAULT 0;
ALTER TABLE dsa_starter_character ADD COLUMN life_bought INTEGER NOT NULL DEFAULT 0;
ALTER TABLE dsa_starter_character ADD COLUMN magic_energy_modifier INTEGER NOT NULL DEFAULT 0;
ALTER TABLE dsa_starter_character ADD COLUMN magic_energy_bought INTEGER NOT NULL DEFAULT 0;

-- Default for every character: keep today's maximum and count all of it above
-- the basis as modifier. (x + 1) / 2 in integer arithmetic rounds x / 2 half up.
UPDATE dsa_starter_character
   SET life_modifier = life - (2 * KO + KK + 1) / 2;

UPDATE dsa_starter_character
   SET magic_energy_modifier = magic_energy - (MU + "IN" + CH + 1) / 2
 WHERE type_id IN (SELECT id FROM dsa_starter_herotype WHERE knowsMagic = 1);

-- Heroes: split agreed on 2026-12-12 from the database history in git.
-- modifier = race bonus from the culture (Thorwaler +11, Mittelländer/Tulamide +10,
-- Vollzauberer AE +12); bought = the rest of the offset above the basis at the
-- last point the stored value was set. This also restores the LE/AE that was
-- never added when the attributes rose (Torgal +1, Thore +3, Modred +2 LE / +3 AE).
UPDATE dsa_starter_character SET life_modifier = 11, life_bought = 4 WHERE id = 1 AND name = 'Torgal';
UPDATE dsa_starter_character SET life_modifier = 10, life_bought = 5 WHERE id = 2 AND name = 'Golini';
UPDATE dsa_starter_character SET life_modifier = 10, life_bought = 5 WHERE id = 3 AND name = 'Thore';
UPDATE dsa_starter_character SET life_modifier = 10, life_bought = 3,
                                 magic_energy_modifier = 12, magic_energy_bought = 10
                           WHERE id = 4 AND name = 'Modred';

ALTER TABLE dsa_starter_character DROP COLUMN life;
ALTER TABLE dsa_starter_character DROP COLUMN magic_energy;

COMMIT;
