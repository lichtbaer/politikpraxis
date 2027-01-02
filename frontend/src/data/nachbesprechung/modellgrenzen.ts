/**
 * #561: Wo das Spiel vereinfacht („Im Spiel / In echt“). Texte liegen in
 * `game:nachbesprechung.modellgrenzen.<id>` (`titel`, `imSpiel`, `inEcht`).
 * Jede Realitätsaussage muss durch die genannte Quelle gedeckt sein (geprüft: 23.12.2026).
 * `glossar` verweist auf den passenden Eintrag in `data/glossar.ts` (#564).
 */
import type { GlossarKey } from '../glossar';
import { QUELLEN, type Quelle } from '../quellen';

export interface Modellgrenze {
  id: string;
  quelle: Quelle;
  glossar: GlossarKey;
}

export const MODELLGRENZEN = [
  { id: 'gesetzesinitiative', quelle: QUELLEN.gg76, glossar: 'gesetzesinitiative' },
  { id: 'bundesrat', quelle: QUELLEN.gg51, glossar: 'bundesrat' },
  { id: 'vermittlung', quelle: QUELLEN.gg77, glossar: 'vermittlungsausschuss' },
  { id: 'ebenenwechsel', quelle: QUELLEN.gg70, glossar: 'ebenenwechsel' },
  { id: 'eu_route', quelle: QUELLEN.euGesetzgebung, glossar: 'eu_gesetzgebung' },
  { id: 'bverfg', quelle: QUELLEN.gg94, glossar: 'bundesverfassungsgericht' },
  { id: 'bundespraesident', quelle: QUELLEN.bundespraesident, glossar: 'bundespraesident' },
  { id: 'schuldenbremse', quelle: QUELLEN.gg115, glossar: 'schuldenbremse' },
  { id: 'misstrauensvotum', quelle: QUELLEN.gg67, glossar: 'misstrauensvotum' },
  { id: 'vertrauensfrage', quelle: QUELLEN.gg68, glossar: 'vertrauensfrage' },
  { id: 'wahlhuerde', quelle: QUELLEN.gg63, glossar: 'wahlhuerde' },
] as const satisfies readonly Modellgrenze[];

export type ModellgrenzeId = (typeof MODELLGRENZEN)[number]['id'];
