import { describe, it, expect } from 'vitest';
import { makeFraktion, makeLaw, makeState } from '../../test-helpers';
import { einbringen } from '../parliament/parliament';
import { calcBundesratMehrheit } from './bundesrat';
import {
  STELLUNGNAHME_BAND,
  STELLUNGNAHME_UNSCHAERFE,
  berechneBundesratStellungnahme,
  gibBundesratStellungnahmeAb,
  stellungnahmeRauschen,
  tendenzAusAnteil,
} from './bundesratStellungnahme';

const AUSRICHTUNG = { wirtschaft: 0, gesellschaft: 0, staat: 0 };

describe('#456 Bundesrat-Stellungnahme (erster Durchgang)', () => {
  describe('tendenzAusAnteil', () => {
    it('ordnet den Ja-Anteil relativ zum Quorum ein', () => {
      const q = 35 / 69;
      expect(tendenzAusAnteil(q + STELLUNGNAHME_BAND, q)).toBe('wohlwollend');
      expect(tendenzAusAnteil(q + STELLUNGNAHME_BAND - 0.001, q)).toBe('kritisch');
      expect(tendenzAusAnteil(q, q)).toBe('kritisch');
      expect(tendenzAusAnteil(q - STELLUNGNAHME_BAND, q)).toBe('kritisch');
      expect(tendenzAusAnteil(q - STELLUNGNAHME_BAND - 0.001, q)).toBe('ablehnend');
      expect(tendenzAusAnteil(0, q)).toBe('ablehnend');
      expect(tendenzAusAnteil(1, q)).toBe('wohlwollend');
    });
  });

  describe('stellungnahmeRauschen', () => {
    it('ist deterministisch je Gesetz und Seed und liegt in −1…1', () => {
      expect(stellungnahmeRauschen('ee', 42)).toBe(stellungnahmeRauschen('ee', 42));
      const werte = new Set<number>();
      for (let seed = 0; seed < 200; seed++) {
        const r = stellungnahmeRauschen('ee', seed);
        expect(r).toBeGreaterThanOrEqual(-1);
        expect(r).toBeLessThanOrEqual(1);
        werte.add(Math.round(r * 10));
      }
      // streut über den ganzen Bereich statt konstant zu sein
      expect(werte.size).toBeGreaterThan(10);
    });

    it('unterscheidet sich zwischen Gesetzen derselben Partie', () => {
      expect(stellungnahmeRauschen('ee', 7)).not.toBe(stellungnahmeRauschen('mindestlohn', 7));
    });
  });

  describe('berechneBundesratStellungnahme', () => {
    const LAENDER = ['bw', 'by', 'be', 'bb', 'hb', 'hh', 'he', 'mv', 'ni', 'nw', 'rp', 'sl', 'sn', 'st', 'sh', 'th'];
    const RANG = { ablehnend: 0, kritisch: 1, wohlwollend: 2 } as const;

    /** Fraktions-Pfad (16 Länder): die ersten `jaLaender` Länder stimmen sicher zu, der Rest lehnt ab. */
    function stateMitJaLaendern(jaLaender: number, rngSeed: number) {
      const law = makeLaw({ id: 'zg', zustimmungspflichtig: true });
      const fraktionen = [
        makeFraktion({ id: 'dafuer', laender: LAENDER.slice(0, jaLaender), beziehung: 50, basisBereitschaft: 90 }),
        makeFraktion({ id: 'dagegen', laender: LAENDER.slice(jaLaender), beziehung: 50, basisBereitschaft: 0 }),
      ].filter((f) => f.laender.length > 0);
      return makeState({ gesetze: [law], bundesratFraktionen: fraktionen, rngSeed });
    }

    it('leitet sich aus der tatsächlichen Mehrheitsberechnung ab', () => {
      for (let k = 0; k <= 16; k++) {
        expect(calcBundesratMehrheit(stateMitJaLaendern(k, 1), 'zg').ja).toBe(k);
      }
      expect(berechneBundesratStellungnahme(stateMitJaLaendern(16, 1), 'zg')).toBe('wohlwollend');
      expect(berechneBundesratStellungnahme(stateMitJaLaendern(0, 1), 'zg')).toBe('ablehnend');
    });

    it('wird mit mehr Ja-Stimmen nie schlechter (je Partie monoton)', () => {
      for (let seed = 0; seed < 40; seed++) {
        let vorher = -1;
        for (let k = 0; k <= 16; k++) {
          const rang = RANG[berechneBundesratStellungnahme(stateMitJaLaendern(k, seed), 'zg')!];
          expect(rang).toBeGreaterThanOrEqual(vorher);
          vorher = rang;
        }
      }
    });

    it('ist unscharf: knappe Lagen fallen je nach Partie unterschiedlich aus', () => {
      // 10 von 16 Ländern (Quorum 9): exakt +0,0625 über dem Quorum, also im Unschärfebereich
      const tendenzen = new Set<string>();
      for (let seed = 0; seed < 60; seed++) tendenzen.add(berechneBundesratStellungnahme(stateMitJaLaendern(10, seed), 'zg')!);
      expect(tendenzen).toEqual(new Set(['wohlwollend', 'kritisch']));
    });

    it('ist ohne Unschärfe-Spielraum eindeutig, wenn die Lage klar ist', () => {
      // 4 von 16 Ländern: 0,25 Anteil liegt weit unter Quorum − Band − Unschärfe
      expect(4 / 16).toBeLessThan(9 / 16 - STELLUNGNAHME_BAND - STELLUNGNAHME_UNSCHAERFE);
      for (let seed = 0; seed < 40; seed++) {
        expect(berechneBundesratStellungnahme(stateMitJaLaendern(4, seed), 'zg')).toBe('ablehnend');
      }
    });

    it('gibt null für unbekannte Gesetze', () => {
      expect(berechneBundesratStellungnahme(makeState(), 'gibt_es_nicht')).toBeNull();
    });
  });

  describe('gibBundesratStellungnahmeAb', () => {
    it('hält die Tendenz am Gesetz fest und schreibt einen übersetzbaren Logeintrag', () => {
      const law = makeLaw({ id: 'zg', kurz: 'ZG', zustimmungspflichtig: true });
      const state = makeState({ gesetze: [law], month: 7 });
      const s = gibBundesratStellungnahmeAb(state, law);
      const tendenz = berechneBundesratStellungnahme(state, 'zg');
      expect(s.gesetze[0].brStellungnahme).toEqual({ tendenz, monat: 7 });
      expect(s.log[0].msg).toMatch(/^game:bundesrat\.logStellungnahme/);
      expect(s.log[0].params).toEqual({ kurz: 'ZG' });
    });
  });

  describe('Einbringen', () => {
    const opts = (complexity: number) => ({
      ausrichtung: AUSRICHTUNG,
      complexity,
      skipPartnerWiderstandCheck: true,
    });

    it('ab Stufe 3 gibt der Bundesrat zu Zustimmungsgesetzen eine Stellungnahme ab', () => {
      const state = makeState({ pk: 200, gesetze: [makeLaw({ id: 'zg', zustimmungspflichtig: true })] });
      const s = einbringen(state, 'zg', opts(3));
      expect(s.gesetze[0].status).toBe('eingebracht');
      expect(s.gesetze[0].brStellungnahme?.tendenz).toMatch(/^(wohlwollend|kritisch|ablehnend)$/);
      expect(s.log.some((e) => e.msg.startsWith('game:bundesrat.logStellungnahme'))).toBe(true);
    });

    it('nicht bei Einspruchsgesetzen', () => {
      const state = makeState({ pk: 200, gesetze: [makeLaw({ id: 'eg', zustimmungspflichtig: false })] });
      const s = einbringen(state, 'eg', opts(4));
      expect(s.gesetze[0].status).toBe('eingebracht');
      expect(s.gesetze[0].brStellungnahme).toBeUndefined();
    });

    it('nicht unterhalb von Stufe 3', () => {
      const state = makeState({ pk: 200, gesetze: [makeLaw({ id: 'zg', zustimmungspflichtig: true })] });
      const s = einbringen(state, 'zg', opts(2));
      expect(s.gesetze[0].status).toBe('eingebracht');
      expect(s.gesetze[0].brStellungnahme).toBeUndefined();
    });
  });
});
