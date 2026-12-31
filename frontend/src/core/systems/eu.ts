/**
 * EU-Engine (SMA-269): Klima-System, 3-Phasen-Ausweichroute, reaktive Richtlinien, Ratsvorsitz.
 */
import type { GameState, Verband, ContentBundle, EUEventContent, EURechtsform, EUState, HaushaltsWeg } from '../types';
import { withPause, getAutoPauseLevel } from '../eventPause';
import { addLog } from '../log';
import { verbrauchePK } from '../pk';
import { featureActive } from './features';
import { scheduleEffects } from './economics/economy';
import { bucheAusweichroute } from './economics/haushalt';
import { ROUTE_BUNDESANTEIL } from '../constants';
import { applyGesetzMedienAkteureNachBeschluss } from './medien/medienEvents';
import { nextRandom } from '../rng';
import { ROUTE_EFFEKT_ANTEIL, EU_ROUTE_EFFEKT_VERWAESSERT, skaliereEffekte } from './levels';

/** Default EU-Klima-Startwerte (Fallback wenn API nicht liefert) */
const DEFAULT_EU_KLIMA: Record<string, number> = {
  wirtschaft_finanzen: 55,
  arbeit_soziales: 45,
  umwelt_energie: 70,
  innere_sicherheit: 40,
  bildung_forschung: 35,
  gesundheit_pflege: 30,
  digital_infrastruktur: 65,
  landwirtschaft: 75,
  wirtschaft: 50,
  umwelt: 50,
  arbeit: 50,
};

function ensureEUState(state: GameState): GameState {
  if (state.eu) return state;
  return {
    ...state,
    eu: {
      klima: {},
      klimaSperre: {},
      ratsvorsitz: false,
      ratsvorsitzStartMonat: 0,
      ratsvorsitzPrioritaeten: [],
      umsetzungsfristen: [],
      foerdermittelBeantragt: [],
      aktiveRoute: null,
    },
  };
}

/** Initialisierung beim Spielstart (aus Content euKlimaStartwerte oder Defaults) */
export function initEUKlima(
  state: GameState,
  content: ContentBundle,
  complexity: number,
): GameState {
  if (!featureActive(complexity, 'eu_route') && !featureActive(complexity, 'eu_klima')) return state;
  const s = ensureEUState(state);

  if (!featureActive(complexity, 'eu_klima')) return s;

  const startwerte = content.euKlimaStartwerte ?? [];
  const politikfelder = content.politikfelder ?? [];
  const klima: Record<string, number> = {};

  if (startwerte.length > 0) {
    for (const sw of startwerte) {
      klima[sw.politikfeld_id] = sw.startwert;
    }
  } else {
    for (const pf of politikfelder) {
      klima[pf.id] = DEFAULT_EU_KLIMA[pf.id] ?? 50;
    }
    if (Object.keys(klima).length === 0) {
      for (const [id, val] of Object.entries(DEFAULT_EU_KLIMA)) {
        klima[id] = val;
      }
    }
  }

  return { ...s, eu: { ...s.eu!, klima, klimaSperre: s.eu!.klimaSperre } };
}

function getVerbandFuerFeld(verbaende: Verband[], feldId: string): Verband | undefined {
  return verbaende.find(v => v.politikfeld_id === feldId);
}

/** Monatlicher Drift des EU-Klima-Scores */
export function tickEUKlima(
  state: GameState,
  verbaende: Verband[],
  complexity: number,
): GameState {
  if (!featureActive(complexity, 'eu_klima')) return state;
  if (!state.eu?.klima) return state;

  const klima = { ...state.eu.klima };
  for (const feldId of Object.keys(klima)) {
    let drift = (nextRandom() - 0.5) * 0.4;
    const verband = getVerbandFuerFeld(verbaende, feldId);
    if (
      verband &&
      (state.verbandsBeziehungen?.[verband.id] ?? 0) > 70 &&
      (verband.staerke_eu ?? 0) >= 4
    ) {
      drift += 0.3;
    }
    klima[feldId] = Math.max(0, Math.min(100, klima[feldId] + drift));
  }

  return { ...state, eu: { ...state.eu, klima } };
}

/**
 * #462: Rechtsform der EU-Route. Die Richtlinie lässt den Mitgliedstaaten Spielraum und ist
 * im Rat leichter durchzusetzen, wirkt aber erst nach nationaler Umsetzung (Umsetzungsfrist,
 * bei Versäumnis droht ein Vertragsverletzungsverfahren). Die Verordnung gilt unmittelbar in
 * allen Mitgliedstaaten — keine Umsetzung, keine Frist —, findet im Rat aber schwerer eine Mehrheit.
 */
export const EU_RECHTSFORM_PARAMETER: Record<
  EURechtsform,
  { erfolgschanceMod: number; dauerMod: number; umsetzungsMonate: number }
> = {
  richtlinie: { erfolgschanceMod: 0.05, dauerMod: 0, umsetzungsMonate: 4 },
  verordnung: { erfolgschanceMod: -0.15, dauerMod: 0, umsetzungsMonate: 0 },
};

/**
 * #539: Umsetzungsfrist einer Richtlinie, wenn die Umsetzung Spieleraktion ist (ab Stufe 3,
 * `eu_reaktiv`). Real sind es meist zwei Jahre; im Spiel auf 12 Monate verdichtet. Auf Stufe 2
 * setzt das Spiel die Richtlinie automatisch nach `umsetzungsMonate` um.
 */
export const EU_UMSETZUNGSFRIST_MONATE = 12;
/** #539: PK-Kosten der nationalen Umsetzung einer Richtlinie */
export const EU_UMSETZUNG_PK = 12;
/**
 * #539: Eskalation des Vertragsverletzungsverfahrens (Art. 258/260 AEUV), verdichtet.
 * `abMonatenNachFrist`: Monate nach Fristende, ab denen die Stufe erreicht ist.
 */
export const EU_VERFAHRENSSTUFEN = [
  { stufe: 1, abMonatenNachFrist: 1, euKlima: -5, medienKlima: 0, zwangsgeldMrd: 0 },
  { stufe: 2, abMonatenNachFrist: 4, euKlima: -5, medienKlima: -3, zwangsgeldMrd: 0 },
  { stufe: 3, abMonatenNachFrist: 10, euKlima: -10, medienKlima: -5, zwangsgeldMrd: 0.5 },
] as const;

/** Rechtsform, wenn keine gewählt wurde (Altstände, Sim, Startknopf ohne Auswahl) */
export const EU_RECHTSFORM_STANDARD: EURechtsform = 'richtlinie';

/** Grenzen der Erfolgschance einer EU-Route (gleiche Obergrenze wie Lobbying/Kompromiss) */
const EU_ERFOLGSCHANCE_MIN = 0.05;
const EU_ERFOLGSCHANCE_MAX = 0.85;

export interface EURoutenBewertung {
  pkKosten: number;
  /** Monate bis zur Abstimmung im Rat */
  dauer: number;
  erfolgschance: number;
  /** Monate zwischen Beschluss und Wirkung (nationale Umsetzung, nur Richtlinie) */
  umsetzungsMonate: number;
  /** #539: Umsetzung ist Spieleraktion (Richtlinie ab Stufe 3), Frist EU_UMSETZUNGSFRIST_MONATE */
  umsetzungManuell?: boolean;
  /** Voraussichtlicher Anteil der EU an den Umsetzungskosten (0–1, nach aktuellem EU-Klima) */
  kofinanzierung?: number;
}

/** Bewertung für EU-Route (PK-Kosten, Dauer, Erfolgschance, Umsetzung) je Rechtsform */
export function bewerteEURoute(
  state: GameState,
  gesetzId: string,
  _verbaende: Verband[],
  complexity: number,
  rechtsform: EURechtsform = EU_RECHTSFORM_STANDARD,
): EURoutenBewertung {
  const param = EU_RECHTSFORM_PARAMETER[rechtsform];
  const law = state.gesetze.find(g => g.id === gesetzId);
  if (!law) {
    return { pkKosten: 28, dauer: 8, erfolgschance: 0.5, umsetzungsMonate: param.umsetzungsMonate };
  }

  const feldId = law.politikfeldId ?? 'wirtschaft_finanzen';
  const klima = state.eu?.klima?.[feldId] ?? 50;
  const baseCost = 28;
  const baseDauer = 8;
  const erfolgschance = Math.min(
    EU_ERFOLGSCHANCE_MAX,
    Math.max(EU_ERFOLGSCHANCE_MIN, 0.4 + (klima / 100) * 0.35 + param.erfolgschanceMod),
  );

  const mod = getRatsvorsitzModifikator(state, complexity);
  const pkKosten = Math.max(1, Math.round(baseCost * (1 - mod.pkRabatt)));
  const dauer = Math.max(2, baseDauer + param.dauerMod + mod.dauerBonus);

  const umsetzungManuell = param.umsetzungsMonate > 0 && featureActive(complexity, 'eu_reaktiv');
  return {
    pkKosten, dauer, erfolgschance, umsetzungsMonate: param.umsetzungsMonate, umsetzungManuell,
    kofinanzierung: berechneKofinanzierung(feldId, state),
  };
}

function getStarksterEUVerband(
  gesetzId: string,
  verbaende: Verband[],
  state: GameState,
): Verband | undefined {
  const law = state.gesetze.find(g => g.id === gesetzId);
  const feldId = law?.politikfeldId;
  if (!feldId) return undefined;

  const kandidaten = verbaende.filter(
    v => v.politikfeld_id === feldId && (v.staerke_eu ?? 0) >= 4,
  );
  if (kandidaten.length === 0) return undefined;

  return kandidaten.reduce((best, v) => {
    const bezBest = state.verbandsBeziehungen?.[best.id] ?? best.beziehung_start;
    const bezV = state.verbandsBeziehungen?.[v.id] ?? v.beziehung_start;
    return bezV > bezBest ? v : best;
  });
}

/** Phase 1: EU-Route einleiten */
export function startEURoute(
  state: GameState,
  gesetzId: string,
  option: 'direkt' | 'verband' | 'bilateral',
  content: ContentBundle,
  complexity: number,
  rechtsform: EURechtsform = EU_RECHTSFORM_STANDARD,
): GameState {
  if (!featureActive(complexity, 'eu_route')) return state;
  let s = ensureEUState(state);

  if (s.eu!.aktiveRoute) return s;

  const law = s.gesetze.find(g => g.id === gesetzId);
  // Start aus dem Entwurf oder als Ausweichroute nach einer Bundesrats-Blockade (Routentabelle
  // der Agenda-Karte, Sim-Strategie ebenenwechsler) — wie startRoute für Kommune/Land.
  const blockiertImBundesrat = law?.status === 'blockiert' && law.blockiert === 'bundesrat';
  if (!law || (law.status !== 'entwurf' && !blockiertImBundesrat)) return s;

  const feldId = law.politikfeldId ?? 'wirtschaft_finanzen';
  const gesperrtBis = s.eu!.klimaSperre?.[feldId];
  if (gesperrtBis != null && s.month <= gesperrtBis) return s;

  const verbaende = content.verbaende ?? [];
  let bewertung = bewerteEURoute(s, gesetzId, verbaende, complexity, rechtsform);
  let pkKosten = bewertung.pkKosten;
  let dauer = bewertung.dauer;

  if (option === 'verband') {
    const verband = getStarksterEUVerband(gesetzId, verbaende, s);
    if (verband && (verband.staerke_eu ?? 0) >= 4) {
      pkKosten = Math.max(1, pkKosten - 5);
      const newBez = Math.max(0, (s.verbandsBeziehungen?.[verband.id] ?? verband.beziehung_start) - 2);
      s = { ...s, verbandsBeziehungen: { ...(s.verbandsBeziehungen ?? {}), [verband.id]: newBez } };
    }
  } else if (option === 'bilateral') {
    dauer += 3;
    bewertung = { ...bewertung, erfolgschance: Math.min(EU_ERFOLGSCHANCE_MAX, bewertung.erfolgschance + 0.15) };
  }

  const next = verbrauchePK(s, pkKosten);
  if (!next) return s;

  const gesetze = next.gesetze.map(g =>
    g.id === gesetzId
      ? { ...g, status: 'ausweich' as const, route: 'eu' as const, rprog: 0, rdur: dauer, blockiert: null }
      : g,
  );

  const newEu = {
    ...next.eu!,
    aktiveRoute: {
      gesetzId,
      phase: 2 as const,
      startMonat: next.month,
      dauer,
      erfolgschance: bewertung.erfolgschance,
      verwässert: false,
      rechtsform,
    },
  };

  return addLog(
    { ...next, gesetze, eu: newEu },
    `EU-Route gestartet (${RECHTSFORM_LABEL[rechtsform]}): ${law.kurz} — Ergebnis in ${dauer} Monaten`,
    'g',
  );
}

const RECHTSFORM_LABEL: Record<EURechtsform, string> = {
  richtlinie: 'Richtlinie',
  verordnung: 'Verordnung',
};

/** Phase 2: Optionale Intervention während Ratsdebatte (10 PK → Klima +8, Erfolgschance +5%) */
export function euLobbyingRunde(
  state: GameState,
  gesetzId: string,
  complexity: number,
): GameState {
  if (!featureActive(complexity, 'eu_route')) return state;
  if (!state.eu?.aktiveRoute || state.eu.aktiveRoute.gesetzId !== gesetzId) return state;

  const next = verbrauchePK(state, 10);
  if (!next) return state;

  const law = next.gesetze.find(g => g.id === gesetzId);
  const feldId = law?.politikfeldId ?? 'wirtschaft_finanzen';
  const klima = { ...(next.eu!.klima ?? {}), [feldId]: Math.min(100, (next.eu!.klima[feldId] ?? 50) + 8) };
  const route = {
    ...next.eu!.aktiveRoute!,
    erfolgschance: Math.min(EU_ERFOLGSCHANCE_MAX, next.eu!.aktiveRoute!.erfolgschance + 0.05),
  };

  return addLog(
    {
      ...next,
      eu: { ...next.eu!, klima, aktiveRoute: route },
    },
    'EU-Lobbying-Runde: Klima +8, Erfolgschance +5%',
    'g',
  );
}

/** Phase 2: Kompromiss anbieten (Wirkung -15%, Erfolgschance +20%) */
export function euKompromissAnbieten(state: GameState, gesetzId: string, complexity: number): GameState {
  if (!featureActive(complexity, 'eu_route')) return state;
  if (!state.eu?.aktiveRoute || state.eu.aktiveRoute.gesetzId !== gesetzId) return state;

  const route = {
    ...state.eu.aktiveRoute,
    verwässert: true,
    erfolgschance: Math.min(EU_ERFOLGSCHANCE_MAX, state.eu.aktiveRoute.erfolgschance + 0.2),
  };

  return addLog(
    { ...state, eu: { ...state.eu, aktiveRoute: route } },
    'EU-Kompromiss: Wirkung -15%, Erfolgschance +20%',
    'g',
  );
}

/** Anteil der Umsetzungskosten, den die EU trägt (10–50 % je nach EU-Klima des Politikfelds) */
export function berechneKofinanzierung(feldId: string, state: GameState): number {
  const klima = state.eu?.klima?.[feldId] ?? 50;
  return Math.min(0.5, 0.1 + (klima / 100) * 0.4);
}

function euHaushaltsWeg(wirkung: number, kofinanzierung: number): HaushaltsWeg {
  return { wirkung, bund: ROUTE_BUNDESANTEIL.eu, kofinanzierung };
}

/** Kofinanzierungs-Log (exportiert für Vorstufen-Boni in parliament) */
export function applyEUKofinanzierung(state: GameState, kofinanzierung: number): GameState {
  return addLog(state, `Kofinanzierung: ${(kofinanzierung * 100).toFixed(0)}%`, 'g');
}

/** Phase 3: Abstimmungsergebnis auflösen (wird vom Tick aufgerufen wenn Dauer abgelaufen) */
export function resolveEURoute(
  state: GameState,
  content?: ContentBundle,
  complexity?: number,
): GameState {
  const route = state.eu?.aktiveRoute;
  if (!route) return state;

  const gesetz = state.gesetze.find(g => g.id === route.gesetzId);
  if (!gesetz) return state;

  const feldId = gesetz.politikfeldId ?? 'wirtschaft_finanzen';
  const erfolg = nextRandom() < route.erfolgschance;

  let s = { ...state };
  const klima = { ...(s.eu!.klima ?? {}) };
  const klimaSperre = { ...(s.eu!.klimaSperre ?? {}) };
  const umsetzungsfristen = [...(s.eu!.umsetzungsfristen ?? [])];

  if (erfolg) {
    const rechtsform = route.rechtsform ?? EU_RECHTSFORM_STANDARD;
    const { umsetzungsMonate } = EU_RECHTSFORM_PARAMETER[rechtsform];
    const kofinanzierung = berechneKofinanzierung(feldId, s);
    // Belohnung fürs Risiko: volle Wirkung, bei Kompromiss leicht verwässert (levels.ts)
    const effektAnteil = route.verwässert ? EU_ROUTE_EFFEKT_VERWAESSERT : ROUTE_EFFEKT_ANTEIL.eu;
    const effekte = skaliereEffekte(gesetz.effekte, effektAnteil);
    // #462: Eine Richtlinie wirkt erst nach nationaler Umsetzung, eine Verordnung unmittelbar
    // #539: Ab Stufe 3 ist die Umsetzung Spieleraktion — die Wirkung kommt erst danach.
    const manuell = umsetzungsMonate > 0 && featureActive(complexity ?? s.complexity ?? 4, 'eu_reaktiv');
    if (!manuell) {
      const lawForEffects = {
        effekte, lag: gesetz.lag + umsetzungsMonate, kurz: gesetz.kurz, gesetzId: route.gesetzId,
      };
      s = scheduleEffects(s, lawForEffects);
    }
    // Der Bund zahlt die Umsetzung abzüglich EU-Kofinanzierung: Verordnung sofort, Richtlinie
    // erst mit der nationalen Umsetzung (checkUmsetzungsfristen bzw. umsetzenRichtlinie)
    const haushaltsWeg = euHaushaltsWeg(effektAnteil, kofinanzierung);
    s = applyEUKofinanzierung(s, kofinanzierung);

    klima[feldId] = Math.min(100, (klima[feldId] ?? 50) + 10);
    if (manuell) {
      umsetzungsfristen.push({
        gesetzId: route.gesetzId,
        feldId,
        fristMonat: s.month + EU_UMSETZUNGSFRIST_MONATE,
        umgesetzt: false,
        manuell: true,
        effektAnteil,
        verfahrensStufe: 0,
      });
    } else if (umsetzungsMonate > 0) {
      umsetzungsfristen.push({
        gesetzId: route.gesetzId,
        feldId,
        fristMonat: s.month + umsetzungsMonate,
        umgesetzt: false,
      });
    }

    const gesetze = s.gesetze.map(g =>
      g.id === route.gesetzId ? { ...g, status: 'beschlossen' as const, haushaltsWeg } : g,
    );
    s = { ...s, gesetze, eu: { ...s.eu!, klima, klimaSperre, umsetzungsfristen, aktiveRoute: null } };
    if (umsetzungsMonate === 0) s = bucheAusweichroute(s, route.gesetzId, haushaltsWeg);
    const cx = complexity ?? s.complexity ?? 4;
    if (content) {
      const lawDone = s.gesetze.find(g => g.id === route.gesetzId);
      if (lawDone) {
        s = applyGesetzMedienAkteureNachBeschluss(s, lawDone, cx, content);
      }
    }
    s = addLog(
      s,
      manuell
        ? `EU-Richtlinie beschlossen — nationale Umsetzung nötig, Frist ${EU_UMSETZUNGSFRIST_MONATE} Monate. Kofinanzierung: ${(kofinanzierung * 100).toFixed(0)}%`
        : umsetzungsMonate > 0
        ? `EU-Richtlinie beschlossen — Umsetzungsfrist ${umsetzungsMonate} Monate. Kofinanzierung: ${(kofinanzierung * 100).toFixed(0)}%`
        : `EU-Verordnung beschlossen — gilt unmittelbar. Kofinanzierung: ${(kofinanzierung * 100).toFixed(0)}%`,
      'g',
    );
  } else {
    klima[feldId] = Math.max(0, (klima[feldId] ?? 50) - 5);
    klimaSperre[feldId] = s.month + 12;
    const gesetze = s.gesetze.map(g =>
      g.id === route.gesetzId ? { ...g, status: 'entwurf' as const, route: null, rprog: 0, rdur: 0 } : g,
    );
    s = addLog(
      { ...s, gesetze, eu: { ...s.eu!, klima, klimaSperre, aktiveRoute: null } },
      'EU-Route gescheitert. 12 Monate Sperrfrist.',
      'r',
    );
  }

  return s;
}

/** Ratsvorsitz-Boni (PK-Rabatt, Dauer-Bonus) */
export function getRatsvorsitzModifikator(
  state: GameState,
  complexity: number,
): { pkRabatt: number; dauerBonus: number } {
  if (!featureActive(complexity, 'eu_ratsvorsitz')) return { pkRabatt: 0, dauerBonus: 0 };
  if (!state.eu?.ratsvorsitz) return { pkRabatt: 0, dauerBonus: 0 };
  return { pkRabatt: 0.3, dauerBonus: -2 };
}

/** Ratsvorsitz-Prioritäten setzen (Spieler-Aktion, 2 Politikfeld-IDs) */
export function setRatsvorsitzPrioritaeten(
  state: GameState,
  feldIds: string[],
  content: ContentBundle,
  complexity: number,
): GameState {
  if (!featureActive(complexity, 'eu_ratsvorsitz')) return state;
  if (feldIds.length !== 2) return state;

  const s = ensureEUState(state);
  const klima = { ...(s.eu!.klima ?? {}) };
  const verbaende = content.verbaende ?? [];
  const beziehungen = { ...(s.verbandsBeziehungen ?? {}) };

  for (const feldId of feldIds) {
    klima[feldId] = Math.min(100, (klima[feldId] ?? 50) + 15);
    const verband = getVerbandFuerFeld(verbaende, feldId);
    if (verband) {
      beziehungen[verband.id] = Math.min(100, (beziehungen[verband.id] ?? verband.beziehung_start) + 8);
    }
  }

  return {
    ...s,
    eu: { ...s.eu!, klima, ratsvorsitzPrioritaeten: feldIds },
    verbandsBeziehungen: beziehungen,
  };
}

/**
 * Löst ein EU-Ereignis aus. Mit Content wird es ein normales Ereignis mit Auswahl
 * (gleiche Karte, gleiche Auflösung wie Zufallsereignisse); ohne Content — etwa
 * `ratsvorsitz_beginn` oder offline — bleibt es beim Protokolleintrag.
 * Gibt `null` zurück, wenn gerade ein anderes Ereignis offen ist: dann nächsten Monat erneut.
 */
function triggerEUEvent(state: GameState, eventId: string, content: ContentBundle): GameState | null {
  const event = getEUEventsPool(content).find(e => e.id === eventId)?.event;
  if (!event) return addLog(state, `EU-Event: ${eventId}`, 'info');
  if (state.activeEvent) return null;
  return { ...state, activeEvent: event, ...withPause(state, getAutoPauseLevel(event)) };
}

function getEUEventsPool(content: ContentBundle): EUEventContent[] {
  return content.euEvents ?? [];
}

/**
 * Umsetzungsfristen ohne Spieleraktion (Stufe 2, Altstände): bei Erreichen der Frist als
 * umgesetzt markieren und die Kosten buchen. Die Wirkung ist bereits beim Beschluss eingeplant.
 * Altstände ohne `haushaltsWeg` bleiben ungebucht.
 */
function checkUmsetzungsfristen(state: GameState): GameState {
  if (!state.eu?.umsetzungsfristen?.length) return state;

  const faellig: string[] = [];
  const umsetzungsfristen = state.eu.umsetzungsfristen.map(u => {
    if (u.manuell || u.umgesetzt || state.month < u.fristMonat) return u;
    faellig.push(u.gesetzId);
    return { ...u, umgesetzt: true };
  });
  if (faellig.length === 0) return state;
  let s: GameState = { ...state, eu: { ...state.eu!, umsetzungsfristen } };
  for (const id of faellig) {
    const weg = s.gesetze.find(g => g.id === id)?.haushaltsWeg;
    if (weg) s = bucheAusweichroute(s, id, weg);
  }
  return s;
}

/** Offene Richtlinien, die der Spieler noch national umsetzen muss (#539) */
export function offeneUmsetzungen(state: GameState): EUState['umsetzungsfristen'] {
  return (state.eu?.umsetzungsfristen ?? []).filter(u => u.manuell && !u.umgesetzt);
}

/** Zwangsgeld, das ein Verfahren der Stufe 3 laufend kostet (Mrd. €/Jahr) */
const ZWANGSGELD_MRD = EU_VERFAHRENSSTUFEN[2].zwangsgeldMrd;

function aendereLaufendeAusgaben(state: GameState, deltaMrd: number): GameState {
  const h = state.haushalt;
  if (!h || deltaMrd === 0) return state;
  return {
    ...state,
    haushalt: { ...h, laufendeAusgaben: h.laufendeAusgaben + deltaMrd, saldo: h.saldo - deltaMrd },
  };
}

/**
 * #539: Vertragsverletzungsverfahren. Eine nicht umgesetzte Richtlinie eskaliert nach Fristende
 * in Stufen (EU_VERFAHRENSSTUFEN): Mahnschreiben, begründete Stellungnahme, EuGH-Urteil mit
 * Zwangsgeld, das bis zur Umsetzung als laufende Ausgabe im Haushalt steht.
 */
function checkVertragsverletzung(state: GameState): GameState {
  const fristen = state.eu?.umsetzungsfristen;
  if (!fristen?.some(u => u.manuell && !u.umgesetzt && state.month > u.fristMonat)) return state;

  let s = state;
  const klima = { ...(s.eu!.klima ?? {}) };
  const neu = fristen.map(u => {
    if (!u.manuell || u.umgesetzt || s.month <= u.fristMonat) return u;
    const ueberfaellig = s.month - u.fristMonat;
    let stufe = u.verfahrensStufe ?? 0;
    for (const st of EU_VERFAHRENSSTUFEN) {
      if (st.stufe <= stufe || ueberfaellig < st.abMonatenNachFrist) continue;
      stufe = st.stufe;
      klima[u.feldId] = Math.max(0, (klima[u.feldId] ?? 50) + st.euKlima);
      if (st.medienKlima !== 0) {
        s = { ...s, medienKlima: Math.max(0, Math.min(100, (s.medienKlima ?? 55) + st.medienKlima)) };
      }
      s = aendereLaufendeAusgaben(s, st.zwangsgeldMrd);
      const titel = s.gesetze.find(g => g.id === u.gesetzId)?.kurz ?? u.gesetzId;
      s = addLog(s, VERFAHRENS_LOG[st.stufe](titel), 'r');
    }
    return stufe === (u.verfahrensStufe ?? 0) ? u : { ...u, verfahrensStufe: stufe };
  });

  return { ...s, eu: { ...s.eu!, klima, umsetzungsfristen: neu } };
}

const VERFAHRENS_LOG: Record<1 | 2 | 3, (titel: string) => string> = {
  1: t => `Vertragsverletzungsverfahren: Mahnschreiben der Kommission — Richtlinie „${t}“ nicht umgesetzt.`,
  2: t => `Vertragsverletzungsverfahren: begründete Stellungnahme zu „${t}“ — Klage vor dem EuGH droht.`,
  3: t => `EuGH-Urteil: Deutschland verletzt EU-Recht („${t}“). Zwangsgeld ${ZWANGSGELD_MRD.toLocaleString('de-DE')} Mrd. €/Jahr bis zur Umsetzung.`,
};

/**
 * #539: Spieleraktion — Richtlinie national umsetzen. Kostet PK, plant die Wirkung ein und
 * beendet ein laufendes Vertragsverletzungsverfahren (Zwangsgeld entfällt).
 */
export function umsetzenRichtlinie(state: GameState, gesetzId: string): GameState {
  const frist = offeneUmsetzungen(state).find(u => u.gesetzId === gesetzId);
  const gesetz = state.gesetze.find(g => g.id === gesetzId);
  if (!frist || !gesetz) return state;

  let s = verbrauchePK(state, EU_UMSETZUNG_PK);
  if (!s) return state;

  const anteil = frist.effektAnteil ?? ROUTE_EFFEKT_ANTEIL.eu;
  s = scheduleEffects(s, {
    effekte: skaliereEffekte(gesetz.effekte, anteil), lag: gesetz.lag, kurz: gesetz.kurz, gesetzId,
  });
  if (frist.verfahrensStufe === 3) s = aendereLaufendeAusgaben(s, -ZWANGSGELD_MRD);

  const umsetzungsfristen = s.eu!.umsetzungsfristen.map(u =>
    u === frist || (u.gesetzId === gesetzId && u.manuell && !u.umgesetzt)
      ? { ...u, umgesetzt: true, umgesetztMonat: s!.month }
      : u,
  );
  const verspaetet = s.month > frist.fristMonat;
  s = { ...s, eu: { ...s.eu!, umsetzungsfristen } };
  s = bucheAusweichroute(
    s, gesetzId, gesetz.haushaltsWeg ?? euHaushaltsWeg(anteil, berechneKofinanzierung(frist.feldId, s)),
  );
  return addLog(
    s,
    verspaetet
      ? `Richtlinie „${gesetz.kurz}“ verspätet umgesetzt — Verfahren eingestellt. Wirkung in ${gesetz.lag} Monaten.`
      : `Richtlinie „${gesetz.kurz}“ fristgerecht umgesetzt. Wirkung in ${gesetz.lag} Monaten.`,
    'g',
  );
}

/** Monatlicher Check: Europawahl, Ratsvorsitz, Random-Events, Vertragsverletzung */
export function checkEUEreignisse(
  state: GameState,
  content: ContentBundle,
  complexity: number,
): GameState {
  if (!featureActive(complexity, 'eu_reaktiv')) return state;
  let s: GameState = ensureEUState(state);

  const fired = s.firedEvents ?? [];

  // Europawahl: fix ab Monat 12 (später, falls in Monat 12 ein anderes Ereignis offen ist)
  if (s.month >= 12 && !fired.includes('europawahl')) {
    const next = triggerEUEvent(s, 'europawahl', content);
    if (next) s = { ...next, firedEvents: [...next.firedEvents, 'europawahl'] };
  }

  // Ratsvorsitz: Start in Monat 6 oder 30 (beim Init zufällig)
  if (s.eu!.ratsvorsitzStartMonat > 0 && s.month === s.eu!.ratsvorsitzStartMonat && !s.eu!.ratsvorsitz) {
    s = { ...s, eu: { ...s.eu!, ratsvorsitz: true } };
    s = triggerEUEvent(s, 'ratsvorsitz_beginn', content) ?? s;
  }
  if (s.eu!.ratsvorsitz && s.eu!.ratsvorsitzStartMonat > 0 && s.month === s.eu!.ratsvorsitzStartMonat + 6) {
    s = { ...s, eu: { ...s.eu!, ratsvorsitz: false } };
    s = addLog(s, 'Ratsvorsitz beendet.', 'g');
  }

  // Random EU-Events
  if (featureActive(complexity, 'eu_events_voll') && nextRandom() < 0.08) {
    // Fest getaktete EU-Ereignisse (Europawahl) nie zufällig ziehen
    const pool = getEUEventsPool(content).filter(e => e.event_type !== 'fix');
    const eligible = pool.filter(
      e =>
        !s.firedEvents.includes(e.id) &&
        e.min_complexity <= complexity &&
        (e.trigger_klima_min == null ||
          (s.eu!.klima[e.politikfeld_id ?? ''] ?? 0) >= e.trigger_klima_min),
    );
    if (eligible.length > 0) {
      const event = eligible[Math.floor(nextRandom() * eligible.length)];
      const next = triggerEUEvent(s, event.id, content);
      if (next) s = { ...next, firedEvents: [...next.firedEvents, event.id] };
    }
  }

  s = checkVertragsverletzung(s);

  return s;
}

/** Automatische Umsetzungen buchen (alle Stufen mit EU-Route), abgelaufene EU-Route auflösen */
export function advanceEURoute(
  state: GameState,
  content?: ContentBundle,
  complexity?: number,
): GameState {
  const s = checkUmsetzungsfristen(state);
  const route = s.eu?.aktiveRoute;
  if (!route) return s;

  if (s.month >= route.startMonat + route.dauer) {
    return resolveEURoute(s, content, complexity);
  }
  return s;
}
