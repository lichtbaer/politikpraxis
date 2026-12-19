/**
 * Verfassungskompromiss mit der Opposition (Issue #528, Art. 79 Abs. 2 GG).
 *
 * Eine Grundgesetzänderung braucht 2/3 der Mitglieder des Bundestages und 2/3 der Stimmen
 * des Bundesrates. Keine Regierungskoalition im Spiel hat 2/3 der Sitze
 * ({@link KOALITION_SITZANTEIL}), also braucht sie Stimmen aus der Opposition. Die
 * Opposition stimmt einer Verfassungsänderung als Fraktion zu, nicht Abgeordneter für
 * Abgeordneter, und sie lässt sich die Zustimmung bezahlen. Vorbilder:
 * - März 2025: Union und SPD brauchten für Verteidigungsausnahme und Sondervermögen
 *   Infrastruktur die Grünen (Preis: 100 Mrd. für den Klima- und Transformationsfonds)
 *   und die Länder (eigener Verschuldungsspielraum von 0,35 % des BIP, 100 Mrd. aus dem
 *   Sondervermögen).
 * - 2009: Die Schuldenbremse selbst entstand in der Föderalismuskommission II als
 *   Paket aus Bund-Länder-Interessen.
 *
 * Mechanik:
 * - Ohne Kompromiss kann die Ja-Quote einer GG-Änderung höchstens den Sitzanteil der
 *   Koalition erreichen. Lobbying und Boni darüber hinaus verpuffen.
 * - Mit Kompromiss stimmt die verhandelnde Oppositionsfraktion mit
 *   (+{@link OPPOSITIONS_ZUSAGE_PROZENT} Prozentpunkte, keine Deckelung).
 * - Drei Kompromisse mit unterschiedlichem Preis ({@link VerfassungsKompromissArt}).
 */
import type { GameState, Law, LawEffects } from '../../types';
import { addLog } from '../../engine';
import { verbrauchePK } from '../../pk';
import { KOALITION_SITZANTEIL } from '../../constants';
import { featureActive } from '../features';
import { istVerfassungsaendernd } from '../institutions/gesetzgebungsverfahren';

/**
 * - `abstriche`: Inhaltliche Abstriche (bei der Schuldenbremse: Investitionsbindung —
 *   zusätzliche Kredite nur für Investitionen). Halbe Wirkung.
 * - `laenderanteil`: Die Länder bekommen einen Teil (bei der Schuldenbremse: eigener
 *   Verschuldungsspielraum). Weniger Wirkung für den Bund, dafür stimmt der Bundesrat
 *   leichter zu.
 * - `gegengeschaeft`: Die Opposition bekommt ein eigenes Projekt. Volle Wirkung, aber der
 *   Koalitionspartner trägt das nur widerwillig mit.
 */
export type VerfassungsKompromissArt = 'abstriche' | 'laenderanteil' | 'gegengeschaeft';

export const VERFASSUNGS_KOMPROMISS_ARTEN: readonly VerfassungsKompromissArt[] = [
  'abstriche',
  'laenderanteil',
  'gegengeschaeft',
];

/** PK-Kosten der Verhandlung (wie der Vermittlungsausschuss) */
export const PK_VERFASSUNGSKOMPROMISS = 20;
/** Zusätzliche Ja-Stimmen (Prozentpunkte der Sitze) durch die zustimmende Oppositionsfraktion */
export const OPPOSITIONS_ZUSAGE_PROZENT = 15;
/** Wirkungsfaktor des Gesetzes je Kompromiss (Effekte und Schuldenbremsen-Spielraum) */
export const KOMPROMISS_WIRKUNG: Record<VerfassungsKompromissArt, number> = {
  abstriche: 0.5,
  laenderanteil: 0.7,
  gegengeschaeft: 1,
};
/** Länderanteil: Ja-Wahrscheinlichkeit je Land im Bundesrat steigt um so viele Prozentpunkte */
export const LAENDERANTEIL_BR_BONUS = 10;
/** Gegengeschäft: Koalitionsstabilität sinkt (Partner muss ein Oppositionsprojekt mittragen) */
export const GEGENGESCHAEFT_KOALITION_MALUS = 8;

/**
 * Wie viel zusätzlichen Kreditspielraum unter der Schuldenbremse ein Gesetz bei Beschluss
 * schafft (Mrd.). Eine Reform der Schuldenbremse erlaubt mehr Kredite; sie bringt keine
 * Steuereinnahmen. Wird mit `wirkungFaktor` (Kompromiss, Vermittlungsausschuss) skaliert.
 */
export const SCHULDENBREMSE_SPIELRAUM_DURCH_GESETZ: Readonly<Record<string, number>> = {
  schuldenbremse_reform: 20,
};

/** Zusätzlicher Schuldenbremsen-Spielraum (Mrd.) bei Beschluss dieses Gesetzes */
export function schuldenbremseSpielraumDurchGesetz(law: Pick<Law, 'id' | 'wirkungFaktor'>): number {
  const basis = SCHULDENBREMSE_SPIELRAUM_DURCH_GESETZ[law.id] ?? 0;
  return +(basis * (law.wirkungFaktor ?? 1)).toFixed(1);
}

/** Ist der Verfassungskompromiss auf dieser Stufe modelliert? */
export function verfassungskompromissAktiv(complexity: number): boolean {
  return featureActive(complexity, 'verfassungskompromiss');
}

/**
 * Bundestags-Modifikator für Grundgesetzänderungen (in Prozentpunkten der Ja-Quote):
 * - mit Kompromiss: +{@link OPPOSITIONS_ZUSAGE_PROZENT}
 * - ohne Kompromiss: Ja-Quote auf den Sitzanteil der Koalition gedeckelt (≤ 0)
 * - sonst (keine GG-Änderung, Feature inaktiv): 0
 */
export function verfassungsKompromissBtModifikator(
  law: Pick<Law, 'id' | 'verfassungsaendernd' | 'verfassungsKompromiss'>,
  rohJa: number,
  complexity: number,
): number {
  if (!verfassungskompromissAktiv(complexity) || !istVerfassungsaendernd(law)) return 0;
  if (law.verfassungsKompromiss) return OPPOSITIONS_ZUSAGE_PROZENT;
  return Math.min(0, KOALITION_SITZANTEIL - rohJa);
}

/** Bundesrats-Bonus (Prozentpunkte Ja-Wahrscheinlichkeit je Land) aus dem Kompromiss */
export function verfassungsKompromissBrBonus(law: Pick<Law, 'verfassungsKompromiss'> | undefined): number {
  return law?.verfassungsKompromiss === 'laenderanteil' ? LAENDERANTEIL_BR_BONUS : 0;
}

/** Status, in denen noch verhandelt werden kann (vor der Bundestagsabstimmung) */
const VERHANDELBARE_STATUS: ReadonlySet<Law['status']> = new Set(['entwurf', 'aktiv', 'eingebracht']);

/** Warum (nicht) verhandelt werden kann — für UI-Tooltips */
export type VerfassungsKompromissSperre =
  | 'feature'
  | 'keine_gg_aenderung'
  | 'bereits_verhandelt'
  | 'status'
  | 'pk';

export function verfassungsKompromissSperre(
  state: GameState,
  lawId: string,
  complexity: number,
): VerfassungsKompromissSperre | null {
  if (!verfassungskompromissAktiv(complexity)) return 'feature';
  const law = state.gesetze.find((g) => g.id === lawId);
  if (!law || !istVerfassungsaendernd(law)) return 'keine_gg_aenderung';
  if (law.verfassungsKompromiss) return 'bereits_verhandelt';
  if (!VERHANDELBARE_STATUS.has(law.status)) return 'status';
  if (state.pk < PK_VERFASSUNGSKOMPROMISS) return 'pk';
  return null;
}

export function kannVerfassungskompromissVerhandeln(state: GameState, lawId: string, complexity: number): boolean {
  return verfassungsKompromissSperre(state, lawId, complexity) === null;
}

function skaliereEffekte(effekte: LawEffects, faktor: number): LawEffects {
  if (faktor === 1) return effekte;
  const result: LawEffects = {};
  for (const [key, val] of Object.entries(effekte)) {
    if (val != null) result[key as keyof LawEffects] = +(val * faktor).toFixed(2);
  }
  return result;
}

/**
 * Verhandelt einen Verfassungskompromiss mit der Opposition: kostet
 * {@link PK_VERFASSUNGSKOMPROMISS} PK, einmal je Gesetz, vor der Bundestagsabstimmung.
 */
export function verhandleVerfassungskompromiss(
  state: GameState,
  lawId: string,
  art: VerfassungsKompromissArt,
  complexity: number,
): GameState {
  if (!kannVerfassungskompromissVerhandeln(state, lawId, complexity)) return state;
  const next = verbrauchePK(state, PK_VERFASSUNGSKOMPROMISS);
  if (!next) return state;

  const faktor = KOMPROMISS_WIRKUNG[art];
  const gesetze = next.gesetze.map((g) =>
    g.id === lawId
      ? {
          ...g,
          verfassungsKompromiss: art,
          effekte: skaliereEffekte(g.effekte, faktor),
          wirkungFaktor: faktor === 1 ? g.wirkungFaktor : (g.wirkungFaktor ?? 1) * faktor,
        }
      : g,
  );
  let out: GameState = { ...next, gesetze };
  if (art === 'gegengeschaeft') {
    out = { ...out, coalition: Math.max(0, out.coalition - GEGENGESCHAEFT_KOALITION_MALUS) };
  }

  const law = state.gesetze.find((g) => g.id === lawId);
  return addLog(out, `game:verfassungskompromiss.log.${art}`, 'g', { kurz: law?.kurz ?? lawId });
}
