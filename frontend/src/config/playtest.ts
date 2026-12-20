/**
 * SMA-332: Playtest-Konfiguration
 * Gesperrte Stufen werden im Onboarding ausgegraut und sind nicht wählbar.
 * Leeres Array = alle Stufen verfügbar.
 */
export const PLAYTEST_CONFIG = {
  /** Seit 0.6 alle Stufen wählbar (Stufe 2: Berater-Memo #534, Stufe 3: Richtlinien-Umsetzung #540) */
  gesperrte_stufen: [] as number[],
  /** Zeigt Feedback-Button prominent im Header */
  playtest_modus: true,
};

export function istStufeVerfuegbar(stufe: number): boolean {
  return !PLAYTEST_CONFIG.gesperrte_stufen.includes(stufe);
}
