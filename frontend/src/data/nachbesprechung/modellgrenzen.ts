/**
 * #561: Wo das Spiel vereinfacht („Im Spiel / In echt“). Texte liegen in
 * `game:nachbesprechung.modellgrenzen.<id>` (`titel`, `imSpiel`, `inEcht`).
 * Jede Realitätsaussage muss durch die genannte Quelle gedeckt sein (geprüft: 23.12.2026).
 */
export interface Modellgrenze {
  id: string;
  quelle: { name: string; url: string };
}

export const MODELLGRENZEN = [
  { id: 'gesetzesinitiative', quelle: { name: 'Art. 76 GG', url: 'https://www.gesetze-im-internet.de/gg/art_76.html' } },
  { id: 'bundesrat', quelle: { name: 'Art. 51 GG', url: 'https://www.gesetze-im-internet.de/gg/art_51.html' } },
  { id: 'vermittlung', quelle: { name: 'Art. 77 GG', url: 'https://www.gesetze-im-internet.de/gg/art_77.html' } },
  { id: 'ebenenwechsel', quelle: { name: 'Art. 70 GG', url: 'https://www.gesetze-im-internet.de/gg/art_70.html' } },
  { id: 'eu_route', quelle: { name: 'bpb: Gang der europäischen Gesetzgebung', url: 'https://www.bpb.de/themen/europaeische-union/dossier-europaeische-union/570676/gang-der-europaeischen-gesetzgebung/' } },
  { id: 'bverfg', quelle: { name: 'Art. 94 GG', url: 'https://www.gesetze-im-internet.de/gg/art_94.html' } },
  { id: 'bundespraesident', quelle: { name: 'bpb: Das Amt des Bundespräsidenten und sein Prüfungsrecht', url: 'https://www.bpb.de/shop/zeitschriften/apuz/31307/das-amt-des-bundespraesidenten-und-sein-pruefungsrecht/' } },
  { id: 'schuldenbremse', quelle: { name: 'Art. 115 GG', url: 'https://www.gesetze-im-internet.de/gg/art_115.html' } },
  { id: 'misstrauensvotum', quelle: { name: 'Art. 67 GG', url: 'https://www.gesetze-im-internet.de/gg/art_67.html' } },
  { id: 'vertrauensfrage', quelle: { name: 'Art. 68 GG', url: 'https://www.gesetze-im-internet.de/gg/art_68.html' } },
  { id: 'wahlhuerde', quelle: { name: 'Art. 63 GG', url: 'https://www.gesetze-im-internet.de/gg/art_63.html' } },
] as const satisfies readonly Modellgrenze[];

export type ModellgrenzeId = (typeof MODELLGRENZEN)[number]['id'];
