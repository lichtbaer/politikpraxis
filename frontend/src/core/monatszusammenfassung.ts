/**
 * SMA-396: Monatszusammenfassung — Diff zwischen Spielzustand vor/nach einem Monats-Tick.
 */
import type {
  ContentBundle,
  GameState,
  Law,
  MonatsDiff,
  MonatsUrsache,
  UrsacheKategorie,
} from './types';
import type { KPI } from './types/common';
import type { MedienAkteurTyp } from '../data/defaults/medienAkteure';
import { berechneMedienSpielerPerspektive } from './medienSpielerPerspektive';
import type { HighLevelMetrik, MetrikLogEntry } from './ursachenTracking';

export type { MonatsDiff } from './types';

/**
 * Issue #209 — Schwellen, ab denen eine Metrik als relevante Ursache zählt.
 * Verhindert Rauschen durch routinemäßige Mini-Schwankungen.
 */
const URSACHE_SCHWELLE = {
  /** aggregiertes tickLog-KPI-Delta (al/hh/gi/zf) */
  kpi: 1,
  /** Wahlprognose/Zustimmung (Punkte) */
  zustimmung: 2,
  medienklima: 2,
  koalition: 2,
  /** PK-Regen ist monatlich → höhere Schwelle, nur markante Schwünge zeigen */
  pk: 3,
  /** Haushaltssaldo in Mrd. € */
  saldo: 0.5,
  /** #270: Anteil einer einzelnen Quelle an Zustimmung/Koalition/Medienklima (Punkte) */
  quelle: 1,
} as const;

/** Festes Anzeige-Gewicht narrativer Events (zwischen mittleren Zahl-Ursachen). */
const EVENT_GEWICHT = 4;

/** Maximale Anzahl zurückgegebener Top-Ursachen. */
const MAX_URSACHEN = 6;

/** tickLog-Quelle → Ursachen-Kategorie (siehe engine.ts). */
const TICKLOG_SOURCE_KATEGORIE: Record<string, UrsacheKategorie> = {
  Gesetzwirkung: 'gesetzwirkung',
  'Haushalt & Konjunktur': 'haushalt',
  Konjunkturdrift: 'konjunktur',
};

const round1 = (n: number) => Math.round(n * 10) / 10;

/** Issue #220: Event-Titel best-effort aus allen relevanten Event-Pools auflösen. */
function findEventTitle(content: ContentBundle | undefined, id: string): string | undefined {
  if (!content) return undefined;
  const alle: Array<{ id: string; title: string }> = [
    ...(content.events ?? []),
    ...Object.values(content.charEvents ?? {}),
    ...(content.bundesratEvents ?? []),
    ...(content.kommunalEvents ?? []),
    ...(content.vorstufenEvents ?? []),
    ...(content.extremismusEvents ?? []),
    ...(content.kommunalLaenderEvents ?? []),
    ...(content.steuerEvents ?? []),
    ...(content.dynamicEvents ?? []),
    ...(content.medienEvents ?? []),
  ];
  return alle.find((e) => e.id === id)?.title;
}

/** #272: Ist dieses Event Stufe >= 2 eines Story-Arcs (also eine Fortsetzung)? */
function isArcFortsetzung(content: ContentBundle | undefined, id: string): boolean {
  const event = content?.events?.find((e) => e.id === id);
  return (event?.arcStage ?? 1) > 1;
}

/** #274: Ist dieses Event ein fest getakteter Dramaturgie-Anker? */
function isDramaturgieAnker(content: ContentBundle | undefined, id: string): boolean {
  const event = content?.events?.find((e) => e.id === id);
  return event?.dramaturgieAnker ?? false;
}

/**
 * Issue #209: Aggregiert tickLog-KPI-Änderungen, High-Level-Metrik-Deltas und
 * narrative Events zu einer nach Relevanz (|delta|) sortierten Ursachenliste.
 * Reine Aufbereitung bestehender Simulationsdaten — keine neue Spielmechanik.
 */
export function berechneTopUrsachen(
  nach: GameState,
  diff: MonatsDiff,
  content?: ContentBundle,
  metrikLog?: MetrikLogEntry[],
): MonatsUrsache[] {
  const ursachen: MonatsUrsache[] = [];

  // 1. Harte KPI-Ursachen aus tickLog: pro (Quelle, KPI) Deltas aggregieren.
  const agg = new Map<string, { kategorie: UrsacheKategorie; kpi: keyof KPI; delta: number }>();
  for (const e of nach.tickLog ?? []) {
    const kategorie = TICKLOG_SOURCE_KATEGORIE[e.source];
    if (!kategorie) continue; // u. a. "Engine-Fehler:" werden ignoriert
    const key = `${kategorie}|${e.target}`;
    const prev = agg.get(key);
    if (prev) prev.delta += e.delta;
    else agg.set(key, { kategorie, kpi: e.target, delta: e.delta });
  }
  for (const { kategorie, kpi, delta } of agg.values()) {
    const d = round1(delta);
    if (Math.abs(d) < URSACHE_SCHWELLE.kpi) continue;
    ursachen.push({ kategorie, art: 'zahl', kpi, delta: d, gewicht: Math.abs(d) });
  }

  // 2. High-Level-Metrik-Deltas aus dem Diff. #270: Zustimmung, Koalition und Medienklima
  //    werden nach Quelle aufgeschlüsselt, wenn die Engine sie gemessen hat (metrikLog).
  const quellenUrsachen = metrikLog ? ursachenNachQuelle(metrikLog) : null;
  const highLevel: Array<{ kategorie: UrsacheKategorie; delta: number; schwelle: number }> = [
    { kategorie: 'zustimmung', delta: diff.wahlprognose_delta, schwelle: URSACHE_SCHWELLE.zustimmung },
    { kategorie: 'medienklima', delta: diff.medienklima_delta, schwelle: URSACHE_SCHWELLE.medienklima },
    { kategorie: 'koalition', delta: diff.koalition_delta, schwelle: URSACHE_SCHWELLE.koalition },
    { kategorie: 'pk', delta: Math.round(diff.pk_delta), schwelle: URSACHE_SCHWELLE.pk },
    { kategorie: 'saldo', delta: diff.saldo_delta, schwelle: URSACHE_SCHWELLE.saldo },
  ];
  for (const { kategorie, delta, schwelle } of highLevel) {
    const aufgeschluesselt = quellenUrsachen?.get(kategorie as HighLevelMetrik);
    if (aufgeschluesselt && aufgeschluesselt.length > 0) {
      ursachen.push(...aufgeschluesselt);
      continue;
    }
    if (Math.abs(delta) < schwelle) continue;
    ursachen.push({ kategorie, art: 'zahl', delta, gewicht: Math.abs(delta) });
  }

  // 3. Narrative Ursachen aus neu ausgelösten Events.
  for (const eventId of diff.events_ausgeloest) {
    ursachen.push({
      kategorie: 'event',
      art: 'narrativ',
      delta: 0,
      gewicht: EVENT_GEWICHT,
      refId: eventId,
      label: findEventTitle(content, eventId),
      istArcFortsetzung: isArcFortsetzung(content, eventId),
      istDramaturgieAnker: isDramaturgieAnker(content, eventId),
    });
  }

  // Sortierung: größtes Gewicht zuerst; bei Gleichstand harte Zahlen vor Events.
  ursachen.sort((a, b) => {
    if (b.gewicht !== a.gewicht) return b.gewicht - a.gewicht;
    if (a.art !== b.art) return a.art === 'zahl' ? -1 : 1;
    return 0;
  });
  return ursachen.slice(0, MAX_URSACHEN);
}

/**
 * #270: Fasst das metrikLog je (Metrik, Quelle) zusammen. Nur Quellen ab
 * `URSACHE_SCHWELLE.quelle` zählen; die übrigen bleiben unerwähnt (Rauschen).
 */
function ursachenNachQuelle(metrikLog: MetrikLogEntry[]): Map<HighLevelMetrik, MonatsUrsache[]> {
  const summen = new Map<string, MetrikLogEntry>();
  for (const e of metrikLog) {
    const key = `${e.metrik}|${e.quelle}`;
    const prev = summen.get(key);
    if (prev) prev.delta += e.delta;
    else summen.set(key, { ...e });
  }
  const out = new Map<HighLevelMetrik, MonatsUrsache[]>();
  for (const { metrik, quelle, delta } of summen.values()) {
    const d = round1(delta);
    if (Math.abs(d) < URSACHE_SCHWELLE.quelle) continue;
    const liste = out.get(metrik) ?? [];
    liste.push({ kategorie: metrik, art: 'zahl', quelle, delta: d, gewicht: Math.abs(d) });
    out.set(metrik, liste);
  }
  return out;
}

function lawById(gesetze: Law[], id: string): Law | undefined {
  return gesetze.find((g) => g.id === id);
}

function collectNeueFired(before: string[] | undefined, after: string[] | undefined): string[] {
  const prev = new Set(before ?? []);
  const a = after ?? [];
  return a.filter((id) => !prev.has(id));
}

function buildMedienGrund(
  beschlossene: string[],
  gescheiterte: string[],
  content: ContentBundle,
  index: number,
): string {
  if (index < beschlossene.length) {
    const law = content.laws.find((l) => l.id === beschlossene[index]);
    return law ? `${law.kurz} beschlossen` : 'Gesetz beschlossen';
  }
  const bi = index - beschlossene.length;
  if (bi >= 0 && bi < gescheiterte.length) {
    const law = content.laws.find((l) => l.id === gescheiterte[bi]);
    return law ? `${law.kurz} gescheitert` : 'Gesetz gescheitert';
  }
  return 'Monatsverlauf';
}

/**
 * Berechnet die Zusammenfassung für den Monat `nach.month` (Zustand nach dem Tick).
 */
export function berechneMonatsDiff(
  vor: GameState,
  nach: GameState,
  content: ContentBundle,
  metrikLog?: MetrikLogEntry[],
): MonatsDiff {
  const monat = nach.month;

  const beschlosseneGesetze = nach.gesetze
    .filter((g) => g.status === 'beschlossen')
    .filter((g) => lawById(vor.gesetze, g.id)?.status !== 'beschlossen')
    .map((g) => g.id);

  const gescheiterteGesetze: string[] = [];
  for (const law of nach.gesetze) {
    if (law.status !== 'blockiert' || !law.blockiert) continue;
    const prevLaw = lawById(vor.gesetze, law.id);
    if (prevLaw?.status === 'blockiert' && prevLaw.blockiert === law.blockiert) continue;
    gescheiterteGesetze.push(law.id);
  }

  const eingebrachteGesetze = (nach.eingebrachteGesetze ?? [])
    .filter((e) => e.eingebrachtMonat === monat)
    .map((e) => e.gesetzId);

  const medienVor = vor.medienKlima ?? vor.zust.g;
  const medienNach = nach.medienKlima ?? nach.zust.g;
  const saldoVor = vor.haushalt?.saldo ?? 0;
  const saldoNach = nach.haushalt?.saldo ?? 0;

  const wahlVor = vor.zust.g;
  const wahlNach = nach.zust.g;

  const milieu_deltas: Record<string, number> = {};
  const mzNach = nach.milieuZustimmung ?? {};
  const mzVor = vor.milieuZustimmung ?? {};
  for (const id of Object.keys(mzNach)) {
    const delta = round1((mzNach[id] ?? 0) - (mzVor[id] ?? 0));
    if (Math.abs(delta) >= 2) {
      milieu_deltas[id] = delta;
    }
  }

  const medienAkteurContent = content.medienAkteureContent;
  const medien_highlights: MonatsDiff['medien_highlights'] = [];
  if (
    nach.medienAkteure &&
    vor.medienAkteure &&
    Object.keys(nach.medienAkteure).length > 0 &&
    medienAkteurContent?.length
  ) {
    const rows: {
      akteurId: string;
      akteurLabel: string;
      delta: number;
      akteur_typ: MedienAkteurTyp;
      delta_bedeutung: 'stimmung' | 'reichweite';
    }[] = [];
    for (const [id, st] of Object.entries(nach.medienAkteure)) {
      const prevSt = vor.medienAkteure[id];
      if (!prevSt) continue;
      const meta = medienAkteurContent.find((a) => a.id === id);
      const typ = meta?.typ ?? 'oeffentlich';
      const useReichweite = typ === 'alternativ';
      const delta = useReichweite
        ? round1(st.reichweite - prevSt.reichweite)
        : round1(st.stimmung - prevSt.stimmung);
      if (delta === 0) continue;
      rows.push({
        akteurId: id,
        akteurLabel: meta?.name ?? id,
        delta,
        akteur_typ: typ,
        delta_bedeutung: useReichweite ? 'reichweite' : 'stimmung',
      });
    }
    rows.sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta));
    const top = rows.slice(0, 3);
    for (let i = 0; i < top.length; i++) {
      const row = top[i];
      medien_highlights.push({
        akteurId: row.akteurId,
        akteurLabel: row.akteurLabel,
        delta: row.delta,
        akteur_typ: row.akteur_typ,
        delta_bedeutung: row.delta_bedeutung,
        spieler_perspektive: berechneMedienSpielerPerspektive(row.akteur_typ, row.delta),
        grund: buildMedienGrund(beschlosseneGesetze, gescheiterteGesetze, content, i),
      });
    }
  }

  const evRand = collectNeueFired(vor.firedEvents, nach.firedEvents);
  const evChar = collectNeueFired(vor.firedCharEvents, nach.firedCharEvents);
  const evBr = collectNeueFired(vor.firedBundesratEvents, nach.firedBundesratEvents);
  const evKom = collectNeueFired(vor.firedKommunalEvents, nach.firedKommunalEvents);
  const evDyn = collectNeueFired(vor.ausgeloesteEvents, nach.ausgeloesteEvents);
  const events_ausgeloest = [...new Set([...evRand, ...evChar, ...evBr, ...evKom, ...evDyn])];

  const diff: MonatsDiff = {
    monat,
    beschlosseneGesetze,
    gescheiterteGesetze,
    eingebrachteGesetze,
    wahlprognose_delta: Math.round(wahlNach - wahlVor),
    medienklima_delta: Math.round(medienNach - medienVor),
    saldo_delta: round1(saldoNach - saldoVor),
    koalition_delta: Math.round(nach.coalition - vor.coalition),
    pk_delta: nach.pk - vor.pk,
    wahlprognose_vor: Math.round(wahlVor),
    wahlprognose_nach: Math.round(wahlNach),
    medienklima_vor: Math.round(medienVor),
    medienklima_nach: Math.round(medienNach),
    saldo_vor: round1(saldoVor),
    saldo_nach: round1(saldoNach),
    koalition_vor: Math.round(vor.coalition),
    koalition_nach: Math.round(nach.coalition),
    milieu_deltas,
    medien_highlights,
    events_ausgeloest,
    topUrsachen: [],
  };
  diff.topUrsachen = berechneTopUrsachen(nach, diff, content, metrikLog);
  return diff;
}
