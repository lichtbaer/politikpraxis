/**
 * Balance-Report-Kernlogik (Issue #210) — reine, browser-/Node-neutrale Funktionen.
 *
 * Enthält bewusst KEIN Datei-I/O und keine Node-spezifischen APIs, damit das Modul
 * sowohl unter Vitest (jsdom) als auch über das tsx-CLI (`balanceReport.ts`) genutzt
 * und vom App-TypeScript-Programm typgeprüft werden kann.
 */
import {
  monteCarlo,
  waehlbareKonstellationen,
  konstellationLabel,
  type AggregatedResult,
  type Konstellation,
  type RoutenStatistik,
  type VerlustGrund,
} from '../src/core/simulation/balanceSim';
import { alleStrategien } from '../src/core/simulation/strategien';
import { SIM_CONTENT_WITH_UNLOCK_EVENTS } from '../src/core/simulation/testContent';
import { echterContent } from '../src/core/simulation/echterContent';
import { ELECTION_THRESHOLDS_BY_COMPLEXITY } from '../src/core/constants';
import type { ContentBundle } from '../src/core/types';

/**
 * SMA-269: Spieler-Agenda, die im Report standardmäßig für alle Strategien gesetzt wird —
 * spiegelt, dass ein echter Spieler im Onboarding immer eine Agenda wählt (unabhängig vom
 * Spielstil). Ohne dies bleibt die Agenda-Säule des Spielziels konstant beim Default-Wert,
 * egal welche Strategie spielt (siehe Issue #269).
 */
export const DEFAULT_REPORT_SPIELER_AGENDA = [
  'ag_gesetz_breit_regieren',
  'ag_milieu_mitte',
  'ag_gesetz_klimawende',
];

export interface ReportOptions {
  /** Anzahl Monte-Carlo-Läufe pro Strategie und Komplexität */
  n: number;
  /** Zu simulierende Komplexitätsstufen */
  complexities: number[];
  /** Seed für die globale Math.random-Ersetzung (Reproduzierbarkeit) */
  seed: number;
  /** Optionaler Strategie-Filter (Namen aus alleStrategien); leer = alle */
  strategies?: string[];
  /** Welcher Content: 'echt' = DB-Snapshot wie im Spiel (Default), 'test' = Fixture */
  inhalt?: 'echt' | 'test';
  /** Eigenes Content-Bundle (überschreibt `inhalt`) */
  content?: ContentBundle;
  /** Spieler-Agenda-IDs, die für jeden Lauf gesetzt werden (Default: DEFAULT_REPORT_SPIELER_AGENDA) */
  spielerAgendaIds?: string[];
  /** #466: Stufen, für die jede wählbare Konstellation simuliert wird (Default: keine) */
  konstellationStufen?: number[];
  /** #466: Strategien im Konstellations-Abschnitt (Default: KONSTELLATION_STRATEGIEN) */
  konstellationStrategien?: string[];
  /** #466: Läufe je Konstellation und Strategie (Default: n) */
  konstellationN?: number;
}

/**
 * #466: Strategien je Konstellation — eine Auswahl, weil 10 Konstellationen × alle Strategien
 * den Report verzehnfachen würden: gutes Spiel (musterschueler), partnerbewusstes Spiel
 * (agenda_fokus, koalitionsmanager), Ausweichrouten (ebenenwechsler), Nichtstun und Zufall.
 */
export const KONSTELLATION_STRATEGIEN = [
  'musterschueler',
  'agenda_fokus',
  'koalitionsmanager',
  'ebenenwechsler',
  'pk_horten',
  'random',
];

interface KonstellationRow {
  konstellation: Konstellation;
  label: string;
  rows: StrategyRow[];
}

interface KonstellationBlock {
  complexity: number;
  wahlhuerde: number;
  strategien: string[];
  n: number;
  konstellationen: KonstellationRow[];
}

interface StrategyRow {
  strategie: string;
  ergebnis: AggregatedResult;
}

interface ComplexityBlock {
  complexity: number;
  wahlhuerde: number;
  rows: StrategyRow[];
}

export interface ReportData {
  generatedAt: string;
  n: number;
  seed: number;
  complexities: number[];
  strategienAnzahl: number;
  contentVariante: string;
  /** SMA-269: Spieler-Agenda-IDs, die für alle Läufe gesetzt wurden */
  spielerAgendaIds: string[];
  bloecke: ComplexityBlock[];
  /** #466: je Stufe alle wählbaren Konstellationen (leer, wenn nicht angefordert) */
  konstellationBloecke: KonstellationBlock[];
}

/**
 * Erzeugt die Report-Rohdaten, indem für jede Komplexität × Strategie eine
 * Monte-Carlo-Simulation gefahren wird. Reine Funktion (kein Datei-I/O).
 */
export function collectReportData(opts: ReportOptions): ReportData {
  const inhalt = opts.inhalt ?? 'echt';
  const content = opts.content ?? (inhalt === 'test' ? SIM_CONTENT_WITH_UNLOCK_EVENTS : echterContent());
  const alle = alleStrategien();
  const namen = opts.strategies && opts.strategies.length > 0
    ? opts.strategies.filter(name => name in alle)
    : Object.keys(alle);
  const spielerAgendaIds = opts.spielerAgendaIds ?? DEFAULT_REPORT_SPIELER_AGENDA;

  const bloecke: ComplexityBlock[] = opts.complexities.map(complexity => ({
    complexity,
    wahlhuerde: ELECTION_THRESHOLDS_BY_COMPLEXITY[complexity] ?? 0,
    rows: namen.map(strategie => ({
      strategie,
      ergebnis: monteCarlo(content, alle[strategie], opts.n, complexity, spielerAgendaIds),
    })),
  }));

  const kNamen = (opts.konstellationStrategien ?? KONSTELLATION_STRATEGIEN).filter(name => name in alle);
  const kN = opts.konstellationN ?? opts.n;
  const konstellationBloecke: KonstellationBlock[] = (opts.konstellationStufen ?? []).map(complexity => ({
    complexity,
    wahlhuerde: ELECTION_THRESHOLDS_BY_COMPLEXITY[complexity] ?? 0,
    strategien: kNamen,
    n: kN,
    konstellationen: waehlbareKonstellationen(complexity).map(konstellation => ({
      konstellation,
      label: konstellationLabel(konstellation),
      rows: kNamen.map(strategie => ({
        strategie,
        ergebnis: monteCarlo(content, alle[strategie], kN, complexity, spielerAgendaIds, konstellation),
      })),
    })),
  }));

  return {
    generatedAt: new Date().toISOString(),
    n: opts.n,
    seed: opts.seed,
    complexities: opts.complexities,
    strategienAnzahl: namen.length,
    contentVariante: opts.content
      ? 'custom'
      : inhalt === 'test'
        ? `SIM_CONTENT_WITH_UNLOCK_EVENTS (Test-Fixture, ${content.laws.length} Gesetze)`
        : `DB-Snapshot content-snapshot.json (${content.laws.length} Gesetze, ${content.events.length} Events)`,
    spielerAgendaIds,
    bloecke,
    konstellationBloecke,
  };
}

/** #482: Kurzlabels je Verlustgrund (Reihenfolge = Tie-Break bei gleicher Anzahl). */
const VERLUST_LABEL: Record<VerlustGrund, string> = {
  koalitionsbruch: 'Bruch',
  partner_kuendigt: 'Partner',
  misstrauensvotum: 'Misstrauen',
  vertrauensfrage: 'Vertrauensfrage',
  ruecktritt: 'Rücktritt',
  kein_gesetz: 'Kein Gesetz',
  agenda: 'Agenda',
  punkte: 'Punkte',
};

/** Wie viele Verlustgründe die Report-Spalte höchstens nennt. */
const VERLUST_TOP_N = 3;

/**
 * #482: Verlustgrund-Verteilung als kompakte Zelle, z. B. `Bruch 12 · Agenda 5` —
 * absteigend nach Anzahl, höchstens VERLUST_TOP_N Gründe; ohne Niederlagen `–`.
 */
export function formatVerlustVerteilung(counts: Record<VerlustGrund, number>): string {
  const reihenfolge = Object.keys(VERLUST_LABEL) as VerlustGrund[];
  const teile = reihenfolge
    .map((grund, index) => ({ grund, index, anzahl: counts[grund] ?? 0 }))
    .filter((e) => e.anzahl > 0)
    .sort((a, b) => b.anzahl - a.anzahl || a.index - b.index)
    .slice(0, VERLUST_TOP_N)
    .map((e) => `${VERLUST_LABEL[e.grund]} ${e.anzahl}`);
  return teile.length > 0 ? teile.join(' · ') : '–';
}

/**
 * Mehrperspektiven-Urteil: Mediane der vier Teilpunkte (Wirksamkeit/Solidität/Legitimation/
 * Kohärenz, je 0–25) als kompakte Zelle, z. B. `21/17/20/15`; ohne Gesetze `–`.
 */
export function formatUrteilTeile(e: Pick<AggregatedResult, 'urteilTeilpunkte'>): string {
  const t = e.urteilTeilpunkte;
  if (!t || t.wirksamkeit + t.soliditaet + t.legitimation + t.kohaerenz === 0) return '–';
  return [t.wirksamkeit, t.soliditaet, t.legitimation, t.kohaerenz].map((v) => v.toFixed(0)).join('/');
}

const pct = (v: number) => `${(v * 100).toFixed(0)}%`;
const num = (v: number, digits = 0) => v.toFixed(digits);

const COLUMNS = [
  'Strategie',
  'Gewinnrate',
  'Wahlhürde',
  'Prognose (med)',
  'p10',
  'p90',
  'Gesetze',
  'Gesamt',
  'Bilanz',
  'Agenda',
  'Urteil',
  'W/S/L/K',
  'Saldo',
  'PK-Ende',
  'PK<10 (Mon.)',
  'Verlustgrund',
  'Hänger (Mon.)',
  'Crashes',
  'EngErr',
];

function rowCells(row: StrategyRow): string[] {
  const e = row.ergebnis;
  return [
    row.strategie,
    pct(e.gewinnRate),
    pct(e.wahlUeberHuerdeRate),
    num(e.wahlprognose.median, 1),
    num(e.wahlprognose.p10, 1),
    num(e.wahlprognose.p90, 1),
    num(e.gesetze.median),
    num(e.gesamtpunkte.median, 1),
    num(e.bilanzPunkte.median, 1),
    num(e.agendaPunkte.median, 1),
    num(e.urteilPunkte.median, 1),
    formatUrteilTeile(e),
    num(e.saldo.median, 1),
    num(e.pkEnde.median),
    num(e.pkKnappeMonate.median),
    formatVerlustVerteilung(e.verlustGrund.counts),
    String(e.einbringenHaengerMax),
    String(e.crashes),
    String(e.engineErrors),
  ];
}

/** Baut die Markdown-Repräsentation aus den Report-Rohdaten. */
export function renderMarkdown(data: ReportData): string {
  const lines: string[] = [];
  lines.push('# Balance-Report');
  lines.push('');
  lines.push('> Automatisch erzeugt via `npm run balance:report` (Issue #210).');
  lines.push('> Reproduzierbar bei gleichem Seed; keine Test-Schwellen — Schwellen bleiben in den Tests.');
  lines.push('');
  lines.push('| Parameter | Wert |');
  lines.push('|-----------|------|');
  lines.push(`| Erzeugt am | ${data.generatedAt} |`);
  lines.push(`| Läufe pro Zelle (N) | ${data.n} |`);
  lines.push(`| Seed | ${data.seed} |`);
  lines.push(`| Komplexitätsstufen | ${data.complexities.join(', ')} |`);
  lines.push(`| Strategien | ${data.strategienAnzahl} |`);
  lines.push(`| Content | ${data.contentVariante} |`);
  if (data.konstellationBloecke.length > 0) {
    lines.push(`| Konstellationen | Stufe ${data.konstellationBloecke.map(b => b.complexity).join(', ')} |`);
  }
  lines.push(`| Spieler-Agenda | ${data.spielerAgendaIds.length > 0 ? data.spielerAgendaIds.join(', ') : '(keine)'} (je Stufe gekürzt auf die Onboarding-Anzahl) |`);
  lines.push('');
  lines.push(
    '> Spalte **W/S/L/K**: Mediane der Urteils-Teilpunkte Wirksamkeit / Solidität / Legitimation / Kohärenz (je 0–25, `core/urteil.ts`; nur Läufe mit beschlossenen Gesetzen).',
  );
  lines.push('');

  for (const block of data.bloecke) {
    lines.push(`## Komplexität ${block.complexity} (Wahlhürde ${block.wahlhuerde}%)`);
    lines.push('');
    lines.push(`| ${COLUMNS.join(' | ')} |`);
    lines.push(`|${COLUMNS.map(() => '---').join('|')}|`);
    for (const row of block.rows) {
      lines.push(`| ${rowCells(row).join(' | ')} |`);
    }
    lines.push('');
  }

  lines.push(...renderRoutenTabelle(data));
  for (const block of data.konstellationBloecke) {
    lines.push(...renderKonstellationBlock(block));
  }

  return lines.join('\n');
}

/** Ausweichrouten als kompakte Zelle: `gestartet/beschlossen` je Route plus Vermittlungsausschüsse */
export function formatRouten(r: RoutenStatistik): string {
  const teil = (k: 'kommune' | 'land' | 'eu', label: string) => `${label} ${r.gestartet[k]}/${r.beschlossen[k]}`;
  return `${teil('kommune', 'Städte')} · ${teil('land', 'Länder')} · ${teil('eu', 'EU')} · VA ${r.vermittlung}`;
}

/** Nutzung der Ausweichrouten je Stufe für Strategien, die sie überhaupt nutzen. */
function renderRoutenTabelle(data: ReportData): string[] {
  const zeilen: string[] = [];
  for (const block of data.bloecke) {
    for (const row of block.rows) {
      const r = row.ergebnis.routen;
      const summe = r.gestartet.kommune + r.gestartet.land + r.gestartet.eu + r.vermittlung;
      if (summe > 0) zeilen.push(`| ${block.complexity} | ${row.strategie} | ${formatRouten(r)} |`);
    }
  }
  if (zeilen.length === 0) return [];
  return [
    '## Ausweichrouten nach Bundesrats-Blockade',
    '',
    `> Summen über alle ${data.n} Läufe je Zelle: Route gestartet / am Ende über die Route beschlossen; VA = von der Regierung angerufene Vermittlungsausschüsse.`,
    '',
    '| Stufe | Strategie | Routen |',
    '|---|---|---|',
    ...zeilen,
    '',
  ];
}

/** #466: Gewinnrate je Konstellation (Zeilen) und Strategie (Spalten), dazu Details. */
function renderKonstellationBlock(block: KonstellationBlock): string[] {
  const lines: string[] = [];
  lines.push(`## Konstellationen, Komplexität ${block.complexity} (Wahlhürde ${block.wahlhuerde}%)`);
  lines.push('');
  lines.push(
    `> #466: Jede im Onboarding wählbare Konstellation (Partei-Startpunkt als Ausrichtung, ${block.n} Läufe je Zelle). Strategien wählen Gesetze nach dem Koalitionsvertrags-Profil; fehlen einer Partei Wunschziele der Agenda, füllt die Sim mit wählbaren Zielen auf. Zelle: Gewinnrate (medianer Gesamtscore).`,
  );
  lines.push('');
  lines.push(`| Konstellation | ${block.strategien.join(' | ')} | häufigster Verlustgrund |`);
  lines.push(`|---|${block.strategien.map(() => '---').join('|')}|---|`);
  for (const k of block.konstellationen) {
    const zellen = k.rows.map(r => `${pct(r.ergebnis.gewinnRate)} (${num(r.ergebnis.gesamtpunkte.median)})`);
    const verluste = k.rows
      .filter(r => r.strategie !== 'pk_horten' && r.strategie !== 'random')
      .reduce<Record<VerlustGrund, number>>((acc, r) => {
        for (const [g, c] of Object.entries(r.ergebnis.verlustGrund.counts) as [VerlustGrund, number][]) {
          acc[g] = (acc[g] ?? 0) + c;
        }
        return acc;
      }, {} as Record<VerlustGrund, number>);
    lines.push(`| ${k.label} | ${zellen.join(' | ')} | ${formatVerlustVerteilung(verluste)} |`);
  }
  lines.push('');
  lines.push('> Verlustgrund: Summe über die aktiven Strategien (ohne pk_horten und random).');
  lines.push('');
  lines.push('<details><summary>Alle Kennzahlen je Konstellation</summary>');
  lines.push('');
  for (const k of block.konstellationen) {
    lines.push(`### ${k.label}`);
    lines.push('');
    lines.push(`| ${COLUMNS.join(' | ')} |`);
    lines.push(`|${COLUMNS.map(() => '---').join('|')}|`);
    for (const row of k.rows) lines.push(`| ${rowCells(row).join(' | ')} |`);
    lines.push('');
  }
  lines.push('</details>');
  lines.push('');
  return lines;
}

/** Komfort-Wrapper: Rohdaten sammeln und Markdown + JSON erzeugen. */
export function generateBalanceReport(
  opts: Partial<ReportOptions> = {},
): { markdown: string; json: ReportData } {
  const resolved: ReportOptions = {
    n: opts.n ?? 200,
    complexities: opts.complexities ?? [1, 2, 3, 4],
    seed: opts.seed ?? 42,
    strategies: opts.strategies,
    // `inhalt` ging hier bisher verloren — `--content=test` lief deshalb auf echtem Content
    inhalt: opts.inhalt,
    content: opts.content,
    spielerAgendaIds: opts.spielerAgendaIds,
    konstellationStufen: opts.konstellationStufen,
    konstellationStrategien: opts.konstellationStrategien,
    konstellationN: opts.konstellationN,
  };
  const data = collectReportData(resolved);
  return { markdown: renderMarkdown(data), json: data };
}
