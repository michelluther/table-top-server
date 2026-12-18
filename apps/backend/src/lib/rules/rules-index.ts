/**
 * Rules index
 *
 * Splits the rules reference (Markdown with numbered `##` / `###` headings and
 * page references like "(S. 138)") into sections and stores them in a SQLite
 * FTS5 full-text index, so a rules question can be answered from the few
 * sections it is about. Tables are split into one entry per row, so a question
 * about one weapon or spell does not pull in the whole table.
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
  /** For a table row: the table's title (bold label before it, else the section heading); null for prose. */
  table: string | null;
  /** Prose of the section, or for a table row "Column: value · Column: value". */
  body: string;
}

export interface RulesIndex {
  search(question: string, limit: number): RulesSection[];
  /** Sections every answer needs (conventions, cheat sheet), whole and in reference order. */
  alwaysIncluded(): RulesSection[];
  /** The given section numbers that the index knows, with heading and page, in the given order. */
  findSections(sections: string[]): Array<Pick<RulesSection, 'section' | 'heading' | 'page'>>;
  close(): void;
}

/** Top-level sections added to every prompt instead of being retrieved. */
const ALWAYS_INCLUDED = /^(Konventionen|Kurz-Spickzettel)\b/;

const isAlwaysIncluded = (s: RulesSection) => s.parentHeading === null && ALWAYS_INCLUDED.test(s.heading);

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

const isTableLine = (line: string) => line.trimStart().startsWith('|');

function cells(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((cell) => cell.trim());
}

/** A bold line right before a table ("**Nahkampf**") is its title; otherwise the section names it. */
function tableTitle(proseBefore: string[], section: RulesSection): string {
  const last = [...proseBefore].reverse().find((line) => line.trim() !== '');
  const bold = last?.trim().match(/^\*\*([^*]+)\*\*:?$/);
  return bold ? bold[1].trim() : section.heading;
}

/** Splits a section into its prose entry and one entry per table row. */
function splitTables(section: RulesSection): RulesSection[] {
  const lines = section.body.split('\n');
  const prose: string[] = [];
  const rows: RulesSection[] = [];

  for (let i = 0; i < lines.length; ) {
    if (!isTableLine(lines[i])) {
      prose.push(lines[i++]);
      continue;
    }
    const tableLines: string[] = [];
    while (i < lines.length && isTableLine(lines[i])) tableLines.push(lines[i++]);
    const [header, , ...dataRows] = tableLines;
    const columns = cells(header);
    const title = tableTitle(prose, section);
    for (const row of dataRows) {
      const body = cells(row)
        .map((value, c) => (value ? `${columns[c] ?? ''}: ${value}` : null))
        .filter(Boolean)
        .join(' · ');
      rows.push({ ...section, table: title, body });
    }
  }

  const body = prose.join('\n').trim();
  // A section that is only a table (or only subsections) has no prose entry of its own.
  return body ? [{ ...section, body }, ...rows] : rows;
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
        table: null,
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

export interface RulesIndexReport {
  sectionCount: number;
  /** Sections whose heading has no "(S. …)", in reference order, for the GM to fix. */
  sectionsWithoutPage: { section: string; heading: string }[];
}

export function buildRulesIndex(markdown: string, dbPath: string): RulesIndexReport {
  const sections = parseSections(markdown);
  const entries = sections.flatMap((s) =>
    isAlwaysIncluded(s) ? [{ ...s, always: 1 }] : splitTables(s).map((e) => ({ ...e, always: 0 }))
  );
  const db = new Database(dbPath);
  try {
    db.exec('DROP TABLE IF EXISTS rules');
    db.exec(
      `CREATE VIRTUAL TABLE rules USING fts5(
        section UNINDEXED, heading, parent_heading, page UNINDEXED, table_title, body, always UNINDEXED,
        tokenize = 'unicode61 remove_diacritics 2'
      )`
    );
    const insert = db.prepare(
      `INSERT INTO rules (section, heading, parent_heading, page, table_title, body, always)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    );
    db.transaction(() => {
      for (const e of entries) insert.run(e.section, e.heading, e.parentHeading, e.page, e.table, e.body, e.always);
    })();
  } finally {
    db.close();
  }
  return {
    sectionCount: sections.length,
    sectionsWithoutPage: sections
      .filter((s) => s.page === null)
      .map(({ section, heading }) => ({ section, heading })),
  };
}

/** At most this many rows of one table in the results, so one table can't crowd out the rest. */
const ROWS_PER_TABLE = 2;

/**
 * German question and function words: they say how something is asked, not what
 * it is about, and would otherwise match every entry that happens to contain them.
 */
const STOP_WORDS = new Set(
  `was wie wer wen wem wessen wann warum weshalb wieso weswegen woher wohin womit wofür
  welche welcher welches welchen welchem der die das den dem des ein eine einer eines einem einen
  und oder aber auch doch denn ist sind bin bist seid war waren wird wirst werden wurde wurden
  hat habe hast haben hatte hätte kann kannst können konnte könnte muss musst müssen darf darfst
  dürfen soll sollst sollen sollte ich mich mir mein meine meiner meines meinem meinen
  dich dir dein deine deiner deines deinem deinen sie ihr ihre ihm ihn uns euch man sich
  mit von zum zur bei beim für auf aus vom über unter nach vor durch gegen ohne bis
  nicht kein keine keinen dann als wenn falls viel viele oft etwa noch schon nur mal genau
  eigentlich bitte gibt geht hoch`
    .split(/\s+/)
    .filter(Boolean)
);

/** Turns free text into an FTS5 query: every word of 3+ letters that is not a stop word, prefix-matched, OR-combined. */
function toFtsQuery(question: string): string | null {
  const words = (question.match(/[\p{L}\p{N}]{3,}/gu) ?? []).filter(
    (w) => !STOP_WORDS.has(w.toLocaleLowerCase('de'))
  );
  if (words.length === 0) return null;
  return words.map((w) => `"${w}"*`).join(' OR ');
}

export function openRulesIndex(dbPath: string): RulesIndex {
  const db = new Database(dbPath, { readonly: true, fileMustExist: true });
  const columns = `section, heading, parent_heading AS parentHeading, page, table_title AS "table", body`;
  const query = db.prepare(
    `SELECT ${columns} FROM rules WHERE rules MATCH ? AND always = 0 ORDER BY bm25(rules) LIMIT ?`
  );
  const always = db.prepare(`SELECT ${columns} FROM rules WHERE always = 1 ORDER BY rowid`);
  const bySection = db.prepare(`SELECT section, heading, page FROM rules WHERE section = ? ORDER BY rowid LIMIT 1`);

  return {
    search(question, limit) {
      const fts = toFtsQuery(question);
      if (!fts) return [];
      const candidates = query.all(fts, limit * 5) as RulesSection[];
      const rowsPerTable = new Map<string, number>();
      const hits: RulesSection[] = [];
      for (const hit of candidates) {
        if (hit.table !== null) {
          const key = `${hit.section}\u0000${hit.table}`;
          const seen = rowsPerTable.get(key) ?? 0;
          if (seen >= ROWS_PER_TABLE) continue;
          rowsPerTable.set(key, seen + 1);
        }
        hits.push(hit);
        if (hits.length === limit) break;
      }
      return hits;
    },
    alwaysIncluded() {
      return always.all() as RulesSection[];
    },
    findSections(sections) {
      return sections
        .map((s) => bySection.get(s) as Pick<RulesSection, 'section' | 'heading' | 'page'> | undefined)
        .filter((s) => s !== undefined);
    },
    close() {
      db.close();
    },
  };
}
