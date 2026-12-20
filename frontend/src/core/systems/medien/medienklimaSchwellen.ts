/**
 * Medienklima-Schwellen (Skala 0–100) — einzige Quelle für Engine und Anzeige.
 *
 * Vorher standen die Werte verstreut als Zahlen in der Engine (20/25/30/50/65/75),
 * während die Oberfläche Zonen bei 40/60 zeigte und behauptete, ab 60 werde die
 * Wahlprognose gestärkt und unter 40 gefährdet. Die Engine-Werte sind hier
 * unverändert übernommen (keine Balance-Änderung); die Anzeige richtet sich
 * jetzt danach.
 */
export const MEDIENKLIMA_SCHWELLEN = {
  /** Unter diesem Wert kostet das Einbringen eines Gesetzes 3 PK mehr (getMedienPkZusatzkosten). */
  pkAufschlag: 20,
  /** Unter diesem Wert: Wahlergebnis −3 (wahlkampf). */
  wahlMalus: 25,
  /**
   * Grenze zur kritischen Zone: darunter wirken Medienaktionen nur halb,
   * bis einschließlich dieses Werts scheitert eine Regierungserklärung.
   */
  kritisch: 30,
  /** Über diesem Wert gelingt eine Regierungserklärung (regierung). */
  regierungserklaerungErfolg: 50,
  /** Über diesem Wert: Wahlergebnis +2 (wahlkampf); Grenze zur positiven Zone. */
  positiv: 65,
  /** Über diesem Wert wirken beschlossene Gesetze 20 % stärker auf Milieus. */
  milieuVerstaerkung: 75,
} as const;

export type MedienklimaZone = 'kritisch' | 'neutral' | 'positiv';

/**
 * Zone für die Anzeige, mit denselben Vergleichen wie die Engine:
 * kritisch unter 30 (Medienaktionen halb), positiv über 65 (Wahlbonus).
 */
export function medienklimaZone(wert: number): MedienklimaZone {
  if (wert < MEDIENKLIMA_SCHWELLEN.kritisch) return 'kritisch';
  if (wert > MEDIENKLIMA_SCHWELLEN.positiv) return 'positiv';
  return 'neutral';
}
