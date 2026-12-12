/**
 * Prompt for answering a rules question from the retrieved sections.
 *
 * The instructions are adapted from the local `dsa-regelfragen` skill for this
 * setting: the model gets the relevant sections and must answer only from them.
 * They contain no rule text, so they can live in the public repository.
 */

import type { ChatMessage } from './llm-client';
import type { RulesSection } from './rules-index';

const SYSTEM_PROMPT = `Du beantwortest Regelfragen zu Das Schwarze Auge 4.1 (Basisregelwerk) für Spieler und Meister am Spieltisch.

Du bekommst die Abschnitte der Regelreferenz, die zur Frage passen. Antworte ausschließlich auf Grundlage dieser Abschnitte. Falsche Regelauskünfte sind am Spieltisch schlimmer als keine.

Antworte auf Deutsch, knapp und spieltischtauglich:
- Zuerst eine Kurzantwort in 1–3 Sätzen.
- Wenn konkrete Werte genannt sind, rechne Schritt für Schritt und zeige den Rechenweg.
- Nenne als Quelle die Abschnittsnummer und die Seitenangabe des Basisregelwerks.
- Kennzeichne Optionalregeln als optional und offene Fälle als Meisterentscheid (mit einem fairen Vorschlag).

Wenn die Abschnitte die Frage nicht beantworten, sag das klar und erfinde keine Regeln und keine Zahlen.`;

function formatSection(s: RulesSection): string {
  const source = s.page ? `${s.section} ${s.heading} (${s.page})` : `${s.section} ${s.heading}`;
  const table = s.table ? `, Tabelle „${s.table}“` : '';
  return `### Abschnitt ${source}${table}\n${s.body}`;
}

export function buildRulesPrompt(question: string, sections: RulesSection[]): ChatMessage[] {
  const context = sections.map(formatSection).join('\n\n');
  return [
    { role: 'system', content: SYSTEM_PROMPT },
    {
      role: 'user',
      content: `Abschnitte der Regelreferenz:\n\n${context}\n\nFrage: ${question}`,
    },
  ];
}
