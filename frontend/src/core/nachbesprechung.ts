/**
 * #562: Auswahl der Inhalte für die Nachbesprechung (Konzept: `docs/game-design/didaktik.md`).
 * Reine Funktionen über dem fertigen Spielstand, ohne Einfluss auf Verlauf oder Punkte.
 */
import type { EventEntscheidung, GameState, Law, UrteilPerspektive } from './types';
import type { ModellgrenzeId } from '../data/nachbesprechung/modellgrenzen';
import { berechneTop3Gesetze } from './auswertung';
import { haushaltsWirkung, legitimationsWeg, type LegitimationsWeg } from './urteil';
import { AUSFERTIGUNG_EVENT_PREFIX } from './systems/institutions/bundespraesident';

export const SCHLUESSELMOMENTE_MAX = 6;
/** Darunter wird mit weiteren Entscheidungen und Gesetzen aufgefüllt */
export const SCHLUESSELMOMENTE_MIN = 4;
export const ENTSCHEIDUNGEN_MAX = 3;
export const MODELLGRENZEN_MAX = 3;

/** Zeitfenster und Mindestgröße (Prozentpunkte), ab der ein Stimmungsumschwung als Moment zählt */
const UMSCHWUNG_MONATE = 6;
const UMSCHWUNG_MIN = 6;
/** Entscheidungen im Abstand von weniger Monaten gelten als derselbe Abschnitt der Partie */
const ENTSCHEIDUNG_ABSTAND = 6;

const MISSTRAUENSVOTUM_EVENT = 'konstruktives_misstrauensvotum';

export type Schluesselmoment = { monat: number } & (
  | { art: 'sturz' }
  | { art: 'neuwahl' }
  | { art: 'praegend' | 'gesetz' | 'schulden'; gesetz: Law }
  | { art: 'umweg'; gesetz: Law; weg: Exclude<LegitimationsWeg, 'glatt'> }
  | { art: 'gescheitert'; gesetz: Law; organ: 'bundestag' | 'bundesrat' }
  | { art: 'verfassung'; gesetz: Law; urteil: 'widrig' | 'teilweise' }
  | { art: 'umschwung'; von: number; bis: number; monate: number }
  | { art: 'entscheidung'; entscheidung: EventEntscheidung }
);

function beschlussMonat(state: GameState, id: string): number | undefined {
  return state.urteilVerlauf?.[id]?.beschlossenMonat ?? state.gesetzBeschlossenMonat?.[id];
}

/** Stärkste Veränderung der Zustimmung innerhalb von UMSCHWUNG_MONATE; der letzte Verlaufswert ist der aktuelle Monat. */
function staerksterUmschwung(state: GameState): Schluesselmoment | null {
  const verlauf = state.approvalHistory ?? [];
  let best: Schluesselmoment | null = null;
  let bestDelta = UMSCHWUNG_MIN;
  for (let i = UMSCHWUNG_MONATE; i < verlauf.length; i++) {
    const von = Math.round(verlauf[i - UMSCHWUNG_MONATE]);
    const bis = Math.round(verlauf[i]);
    const delta = Math.abs(bis - von);
    if (delta < bestDelta || (best && delta === bestDelta)) continue;
    bestDelta = delta;
    best = { art: 'umschwung', monat: state.month - (verlauf.length - 1 - i), von, bis, monate: UMSCHWUNG_MONATE };
  }
  return best;
}

function gewichtEntscheidung(e: EventEntscheidung): number {
  if (e.eventId === MISSTRAUENSVOTUM_EVENT) return 3;
  if (e.namespace === 'charEvents' || e.eventId.startsWith(AUSFERTIGUNG_EVENT_PREFIX)) return 2;
  return e.lawId != null ? 1 : 0;
}

/**
 * Entscheidungen, nach denen die Nachbesprechung fragt: Krisen und Konflikte zuerst, möglichst
 * über die Partie verteilt und kein Ereignis doppelt. Ergebnis chronologisch.
 */
export function waehleEntscheidungen(state: GameState, max = ENTSCHEIDUNGEN_MAX): EventEntscheidung[] {
  const kandidaten = [...(state.eventEntscheidungen ?? [])].sort(
    (a, b) => gewichtEntscheidung(b) - gewichtEntscheidung(a) || a.monat - b.monat,
  );
  const gewaehlt: EventEntscheidung[] = [];
  for (const abstand of [ENTSCHEIDUNG_ABSTAND, 0]) {
    for (const e of kandidaten) {
      if (gewaehlt.length >= max) break;
      if (gewaehlt.some((g) => g.eventId === e.eventId || Math.abs(g.monat - e.monat) < abstand)) continue;
      gewaehlt.push(e);
    }
  }
  return gewaehlt.sort((a, b) => a.monat - b.monat);
}

/**
 * Schlüsselmomente der Partie für „Deine Legislatur“, chronologisch. Kandidaten stehen nach
 * Wichtigkeit sortiert; je Gesetz erscheint nur der wichtigste. Momente ohne bekannten Monat
 * (ältere Spielstände) entfallen.
 */
export function waehleSchluesselmomente(state: GameState): Schluesselmoment[] {
  const beschlossen = state.gesetze.filter((g) => g.status === 'beschlossen');
  const kandidaten: (Schluesselmoment | null)[] = [];
  const mitMonat = (monat: number | undefined, bau: (monat: number) => Schluesselmoment) =>
    kandidaten.push(monat == null ? null : bau(monat));

  if (state.spielendeGrund === 'vorgezogene_neuwahl') {
    kandidaten.push({ art: 'neuwahl', monat: state.month });
  } else if (state.spielendeGrund && state.spielendeGrund !== 'legislatur') {
    kandidaten.push({ art: 'sturz', monat: state.month });
  }

  for (const g of state.gesetze) {
    const urteil = state.normenkontrollUrteile?.[g.id];
    if (urteil !== 'widrig' && urteil !== 'teilweise') continue;
    mitMonat(state.urteilVerlauf?.[g.id]?.verfassungsurteilMonat, (monat) => ({ art: 'verfassung', monat, gesetz: g, urteil }));
    break;
  }

  const praegend = berechneTop3Gesetze(state)[0];
  if (praegend && praegend.impactScore > 0) {
    mitMonat(beschlussMonat(state, praegend.gesetz.id), (monat) => ({ art: 'praegend', monat, gesetz: praegend.gesetz }));
  }

  const gescheitert = state.gesetze.find((g) => g.status === 'blockiert' && g.blockiert != null);
  if (gescheitert) {
    mitMonat(state.urteilVerlauf?.[gescheitert.id]?.letzteBlockadeMonat, (monat) => ({
      art: 'gescheitert', monat, gesetz: gescheitert, organ: gescheitert.blockiert!,
    }));
  }

  const wichtigsteEntscheidung = waehleEntscheidungen(state, 1)[0];
  if (wichtigsteEntscheidung && gewichtEntscheidung(wichtigsteEntscheidung) >= 2) {
    kandidaten.push({ art: 'entscheidung', monat: wichtigsteEntscheidung.monat, entscheidung: wichtigsteEntscheidung });
  }

  for (const g of beschlossen) {
    const weg = legitimationsWeg(g);
    if (weg === 'glatt' || g.id === praegend?.gesetz.id) continue;
    mitMonat(beschlussMonat(state, g.id), (monat) => ({ art: 'umweg', monat, gesetz: g, weg }));
    break;
  }

  kandidaten.push(staerksterUmschwung(state));

  const aufSchulden = beschlossen
    .filter((g) => state.gegenfinanzierungWahl?.[g.id] === 'schulden')
    .sort((a, b) => haushaltsWirkung(a) - haushaltsWirkung(b))[0];
  if (aufSchulden) {
    mitMonat(beschlussMonat(state, aufSchulden.id), (monat) => ({ art: 'schulden', monat, gesetz: aufSchulden }));
  }

  const momente: Schluesselmoment[] = [];
  const uebernehme = (m: Schluesselmoment | null, max: number) => {
    if (!m || momente.length >= max) return;
    const doppelt = momente.some(
      (x) =>
        ('gesetz' in m && 'gesetz' in x && x.gesetz.id === m.gesetz.id) ||
        (m.art === 'entscheidung' && x.art === 'entscheidung' && x.entscheidung.eventId === m.entscheidung.eventId),
    );
    if (!doppelt) momente.push(m);
  };
  for (const k of kandidaten) uebernehme(k, SCHLUESSELMOMENTE_MAX);

  // Ruhige Partien: mit weiteren Entscheidungen, dann mit Gesetzen auffüllen
  for (const e of waehleEntscheidungen(state)) {
    uebernehme({ art: 'entscheidung', monat: e.monat, entscheidung: e }, SCHLUESSELMOMENTE_MIN);
  }
  for (const g of beschlossen) {
    const monat = beschlussMonat(state, g.id);
    if (monat != null) uebernehme({ art: 'gesetz', monat, gesetz: g }, SCHLUESSELMOMENTE_MIN);
  }

  // Im selben Monat steht das Ende der Regierung zuletzt, nach dem, was dazu führte
  const istEnde = (m: Schluesselmoment) => Number(m.art === 'sturz' || m.art === 'neuwahl');
  return momente.sort((a, b) => a.monat - b.monat || istEnde(a) - istEnde(b));
}

/**
 * Mechaniken aus „Im Spiel, in echt“, die in dieser Partie wirklich vorkamen. Seltene und
 * einschneidende stehen vorn, allgegenwärtige hinten.
 */
export function erlebteModellgrenzen(state: GameState, max = MODELLGRENZEN_MAX): ModellgrenzeId[] {
  const gesetze = state.gesetze;
  const beschlossen = gesetze.some((g) => g.status === 'beschlossen');
  const entschieden = (test: (id: string) => boolean) =>
    (state.eventEntscheidungen ?? []).some((e) => test(e.eventId));
  const unterwegs = (g: Law) => g.status === 'beschlossen' || g.status === 'ausweich';

  const erlebt: [ModellgrenzeId, boolean][] = [
    ['vertrauensfrage', !!state.vertrauensfrageGestellt || state.spielendeGrund === 'vorgezogene_neuwahl'
      || state.spielendeGrund === 'vertrauensfrage'],
    ['misstrauensvotum', state.spielendeGrund === 'misstrauensvotum' || entschieden((id) => id === MISSTRAUENSVOTUM_EVENT)],
    ['bundespraesident', entschieden((id) => id.startsWith(AUSFERTIGUNG_EVENT_PREFIX))],
    ['bverfg', Object.keys(state.normenkontrollUrteile ?? {}).length > 0 || (state.normenkontrollVerfahren?.length ?? 0) > 0],
    ['vermittlung', gesetze.some((g) => g.vermittlungAbgeschlossen || g.vermittlungDurchRegierung)],
    ['eu_route', gesetze.some((g) => g.route === 'eu' && unterwegs(g))],
    ['ebenenwechsel', gesetze.some((g) => (g.route === 'land' || g.route === 'kommune') && unterwegs(g))],
    ['schuldenbremse', Object.values(state.gegenfinanzierungWahl ?? {}).includes('schulden')],
    ['bundesrat', gesetze.some((g) => g.blockiert === 'bundesrat' || g.brEinspruchEingelegt || g.brStellungnahme != null)],
    ['wahlhuerde', state.wahlergebnis != null],
    ['gesetzesinitiative', beschlossen],
  ];
  return erlebt.filter(([, ja]) => ja).slice(0, max).map(([id]) => id);
}

/** Prägendstes beschlossenes Gesetz, zu dem Stimmen gesellschaftlicher Gruppen hinterlegt sind */
export function praegendesGesetzMitStimmen(
  state: GameState,
): (Law & { urteil_perspektiven: UrteilPerspektive[] }) | null {
  const hatStimmen = (g: Law): g is Law & { urteil_perspektiven: UrteilPerspektive[] } =>
    g.status === 'beschlossen' && (g.urteil_perspektiven?.length ?? 0) > 0;
  return berechneTop3Gesetze(state).map((e) => e.gesetz).find(hatStimmen) ?? state.gesetze.find(hatStimmen) ?? null;
}
