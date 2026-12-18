/**
 * Gesetzgebungsverfahren am Bundesrat — Klassifizierung und Quoren (GG Art. 77, 78, 79, 105).
 *
 * Reales Verfahren (vereinfacht abgebildet):
 * - JEDES vom Bundestag beschlossene Bundesgesetz geht an den Bundesrat (Art. 77 Abs. 1 S. 2).
 * - Zustimmungsgesetz: kommt nur mit aktiver Zustimmung (Mehrheit 35/69) zustande (Art. 78).
 *   Bundesrat, Bundestag und Bundesregierung können den Vermittlungsausschuss anrufen
 *   (Art. 77 Abs. 2 S. 4).
 * - Einspruchsgesetz: kommt zustande, wenn der Bundesrat keinen Einspruch einlegt. Der
 *   Einspruch braucht selbst eine Mehrheit (35/69) GEGEN das Gesetz — Enthaltungen lassen es
 *   passieren. Vorher muss der Bundesrat den Vermittlungsausschuss anrufen (Art. 77 Abs. 3).
 *   Der Bundestag kann den Einspruch zurückweisen: mit absoluter Mehrheit seiner Mitglieder,
 *   bei einem Einspruch mit 2/3 der BR-Stimmen mit 2/3 (mind. absolute Mehrheit, Art. 77 Abs. 4).
 * - Grundgesetzänderung: 2/3 der Mitglieder des Bundestages UND 2/3 der Stimmen des
 *   Bundesrates (46/69, Art. 79 Abs. 2) — immer zustimmungsbedürftig.
 *
 * Der Content setzt `zustimmungspflichtig` fast nie. Statt einer Content-Migration leitet
 * {@link istZustimmungsgesetz} einen plausiblen Default ab; ein explizit gesetzter Wert hat
 * immer Vorrang.
 */
import type { Law } from '../../types';
import { featureActive } from '../features';

/** Minimal benötigte Gesetz-Felder für die Klassifizierung */
export type VerfahrensLaw = Partial<
  Pick<Law, 'id' | 'tags' | 'zustimmungspflichtig' | 'verfassungsaendernd' | 'steuer_id'>
>;

/**
 * Gesetze, die das Grundgesetz ändern (Art. 79 Abs. 2 GG). Bewusst nur eindeutige Fälle:
 * - `schuldenbremse_reform`: Schuldenbremse steht in Art. 109 Abs. 3 / 115 GG.
 * - `verfassungsreform`: „Grundgesetzmodernisierung" (Reform grundrechtlicher Schutzstandards).
 */
export const VERFASSUNGSAENDERNDE_GESETZE: ReadonlySet<string> = new Set([
  'schuldenbremse_reform',
  'verfassungsreform',
]);

/**
 * Steuern, deren Aufkommen ganz oder teilweise Ländern/Gemeinden zufließt — Steuergesetze
 * dazu sind zustimmungsbedürftig (Art. 105 Abs. 3 i. V. m. Art. 106 GG): Gemeinschaftsteuern
 * (Einkommen- inkl. Kapitalertrag-, Körperschaft-, Umsatzsteuer) sowie Vermögen- und
 * Erbschaftsteuer (Ländersteuern). Energie-, CO2- und Digitalsteuer stehen dem Bund zu.
 */
export const LAENDER_STEUER_IDS: ReadonlySet<string> = new Set([
  'einkommensteuer',
  'kapitalertragsteuer',
  'koerperschaftsteuer',
  'mwst_standard',
  'mwst_ermaessigt',
  'vermoegensteuer',
  'erbschaftsteuer',
]);

/** Gesetz-IDs ohne `steuer_id`, die trotzdem eine solche Steuer ändern */
const LAENDER_STEUER_GESETZ_IDS: ReadonlySet<string> = new Set([
  'vermoegensteuer',
  'erbschaftssteuer',
  'spitzensteuersatz',
  'sr',
  'steuerreform_2',
  'unternehmenssteuer_reform',
]);

/** ID-Präfixe für Einkommen-, Körperschaft- und Umsatzsteuer-Gesetze */
const LAENDER_STEUER_PRAEFIXE = ['est_', 'koerp', 'mwst_'] as const;

/** Art. 79 Abs. 2 GG: ändert das Gesetz das Grundgesetz? */
export function istVerfassungsaendernd(law: VerfahrensLaw): boolean {
  if (typeof law.verfassungsaendernd === 'boolean') return law.verfassungsaendernd;
  return law.id != null && VERFASSUNGSAENDERNDE_GESETZE.has(law.id);
}

/** Art. 105 Abs. 3 GG: Steuergesetz mit Aufkommen (auch) bei Ländern/Gemeinden? */
export function istLaenderSteuerGesetz(law: VerfahrensLaw): boolean {
  if (law.steuer_id && LAENDER_STEUER_IDS.has(law.steuer_id)) return true;
  const id = law.id ?? '';
  if (LAENDER_STEUER_GESETZ_IDS.has(id)) return true;
  return LAENDER_STEUER_PRAEFIXE.some((p) => id.startsWith(p));
}

/**
 * Zustimmungsgesetz (true) oder Einspruchsgesetz (false)?
 * 1. Explizites `zustimmungspflichtig` aus dem Content hat Vorrang.
 * 2. Grundgesetzänderungen sind stets zustimmungsbedürftig (Art. 79 Abs. 2).
 * 3. `land`-Tag: berührt Länderverwaltung/-finanzen (Art. 84 Abs. 1, 104a Abs. 4) → Zustimmung.
 * 4. Steuern mit Länder-/Gemeindeaufkommen (Art. 105 Abs. 3) → Zustimmung.
 * 5. Sonst: Einspruchsgesetz (der Regelfall des Grundgesetzes).
 */
export function istZustimmungsgesetz(law: VerfahrensLaw): boolean {
  if (typeof law.zustimmungspflichtig === 'boolean') return law.zustimmungspflichtig;
  if (istVerfassungsaendernd(law)) return true;
  if (law.tags?.includes('land')) return true;
  return istLaenderSteuerGesetz(law);
}

/** Einspruchsgesetz (Art. 77 Abs. 3/4 GG) — Gegenstück zu {@link istZustimmungsgesetz} */
export function isEinspruchsgesetz(law: VerfahrensLaw): boolean {
  return !istZustimmungsgesetz(law);
}

/**
 * Wird die Einspruchs-Logik auf dieser Stufe angewendet? Ohne das Feature behandelt das
 * Spiel jedes Gesetz im Bundesrat wie ein Zustimmungsgesetz (vereinfachte Stufen).
 */
export function istEinspruchsverfahren(law: VerfahrensLaw, complexity: number): boolean {
  return featureActive(complexity, 'einspruch_vs_zustimmung') && isEinspruchsgesetz(law);
}

/**
 * Art. 77 Abs. 1 GG: Jedes Bundesgesetz geht nach dem Bundestag an den Bundesrat — sofern
 * der Bundesrat auf der Stufe überhaupt modelliert ist (Feature `bundesrat_sichtbar`).
 */
export function brauchtBundesrat(complexity: number): boolean {
  return featureActive(complexity, 'bundesrat_sichtbar');
}

/** Monate zwischen Bundestagsbeschluss und Bundesratsabstimmung (Zustimmungsgesetz: Lobbying-Fenster) */
export const BR_FRIST_ZUSTIMMUNG_MONATE = 3;
/** Einspruchsgesetz: der „zweite Durchgang" im Bundesrat folgt in der nächsten Plenarsitzung */
export const BR_FRIST_EINSPRUCH_MONATE = 1;

/** Monat der Bundesratsabstimmung nach dem Bundestagsbeschluss */
export function brAbstimmungsMonat(law: VerfahrensLaw, month: number, complexity: number): number {
  return month + (istEinspruchsverfahren(law, complexity) ? BR_FRIST_EINSPRUCH_MONATE : BR_FRIST_ZUSTIMMUNG_MONATE);
}

/** Bundestag: einfache Mehrheit, BT-Ja in Prozent der Sitze (> 50) */
export const BT_MEHRHEIT_PROZENT = 50;
/** Bundestag: Zweidrittelmehrheit der Mitglieder (Art. 79 Abs. 2, Art. 77 Abs. 4 S. 2) */
export const BT_ZWEIDRITTEL_PROZENT = 200 / 3;

/** Hat ein BT-Ja-Anteil (in %) das für das Gesetz nötige Quorum? */
export function erreichtBundestagsQuorum(law: VerfahrensLaw, jaProzent: number): boolean {
  return istVerfassungsaendernd(law) ? jaProzent >= BT_ZWEIDRITTEL_PROZENT : jaProzent > BT_MEHRHEIT_PROZENT;
}

/** Quoren im Bundesrat — je Modell (Ländergewichte 69 Stimmen bzw. vereinfacht 16 Länder) */
export interface BundesratQuoren {
  /** Absolute Mehrheit (Art. 52 Abs. 3 S. 1) */
  mehrheit: number;
  /** Zwei Drittel (Art. 79 Abs. 2, Art. 77 Abs. 4 S. 2) */
  zweiDrittel: number;
}

export const BR_QUOREN_STIMMEN: BundesratQuoren = { mehrheit: 35, zweiDrittel: 46 };
export const BR_QUOREN_LAENDER: BundesratQuoren = { mehrheit: 9, zweiDrittel: 11 };

/** Ergebnis der Bundesratsabstimmung im Verfahren */
export type BundesratErgebnis =
  /** Gesetz kommt zustande (Zustimmung erteilt bzw. kein Einspruch) */
  | 'zustande'
  /** Zustimmungsgesetz: Zustimmung verweigert */
  | 'zustimmung_verweigert'
  /** Einspruchsgesetz: Einspruch mit absoluter Mehrheit */
  | 'einspruch'
  /** Einspruchsgesetz: Einspruch mit 2/3 — Zurückweisung braucht 2/3 im Bundestag */
  | 'einspruch_qualifiziert';

/**
 * Bewertet eine Bundesratsabstimmung nach Gesetzestyp:
 * - Zustimmungsgesetz: zustande, wenn Ja ≥ Mehrheit (Grundgesetzänderung: Ja ≥ 2/3).
 * - Einspruchsgesetz: Einspruch nur, wenn Nein ≥ Mehrheit; Enthaltungen zählen nicht gegen
 *   das Gesetz. Nein ≥ 2/3 → qualifizierter Einspruch.
 */
export function bewerteBundesratAbstimmung(
  law: VerfahrensLaw,
  stimmen: { ja: number; nein: number },
  quoren: BundesratQuoren,
  complexity: number,
): BundesratErgebnis {
  if (istEinspruchsverfahren(law, complexity) && !istVerfassungsaendernd(law)) {
    if (stimmen.nein >= quoren.zweiDrittel) return 'einspruch_qualifiziert';
    if (stimmen.nein >= quoren.mehrheit) return 'einspruch';
    return 'zustande';
  }
  const noetig = istVerfassungsaendernd(law) ? quoren.zweiDrittel : quoren.mehrheit;
  return stimmen.ja >= noetig ? 'zustande' : 'zustimmung_verweigert';
}

/**
 * Art. 77 Abs. 4 GG: Kann der Bundestag den Einspruch zurückweisen? Einfacher Einspruch →
 * absolute Mehrheit der Mitglieder (> 50 %); qualifizierter Einspruch → 2/3 (vereinfacht:
 * 2/3 der Mitglieder, was die geforderte absolute Mehrheit einschließt).
 */
export function kannEinspruchZurueckweisen(law: Pick<Law, 'ja'> & { brEinspruchQualifiziert?: boolean }): boolean {
  return law.brEinspruchQualifiziert ? law.ja >= BT_ZWEIDRITTEL_PROZENT : law.ja > BT_MEHRHEIT_PROZENT;
}
