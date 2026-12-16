/**
 * Rules index tests (seam B: build the index from a rules reference, then search it).
 *
 * Uses a fixture reference with made-up rules in the real reference's format.
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { buildRulesIndex, openRulesIndex } from '../rules-index';

const fixture = fs.readFileSync(
  path.join(__dirname, '../../../../tests/fixtures/rules-reference.md'),
  'utf8'
);

describe('Rules index', () => {
  let dir: string;
  let dbPath: string;

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rules-index-'));
    dbPath = path.join(dir, 'rules-index.sqlite3');
  });

  afterEach(() => {
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it('finds the section a question is about, with number, heading, parent and page', () => {
    buildRulesIndex(fixture, dbPath);
    const index = openRulesIndex(dbPath);

    const [best] = index.search('Wie funktioniert eine Kesselprobe?', 3);
    index.close();

    expect(best).toMatchObject({
      section: '1.1',
      heading: 'Kesselprobe',
      parentHeading: 'Grundlagen',
      page: 'S. 12',
    });
    expect(best.body).toContain('drei Kupferwürfeln');
  });

  it.each([
    ['Luftschiffe Rückenwind', '2', 'Luftschiffe', null, 'S. 40–45'],
    ['Würfelbecher Messing', '1', 'Grundlagen', null, 'S. 10f.'],
    ['Ballast Sandsack', '2.2', 'Ballastwurf', 'Luftschiffe', 'S. 43f.'],
    ['Sturmlaterne Nebel', '1.2', 'Laternenkunde', 'Grundlagen', null],
    ['Gewitter Blitztabelle', '2.3', 'Sturmflug (optional)', 'Luftschiffe', 'S. 44'],
  ])('keeps the page notation for "%s"', (question, section, heading, parentHeading, page) => {
    buildRulesIndex(fixture, dbPath);
    const index = openRulesIndex(dbPath);

    const [best] = index.search(question, 1);
    index.close();

    expect(best).toMatchObject({ section, heading, parentHeading, page });
  });

  it('finds a single table row by name, with its table title and column names', () => {
    buildRulesIndex(fixture, dbPath);
    const index = openRulesIndex(dbPath);

    const [best] = index.search('Kristallkanone', 3);
    index.close();

    expect(best).toMatchObject({
      section: '2.4',
      heading: 'Luftwaffen',
      parentHeading: 'Luftschiffe',
      page: 'S. 46',
      table: 'Bordwaffen',
    });
    expect(best.body).toBe('Waffe: Kristallkanone · Schaden: 3W6+2 · Reichweite: 80 Schritt');
  });

  it('finds the row a question names even when another table is named like the question', () => {
    buildRulesIndex(fixture, dbPath);
    const index = openRulesIndex(dbPath);

    const hits = index.search('Was kostet eine Kristallkanone?', 3);
    index.close();

    expect(hits.map((s) => s.body)).toContain(
      'Waffe: Kristallkanone · Schaden: 3W6+2 · Reichweite: 80 Schritt'
    );
  });

  it('does not match entries on question words alone', () => {
    buildRulesIndex(fixture, dbPath);
    const index = openRulesIndex(dbPath);

    const hits = index.search('Was bewirkt eine Kesselprobe, wie oft und wann?', 3);
    index.close();

    expect(hits.map((s) => s.section)).toEqual(['1.1']);
  });

  it('names a table without its own bold title after its section', () => {
    buildRulesIndex(fixture, dbPath);
    const index = openRulesIndex(dbPath);

    const [best] = index.search('Blendlaterne', 3);
    index.close();

    expect(best).toMatchObject({ section: '1.2', table: 'Laternenkunde' });
    expect(best.body).toBe('Laterne: Blendlaterne · Leuchtweite: 15 Schritt');
  });

  it('flags the conventions and the cheat sheet as always included, whole and with their tables', () => {
    buildRulesIndex(fixture, dbPath);
    const index = openRulesIndex(dbPath);

    const always = index.alwaysIncluded();
    index.close();

    expect(always.map((s) => [s.section, s.heading])).toEqual([
      ['0', 'Konventionen'],
      ['12', 'Kurz-Spickzettel'],
    ]);
    expect(always[0].body).toContain('| HW | Höhenwert in Schritt über Grund |');
    expect(always[1].body).toBe('- **Merksatz:** Erst laden, dann zielen.');
  });

  it('reports the number of sections and the sections without a page reference', () => {
    const report = buildRulesIndex(fixture, dbPath);

    expect(report.sectionCount).toBe(11);
    expect(report.sectionsWithoutPage).toEqual([
      { section: '1.2', heading: 'Laternenkunde' },
      { section: '12', heading: 'Kurz-Spickzettel' },
    ]);
  });

  it('rebuilding replaces the previous index', () => {
    buildRulesIndex(fixture, dbPath);
    buildRulesIndex('## 9. Neuregel (S. 99)\n\nNur die Neuregel gilt.\n', dbPath);
    const index = openRulesIndex(dbPath);

    const oldHits = index.search('Kesselprobe', 5);
    const newHits = index.search('Neuregel', 5);
    index.close();

    expect(oldHits).toEqual([]);
    expect(newHits.map((s) => s.section)).toEqual(['9']);
  });
});
