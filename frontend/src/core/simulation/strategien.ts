/**
 * Balance-Test-Strategien für Monte-Carlo-Simulation.
 * Port der Python-Strategien aus backend/tests/simulation/strategien.py
 * auf die echte TypeScript-Engine.
 */
import type { GameState, ContentBundle, Ideologie, Law, RouteType } from '../types';
import { getGesetzIdeologie } from '../systems/koalition';
import { ALLE_PARTEIEN } from '../../data/defaults/koalitionspartner';
import { kannGesetzEingebracht } from '../gesetz';
import { isVerfassungsgerichtBlockiert, berechneJaBreakdown } from '../systems/parliament/parliament';
import { calcBundesratMehrheit, bundesratNutztLandgewichte } from '../systems/institutions/bundesrat';
import { featureActive } from '../systems/features';
import { brauchtGegenfinanzierung, berechneOptionen } from '../systems/economics/gegenfinanzierung';
import { buildAgendaSidebarRows } from '../agendaTracking';
import { dientAktivemZiel, haushaltsWirkung } from '../urteil';
import { berechneKongruenz, milieuGesetzKongruenz } from '../ideologie';
import { MILIEU_SCORE_SCHWELLEN, EINSPRUCH_UEBERSTIMMUNG_PK, LEGISLATUR_MONATE } from '../constants';
import { kannVermitteln } from '../systems/legislation/vermittlung';
import { ROUTE_INFO, ROUTE_EFFEKT_ANTEIL, routeSperrgrund, laenderRouteErfolgschance } from '../systems/levels';
import { bewerteEURoute, offeneUmsetzungen, EU_UMSETZUNG_PK } from '../systems/eu';
import {
  kannEinspruchZurueckweisen,
  BR_QUOREN_LAENDER,
  BR_QUOREN_STIMMEN,
} from '../systems/institutions/gesetzgebungsverfahren';
import {
  kannVerfassungskompromissVerhandeln,
  verfassungskompromissAktiv,
  type VerfassungsKompromissArt,
} from '../systems/legislation/verfassungskompromiss';

/** Ein Bundesrats-Einspruch, den der Bundestag jetzt zurückweisen kann (Quorum + PK) */
function zurueckweisbarerEinspruch(state: GameState): Law | undefined {
  if (state.pk < EINSPRUCH_UEBERSTIMMUNG_PK) return undefined;
  return state.gesetze.find(g => g.status === 'br_einspruch' && kannEinspruchZurueckweisen(g));
}

export type StrategyAction =
  | { typ: 'einbringen'; gesetzId: string }
  | { typ: 'lobbying'; gesetzId: string }
  | { typ: 'pressemitteilung' }
  | { typ: 'koalitionsrunde' }
  | { typ: 'nichts' }
  // Erweiterte Aktionen (SMA-Coverage)
  | { typ: 'fraktionssitzung'; gesetzId: string }
  | { typ: 'medienkampagne'; milieu: 'arbeit' | 'mitte' | 'prog' }
  | { typ: 'kabinettsgespraech'; charId: string }
  | { typ: 'regierungserklaerung' }
  | { typ: 'verbandGespraech'; verbandId: string }
  | { typ: 'wahlkampfRede'; milieuId: string }
  | { typ: 'wahlkampfKoalition' }
  | { typ: 'wahlkampfMedienoffensive' }
  | { typ: 'lobbyFraktion'; fraktionId: string; gesetzId: string }
  | { typ: 'startKommunalPilot'; gesetzId: string; stadttyp: 'progressiv' | 'konservativ' | 'industrie' }
  | { typ: 'laenderGipfel' }
  | { typ: 'prioritaetsgespraech'; gesetzId: string }
  | { typ: 'vermittlungsausschuss'; gesetzId: string }
  /** Art. 77 Abs. 4 GG: Bundestag weist einen Bundesrats-Einspruch zurück (15 PK) */
  | { typ: 'einspruchZurueckweisen'; gesetzId: string }
  /** Ebenenwechsel nach Bundesrats-Blockade (Städtebündnis, Länder-Pilot, EU) */
  | { typ: 'ausweichroute'; gesetzId: string; route: RouteType }
  /** #539: beschlossene EU-Richtlinie national umsetzen (EU_UMSETZUNG_PK) */
  | { typ: 'richtlinieUmsetzen'; gesetzId: string }
  /** #528 / Art. 79 Abs. 2 GG: Verfassungskompromiss mit der Opposition (20 PK) */
  | { typ: 'verfassungskompromiss'; gesetzId: string; art: VerfassungsKompromissArt };

/**
 * Eine Strategie liefert pro Monat entweder eine einzelne Aktion oder — um das
 * reale UI-Verhalten (PK-Stacking: beliebig viele `do…`-Aktionen pro pausiertem
 * Monat, nur durch PK begrenzt) abzubilden — ein Array mehrerer Aktionen, die
 * sequenziell im selben Monat angewendet werden (siehe Issue #271).
 */
export type Strategy = (
  state: GameState,
  content: ContentBundle,
  complexity: number,
) => StrategyAction | StrategyAction[];

/**
 * Verfügbare Gesetze: Entwurf-Status, nicht event-locked, auf der Stufe sichtbar — und nur,
 * was die Engine tatsächlich einbringen lässt (requires/excludes, Verfassungsgericht-Sperre,
 * eine verfügbare Gegenfinanzierung). Sonst wählt eine Strategie Monat für Monat dasselbe
 * gesperrte Gesetz und bringt die restliche Legislatur nichts mehr ein.
 * `min_complexity` filtert wie die Agenda-Ansicht im Spiel (`AgendaView`): Auf Stufe 1 sieht
 * die Spielerin 56 der 115 Gesetze, die Sim wählte bisher aus allen.
 */
export function verfuegbareGesetze(state: GameState, content: ContentBundle, complexity: number): Law[] {
  return state.gesetze.filter(
    g =>
      g.status === 'entwurf' &&
      !g.locked_until_event &&
      (g.min_complexity ?? 1) <= complexity &&
      kannGesetzEingebracht(state, g.id, content.gesetzRelationen) &&
      !isVerfassungsgerichtBlockiert(state, g) &&
      gegenfinanzierbar(state, g, content, complexity),
  );
}

/** Braucht das Gesetz eine Gegenfinanzierung, muss mindestens eine Option verfügbar sein. */
function gegenfinanzierbar(state: GameState, law: Law, content: ContentBundle, complexity: number): boolean {
  if (!featureActive(complexity, 'gegenfinanzierung') || !brauchtGegenfinanzierung(law)) return true;
  return berechneOptionen(state, law, content, complexity).some(o => o.verfuegbar);
}

/** Links-rechts-Score eines Gesetzes (vereinfacht): negativ = links, positiv = rechts */
function lrScore(law: Law): number {
  const ideo = law.ideologie;
  if (!ideo) return 0;
  return ideo.wirtschaft * 0.4 + ideo.gesellschaft * 0.35 + ideo.staat * 0.25;
}

type Lager = 'links' | 'rechts';

/** Gesetze sortiert nach Nähe zum Lager — die linkesten bzw. rechtesten zuerst. */
function nachLager(gesetze: Law[], lager: Lager): Law[] {
  return [...gesetze].sort((a, b) => (lager === 'links' ? lrScore(a) - lrScore(b) : lrScore(b) - lrScore(a)));
}

/**
 * #466: Ideologie, an der die Strategien in einer Konstellations-Partie Gesetze auswählen.
 * `runSingleSim` setzt sie für die Dauer eines Laufs mit Konstellation (sonst `null`).
 * Ein Modul-Kontext statt eines Strategie-Parameters, weil sich die Strategien gegenseitig
 * aufrufen und die Signatur `Strategy` sonst überall wachsen müsste.
 */
let simIdeologie: Ideologie | null = null;

/** Setzt die Auswahl-Ideologie für die folgenden Strategie-Aufrufe (`null` = Standardpartie). */
export function setzeSimIdeologie(ideologie: Ideologie | null): void {
  simIdeologie = ideologie;
}

/**
 * Gesetze nach Kongruenz zur Regierung — die passendsten zuerst.
 * - Standardpartie (ohne Konstellation): die linkesten Gesetze zuerst, wie bisher (SDP-Default,
 *   Report-Zahlen bleiben vergleichbar).
 * - #466 Konstellation: Kongruenz zum Koalitionsvertrags-Profil (60 % eigene Ausrichtung,
 *   40 % Partner), wie eine Spielerin, die ihre Gesetze auch durch die Koalition bringen will.
 *   Eine reine Lager-Sortierung schickte die CDP mit Privatisierungen in die Große Koalition.
 */
function nachSpielerKongruenz(state: GameState, gesetze: Law[]): Law[] {
  if (!simIdeologie) return nachLager(gesetze, 'links');
  const ziel = state.koalitionsvertragProfil ?? simIdeologie;
  return [...gesetze].sort(
    (a, b) => berechneKongruenz(ziel, getGesetzIdeologie(b)) - berechneKongruenz(ziel, getGesetzIdeologie(a)),
  );
}

/** Gesetze, die dem Partner am stärksten widersprechen, zuerst (koalitionsbrecher). */
function gegenPartner(state: GameState, gesetze: Law[]): Law[] {
  const partner = state.koalitionspartner?.id;
  if (!simIdeologie || !partner) return nachLager(gesetze, 'rechts');
  const ideo = ALLE_PARTEIEN.find((p) => p.id === partner)?.ideologie ?? simIdeologie;
  return [...gesetze].sort(
    (a, b) => berechneKongruenz(ideo, getGesetzIdeologie(a)) - berechneKongruenz(ideo, getGesetzIdeologie(b)),
  );
}

// =============================================================================
// Basis-Strategien
// =============================================================================

/** Wählt zufällig eine Aktion */
export function strategieRandom(
  state: GameState,
  content: ContentBundle,
  complexity: number,
): StrategyAction {
  const aktionen = ['nichts', 'einbringen', 'lobbying', 'pressemitteilung'] as const;
  const a = aktionen[Math.floor(Math.random() * aktionen.length)];

  if (a === 'einbringen') {
    const gesetze = verfuegbareGesetze(state, content, complexity);
    if (gesetze.length > 0 && state.pk >= 15) {
      const g = gesetze[Math.floor(Math.random() * gesetze.length)];
      return { typ: 'einbringen', gesetzId: g.id };
    }
    return { typ: 'nichts' };
  }
  if (a === 'lobbying') {
    const eingebrachte = state.gesetze.filter(g => g.status === 'eingebracht' || g.status === 'entwurf');
    if (eingebrachte.length > 0 && state.pk >= 12) {
      return { typ: 'lobbying', gesetzId: eingebrachte[0].id };
    }
    return { typ: 'nichts' };
  }
  if (a === 'pressemitteilung') return { typ: 'pressemitteilung' };
  return { typ: 'nichts' };
}

/** Bringt immer das erste verfügbare Gesetz ein */
export function strategieImmerEinbringen(
  state: GameState,
  content: ContentBundle,
  complexity: number,
): StrategyAction {
  const gesetze = verfuegbareGesetze(state, content, complexity);
  if (gesetze.length > 0 && state.pk >= 15) {
    return { typ: 'einbringen', gesetzId: gesetze[0].id };
  }
  return { typ: 'nichts' };
}

/** Bringt nur Spargesetze ein (pflichtausgaben_delta < 0) */
export function strategieNurSparen(
  state: GameState,
  content: ContentBundle,
  complexity: number,
): StrategyAction {
  const spargesetze = verfuegbareGesetze(state, content, complexity).filter(
    g => (g.pflichtausgaben_delta ?? 0) < 0
  );
  if (spargesetze.length > 0 && state.pk >= 15) {
    return { typ: 'einbringen', gesetzId: spargesetze[0].id };
  }
  return { typ: 'nichts' };
}

/** Bringt nur teure Ausgaben-Gesetze ein */
export function strategieNurAusgaben(
  state: GameState,
  content: ContentBundle,
  complexity: number,
): StrategyAction {
  const ausgaben = verfuegbareGesetze(state, content, complexity)
    .filter(g => (g.kosten_laufend ?? 0) > 2 || (g.effekte.hh ?? 0) < -0.3)
    // Teuerste zuerst, wie beim Schuldenmacher. Vorher aufsteigend und mit hh ohne
    // Betrag: Die Strategie wählte die billigsten Gesetze der Liste.
    .sort((a, b) => {
      const scoreA = (a.kosten_laufend ?? 0) * 12 + Math.abs(Math.min(a.effekte.hh ?? 0, 0)) * 10;
      const scoreB = (b.kosten_laufend ?? 0) * 12 + Math.abs(Math.min(b.effekte.hh ?? 0, 0)) * 10;
      return scoreB - scoreA;
    });
  if (ausgaben.length > 0 && state.pk >= 15) {
    return { typ: 'einbringen', gesetzId: ausgaben[0].id };
  }
  return { typ: 'nichts' };
}

/** Gibt nie PK aus */
export function strategiePkHorten(): StrategyAction {
  return { typ: 'nichts' };
}

/** Ideologisch kongruent für SDP (links) */
export function strategieIdeologischSdp(
  state: GameState,
  content: ContentBundle,
  complexity: number,
): StrategyAction {
  const gesetze = verfuegbareGesetze(state, content, complexity);
  if (gesetze.length === 0 || state.pk < 15) return { typ: 'nichts' };
  const passend = nachLager(gesetze, 'links');
  return { typ: 'einbringen', gesetzId: passend[0].id };
}

/** Ideologisch kongruent für CDP (rechts) */
export function strategieIdeologischCdp(
  state: GameState,
  content: ContentBundle,
  complexity: number,
): StrategyAction {
  const gesetze = verfuegbareGesetze(state, content, complexity);
  if (gesetze.length === 0 || state.pk < 15) return { typ: 'nichts' };
  // #466: sortierte bisher wie ideologisch_sdp (Vorzeichenfehler) und wählte linke Gesetze
  const passend = nachLager(gesetze, 'rechts');
  return { typ: 'einbringen', gesetzId: passend[0].id };
}

// =============================================================================
// Scripted Scenarios (SMA-334)
// =============================================================================

/** Szenario 1: Musterschüler — 1 Gesetz pro Quartal, ideologisch kohärent, pflegt Koalition */
export function strategieMusterschueler(
  state: GameState,
  content: ContentBundle,
  complexity: number,
): StrategyAction {
  if (state.pk < 15) return { typ: 'nichts' };

  const quartal = Math.floor((state.month - 1) / 3);
  const gesetzeErwartet = quartal + 1;
  const bereitsGebracht = state.gesetze.filter(
    g => g.status !== 'entwurf' || g.locked_until_event
  ).length - (state.gesetze.filter(g => g.locked_until_event).length);

  if (bereitsGebracht < gesetzeErwartet) {
    const gesetze = verfuegbareGesetze(state, content, complexity);
    if (gesetze.length > 0) {
      const passend = nachSpielerKongruenz(state, gesetze);
      return { typ: 'einbringen', gesetzId: passend[0].id };
    }
  }

  // Zwischen Gesetzen: abwechselnd Lobbying und Pressemitteilung
  if (state.pk >= 15 && state.coalition < 60) {
    return { typ: 'koalitionsrunde' };
  }
  if (state.pk >= 12 && Math.random() < 0.5) {
    const eingebrachte = state.gesetze.filter(g => g.status === 'eingebracht');
    if (eingebrachte.length > 0) {
      return { typ: 'lobbying', gesetzId: eingebrachte[0].id };
    }
  }
  if (state.pk >= 5) return { typ: 'pressemitteilung' };

  return { typ: 'nichts' };
}

/** Szenario 2: Sparkommissar — nur Spargesetze */
export function strategieSparkommissar(
  state: GameState,
  content: ContentBundle,
  complexity: number,
): StrategyAction {
  return strategieNurSparen(state, content, complexity);
}

/** Szenario 4: Koalitionsbrecher — Gesetze die dem Partner widersprechen, nie Koalitionsrunde */
export function strategieKoalitionsbrecher(
  state: GameState,
  content: ContentBundle,
  complexity: number,
): StrategyAction {
  if (state.pk < 15) return { typ: 'nichts' };
  const gesetze = verfuegbareGesetze(state, content, complexity);
  if (gesetze.length === 0) return { typ: 'nichts' };
  // Gesetze, die dem Partner widersprechen (Standardpartie: die rechtesten gegen den GP-Partner)
  const widersprechend = gegenPartner(state, gesetze);
  return { typ: 'einbringen', gesetzId: widersprechend[0].id };
}

/** Szenario 5: Medienmogul — maximiert Lobbying und Pressemitteilungen */
export function strategieMedienmogul(state: GameState): StrategyAction {
  if (state.pk >= 12) {
    const gesetze = state.gesetze.filter(g => g.status === 'eingebracht' || g.status === 'entwurf');
    if (gesetze.length > 0) return { typ: 'lobbying', gesetzId: gesetze[0].id };
  }
  if (state.pk >= 5) return { typ: 'pressemitteilung' };
  return { typ: 'nichts' };
}

/** Szenario 6: Verbands-Freund — Gesetze mit höchstem zf + gi Score */
export function strategieVerbandsFreund(
  state: GameState,
  content: ContentBundle,
  complexity: number,
): StrategyAction {
  const gesetze = verfuegbareGesetze(state, content, complexity);
  if (gesetze.length === 0 || state.pk < 15) return { typ: 'nichts' };
  const best = [...gesetze].sort((a, b) => {
    const scoreA = (a.effekte.zf ?? 0) + (a.effekte.gi ?? 0) * 0.5;
    const scoreB = (b.effekte.zf ?? 0) + (b.effekte.gi ?? 0) * 0.5;
    return scoreB - scoreA;
  });
  return { typ: 'einbringen', gesetzId: best[0].id };
}

/** Szenario 8: Speed-Runner — so viele Gesetze wie möglich so früh wie möglich */
export function strategieSpeedRunner(
  state: GameState,
  content: ContentBundle,
  complexity: number,
): StrategyAction {
  const gesetze = verfuegbareGesetze(state, content, complexity);
  if (gesetze.length > 0 && state.pk >= 15) {
    return { typ: 'einbringen', gesetzId: gesetze[0].id };
  }
  return { typ: 'nichts' };
}

// =============================================================================
// Erweiterte Strategien (Balance-Coverage)
// =============================================================================

/** Bundesrat-Profi: Einbringen + aktives Bundesrat-Lobbying + Ländergipfel */
export function strategieBundesratProfi(
  state: GameState,
  content: ContentBundle,
  complexity: number,
): StrategyAction {
  if (state.pk < 12) return { typ: 'nichts' };

  // Ländergipfel einmal pro Jahr (alle 12 Monate)
  if (state.pk >= 12 && state.month % 12 === 6) {
    return { typ: 'laenderGipfel' };
  }

  // Einspruch des Bundesrats zurückweisen, sobald möglich
  const einspruch = zurueckweisbarerEinspruch(state);
  if (einspruch) return { typ: 'einspruchZurueckweisen', gesetzId: einspruch.id };

  // Bundesrat-Lobbying auf eingebrachte Gesetze
  const eingebrachte = state.gesetze.filter(g => g.status === 'eingebracht' || g.status === 'bt_passed');
  if (eingebrachte.length > 0 && state.pk >= 15 && state.bundesratFraktionen?.length) {
    const fraktion = state.bundesratFraktionen[Math.floor(Math.random() * state.bundesratFraktionen.length)];
    return { typ: 'lobbyFraktion', fraktionId: fraktion.id, gesetzId: eingebrachte[0].id };
  }

  // Gesetze einbringen
  const gesetze = verfuegbareGesetze(state, content, complexity);
  if (gesetze.length > 0 && state.pk >= 15) {
    const passend = nachSpielerKongruenz(state, gesetze);
    return { typ: 'einbringen', gesetzId: passend[0].id };
  }

  return { typ: 'nichts' };
}

/** Kabinettspfleger: Pflegt Minister-Mood, bringt daneben Gesetze ein */
export function strategieKabinettspfleger(
  state: GameState,
  content: ContentBundle,
  complexity: number,
): StrategyAction {
  // Minister mit niedriger Stimmung pflegen
  const unzufrieden = state.chars.filter(c => c.mood <= 1 && !c.ist_kanzler);
  if (unzufrieden.length > 0 && state.pk >= 8) {
    return { typ: 'kabinettsgespraech', charId: unzufrieden[0].id };
  }

  // Regierungserklärung alle 12 Monate
  if (state.pk >= 30 && state.month % 12 === 1 && state.month > 1) {
    return { typ: 'regierungserklaerung' };
  }

  // Gesetze einbringen (SDP-kongruent)
  const gesetze = verfuegbareGesetze(state, content, complexity);
  if (gesetze.length > 0 && state.pk >= 15) {
    const passend = nachSpielerKongruenz(state, gesetze);
    return { typ: 'einbringen', gesetzId: passend[0].id };
  }

  return { typ: 'nichts' };
}

/** Medienstratege: Medienkampagne + Pressemitteilung + Einbringen */
export function strategieMedienstratege(
  state: GameState,
  content: ContentBundle,
  complexity: number,
): StrategyAction {
  // Abwechselnd Medienkampagne und Einbringen
  if (state.month % 3 === 0 && state.pk >= 10) {
    // Medienkampagne auf schwächstes Milieu
    const milieus: Array<'arbeit' | 'mitte' | 'prog'> = ['arbeit', 'mitte', 'prog'];
    const schwaechstes = milieus.reduce((best, m) =>
      (state.zust[m] ?? 50) < (state.zust[best] ?? 50) ? m : best, milieus[0]);
    return { typ: 'medienkampagne', milieu: schwaechstes };
  }

  if (state.month % 3 === 1 && state.pk >= 5) {
    return { typ: 'pressemitteilung' };
  }

  // Gesetze einbringen
  const gesetze = verfuegbareGesetze(state, content, complexity);
  if (gesetze.length > 0 && state.pk >= 15) {
    return { typ: 'einbringen', gesetzId: gesetze[0].id };
  }

  return { typ: 'nichts' };
}

/** Kommunalpolitiker: Startet Kommunal-Piloten, bringt dann ein */
export function strategieKommunalpolitiker(
  state: GameState,
  content: ContentBundle,
  complexity: number,
): StrategyAction {
  if (state.pk < 15) return { typ: 'nichts' };

  // Prüfe ob ein Pilot gestartet werden kann (Gesetz ohne laufende Vorstufe)
  const gesetze = verfuegbareGesetze(state, content, complexity);
  const ohnePilot = gesetze.filter(g => {
    const aktiveVorstufen = state.gesetzProjekte?.[g.id]?.aktiveVorstufen ?? [];
    return !aktiveVorstufen.some(v => !v.abgeschlossen);
  });
  if (ohnePilot.length > 0 && state.month <= 36) {
    const stadttypen: Array<'progressiv' | 'konservativ' | 'industrie'> = ['progressiv', 'konservativ', 'industrie'];
    const typ = stadttypen[Math.floor(Math.random() * stadttypen.length)];
    return { typ: 'startKommunalPilot', gesetzId: ohnePilot[0].id, stadttyp: typ };
  }

  // Gesetze einbringen (auch mit Pilot)
  if (gesetze.length > 0) {
    return { typ: 'einbringen', gesetzId: gesetze[0].id };
  }

  return { typ: 'nichts' };
}

/** Wahlkämpfer: Standard bis Monat 42, dann aggressive Wahlkampf-Aktionen */
export function strategieWahlkaempfer(
  state: GameState,
  content: ContentBundle,
  complexity: number,
): StrategyAction {
  // Wahlkampf-Phase (ab Monat 43)
  if (state.wahlkampfAktiv) {
    if (state.pk >= 15 && !state.medienoffensiveGenutzt) {
      return { typ: 'wahlkampfMedienoffensive' };
    }
    if (state.pk >= 12) {
      return { typ: 'wahlkampfKoalition' };
    }
    if (state.pk >= 8) {
      const milieus = ['arbeit', 'mitte', 'prog'];
      const milieu = milieus[Math.floor(Math.random() * milieus.length)];
      return { typ: 'wahlkampfRede', milieuId: milieu };
    }
    return { typ: 'nichts' };
  }

  // Normale Phase: Gesetze einbringen
  const gesetze = verfuegbareGesetze(state, content, complexity);
  if (gesetze.length > 0 && state.pk >= 15) {
    const passend = nachSpielerKongruenz(state, gesetze);
    return { typ: 'einbringen', gesetzId: passend[0].id };
  }
  return { typ: 'nichts' };
}

/** Koalitionsmanager: Prioritätsgespräche + intensive Koalitionspflege */
export function strategieKoalitionsmanager(
  state: GameState,
  content: ContentBundle,
  complexity: number,
): StrategyAction {
  // Koalitionsrunde bei niedrigem Koalitionswert
  if (state.coalition < 50 && state.pk >= 15) {
    return { typ: 'koalitionsrunde' };
  }

  // Prioritätsgespräch für eingebrachte Gesetze
  const eingebrachte = state.gesetze.filter(g => g.status === 'eingebracht');
  if (eingebrachte.length > 0 && state.pk >= 20 && state.month % 2 === 0) {
    return { typ: 'prioritaetsgespraech', gesetzId: eingebrachte[0].id };
  }

  // Gesetze einbringen
  const gesetze = verfuegbareGesetze(state, content, complexity);
  if (gesetze.length > 0 && state.pk >= 15) {
    const passend = nachSpielerKongruenz(state, gesetze);
    return { typ: 'einbringen', gesetzId: passend[0].id };
  }

  // Koalitionsrunde als Fallback
  if (state.pk >= 15) return { typ: 'koalitionsrunde' };
  return { typ: 'nichts' };
}

/** Allrounder: Rotiert durch alle Systeme basierend auf State */
export function strategieAllrounder(
  state: GameState,
  content: ContentBundle,
  complexity: number,
): StrategyAction {
  const monatImQuartal = (state.month - 1) % 6;

  // Wahlkampf-Phase
  if (state.wahlkampfAktiv) {
    if (state.pk >= 15 && !state.medienoffensiveGenutzt) return { typ: 'wahlkampfMedienoffensive' };
    if (state.pk >= 8) return { typ: 'wahlkampfRede', milieuId: 'mitte' };
    return { typ: 'nichts' };
  }

  // Rotation durch verschiedene Aktionen
  switch (monatImQuartal) {
    case 0: {
      // Gesetze einbringen
      const gesetze = verfuegbareGesetze(state, content, complexity);
      if (gesetze.length > 0 && state.pk >= 15) {
        const passend = nachSpielerKongruenz(state, gesetze);
        return { typ: 'einbringen', gesetzId: passend[0].id };
      }
      break;
    }
    case 1: {
      // Lobbying auf eingebrachte Gesetze
      const eingebrachte = state.gesetze.filter(g => g.status === 'eingebracht');
      if (eingebrachte.length > 0 && state.pk >= 12) {
        return { typ: 'lobbying', gesetzId: eingebrachte[0].id };
      }
      break;
    }
    case 2: {
      // Fraktionssitzung
      const eingebrachteF = state.gesetze.filter(g => g.status === 'eingebracht');
      if (eingebrachteF.length > 0 && state.pk >= 8) {
        return { typ: 'fraktionssitzung', gesetzId: eingebrachteF[0].id };
      }
      break;
    }
    case 3: {
      // Medienkampagne
      if (state.pk >= 10) {
        const milieus: Array<'arbeit' | 'mitte' | 'prog'> = ['arbeit', 'mitte', 'prog'];
        const schwaechstes = milieus.reduce((best, m) =>
          (state.zust[m] ?? 50) < (state.zust[best] ?? 50) ? m : best, milieus[0]);
        return { typ: 'medienkampagne', milieu: schwaechstes };
      }
      break;
    }
    case 4: {
      // Kabinettsgespräch mit unzufriedenstem Minister
      const unzufrieden = [...state.chars].filter(c => !c.ist_kanzler).sort((a, b) => a.mood - b.mood);
      if (unzufrieden.length > 0 && state.pk >= 8) {
        return { typ: 'kabinettsgespraech', charId: unzufrieden[0].id };
      }
      break;
    }
    case 5: {
      // Verbandsgespräch
      if (state.pk >= 10) {
        const verbaende = ['bdi', 'uvb', 'bvl', 'sgd', 'gbd'];
        const verbandId = verbaende[Math.floor(Math.random() * verbaende.length)];
        return { typ: 'verbandGespraech', verbandId };
      }
      break;
    }
  }

  // Fallback: Gesetze einbringen
  const gesetze = verfuegbareGesetze(state, content, complexity);
  if (gesetze.length > 0 && state.pk >= 15) {
    return { typ: 'einbringen', gesetzId: gesetze[0].id };
  }
  if (state.pk >= 5) return { typ: 'pressemitteilung' };
  return { typ: 'nichts' };
}

// =============================================================================
// Neue Strategien: Balance-Coverage für Gewinn-/Verlust-Varianten
// =============================================================================

/**
 * Vermittlungsprofi: Nutzt den Vermittlungsausschuss auf blockierten Gesetzen.
 * Testet den Vermittlungsausschuss-Mechanismus (bisher ungetestet in Balance-Sim).
 */
export function strategieVermittlungsprofi(
  state: GameState,
  content: ContentBundle,
  complexity: number,
): StrategyAction {
  // Einspruchsgesetz: Einspruch im Bundestag zurückweisen (Art. 77 Abs. 4 GG)
  const einspruch = zurueckweisbarerEinspruch(state);
  if (einspruch) return { typ: 'einspruchZurueckweisen', gesetzId: einspruch.id };
  // Zustimmungsgesetz vom Bundesrat abgelehnt → Vermittlungsausschuss (nur wo zulässig)
  const blockiert = state.gesetze.filter(g => kannVermitteln(state, g.id, complexity));
  if (blockiert.length > 0) {
    return { typ: 'vermittlungsausschuss', gesetzId: blockiert[0].id };
  }
  // Neue Gesetze einbringen
  const gesetze = verfuegbareGesetze(state, content, complexity);
  if (gesetze.length > 0 && state.pk >= 15) {
    const passend = nachSpielerKongruenz(state, gesetze);
    return { typ: 'einbringen', gesetzId: passend[0].id };
  }
  if (state.pk >= 5) return { typ: 'pressemitteilung' };
  return { typ: 'nichts' };
}

/**
 * Schuldenmacher: Priorisiert absichtlich teure Gesetze.
 * Testet den Haushaltskonflikt und Saldo-Effekte auf die Bilanz.
 */
export function strategieSchuldenmacher(
  state: GameState,
  content: ContentBundle,
  complexity: number,
): StrategyAction {
  const gesetze = verfuegbareGesetze(state, content, complexity);
  if (gesetze.length === 0 || state.pk < 15) {
    if (state.pk >= 5) return { typ: 'pressemitteilung' };
    return { typ: 'nichts' };
  }
  // Teuerste Gesetze priorisieren (höchste laufende Kosten / negativer HH-Effekt)
  const teuerste = [...gesetze].sort((a, b) => {
    const scoreB = (b.kosten_laufend ?? 0) * 12 + Math.abs(Math.min(b.effekte.hh ?? 0, 0)) * 10;
    const scoreA = (a.kosten_laufend ?? 0) * 12 + Math.abs(Math.min(a.effekte.hh ?? 0, 0)) * 10;
    return scoreB - scoreA;
  });
  return { typ: 'einbringen', gesetzId: teuerste[0].id };
}

/**
 * Historiker: regiert auf das historische Urteil hin („Wirkung statt Gesinnung“) —
 * Gesetze, die der eigenen Agenda dienen, den Haushalt wenig belasten und schnell wirken.
 * Testet die Urteil-Dimension des Spielziels (35% Gewicht).
 */
export function strategieHistoriker(
  state: GameState,
  content: ContentBundle,
  complexity: number,
): StrategyAction {
  const gesetze = verfuegbareGesetze(state, content, complexity);
  if (gesetze.length === 0 || state.pk < 15) {
    // PK aufbauen mit Koalitionsrunde falls nötig
    if (state.pk >= 15 && state.coalition < 70) return { typ: 'koalitionsrunde' };
    if (state.pk >= 5) return { typ: 'pressemitteilung' };
    return { typ: 'nichts' };
  }
  // Gegen Legislaturende nur noch Gesetze, deren Wirkung bis Monat 48 eintritt
  const restMonate = 48 - state.month;
  const wirkenNoch = gesetze.filter(g => (g.einbringungsLag ?? 2) + g.lag + 2 <= restMonate);
  const kandidaten = wirkenNoch.length > 0 ? wirkenNoch : gesetze;
  const score = (g: Law) =>
    (dientAktivemZiel(state, content, g) ? 10 : 0) +
    Math.min(0, haushaltsWirkung(g)) * 2 -
    g.lag * 0.5;
  const best = [...kandidaten].sort((a, b) => score(b) - score(a));
  return { typ: 'einbringen', gesetzId: best[0].id };
}

// =============================================================================
// Multi-Aktion-Strategien (SMA-271): bilden PK-Stacking ab — die UI erlaubt
// beliebig viele Aktionen pro pausiertem Monat, begrenzt nur durch PK. Bisher
// testete die Sim ausschließlich Ein-Aktion-pro-Monat-Spielweisen.
// =============================================================================

/** PK, ab dem der Stapler ein Gesetz einbringt (Einbringen kostet je nach Kongruenz/Medienklima ~15–25). */
const STAPLER_EINBRINGEN_RESERVE = 25;

/**
 * Stapler: stapelt in jedem Monat so viele Aktionen wie möglich —
 * Gesetz einbringen, Lobbying auf ein eingebrachtes Gesetz und Pressemitteilung
 * im selben Monat, sofern PK/Cooldowns es zulassen (die Aktionen selbst prüfen
 * ihre Affordability und sind No-Ops bei fehlendem PK/Cooldown).
 */
export function strategieStapler(
  state: GameState,
  content: ContentBundle,
  complexity: number,
): StrategyAction[] {
  const actions: StrategyAction[] = [];

  const gesetze = verfuegbareGesetze(state, content, complexity);
  if (gesetze.length > 0) {
    // Reicht das PK nicht fürs Einbringen, spart der Stapler auf das nächste Gesetz,
    // statt es jeden Monat für Nebenaktionen auszugeben (sonst kommt nie ein Gesetz durch).
    if (state.pk < STAPLER_EINBRINGEN_RESERVE) return [{ typ: 'nichts' }];
    const passend = nachSpielerKongruenz(state, gesetze);
    actions.push({ typ: 'einbringen', gesetzId: passend[0].id });
  }

  const eingebrachte = state.gesetze.filter(g => g.status === 'eingebracht');
  if (eingebrachte.length > 0) {
    actions.push({ typ: 'lobbying', gesetzId: eingebrachte[0].id });
    actions.push({ typ: 'fraktionssitzung', gesetzId: eingebrachte[0].id });
  }

  actions.push({ typ: 'pressemitteilung' });

  if (state.coalition < 70) {
    actions.push({ typ: 'koalitionsrunde' });
  }

  return actions.length > 0 ? actions : [{ typ: 'nichts' }];
}

/**
 * Burst-Spieler: hortet PK wie `pk_horten` über mehrere Monate und entlädt dann
 * einen Schwall Aktionen in einem einzigen Monat — testet, ob Banking + Burst
 * die Balance anders trifft als gleichmäßiges Einzel-Aktions-Spiel.
 */
export function strategieBurstSpieler(
  state: GameState,
  content: ContentBundle,
  complexity: number,
): StrategyAction[] {
  const BURST_INTERVALL = 4;
  if (state.month % BURST_INTERVALL !== 0) {
    return [{ typ: 'nichts' }];
  }

  const actions: StrategyAction[] = [];
  const gesetze = verfuegbareGesetze(state, content, complexity);
  if (gesetze.length > 0) {
    const passend = nachSpielerKongruenz(state, gesetze);
    actions.push({ typ: 'einbringen', gesetzId: passend[0].id });
  }

  const eingebrachte = state.gesetze.filter(g => g.status === 'eingebracht');
  if (eingebrachte.length > 0) {
    actions.push({ typ: 'lobbying', gesetzId: eingebrachte[0].id });
    actions.push({ typ: 'fraktionssitzung', gesetzId: eingebrachte[0].id });
  }

  actions.push({ typ: 'pressemitteilung' });
  actions.push({ typ: 'koalitionsrunde' });

  const unzufrieden = [...state.chars].filter(c => !c.ist_kanzler).sort((a, b) => a.mood - b.mood);
  if (unzufrieden.length > 0) {
    actions.push({ typ: 'kabinettsgespraech', charId: unzufrieden[0].id });
  }

  return actions;
}

/** Alle Strategien */
// =============================================================================
// Agenda-Fokus (#484): spielt gezielt auf die eigenen Agenda- und Koalitionsziele
// =============================================================================

/** Ab dieser Partnerbeziehung pflegt agenda_fokus die Koalition vorrangig (Kündigung < 15). */
const AGENDA_FOKUS_PARTNER_PFLEGE = 40;

/**
 * agenda_fokus: wie eine Spielerin, die ihre Ziele in der Sidebar sieht und gegensteuert.
 * Reihenfolge je Monat:
 * 1. Koalition retten, wenn die Partnerbeziehung kippt (Koalitionsrunde).
 * 2. Offene Gesetzesziele: passendes Gesetz im Politikfeld einbringen (beliebiges bei
 *    „Anzahl beschlossen“, investives bei „investiv“).
 * 3. Offene Verbandsziele: Verbandsgespräch (ab Stufe 3).
 * 4. Offene Milieuziele: Gesetz, das das Ziel-Milieu am stärksten anspricht.
 * 5. Sonst wie musterschueler (ein Gesetz pro Quartal, Koalitionsrunde bei Bedarf).
 * Gesetze, die ein offenes Milieuziel senken würden (Kongruenz unter der Schwelle für
 * einen negativen Milieu-Effekt), meidet sie in allen Schritten.
 */
export function strategieAgendaFokus(
  state: GameState,
  content: ContentBundle,
  complexity: number,
): StrategyAction {
  const kp = state.koalitionspartner;
  if (kp && kp.beziehung < AGENDA_FOKUS_PARTNER_PFLEGE && state.pk >= 15) {
    return { typ: 'koalitionsrunde' };
  }

  const offen = buildAgendaSidebarRows(state, content).filter((r) => !r.erfuellt);
  const ziele = new Map(
    [...(content.agendaZiele ?? []), ...(content.koalitionsZiele ?? [])].map((z) => [z.id, z]),
  );
  const offeneZiele = offen.map((r) => ziele.get(r.id)).filter((z) => z != null);
  const milieus = content.milieus ?? [];
  const offeneMilieus = offeneZiele
    .filter((z) => z.bedingung_typ.startsWith('milieu_'))
    .map((z) => milieus.find((m) => m.id === z.bedingung_param.milieu_id))
    .filter((m) => m != null);
  // Kongruenz unter der vorletzten Schwelle ergibt einen negativen Milieu-Effekt
  const senktMilieu = (g: Law) =>
    offeneMilieus.some((m) => milieuGesetzKongruenz(m, g) < MILIEU_SCORE_SCHWELLEN[3]);

  const gesetze = verfuegbareGesetze(state, content, complexity).filter((g) => !senktMilieu(g));
  const nachKongruenz = (liste: Law[]) => nachSpielerKongruenz(state, liste);

  if (state.pk >= 15) {
    for (const z of offeneZiele) {
      const p = z.bedingung_param;
      let passend: Law[] = [];
      if (z.bedingung_typ === 'gesetz_politikfeld') passend = gesetze.filter((g) => g.politikfeldId === p.politikfeld_id);
      else if (z.bedingung_typ === 'gesetz_investiv_beschlossen') passend = gesetze.filter((g) => g.investiv);
      else if (z.bedingung_typ === 'gesetz_anzahl_beschlossen') passend = gesetze;
      if (passend.length > 0) return { typ: 'einbringen', gesetzId: nachKongruenz(passend)[0].id };
    }
  }

  if (state.pk >= 10 && featureActive(complexity, 'verbands_lobbying')) {
    const verbandZiel = offeneZiele.find((z) => z.bedingung_typ.startsWith('verband_'));
    if (verbandZiel) return { typ: 'verbandGespraech', verbandId: String(verbandZiel.bedingung_param.verband_id) };
  }

  if (state.pk >= 15 && offeneMilieus.length > 0 && gesetze.length > 0) {
    const ziel = offeneMilieus[0];
    const best = [...gesetze].sort((a, b) => milieuGesetzKongruenz(ziel, b) - milieuGesetzKongruenz(ziel, a))[0];
    return { typ: 'einbringen', gesetzId: best.id };
  }

  return strategieMusterschueler(state, content, complexity);
}

// =============================================================================
// Ebenenwechsler: nutzt die Ausweichrouten nach Bundesrats-Blockaden (#520/#521)
// =============================================================================

/**
 * Wie viel erwartete Wirkung (Anteil × Erfolgschance, 0–1) die Sim für einen PK zu zahlen
 * bereit ist. 0,01 heißt: 10 PK mehr lohnen sich für 10 Prozentpunkte mehr erwartete Wirkung.
 */
export const ROUTE_PK_GEWICHT = 0.01;

/** Eine Ausweichroute aus Sicht der Sim: Kosten, Dauer und erwartete Wirkung */
export interface RoutenBewertung {
  route: RouteType;
  kosten: number;
  dauer: number;
  chance: number;
  /** ROUTE_EFFEKT_ANTEIL × Erfolgschance − ROUTE_PK_GEWICHT × Kosten */
  wert: number;
}

/**
 * Bewertet die offenen Ausweichrouten eines vom Bundesrat blockierten Gesetzes so, wie die
 * Routentabelle im Spiel sie zeigt (AgendaCardActions): Kosten inkl. `route_overrides`,
 * Sperrgrund (Städtebündnis nur mit kommunalem Bezug), Erfolgschance (Länder-Pilot nach
 * befreundeten Ländern, EU nach EU-Klima). Ausgelassen werden Routen, die das PK nicht
 * hergibt oder die vor Legislaturende nicht mehr abschließen.
 */
export function bewerteAusweichrouten(state: GameState, law: Law, complexity: number): RoutenBewertung[] {
  const restMonate = LEGISLATUR_MONATE - state.month;
  const routen: RouteType[] = ['kommune', 'land', 'eu'];
  return routen
    .filter((route) => !routeSperrgrund(law, route))
    .map((route) => {
      const overrides = law.route_overrides?.[route];
      let kosten = overrides?.cost ?? ROUTE_INFO[route].cost;
      let dauer = overrides?.dur ?? ROUTE_INFO[route].dur;
      let chance = 1;
      if (route === 'land') chance = laenderRouteErfolgschance(state);
      if (route === 'eu') {
        const eu = bewerteEURoute(state, law.id, [], complexity);
        kosten = eu.pkKosten;
        dauer = eu.dauer;
        chance = eu.erfolgschance;
      }
      const wert = ROUTE_EFFEKT_ANTEIL[route] * chance - ROUTE_PK_GEWICHT * kosten;
      return { route, kosten, dauer, chance, wert };
    })
    .filter((b) => state.pk >= b.kosten && b.dauer < restMonate);
}

/**
 * Ebenenwechsler: regiert wie musterschueler, reagiert aber auf jede Bundesrats-Blockade.
 * Reihenfolge je Monat:
 * 1. Einspruch des Bundesrats zurückweisen, wenn das Quorum steht (Art. 77 Abs. 4 GG).
 * 1b. Beschlossene EU-Richtlinie national umsetzen (#539), sobald das PK reicht.
 * 2. Abgelehntes Zustimmungsgesetz: zuerst der Vermittlungsausschuss (regulärer Weg, einmal
 *    je Gesetz).
 * 3. Sonst die Ausweichroute mit dem höchsten Wert aus {@link bewerteAusweichrouten}
 *    (erwartete Wirkung abzüglich PK-Preis), solange der Wert positiv ist.
 * 4. Ohne Blockade: musterschueler.
 */
export function strategieEbenenwechsler(
  state: GameState,
  content: ContentBundle,
  complexity: number,
): StrategyAction {
  const einspruch = zurueckweisbarerEinspruch(state);
  if (einspruch) return { typ: 'einspruchZurueckweisen', gesetzId: einspruch.id };

  // #539: Beschlossene Richtlinie sofort umsetzen — erst dann wirkt sie, sonst droht ein Verfahren
  const umsetzung = offeneUmsetzungen(state)[0];
  if (umsetzung && state.pk >= EU_UMSETZUNG_PK) return { typ: 'richtlinieUmsetzen', gesetzId: umsetzung.gesetzId };

  const blockiert = state.gesetze.filter((g) => g.status === 'blockiert' && g.blockiert === 'bundesrat');
  const vermittelbar = blockiert.find((g) => kannVermitteln(state, g.id, complexity));
  if (vermittelbar) return { typ: 'vermittlungsausschuss', gesetzId: vermittelbar.id };

  let beste: { gesetzId: string; bewertung: RoutenBewertung } | null = null;
  for (const g of blockiert) {
    if (state.vermittlungAktiv?.[g.id] != null) continue;
    for (const b of bewerteAusweichrouten(state, g, complexity)) {
      if (b.wert > 0 && (!beste || b.wert > beste.bewertung.wert)) beste = { gesetzId: g.id, bewertung: b };
    }
  }
  if (beste) return { typ: 'ausweichroute', gesetzId: beste.gesetzId, route: beste.bewertung.route };

  return strategieMusterschueler(state, content, complexity);
}

const SCHULDENBREMSE_REFORM_ID = 'schuldenbremse_reform';
/** Reformer lobbyiert im Bundestag bis zu dieser Ja-Quote (Puffer gegen Abweichler über 2/3) */
const REFORMER_ZIEL_JA = 72;

/**
 * Reformer (#528): spielt wie der Allrounder, setzt aber zuerst die Reform der Schuldenbremse
 * durch — Verfassungskompromiss mit der Opposition (Länderanteil, weil der Bundesrat mit 2/3
 * die engere Hürde ist), Lobbying bis über 2/3, Fraktionssitzung gegen Abweichler,
 * Bundesrats-Lobbying und notfalls Vermittlungsausschuss. Misst, ob die GG-Änderung für einen
 * Spieler, der es darauf anlegt, erreichbar ist.
 */
export function strategieReformer(
  state: GameState,
  content: ContentBundle,
  complexity: number,
): StrategyAction | StrategyAction[] {
  const reform = state.gesetze.find(g => g.id === SCHULDENBREMSE_REFORM_ID);
  const sichtbar = reform && (reform.min_complexity ?? 1) <= complexity;
  if (!reform || !sichtbar) return strategieAllrounder(state, content, complexity);
  const id = reform.id;

  const offen = reform.status === 'entwurf' || reform.status === 'aktiv' || reform.status === 'eingebracht';
  if (offen && kannVerfassungskompromissVerhandeln(state, id, complexity)) {
    return { typ: 'verfassungskompromiss', gesetzId: id, art: 'laenderanteil' };
  }
  if (offen && verfassungskompromissAktiv(complexity) && !reform.verfassungsKompromiss) {
    // Erst verhandeln — ohne Opposition ist die 2/3-Mehrheit nicht zu haben, PK sparen
    return { typ: 'nichts' };
  }
  const lobbyKosten = reform.lobby_pk_kosten ?? 12;
  // Effektive Ja-Quote inkl. Oppositionszusage und Ideologie-Malus — wie die Anzeige im Spiel
  const { effectiveJa } = berechneJaBreakdown(state, reform, id, complexity, {
    milieus: content.milieus ?? [],
    complexity,
    gesetzRelationen: content.gesetzRelationen,
    content,
  });
  if (reform.status === 'entwurf') {
    if (effectiveJa < REFORMER_ZIEL_JA && state.pk >= lobbyKosten) return { typ: 'lobbying', gesetzId: id };
    if (effectiveJa >= REFORMER_ZIEL_JA && verfuegbareGesetze(state, content, complexity).some(g => g.id === id)) {
      return state.pk >= 15 ? { typ: 'einbringen', gesetzId: id } : { typ: 'nichts' };
    }
    return { typ: 'nichts' };
  }
  if (reform.status === 'eingebracht') {
    const eg = (state.eingebrachteGesetze ?? []).find(e => e.gesetzId === id);
    if (eg && !eg.fraktionssitzungGehalten && state.letzteFraktionssitzungMonat !== state.month && state.pk >= 8) {
      return { typ: 'fraktionssitzung', gesetzId: id };
    }
    if (effectiveJa < REFORMER_ZIEL_JA && state.pk >= lobbyKosten) return { typ: 'lobbying', gesetzId: id };
  }
  // Bundesrat: nur lobbyieren, solange die 2/3 (46/69 bzw. 11/16) noch nicht stehen
  if (reform.status === 'bt_passed' && state.pk >= 15 && state.bundesratFraktionen?.length) {
    const quoren = bundesratNutztLandgewichte(state) ? BR_QUOREN_STIMMEN : BR_QUOREN_LAENDER;
    if (calcBundesratMehrheit(state, id).ja < quoren.zweiDrittel) {
      const f = state.bundesratFraktionen.find(fr => !reform.lobbyFraktionen?.[fr.id]?.pkInvestiert);
      if (f) return { typ: 'lobbyFraktion', fraktionId: f.id, gesetzId: id };
    }
  }
  if (reform.status === 'blockiert' && reform.blockiert === 'bundesrat' && !reform.vermittlungDurchRegierung) {
    return state.pk >= 20 ? { typ: 'vermittlungsausschuss', gesetzId: id } : { typ: 'nichts' };
  }
  return strategieAllrounder(state, content, complexity);
}

export function alleStrategien(): Record<string, Strategy> {
  return {
    random: strategieRandom,
    immer_einbringen: strategieImmerEinbringen,
    nur_sparen: strategieNurSparen,
    nur_ausgaben: strategieNurAusgaben,
    pk_horten: strategiePkHorten,
    ideologisch_sdp: strategieIdeologischSdp,
    ideologisch_cdp: strategieIdeologischCdp,
    musterschueler: strategieMusterschueler,
    sparkommissar: strategieSparkommissar,
    koalitionsbrecher: strategieKoalitionsbrecher,
    medienmogul: strategieMedienmogul,
    verbands_freund: strategieVerbandsFreund,
    speed_runner: strategieSpeedRunner,
    bundesrat_profi: strategieBundesratProfi,
    kabinettspfleger: strategieKabinettspfleger,
    medienstratege: strategieMedienstratege,
    kommunalpolitiker: strategieKommunalpolitiker,
    wahlkaempfer: strategieWahlkaempfer,
    koalitionsmanager: strategieKoalitionsmanager,
    allrounder: strategieAllrounder,
    agenda_fokus: strategieAgendaFokus,
    // Neue Strategien: Mechanik-Coverage & Gewinnvarianten
    vermittlungsprofi: strategieVermittlungsprofi,
    schuldenmacher: strategieSchuldenmacher,
    historiker: strategieHistoriker,
    // Multi-Aktion-Strategien (SMA-271): PK-Stacking-Verhalten
    stapler: strategieStapler,
    burst_spieler: strategieBurstSpieler,
    // Ebenenwechsel nach Bundesrats-Blockade (Ausweichrouten, #466)
    ebenenwechsler: strategieEbenenwechsler,
    // #528: GG-Änderung mit Verfassungskompromiss (Schuldenbremse)
    reformer: strategieReformer,
  };
}
