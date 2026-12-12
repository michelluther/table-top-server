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
