/**
 * Haushaltsbeträge eines Gesetzes, wie sie im Bundeshaushalt ankommen. Gemeinsame Grundlage für
 * Buchung (`applyGesetzKosten`), Pflichtausgaben, Urteil und Anzeige.
 *
 * Regulär beschlossene Gesetze bucht der Bund voll. Auf Ausweichrouten gilt:
 * - Es kostet nur, was umgesetzt wird (`wirkung`, derselbe Anteil wie bei den Effekten).
 * - Der Bund trägt nur seinen Anteil (`bund`, ROUTE_BUNDESANTEIL).
 * - Auf der EU-Ebene übernimmt die EU einen Teil der Ausgaben (`kofinanzierung`). Einsparungen
 *   und Steueränderungen kofinanziert sie nicht.
 *
 * Reines Modul ohne Engine-Imports (wird von urteil.ts und haushaltBerechnung.ts genutzt).
 */
import type { GameState, HaushaltsWeg, Law } from './types';
import { ROUTE_BUNDESANTEIL, ROUTE_EFFEKT_ANTEIL } from './constants';

type Kostenfelder = Pick<
  Law,
  'kosten_einmalig' | 'kosten_laufend' | 'einnahmeeffekt' | 'pflichtausgaben_delta' | 'haushaltsWeg'
>;

export interface Haushaltsposten {
  /** Mrd. einmalig, positiv = Kosten */
  einmalig: number;
  /** Mrd./Jahr, positiv = Kosten */
  laufend: number;
  /** Mrd./Jahr, positiv = Mehreinnahmen */
  einnahmen: number;
  /** Mrd./Jahr, positiv = höhere Pflichtausgaben */
  pflichtausgaben: number;
}

/** Haushaltsweg der Routen mit festem Bundesanteil (Länder-Pilot, Städtebündnis) */
export function haushaltsWegFuerRoute(route: 'land' | 'kommune'): HaushaltsWeg {
  return { wirkung: ROUTE_EFFEKT_ANTEIL[route], bund: ROUTE_BUNDESANTEIL[route], kofinanzierung: 0 };
}

/** Beträge des Gesetzes im Bundeshaushalt; `weg` überschreibt den am Gesetz gespeicherten Weg */
export function haushaltsposten(law: Kostenfelder, weg: HaushaltsWeg | undefined = law.haushaltsWeg): Haushaltsposten {
  const anteil = weg ? weg.wirkung * weg.bund : 1;
  const ausgabe = (betrag: number | undefined): number => {
    const b = betrag ?? 0;
    return b > 0 ? b * anteil * (1 - (weg?.kofinanzierung ?? 0)) : b * anteil;
  };
  return {
    einmalig: ausgabe(law.kosten_einmalig),
    laufend: ausgabe(law.kosten_laufend),
    einnahmen: (law.einnahmeeffekt ?? 0) * anteil,
    pflichtausgaben: ausgabe(law.pflichtausgaben_delta),
  };
}

/** Beschlossen und in Kraft: Eine EU-Richtlinie belastet den Haushalt erst nach ihrer Umsetzung. */
export function istHaushaltswirksam(state: GameState, law: Pick<Law, 'id' | 'status'>): boolean {
  if (law.status !== 'beschlossen') return false;
  return !(state.eu?.umsetzungsfristen ?? []).some((u) => u.gesetzId === law.id && !u.umgesetzt);
}
