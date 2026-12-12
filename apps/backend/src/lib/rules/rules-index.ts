/**
 * Rules index
 *
 * Splits the rules reference (Markdown with numbered `##` / `###` headings and
 * page references like "(S. 138)") into sections and stores them in a SQLite
 * FTS5 full-text index, so a rules question can be answered from the few
 * sections it is about.
 */

import Database from 'better-sqlite3';

export interface RulesSection {
  /** Section number as written in the reference, e.g. "7.8". */
  section: string;
  heading: string;
  /** Heading of the enclosing `##` section, null for top-level sections. */
  parentHeading: string | null;
  /** Page reference as written in the reference, e.g. "S. 140f.", or null. */
  page: string | null;
  body: string;
}

export interface RulesIndex {
  search(question: string, limit: number): RulesSection[];
  close(): void;
}

const HEADING = /^(#{2,3})\s+(\d+(?:\.\d+)*)\.?\s+(.+?)\s*$/;
/** Trailing "(S. 140f.)", "(optional, S. 147ff.)" or "(S. 147; note)" of a heading. */
const PAGE_SUFFIX = /\s*\((?:(.*?),\s*)?S\.\s*([^);]+)[^)]*\)\s*$/;

function parseHeading(text: string): { heading: string; page: string | null } {
  const match = text.match(PAGE_SUFFIX);
  if (!match) return { heading: text, page: null };
  const [, note, page] = match;
  const base = text.slice(0, match.index).trim();
  return { heading: note ? `${base} (${note.trim()})` : base, page: `S. ${page.trim()}` };
}

function parseSections(markdown: string): RulesSection[] {
  const sections: RulesSection[] = [];
  let current: RulesSection | null = null;
  let parentHeading: string | null = null;

  for (const line of markdown.split('\n')) {
    const match = line.match(HEADING);
    if (match) {
      const [, hashes, number, rest] = match;
      const { heading, page } = parseHeading(rest);
      const isTopLevel = hashes.length === 2;
      current = {
        section: number,
        heading,
        parentHeading: isTopLevel ? null : parentHeading,
        page,
        body: '',
      };
      if (isTopLevel) parentHeading = heading;
      sections.push(current);
    } else if (/^#\s/.test(line)) {
      current = null;
    } else if (current) {
      current.body += `${line}\n`;
    }
  }

  return sections.map((s) => ({ ...s, body: s.body.trim() }));
}

export function buildRulesIndex(markdown: string, dbPath: string): { sectionCount: number } {
  const sections = parseSections(markdown);
  const db = new Database(dbPath);
  try {
    db.exec('DROP TABLE IF EXISTS rules');
    db.exec(
      `CREATE VIRTUAL TABLE rules USING fts5(
        section UNINDEXED, heading, parent_heading, page UNINDEXED, body,
        tokenize = 'unicode61 remove_diacritics 2'
      )`
    );
    const insert = db.prepare(
      'INSERT INTO rules (section, heading, parent_heading, page, body) VALUES (?, ?, ?, ?, ?)'
    );
    db.transaction(() => {
      for (const s of sections) insert.run(s.section, s.heading, s.parentHeading, s.page, s.body);
    })();
  } finally {
    db.close();
  }
  return { sectionCount: sections.length };
}

/** Turns free text into an FTS5 query: every word of 3+ letters, prefix-matched, OR-combined. */
function toFtsQuery(question: string): string | null {
  const words = question.match(/[\p{L}\p{N}]{3,}/gu) ?? [];
  if (words.length === 0) return null;
  return words.map((w) => `"${w}"*`).join(' OR ');
}

export function openRulesIndex(dbPath: string): RulesIndex {
  const db = new Database(dbPath, { readonly: true, fileMustExist: true });
  const query = db.prepare(
    `SELECT section, heading, parent_heading AS parentHeading, page, body
     FROM rules WHERE rules MATCH ? ORDER BY bm25(rules) LIMIT ?`
  );

  return {
    search(question, limit) {
      const fts = toFtsQuery(question);
      if (!fts) return [];
      return query.all(fts, limit) as RulesSection[];
    },
    close() {
      db.close();
    },
  };
}
