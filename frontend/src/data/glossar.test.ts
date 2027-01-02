import { describe, it, expect } from 'vitest';
import de from '../../public/locales/de/game.json';
import en from '../../public/locales/en/game.json';
import { GLOSSAR, GLOSSAR_KATEGORIEN, glossarWerte } from './glossar';
import { MODELLGRENZEN } from './nachbesprechung/modellgrenzen';
import { QUELLEN } from './quellen';

const keys = GLOSSAR.map((e) => e.key);
const platzhalter = (o: object) => [...JSON.stringify(o).matchAll(/\{\{(\w+)\}\}/g)].map((m) => m[1]);

describe.each([['de', de], ['en', en]] as const)('Glossartexte (%s, #564)', (_sprache, locale) => {
  const entries = locale.glossar.entries as Record<string, Record<string, string>>;

  it('hat zu jedem Eintrag Begriff, Spiel und Wirklichkeit, ohne verwaiste Texte', () => {
    expect(Object.keys(entries).sort()).toEqual([...keys].sort());
    for (const key of keys) {
      for (const feld of ['term', 'spiel', 'echt']) expect(entries[key][feld], `${key}.${feld}`).toBeTruthy();
    }
  });

  it('benennt alle Kategorien', () => {
    expect(Object.keys(locale.glossar.categories)).toEqual([...GLOSSAR_KATEGORIEN]);
  });

  it('nutzt nur bekannte Platzhalter, und die nur im Spielteil', () => {
    expect(new Set(platzhalter(entries))).toEqual(new Set(Object.keys(glossarWerte)));
    for (const key of keys) expect(platzhalter([entries[key].term, entries[key].echt]), key).toEqual([]);
  });
});

describe('Glossardaten (#564)', () => {
  it('führt jeden Begriff einmal', () => {
    expect(new Set(keys).size).toBe(35);
    expect(keys).toHaveLength(35);
  });

  it('nennt überall eine Quelle, außer bei reinen Spielbegriffen', () => {
    expect(GLOSSAR.filter((e) => e.quellen.length === 0).map((e) => e.key)).toEqual(['pk', 'kongruenz']);
  });

  it('nutzt nur https-Quellen amtlicher Stellen und der bpb, keine davon doppelt oder ungenutzt', () => {
    const urls = Object.values(QUELLEN).map((q) => q.url);
    for (const url of urls) {
      expect(url).toMatch(/^https:\/\/www\.(gesetze-im-internet|bpb|bundestag|bundesrat|bundeswahlleiterin)\.de\//);
    }
    expect(new Set(urls).size).toBe(urls.length);
    const genutzt = new Set([
      ...GLOSSAR.flatMap((e) => e.quellen.map((id) => QUELLEN[id].url as string)),
      ...MODELLGRENZEN.map((g) => g.quelle.url as string),
    ]);
    expect(urls.filter((u) => !genutzt.has(u))).toEqual([]);
  });
});
