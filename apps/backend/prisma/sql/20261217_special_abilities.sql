-- Sonderfertigkeiten (special abilities): a catalog from the DSA 4.1
-- Basisregelwerk, their checkable prerequisites, and the SFs of each hero.
--
-- The catalog holds facts and numbers only (names, AP costs, prerequisites).
-- No rule text: the repository and this database file are public.
-- Not included from the reference table: Elfenlieder and Stabzauber (groups
-- described elsewhere) and Repräsentation/Ritualkenntnis (part of the training).
--
-- Run once against the database, e.g.:
--   sqlite3 dsa_cockpit.sqlite3 < apps/backend/prisma/sql/20261217_special_abilities.sql

-- Stop at the first error, so a failed statement cannot be followed by COMMIT.
.bail on

BEGIN;

-- CreateTable
CREATE TABLE "dsa_starter_specialability" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "name" TEXT NOT NULL,
    "base_name" TEXT NOT NULL,
    "group" TEXT NOT NULL,
    "ap_cost" INTEGER,
    "ap_cost_further" INTEGER,
    "ap_cost_note" TEXT,
    "parameter_kind" TEXT NOT NULL DEFAULT 'none',
    "parameter_hint" TEXT,
    "replaces_id" INTEGER,
    "prerequisite_note" TEXT,
    CONSTRAINT "dsa_starter_specialability_replaces_id_fkey" FOREIGN KEY ("replaces_id") REFERENCES "dsa_starter_specialability" ("id") ON DELETE NO ACTION ON UPDATE NO ACTION
);
-- CreateTable
CREATE TABLE "dsa_starter_specialabilityrequirement" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "ability_id" INTEGER NOT NULL,
    "kind" TEXT NOT NULL,
    "key" TEXT,
    "skill_id" INTEGER,
    "required_ability_id" INTEGER,
    "min_value" INTEGER,
    CONSTRAINT "dsa_starter_specialabilityrequirement_ability_id_fkey" FOREIGN KEY ("ability_id") REFERENCES "dsa_starter_specialability" ("id") ON DELETE CASCADE ON UPDATE NO ACTION,
    CONSTRAINT "dsa_starter_specialabilityrequirement_required_ability_id_fkey" FOREIGN KEY ("required_ability_id") REFERENCES "dsa_starter_specialability" ("id") ON DELETE NO ACTION ON UPDATE NO ACTION,
    CONSTRAINT "dsa_starter_specialabilityrequirement_skill_id_fkey" FOREIGN KEY ("skill_id") REFERENCES "dsa_starter_skill" ("id") ON DELETE NO ACTION ON UPDATE NO ACTION
);
-- CreateTable
CREATE TABLE "dsa_starter_characterhasspecialability" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "character_id" INTEGER NOT NULL,
    "ability_id" INTEGER NOT NULL,
    "skill_id" INTEGER,
    "armor_id" INTEGER,
    "weapon_id" INTEGER,
    "parameter_text" TEXT,
    CONSTRAINT "dsa_starter_characterhasspecialability_character_id_fkey" FOREIGN KEY ("character_id") REFERENCES "dsa_starter_character" ("id") ON DELETE CASCADE ON UPDATE NO ACTION,
    CONSTRAINT "dsa_starter_characterhasspecialability_ability_id_fkey" FOREIGN KEY ("ability_id") REFERENCES "dsa_starter_specialability" ("id") ON DELETE NO ACTION ON UPDATE NO ACTION,
    CONSTRAINT "dsa_starter_characterhasspecialability_skill_id_fkey" FOREIGN KEY ("skill_id") REFERENCES "dsa_starter_skill" ("id") ON DELETE SET NULL ON UPDATE NO ACTION,
    CONSTRAINT "dsa_starter_characterhasspecialability_armor_id_fkey" FOREIGN KEY ("armor_id") REFERENCES "dsa_starter_armor" ("id") ON DELETE SET NULL ON UPDATE NO ACTION,
    CONSTRAINT "dsa_starter_characterhasspecialability_weapon_id_fkey" FOREIGN KEY ("weapon_id") REFERENCES "dsa_starter_weapon" ("id") ON DELETE SET NULL ON UPDATE NO ACTION
);
-- CreateIndex
CREATE UNIQUE INDEX "dsa_starter_specialability_name_key" ON "dsa_starter_specialability"("name");
-- CreateIndex
CREATE INDEX "dsa_starter_specialabilityrequirement_ability_id_idx" ON "dsa_starter_specialabilityrequirement"("ability_id");
-- CreateIndex
CREATE INDEX "dsa_starter_characterhasspecialability_character_id_idx" ON "dsa_starter_characterhasspecialability"("character_id");

-- Catalog -------------------------------------------------------------------
INSERT INTO dsa_starter_specialability
  (name, base_name, "group", ap_cost, ap_cost_further, ap_cost_note, parameter_kind, parameter_hint, prerequisite_note)
VALUES
  -- allgemein
  ('Akklimatisierung', 'Akklimatisierung', 'allgemein', 150, NULL, NULL, 'text', 'Hitze oder Kälte', '5 Jahre Aufenthalt; nicht bei Generierung'),
  ('Geländekunde', 'Geländekunde', 'allgemein', 150, 100, NULL, 'text', 'Gelände', '12 Monate im Gelände'),
  ('Kulturkunde', 'Kulturkunde', 'allgemein', 150, NULL, 'eigene Kultur 0', 'text', 'Kultur', 'Sprache der Kultur ≥ 5; 1 Jahr'),
  ('Meister der Improvisation', 'Meister der Improvisation', 'allgemein', 200, NULL, NULL, 'none', NULL, NULL),
  ('Nandusgefälliges Wissen', 'Nandusgefälliges Wissen', 'allgemein', 200, NULL, NULL, 'none', NULL, NULL),
  ('Ortskenntnis', 'Ortskenntnis', 'allgemein', 150, 100, NULL, 'text', 'Ort', '½ Jahr Aufenthalt'),
  ('Standfest', 'Standfest', 'allgemein', 200, NULL, NULL, 'none', NULL, NULL),
  ('Talentspezialisierung', 'Talentspezialisierung', 'allgemein', NULL, NULL, '20 × Aktivierungsfaktor', 'talent_text', 'Spezialgebiet', 'weitere Spezialisierungen: TaW 14 / 21 / 28'),
  -- kampf
  ('Aufmerksamkeit', 'Aufmerksamkeit', 'kampf', 200, NULL, NULL, 'none', NULL, NULL),
  ('Ausweichen I', 'Ausweichen', 'kampf', 300, NULL, NULL, 'none', NULL, NULL),
  ('Ausweichen II', 'Ausweichen', 'kampf', 200, NULL, NULL, 'none', NULL, NULL),
  ('Ausweichen III', 'Ausweichen', 'kampf', 200, NULL, NULL, 'none', NULL, NULL),
  ('Betäubungsschlag', 'Betäubungsschlag', 'kampf', 200, NULL, NULL, 'none', NULL, NULL),
  ('Defensiver Kampfstil', 'Defensiver Kampfstil', 'kampf', 100, NULL, NULL, 'none', NULL, NULL),
  ('Finte', 'Finte', 'kampf', 200, NULL, NULL, 'none', NULL, 'AT-Basis 8 (in der Regelreferenz in Klammern)'),
  ('Kampf im Wasser', 'Kampf im Wasser', 'kampf', 100, NULL, NULL, 'none', NULL, NULL),
  ('Kampfreflexe', 'Kampfreflexe', 'kampf', 300, NULL, NULL, 'none', NULL, NULL),
  ('Linkhand', 'Linkhand', 'kampf', 300, NULL, NULL, 'none', NULL, NULL),
  ('Meisterparade', 'Meisterparade', 'kampf', 200, NULL, NULL, 'none', NULL, NULL),
  ('Reiterkampf', 'Reiterkampf', 'kampf', 200, NULL, NULL, 'none', NULL, NULL),
  ('Rüstungsgewöhnung I', 'Rüstungsgewöhnung', 'kampf', 150, NULL, NULL, 'armor', 'Rüstungsstück', NULL),
  ('Rüstungsgewöhnung II', 'Rüstungsgewöhnung', 'kampf', 300, NULL, NULL, 'none', NULL, NULL),
  ('Scharfschütze', 'Scharfschütze', 'kampf', 300, NULL, 'je Talent', 'talent', 'Fernkampftalent', NULL),
  ('Schildkampf I', 'Schildkampf', 'kampf', 200, NULL, NULL, 'none', NULL, NULL),
  ('Schildkampf II', 'Schildkampf', 'kampf', 200, NULL, NULL, 'none', NULL, NULL),
  ('Schnellladen', 'Schnellladen', 'kampf', 200, NULL, 'je Talent', 'talent', 'Bogen oder Armbrust', NULL),
  ('Schnellziehen', 'Schnellziehen', 'kampf', 200, NULL, NULL, 'none', NULL, NULL),
  ('Waffenlose Kampftechnik: Hammerfaust', 'Hammerfaust', 'kampf', 150, NULL, NULL, 'none', NULL, NULL),
  ('Waffenlose Kampftechnik: Unauer Schule', 'Unauer Schule', 'kampf', 150, NULL, NULL, 'none', NULL, NULL),
  ('Waffenspezialisierung', 'Waffenspezialisierung', 'kampf', NULL, NULL, '20 × Aktivierungsfaktor', 'weapon', 'Waffe', 'weitere Spezialisierungen: TaW 14 / 21'),
  ('Wuchtschlag', 'Wuchtschlag', 'kampf', 200, NULL, NULL, 'none', NULL, NULL),
  -- magie
  ('Astrale Meditation', 'Astrale Meditation', 'magie', 100, NULL, 'Elfen 150', 'none', NULL, 'Vollzauberer'),
  ('Große Meditation', 'Große Meditation', 'magie', NULL, NULL, 'je Durchführung 400', 'none', NULL, NULL),
  ('Regeneration I', 'Regeneration', 'magie', 100, NULL, NULL, 'none', NULL, 'Voll- oder Viertelzauberer'),
  ('Regeneration II', 'Regeneration', 'magie', 100, NULL, NULL, 'none', NULL, 'Vollzauberer'),
  ('Salasandra', 'Salasandra', 'magie', 200, NULL, 'Auelfen automatisch; 200 für eine neue Sippe', 'none', NULL, 'Elf oder Halbelf; Zweistimmiger Gesang'),
  ('Merkmalskenntnis', 'Merkmalskenntnis', 'magie', NULL, NULL, NULL, 'text', 'Merkmal', NULL);

-- Levels: the higher one replaces the lower one.
UPDATE dsa_starter_specialability SET replaces_id = (SELECT id FROM dsa_starter_specialability WHERE name = 'Ausweichen I') WHERE name = 'Ausweichen II';
UPDATE dsa_starter_specialability SET replaces_id = (SELECT id FROM dsa_starter_specialability WHERE name = 'Ausweichen II') WHERE name = 'Ausweichen III';
UPDATE dsa_starter_specialability SET replaces_id = (SELECT id FROM dsa_starter_specialability WHERE name = 'Rüstungsgewöhnung I') WHERE name = 'Rüstungsgewöhnung II';
UPDATE dsa_starter_specialability SET replaces_id = (SELECT id FROM dsa_starter_specialability WHERE name = 'Schildkampf I') WHERE name = 'Schildkampf II';
UPDATE dsa_starter_specialability SET replaces_id = (SELECT id FROM dsa_starter_specialability WHERE name = 'Regeneration I') WHERE name = 'Regeneration II';

-- Checkable prerequisites ---------------------------------------------------
CREATE TEMP TABLE req (ability TEXT NOT NULL, kind TEXT NOT NULL, key TEXT, skill TEXT, required TEXT, min_value INTEGER);
INSERT INTO req VALUES
  ('Akklimatisierung', 'attribute', 'KO', NULL, NULL, 12),
  ('Kulturkunde', 'attribute', 'KL', NULL, NULL, 10),
  ('Kulturkunde', 'attribute', 'IN', NULL, NULL, 10),
  ('Meister der Improvisation', 'attribute', 'IN', NULL, NULL, 12),
  ('Meister der Improvisation', 'attribute', 'FF', NULL, NULL, 12),
  ('Nandusgefälliges Wissen', 'attribute', 'KL', NULL, NULL, 12),
  ('Nandusgefälliges Wissen', 'attribute', 'IN', NULL, NULL, 12),
  ('Standfest', 'attribute', 'GE', NULL, NULL, 12),
  ('Talentspezialisierung', 'parameter_talent', NULL, NULL, NULL, 7),
  ('Aufmerksamkeit', 'attribute', 'IN', NULL, NULL, 12),
  ('Ausweichen I', 'attribute', 'GE', NULL, NULL, 10),
  ('Ausweichen II', 'attribute', 'GE', NULL, NULL, 12),
  ('Ausweichen II', 'ability', NULL, NULL, 'Ausweichen I', NULL),
  ('Ausweichen II', 'ability', NULL, NULL, 'Aufmerksamkeit', NULL),
  ('Ausweichen III', 'attribute', 'GE', NULL, NULL, 15),
  ('Ausweichen III', 'ability', NULL, NULL, 'Ausweichen II', NULL),
  ('Ausweichen III', 'ability', NULL, NULL, 'Kampfreflexe', NULL),
  ('Betäubungsschlag', 'ability', NULL, NULL, 'Finte', NULL),
  ('Betäubungsschlag', 'ability', NULL, NULL, 'Wuchtschlag', NULL),
  ('Defensiver Kampfstil', 'attribute', 'GE', NULL, NULL, 12),
  ('Defensiver Kampfstil', 'ability', NULL, NULL, 'Meisterparade', NULL),
  ('Finte', 'attribute', 'GE', NULL, NULL, 12),
  ('Kampf im Wasser', 'attribute', 'GE', NULL, NULL, 12),
  ('Kampf im Wasser', 'talent', NULL, 'Körperbeherrschung', NULL, 7),
  ('Kampfreflexe', 'basis', 'INI', NULL, NULL, 10),
  ('Linkhand', 'attribute', 'KK', NULL, NULL, 10),
  ('Linkhand', 'attribute', 'GE', NULL, NULL, 10),
  ('Meisterparade', 'basis', 'PA', NULL, NULL, 8),
  ('Reiterkampf', 'talent', NULL, 'Reiten', NULL, 7),
  ('Rüstungsgewöhnung I', 'attribute', 'KK', NULL, NULL, 10),
  ('Rüstungsgewöhnung II', 'attribute', 'KK', NULL, NULL, 12),
  ('Rüstungsgewöhnung II', 'ability', NULL, NULL, 'Rüstungsgewöhnung I', NULL),
  ('Scharfschütze', 'parameter_talent', NULL, NULL, NULL, 7),
  ('Schildkampf I', 'attribute', 'KK', NULL, NULL, 12),
  ('Schildkampf I', 'ability', NULL, NULL, 'Linkhand', NULL),
  ('Schildkampf II', 'attribute', 'KK', NULL, NULL, 15),
  ('Schildkampf II', 'ability', NULL, NULL, 'Schildkampf I', NULL),
  ('Schnellladen', 'attribute', 'FF', NULL, NULL, 12),
  ('Schnellladen', 'attribute', 'KK', NULL, NULL, 12),
  ('Schnellladen', 'parameter_talent', NULL, NULL, NULL, 7),
  ('Schnellziehen', 'attribute', 'GE', NULL, NULL, 12),
  ('Schnellziehen', 'attribute', 'FF', NULL, NULL, 10),
  ('Waffenlose Kampftechnik: Hammerfaust', 'talent', NULL, 'Raufen', NULL, 7),
  ('Waffenlose Kampftechnik: Unauer Schule', 'talent', NULL, 'Ringen', NULL, 7),
  ('Waffenspezialisierung', 'parameter_talent', NULL, NULL, NULL, 7),
  ('Wuchtschlag', 'attribute', 'KK', NULL, NULL, 12),
  ('Astrale Meditation', 'attribute', 'IN', NULL, NULL, 13),
  ('Große Meditation', 'attribute', 'KL', NULL, NULL, 12),
  ('Große Meditation', 'attribute', 'IN', NULL, NULL, 12),
  ('Regeneration I', 'attribute', 'IN', NULL, NULL, 12),
  ('Regeneration II', 'attribute', 'IN', NULL, NULL, 15),
  ('Regeneration II', 'ability', NULL, NULL, 'Regeneration I', NULL);

INSERT INTO dsa_starter_specialabilityrequirement (ability_id, kind, key, skill_id, required_ability_id, min_value)
SELECT a.id, r.kind, r.key,
       (SELECT id FROM dsa_starter_skill WHERE name = r.skill),
       (SELECT id FROM dsa_starter_specialability WHERE name = r.required),
       r.min_value
  FROM req r JOIN dsa_starter_specialability a ON a.name = r.ability;

-- Abort if a name did not resolve: the NOT NULL violation stops the script.
CREATE TEMP TABLE unresolved (name TEXT NOT NULL);
INSERT INTO unresolved
SELECT CASE WHEN (SELECT COUNT(*) FROM dsa_starter_specialability WHERE name = r.ability) = 1
             AND (r.skill IS NULL OR (SELECT COUNT(*) FROM dsa_starter_skill WHERE name = r.skill) = 1)
             AND (r.required IS NULL OR (SELECT COUNT(*) FROM dsa_starter_specialability WHERE name = r.required) = 1)
            THEN 'ok' ELSE NULL END
  FROM req r;
DROP TABLE unresolved;
DROP TABLE req;

COMMIT;
