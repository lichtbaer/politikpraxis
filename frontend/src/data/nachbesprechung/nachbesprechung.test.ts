import { describe, it, expect } from 'vitest';
import de from '../../../public/locales/de/game.json';
import en from '../../../public/locales/en/game.json';
import { SPIELZIEL_WAHLBONUS_MAX, SPIELZIEL_WAHLMALUS_MAX } from '../../core/spielziel';
import { MODELLANNAHMEN, modellannahmenWerte } from './modellannahmen';
import { MODELLGRENZEN } from './modellgrenzen';

type Texte = Record<string, Record<string, string>>;

describe.each([['de', de], ['en', en]] as const)('Texte der Nachbesprechung (%s, #561)', (_sprache, locale) => {
  const annahmen = locale.nachbesprechung.modellannahmen as Texte;
  const grenzen = locale.nachbesprechung.modellgrenzen as Texte;

  it('hat zu jeder Annahme Titel, Regel und Einwand, ohne verwaiste Texte', () => {
    expect(Object.keys(annahmen).sort()).toEqual([...MODELLANNAHMEN].sort());
    for (const id of MODELLANNAHMEN) {
      for (const feld of ['titel', 'regel', 'einwand']) expect(annahmen[id][feld], `${id}.${feld}`).toBeTruthy();
    }
  });

  it('hat zu jeder Modellgrenze Titel, Spiel und Wirklichkeit, ohne verwaiste Texte', () => {
    expect(Object.keys(grenzen).sort()).toEqual(MODELLGRENZEN.map((g) => g.id).sort());
    for (const { id } of MODELLGRENZEN) {
      for (const feld of ['titel', 'imSpiel', 'inEcht']) expect(grenzen[id][feld], `${id}.${feld}`).toBeTruthy();
    }
  });

  it('nutzt nur bekannte Platzhalter', () => {
    const platzhalter = [...JSON.stringify(annahmen).matchAll(/\{\{(\w+)\}\}/g)].map((m) => m[1]);
    expect(new Set(platzhalter)).toEqual(new Set(Object.keys(modellannahmenWerte)));
  });
});

describe('Quellen und Werte', () => {
  it('jede Modellgrenze nennt eine https-Quelle', () => {
    for (const { id, quelle } of MODELLGRENZEN) {
      expect(quelle.url, id).toMatch(/^https:\/\/www\.(gesetze-im-internet|bpb)\.de\//);
      expect(quelle.name, id).toBeTruthy();
    }
  });

  it('Wahlbonus und -malus sind gleich groß, wie der Text behauptet', () => {
    expect(SPIELZIEL_WAHLBONUS_MAX).toBe(SPIELZIEL_WAHLMALUS_MAX);
  });
});

describe('Bedientexte (#562)', () => {
  const schluessel = (o: object, pfad = ''): string[] =>
    Object.entries(o).flatMap(([k, v]) =>
      typeof v === 'object' && v !== null ? schluessel(v, `${pfad}${k}.`) : [`${pfad}${k}`],
    );

  it('haben in beiden Sprachen dieselben Schlüssel', () => {
    expect(schluessel(en.nachbesprechung).sort()).toEqual(schluessel(de.nachbesprechung).sort());
  });
});
