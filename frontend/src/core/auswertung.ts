/**
 * SMA-343: Spieler-Titel, Milieu-Bilanz, Top-Gesetze nach Milieu-Impact
 */
import type { GameState, Law, LegislaturBilanz } from './types';
import { legitimationGesetz, wirkdauerAnteil, wirkungEingetreten } from './urteil';

export interface TopGesetzEintrag {
  gesetz: Law;
  impactScore: number;
}

/** Summiert Milieu-Reaktionen pro Gesetz (Beschluss-Pfad) */
export function berechneTop3Gesetze(state: GameState): TopGesetzEintrag[] {
  const reaktionen = state.milieuGesetzReaktionen ?? {};
  const scoreByGesetz = new Map<string, number>();
  for (const [, liste] of Object.entries(reaktionen)) {
    for (const { gesetzId, delta } of liste) {
      scoreByGesetz.set(gesetzId, (scoreByGesetz.get(gesetzId) ?? 0) + Math.abs(delta));
    }
  }
  const gesetzeById = new Map(state.gesetze.map((g) => [g.id, g]));
  const entries: TopGesetzEintrag[] = [];
  for (const [id, impactScore] of scoreByGesetz) {
    const g = gesetzeById.get(id);
    if (g && g.status === 'beschlossen') entries.push({ gesetz: g, impactScore });
  }
  entries.sort((a, b) => b.impactScore - a.impactScore);
  if (entries.length >= 3) return entries.slice(0, 3);
  const beschlossen = state.gesetze.filter((x) => x.status === 'beschlossen');
  for (const g of beschlossen) {
    if (!entries.find((e) => e.gesetz.id === g.id)) {
      entries.push({ gesetz: g, impactScore: 0 });
    }
  }
  return entries.slice(0, 3);
}

export function berechneTopPolitikfeld(state: GameState): string | null {
  const beschlossen = state.gesetze.filter((g) => g.status === 'beschlossen');
  const count: Record<string, number> = {};
  for (const g of beschlossen) {
    const f = g.politikfeldId ?? 'sonstiges';
    count[f] = (count[f] ?? 0) + 1;
  }
  let best: string | null = null;
  let n = 0;
  for (const [k, v] of Object.entries(count)) {
    if (v > n) {
      n = v;
      best = k;
    }
  }
  return best;
}

/**
 * Mindestens 8 Titel; Rückgabe mit „ / “ für geschlechtsneutrale Anzeige
 */
export function berechneTitel(state: GameState): string {
  const umwelt = state.gesetze.filter(
    (g) => g.status === 'beschlossen' && g.politikfeldId === 'umwelt',
  ).length;
  if (umwelt >= 4) return 'Die Klimakanzlerin / Der Klimakanzler';

  const saldo = state.haushalt?.saldo ?? 0;
  if (saldo > -5) return 'Die Sparkommissarin / Der Sparkommissar';

  const kp = state.koalitionspartner;
  if (kp && kp.beziehung >= 80) return 'Die Koalitionsprofi / Der Koalitionsprofi';

  const beschlossen = state.gesetze.filter((g) => g.status === 'beschlossen').length;
  if (beschlossen >= 12) return 'Die Gesetzgebungsmaschine';

  const al = state.kpi.al;
  if (al < 4) return 'Die Vollbeschäftigung / Der Vollbeschäftigte';

  const mk = state.medienKlima ?? 50;
  if (mk >= 70) return 'Medienliebling / Medienliebling';

  if (state.firedEvents?.includes('koalitionsbruch')) return 'Überlebenskünstler:in';

  const prog = state.gesetze.filter(
    (g) => g.status === 'beschlossen' && g.politikfeldId === 'gesellschaft',
  ).length;
  if (prog >= 3) return 'Gesellschaftsreformer:in';

  return 'Der Pragmatiker / Die Pragmatikerin';
}

export interface MilieuDeltaRow {
  milieuId: string;
  label: string;
  start: number;
  ende: number;
  delta: number;
}

/** Gewinner/Verlierer nach Milieu-Zustimmung (Start vs. Ende) */
export function berechneMilieuBilanz(
  state: GameState,
  milieuLabel: (id: string) => string,
): { gewinner: MilieuDeltaRow[]; verlierer: MilieuDeltaRow[] } {
  const ende = state.milieuZustimmung ?? {};
  const history = state.milieuZustimmungHistory ?? {};
  const rows: MilieuDeltaRow[] = [];
  for (const id of Object.keys(ende)) {
    const hist = history[id];
    const start = hist && hist.length > 0 ? hist[0] : ende[id] ?? 50;
    const e = ende[id] ?? 50;
    rows.push({
      milieuId: id,
      label: milieuLabel(id),
      start,
      ende: e,
      delta: e - start,
    });
  }
  const sorted = [...rows].sort((a, b) => b.delta - a.delta);
  const gewinner = sorted.filter((r) => r.delta > 0).slice(0, 3);
  const verlierer = [...rows].sort((a, b) => a.delta - b.delta).filter((r) => r.delta < 0).slice(0, 3);
  return { gewinner, verlierer };
}

export interface HistorischesUrteilLawRef {
  id: string;
  titel: string;
  /** Mehrperspektiven-Urteil: Wirkdauer-Anteil × Legitimation (0–1) */
  score: number;
}

/** Warum ein Gesetz als Kontrapunkt genannt wird */
export type HistorischesUrteilKontrapunkt = 'verfassung' | 'zu_spaet';

export interface HistorischesUrteilKontext {
  anzahlGesetze: number;
  /** Gesetz, das am längsten und mit der breitesten Legitimation wirkte. */
  topLaw: HistorischesUrteilLawRef | null;
  /** Kontrapunkt: vom BVerfG gekipptes oder zu spät beschlossenes Gesetz (sonst null). */
  bottomLaw: HistorischesUrteilLawRef | null;
  bottomGrund: HistorischesUrteilKontrapunkt | null;
  reformTiefe: LegislaturBilanz['reformTiefe'] | null;
  stabilitaet: LegislaturBilanz['stabilitaet'] | null;
}

/**
 * SMA-280: Kontext für das generierte "historische Urteil" (Fließtext statt Punktzahl).
 * Mehrperspektiven-Urteil: Auswahl nach Wirkung, nicht nach Gesinnung — Top-Gesetz ist das
 * am längsten und breitesten getragene, Kontrapunkt ein vom BVerfG gekipptes oder ein zu spät
 * beschlossenes Gesetz (keine inhaltliche Wertung über `langzeit_score` mehr).
 */
export function berechneHistorischesUrteilKontext(state: GameState): HistorischesUrteilKontext {
  const beschlossen = state.gesetze.filter((g) => g.status === 'beschlossen');
  const toRef = (g: Law): HistorischesUrteilLawRef => ({
    id: g.id,
    titel: g.titel,
    score: Math.round(wirkdauerAnteil(state, g) * legitimationGesetz(state, g) * 100) / 100,
  });

  let topLaw: HistorischesUrteilLawRef | null = null;
  for (const g of beschlossen) {
    const ref = toRef(g);
    if (ref.score > 0 && (!topLaw || ref.score > topLaw.score)) topLaw = ref;
  }

  let bottomLaw: HistorischesUrteilLawRef | null = null;
  let bottomGrund: HistorischesUrteilKontrapunkt | null = null;
  const gekippt = beschlossen.find((g) => {
    const u = state.normenkontrollUrteile?.[g.id];
    return u === 'widrig' || u === 'teilweise';
  });
  const zuSpaet = beschlossen.find((g) => !wirkungEingetreten(state, g));
  if (gekippt) {
    bottomLaw = toRef(gekippt);
    bottomGrund = 'verfassung';
  } else if (zuSpaet) {
    bottomLaw = toRef(zuSpaet);
    bottomGrund = 'zu_spaet';
  }
  if (bottomLaw && topLaw && bottomLaw.id === topLaw.id) {
    bottomLaw = null;
    bottomGrund = null;
  }

  return {
    anzahlGesetze: beschlossen.length,
    topLaw,
    bottomLaw,
    bottomGrund,
    reformTiefe: state.legislaturBilanz?.reformTiefe ?? null,
    stabilitaet: state.legislaturBilanz?.stabilitaet ?? null,
  };
}
