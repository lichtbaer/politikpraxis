import type { GameState, RouteType, ContentBundle, Law, LawEffects } from '../types';
import { addLog } from '../log';
import { ROUTE_EFFEKT_ANTEIL } from '../constants';
import { nextRandom } from '../rng';
import { scheduleEffects } from './economics/economy';
import { bucheAusweichroute } from './economics/haushalt';
import { haushaltsWegFuerRoute } from '../gesetzHaushalt';
import { applyGesetzMedienAkteureNachBeschluss } from './medien/medienEvents';

const ROUTE_COSTS: Record<RouteType, number> = { eu: 28, land: 18, kommune: 10 };
const ROUTE_DURATIONS: Record<RouteType, number> = { eu: 8, land: 5, kommune: 4 };

export const ROUTE_INFO: Record<RouteType, { cost: number; dur: number }> = {
  eu: { cost: 28, dur: 8 },
  land: { cost: 18, dur: 5 },
  kommune: { cost: 10, dur: 4 },
};

// =============================================================================
// Ebenenwechsel-Trade-offs (GDD 3.4: EU-Lobbyismus / Länder-Pilot / Städtebündnis)
//
// Vorher war das Städtebündnis strikt dominant (billigst, schnellst, sicher, volle
// Wirkung). Jetzt gilt: je günstiger und sicherer die Route, desto kleiner die
// nationale Reichweite.
//   - Städtebündnis: 10 PK, 4 Mo, sicher — aber nur Teilwirkung und nur für Gesetze
//     mit kommunalem Bezug ("begrenzte nationale Reichweite").
//   - Länder-Pilot: 18 PK, 5 Mo, Erfolg hängt an befreundeten Ländern, mittlere Wirkung.
//   - EU-Ebene: 28 PK, 8 Mo, riskant (siehe eu.ts), dafür volle Wirkung.
// =============================================================================

/** Anteil der Gesetzeseffekte je Route — liegt in `constants.ts` (auch von `core/urteil.ts` genutzt). */
export { ROUTE_EFFEKT_ANTEIL };

/** Effektanteil einer verwässerten EU-Richtlinie (Kompromiss-Option in eu.ts). */
export const EU_ROUTE_EFFEKT_VERWAESSERT = 0.85;

/**
 * Tags, die einen kommunalen Vollzugsbezug ausweisen (Content-Feld `tags`).
 * Nur Gesetze mit einem dieser Tags können über das Städtebündnis laufen.
 * Stand Content-Snapshot: 16 von 115 Gesetzen tragen `kommunen`/`kommune`.
 */
export const KOMMUNAL_ROUTE_TAGS: readonly string[] = ['kommune', 'kommunen'];

/**
 * Politikfelder, in denen Kommunen eigene Vollzugs- bzw. Gestaltungsspielräume
 * haben (Daseinsvorsorge: ÖPNV/Breitband/Stadtentwicklung, Wärme/Energie vor Ort,
 * Kita/Pflege/Krankenhausträger, Wohnen/Soziales, Schulträgerschaft).
 * Bewusst ausgeschlossen: `wirtschaft_finanzen` (Steuer-/Finanzverfassung ist
 * Bundes-/Landesrecht), `innere_sicherheit` (Polizei ist Ländersache),
 * `landwirtschaft` (EU-Agrarpolitik).
 */
export const KOMMUNAL_ROUTE_POLITIKFELDER: readonly string[] = [
  'arbeit_soziales',
  'bildung_forschung',
  'digital_infrastruktur',
  'gesundheit_pflege',
  'umwelt_energie',
];

/**
 * Tags mit explizitem Kommunal-Vorrang: Diese Gesetze sind unabhängig vom
 * Politikfeld kommunal umsetzbar (z.B. Wohnungsbauoffensive, Tag `kommune`).
 */
export const KOMMUNAL_ROUTE_VORRANG_TAGS: readonly string[] = ['kommune'];

/** Grund, warum eine Route für ein Gesetz nicht verfügbar ist (i18n-Schlüssel-Suffix). */
export type RouteSperrgrund = 'keinKommunalBezug' | 'politikfeldNichtKommunal';

/**
 * Prüft, ob das Städtebündnis für ein Gesetz plausibel ist.
 * Regel: kommunaler Tag (`kommune`/`kommunen`) UND Politikfeld in
 * {@link KOMMUNAL_ROUTE_POLITIKFELDER} — außer bei Vorrang-Tag `kommune`.
 * Gesetze ohne Politikfeld gelten bei kommunalem Tag als plausibel.
 */
export function kommunalRouteSperrgrund(
  law: Pick<Law, 'tags' | 'politikfeldId'>,
): RouteSperrgrund | null {
  const tags: readonly string[] = law.tags ?? [];
  if (tags.some(t => KOMMUNAL_ROUTE_VORRANG_TAGS.includes(t))) return null;
  if (!tags.some(t => KOMMUNAL_ROUTE_TAGS.includes(t))) return 'keinKommunalBezug';
  if (law.politikfeldId && !KOMMUNAL_ROUTE_POLITIKFELDER.includes(law.politikfeldId)) {
    return 'politikfeldNichtKommunal';
  }
  return null;
}

/** Sperrgrund für eine Route oder `null`, wenn sie für das Gesetz offen ist. */
export function routeSperrgrund(
  law: Pick<Law, 'tags' | 'politikfeldId'>,
  route: RouteType,
): RouteSperrgrund | null {
  return route === 'kommune' ? kommunalRouteSperrgrund(law) : null;
}

/** Kosten und Dauer einer Route für ein Gesetz (inkl. Content-Overrides) */
export function routeKostenUndDauer(law: Pick<Law, 'route_overrides'>, route: RouteType): { cost: number; dur: number } {
  const o = law.route_overrides?.[route];
  return { cost: o?.cost ?? ROUTE_INFO[route].cost, dur: o?.dur ?? ROUTE_INFO[route].dur };
}

/**
 * #281: Route, die das Berater-Memo nach der ersten Bundesrats-Blockade empfiehlt. Bewusst eine
 * Einstiegs-Empfehlung, keine Optimierung: die günstigste, sichere Route zuerst (Städtebündnis),
 * dann Länder-Pilot, dann EU — jeweils nur, wenn nicht gesperrt und mit dem vorhandenen PK
 * bezahlbar. Reicht das PK für keine, wird die günstigste nicht gesperrte genannt (der Spieler
 * muss dann sparen). Ändert nichts an der Mechanik.
 */
export function empfohleneAusweichroute(
  law: Pick<Law, 'tags' | 'politikfeldId' | 'route_overrides'>,
  pk: number,
): RouteType | null {
  const reihenfolge: RouteType[] = ['kommune', 'land', 'eu'];
  const offen = reihenfolge.filter((r) => !routeSperrgrund(law, r));
  if (offen.length === 0) return null;
  return offen.find((r) => pk >= routeKostenUndDauer(law, r).cost)
    ?? [...offen].sort((a, b) => routeKostenUndDauer(law, a).cost - routeKostenUndDauer(law, b).cost)[0];
}

/** Minimale Erfolgschance des Länder-Pilots (keine befreundeten Länder). */
export const LAENDER_ROUTE_ERFOLG_BASIS = 0.3;
/** Zuwachs der Erfolgschance bei 100 % befreundeter Bundesratsstimmen. */
export const LAENDER_ROUTE_ERFOLG_PRO_ANTEIL = 0.6;
/** Obergrenze der Erfolgschance des Länder-Pilots. */
export const LAENDER_ROUTE_ERFOLG_MAX = 0.9;
/** Ab dieser Land-Beziehung (0–100, `state.landBeziehungen`) gilt ein Land als befreundet. */
export const LAENDER_ROUTE_BEZIEHUNG_SCHWELLE = 50;
/** Ohne Beziehungswerte: ab dieser MP-Stimmung (0–4) gilt ein Land als befreundet. */
export const LAENDER_ROUTE_MOOD_SCHWELLE = 3;

/**
 * Anteil der Bundesratsstimmen (nach Stimmgewicht) aus befreundeten Ländern.
 * Befreundet: Land-Beziehung ≥ {@link LAENDER_ROUTE_BEZIEHUNG_SCHWELLE}, falls
 * `landBeziehungen` modelliert ist; sonst `alignment === 'koalition'` oder
 * MP-Stimmung ≥ {@link LAENDER_ROUTE_MOOD_SCHWELLE}.
 */
export function befreundeteLaenderAnteil(
  state: Pick<GameState, 'bundesrat' | 'landBeziehungen'>,
): number {
  const laender = state.bundesrat ?? [];
  let gesamt = 0;
  let befreundet = 0;
  for (const land of laender) {
    const gewicht = land.stimmgewicht ?? land.votes ?? 0;
    gesamt += gewicht;
    const beziehung = state.landBeziehungen?.[land.id];
    const istFreund = beziehung != null
      ? beziehung >= LAENDER_ROUTE_BEZIEHUNG_SCHWELLE
      : land.alignment === 'koalition' || land.mood >= LAENDER_ROUTE_MOOD_SCHWELLE;
    if (istFreund) befreundet += gewicht;
  }
  return gesamt > 0 ? befreundet / gesamt : 0;
}

/** Erfolgschance des Länder-Pilots (0–1) aus dem aktuellen Bundesrats-Zustand. */
export function laenderRouteErfolgschance(
  state: Pick<GameState, 'bundesrat' | 'landBeziehungen'>,
): number {
  const chance = LAENDER_ROUTE_ERFOLG_BASIS
    + LAENDER_ROUTE_ERFOLG_PRO_ANTEIL * befreundeteLaenderAnteil(state);
  return Math.min(LAENDER_ROUTE_ERFOLG_MAX, chance);
}

/** Skaliert Gesetzeseffekte mit einem Faktor (Teilwirkung einer Ausweichroute). */
export function skaliereEffekte(effekte: LawEffects, faktor: number): Record<string, number> {
  return Object.fromEntries(
    Object.entries(effekte).map(([k, v]) => [k, (v ?? 0) * faktor]),
  );
}

export function routeLabel(r: RouteType): string {
  return { eu: 'EU-Ebene', land: 'Länder-Pilot', kommune: 'Städtebündnis' }[r];
}

export interface StartRouteOptions {
  /** Override cost (z.B. 8 PK bei Kommunal-Initiative koordinieren) */
  costOverride?: number;
}

export function startRoute(
  state: GameState,
  lawId: string,
  route: RouteType,
  options?: StartRouteOptions,
): GameState {
  const idx = state.gesetze.findIndex(g => g.id === lawId);
  if (idx === -1) return state;

  const law = state.gesetze[idx];
  if (routeSperrgrund(law, route)) return state;
  const overrides = law.route_overrides?.[route];
  const cost = options?.costOverride ?? overrides?.cost ?? ROUTE_COSTS[route];
  if (state.pk < cost) return state;

  const dur = overrides?.dur ?? ROUTE_DURATIONS[route];
  const gesetze = state.gesetze.map((g, i) =>
    i === idx
      ? { ...g, status: 'ausweich' as const, route, rprog: 0, rdur: dur, blockiert: null }
      : g,
  );

  return addLog(
    { ...state, pk: state.pk - cost, gesetze, speed: 1 },
    `${gesetze[idx].kurz}: ${routeLabel(route)} gestartet (${dur} Monate)`,
    'b',
  );
}

export interface AdvanceRoutesResult {
  state: GameState;
  /** Wenn eine Vorstufe erfolgreich abgeschlossen wurde (kommune/land) */
  completedVorstufe?: { lawId: string; route: 'kommune' | 'land' };
  /** Gesetze, deren Länder-Pilot gescheitert ist (zurück auf Bundesrats-Blockade) */
  failedRoutes?: string[];
}

export function advanceRoutes(
  state: GameState,
  content?: ContentBundle,
  complexity?: number,
): AdvanceRoutesResult {
  const fertig: string[] = [];
  const gesetze = state.gesetze.map(g => {
    if (g.route && g.status === 'ausweich') {
      if (g.route === 'eu' && state.eu?.aktiveRoute?.gesetzId === g.id) {
        return g;
      }
      const rprog = g.rprog + 1;
      if (rprog >= g.rdur) {
        fertig.push(g.id);
        return { ...g, status: 'beschlossen' as const, rprog };
      }
      return { ...g, rprog };
    }
    return g;
  });

  let newState: GameState = { ...state, gesetze };
  let completedVorstufe: { lawId: string; route: 'kommune' | 'land' } | undefined;
  const failedRoutes: string[] = [];

  for (const id of fertig) {
    const g = newState.gesetze.find(x => x.id === id);
    if (!g || !g.route || g.route === 'eu') continue;
    const route = g.route;

    // Länder-Pilot: Erfolg hängt an befreundeten Ländern (Zufall via Engine-RNG).
    if (route === 'land' && nextRandom() >= laenderRouteErfolgschance(newState)) {
      newState = {
        ...newState,
        gesetze: newState.gesetze.map(x =>
          x.id === id
            ? { ...x, status: 'blockiert' as const, blockiert: 'bundesrat' as const, route: null, rprog: 0, rdur: 0 }
            : x,
        ),
      };
      newState = addLog(
        newState,
        `${g.kurz}: ${routeLabel(route)} gescheitert — zu wenige Länder ziehen mit`,
        'r',
      );
      failedRoutes.push(id);
      continue;
    }

    const anteil = ROUTE_EFFEKT_ANTEIL[route];
    const lawForEffects = {
      effekte: skaliereEffekte(g.effekte, anteil),
      lag: g.lag,
      kurz: g.kurz,
      gesetzId: g.id,
    };
    newState = scheduleEffects(newState, lawForEffects);
    newState = bucheAusweichroute(newState, g.id, haushaltsWegFuerRoute(route));
    const cx = complexity ?? newState.complexity ?? 4;
    if (content) {
      newState = applyGesetzMedienAkteureNachBeschluss(newState, g, cx, content);
    }
    newState = addLog(
      newState,
      `${g.kurz} via ${routeLabel(route)} beschlossen (Wirkung ${Math.round(anteil * 100)} %)`,
      'g',
    );
    completedVorstufe = { lawId: g.id, route };
  }

  return {
    state: newState,
    completedVorstufe,
    ...(failedRoutes.length > 0 && { failedRoutes }),
  };
}
