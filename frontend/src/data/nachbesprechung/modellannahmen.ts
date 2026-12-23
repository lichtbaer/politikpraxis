/**
 * #561: Was das Spiel belohnt, in Klartext. Texte liegen in
 * `game:nachbesprechung.modellannahmen.<id>` (`titel`, `regel`, `einwand`).
 * Der Einwand lädt zum Widerspruch ein und legt keine politische Position nahe.
 *
 * Ändert sich die Endwertung (`core/spielziel.ts`, `core/urteil.ts`, Bilanzpunkte in
 * `core/systems/election/wahlkampf.ts`), müssen diese Texte mitgeprüft werden. Zahlen kommen
 * über `modellannahmenWerte` direkt aus den Konstanten der Wertung.
 */
import {
  GEWICHT_AGENDA,
  GEWICHT_BILANZ,
  GEWICHT_URTEIL,
  SPIELZIEL_ERFOLG_SCHWELLE,
  SPIELZIEL_WAHLBONUS_MAX,
} from '../../core/spielziel';
import { WIRKSAMKEIT_VOLL_MONATE } from '../../core/urteil';

export const MODELLANNAHMEN = [
  'gesamtnote',
  'wahl',
  'zustimmung',
  'gesetze',
  'wirkung',
  'finanzen',
  'legitimation',
  'wort_halten',
  'zusammenhalt',
] as const;

export type ModellannahmeId = (typeof MODELLANNAHMEN)[number];

/** Platzhalter für die Texte, damit genannte Zahlen nie von der Wertung abweichen */
export const modellannahmenWerte = {
  bilanz: Math.round(GEWICHT_BILANZ * 100),
  agenda: Math.round(GEWICHT_AGENDA * 100),
  urteil: Math.round(GEWICHT_URTEIL * 100),
  schwelle: SPIELZIEL_ERFOLG_SCHWELLE,
  wahl: SPIELZIEL_WAHLBONUS_MAX,
  monate: WIRKSAMKEIT_VOLL_MONATE,
} as const;
