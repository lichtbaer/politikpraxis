import { describe, it, expect } from 'vitest';
import {
  checkGameEnd,
  buildMisstrauensvotumEvent,
  resolveMisstrauensvotum,
  hatMisstrauensvotumMehrheitsbasis,
} from './election/election';
import {
  MISSTRAUENSVOTUM_OPPOSITION_SCHWELLE,
  MISSTRAUENSVOTUM_KOALITION_SCHWELLE,
} from '../constants';
import { createInitialState } from '../state';
import { DEFAULT_CONTENT } from '../../data/defaults/scenarios';
import type { GameState } from '../types';

function makeState(overrides: Partial<GameState> = {}): GameState {
  const base = createInitialState(DEFAULT_CONTENT, 2); // Stufe 2: Feature aktiv
  return { ...base, ...overrides };
}

/** Opposition mit realer Mehrheitschance: Sitzanteil über der Schwelle. */
const OPPOSITION_STARK = { staerke: 50, aktivesThema: null, letzterAngriff: 0 };
/** Koalitionsstabilität deutlich unter der Instabilitäts-Schwelle. */
const KOALITION_INSTABIL = 20;

describe('Konstruktives Misstrauensvotum (Art. 67 GG)', () => {
  describe('hatMisstrauensvotumMehrheitsbasis — Quoren-Schwellen (SMA-277)', () => {
    it('primär: Opposition stark + Koalition instabil → Mehrheitsbasis, unabhängig von Zustimmung', () => {
      const state = makeState({
        zust: { g: 50, arbeit: 50, mitte: 50, prog: 50 }, // Zustimmung unkritisch
        opposition: OPPOSITION_STARK,
        coalition: KOALITION_INSTABIL,
      });
      expect(hatMisstrauensvotumMehrheitsbasis(state)).toBe(true);
    });

    it('keine Mehrheitsbasis bei kritischer Zustimmung, wenn Opposition schwach UND Koalition stabil', () => {
      const state = makeState({
        zust: { g: 5, arbeit: 5, mitte: 5, prog: 5 }, // sehr kritische Zustimmung
        opposition: { staerke: 40, aktivesThema: null, letzterAngriff: 0 },
        coalition: 70,
      });
      expect(hatMisstrauensvotumMehrheitsbasis(state)).toBe(false);
    });

    it('sekundär: kritische Zustimmung + starke Opposition (Koalition stabil) reicht aus', () => {
      const state = makeState({
        zust: { g: 5, arbeit: 5, mitte: 5, prog: 5 },
        opposition: OPPOSITION_STARK,
        coalition: 70,
      });
      expect(hatMisstrauensvotumMehrheitsbasis(state)).toBe(true);
    });

    it('sekundär: kritische Zustimmung + instabile Koalition (Opposition schwach) reicht aus', () => {
      const state = makeState({
        zust: { g: 5, arbeit: 5, mitte: 5, prog: 5 },
        opposition: { staerke: 40, aktivesThema: null, letzterAngriff: 0 },
        coalition: KOALITION_INSTABIL,
      });
      expect(hatMisstrauensvotumMehrheitsbasis(state)).toBe(true);
    });

    it('Oppositions-Schwelle: knapp darunter (ohne instabile Koalition, ohne kritische Zustimmung) keine Basis', () => {
      const state = makeState({
        zust: { g: 50, arbeit: 50, mitte: 50, prog: 50 },
        opposition: { staerke: MISSTRAUENSVOTUM_OPPOSITION_SCHWELLE - 1, aktivesThema: null, letzterAngriff: 0 },
        coalition: 70,
      });
      expect(hatMisstrauensvotumMehrheitsbasis(state)).toBe(false);
    });

    it('Koalitions-Schwelle: genau am Grenzwert gilt noch als stabil (strikt kleiner)', () => {
      const state = makeState({
        zust: { g: 50, arbeit: 50, mitte: 50, prog: 50 },
        opposition: OPPOSITION_STARK,
        coalition: MISSTRAUENSVOTUM_KOALITION_SCHWELLE,
      });
      expect(hatMisstrauensvotumMehrheitsbasis(state)).toBe(false);
    });
  });

  describe('checkGameEnd — Misstrauensvotum-Event', () => {
    it('erhöht lowApprovalMonths bei realer Mehrheitsbasis der Opposition', () => {
      const state = makeState({
        month: 10,
        zust: { g: 15, arbeit: 20, mitte: 20, prog: 20 },
        opposition: OPPOSITION_STARK,
        coalition: KOALITION_INSTABIL,
        lowApprovalMonths: 0,
        complexity: 2,
      });
      const result = checkGameEnd(state);
      expect(result.lowApprovalMonths).toBe(1);
      expect(result.gameOver).toBe(false);
    });

    it('keine Eskalation bei niedriger Zustimmung ohne Mehrheitsbasis (belohnt Koalitionspflege statt reiner PR)', () => {
      const state = makeState({
        month: 10,
        zust: { g: 5, arbeit: 5, mitte: 5, prog: 5 },
        lowApprovalMonths: 5, // stand kurz vor Game-Over
        complexity: 2,
      });
      const result = checkGameEnd(state);
      expect(result.lowApprovalMonths).toBe(0);
      expect(result.gameOver).toBe(false);
      expect(result.activeEvent).toBeNull();
    });

    it('triggert Misstrauensvotum-Event nach 4 Monaten (Stufe 2+)', () => {
      const state = makeState({
        month: 15,
        zust: { g: 15, arbeit: 20, mitte: 20, prog: 20 },
        opposition: OPPOSITION_STARK,
        coalition: KOALITION_INSTABIL,
        lowApprovalMonths: 3, // wird auf 4 erhöht → Event
        complexity: 2,
      });
      const result = checkGameEnd(state);
      expect(result.lowApprovalMonths).toBe(4);
      expect(result.activeEvent).toBeTruthy();
      expect(result.activeEvent?.id).toBe('konstruktives_misstrauensvotum');
      expect(result.gameOver).toBe(false);
    });

    it('kein Event wenn bereits aktiv (misstrauensvotumAbgewendet)', () => {
      const state = makeState({
        month: 15,
        zust: { g: 15, arbeit: 20, mitte: 20, prog: 20 },
        opposition: OPPOSITION_STARK,
        coalition: KOALITION_INSTABIL,
        lowApprovalMonths: 3,
        complexity: 2,
        misstrauensvotumAbgewendet: true,
      });
      const result = checkGameEnd(state);
      expect(result.activeEvent).toBeNull();
      expect(result.lowApprovalMonths).toBe(4);
    });

    it('Game-Over nach 6 Monaten auch mit Feature aktiv (Fallback)', () => {
      const state = makeState({
        month: 20,
        zust: { g: 15, arbeit: 20, mitte: 20, prog: 20 },
        opposition: OPPOSITION_STARK,
        coalition: KOALITION_INSTABIL,
        lowApprovalMonths: 5, // wird auf 6 erhöht → Game Over
        complexity: 2,
        misstrauensvotumAbgewendet: true, // Event schon abgewendet
      });
      const result = checkGameEnd(state);
      expect(result.gameOver).toBe(true);
      expect(result.won).toBe(false);
      // #482: Misstrauensvotum mit Feature (Pfad F)
      expect(result.spielendeGrund).toBe('misstrauensvotum');
    });

    it('Stufe 1: kein Event, direktes Game-Over nach 6 Monaten (Legacy)', () => {
      const state = makeState({
        month: 20,
        zust: { g: 15, arbeit: 20, mitte: 20, prog: 20 },
        opposition: OPPOSITION_STARK,
        coalition: KOALITION_INSTABIL,
        lowApprovalMonths: 5,
        complexity: 1,
      });
      const result = checkGameEnd(state);
      expect(result.gameOver).toBe(true);
      expect(result.activeEvent).toBeNull();
      // #482: Misstrauensvotum Legacy-Pfad (Pfad G)
      expect(result.spielendeGrund).toBe('misstrauensvotum');
    });

    it('Reset von lowApprovalMonths und misstrauensvotumAbgewendet bei Erholung', () => {
      const state = makeState({
        month: 15,
        zust: { g: 30, arbeit: 40, mitte: 40, prog: 40 },
        lowApprovalMonths: 3,
        misstrauensvotumAbgewendet: true,
        complexity: 2,
      });
      const result = checkGameEnd(state);
      expect(result.lowApprovalMonths).toBe(0);
      expect(result.misstrauensvotumAbgewendet).toBeUndefined();
    });

    it('kein Misstrauensvotum in den ersten 6 Monaten', () => {
      const state = makeState({
        month: 5,
        zust: { g: 10, arbeit: 10, mitte: 10, prog: 10 },
        lowApprovalMonths: 4,
        complexity: 2,
      });
      const result = checkGameEnd(state);
      // month <= 6: kein Check
      expect(result.gameOver).toBe(false);
      expect(result.activeEvent).toBeNull();
    });
  });

  describe('buildMisstrauensvotumEvent', () => {
    it('generiert Event mit 3 Wahlmöglichkeiten', () => {
      const state = makeState({
        month: 15,
        zust: { g: 15, arbeit: 20, mitte: 20, prog: 20 },
        coalition: 30,
      });
      const event = buildMisstrauensvotumEvent(state);

      expect(event.id).toBe('konstruktives_misstrauensvotum');
      expect(event.type).toBe('crisis');
      expect(event.choices).toHaveLength(3);
      expect(event.choices[0].key).toBe('stabilisieren');
      expect(event.choices[1].key).toBe('vertrauensfrage');
      expect(event.choices[2].key).toBe('ruecktritt');
    });

    it('enthält aktuelle Werte im Kontext', () => {
      const state = makeState({
        month: 15,
        zust: { g: 18, arbeit: 20, mitte: 20, prog: 20 },
        coalition: 25,
      });
      const event = buildMisstrauensvotumEvent(state);
      expect(event.context).toContain('18%');
    });
  });

  describe('resolveMisstrauensvotum', () => {
    it('stabilisieren: setzt lowApprovalMonths auf 0 und misstrauensvotumAbgewendet', () => {
      const state = makeState({
        lowApprovalMonths: 4,
      });
      const result = resolveMisstrauensvotum(state, 'stabilisieren');
      expect(result.lowApprovalMonths).toBe(0);
      expect(result.misstrauensvotumAbgewendet).toBe(true);
      expect(result.gameOver).toBe(false);
    });

    it('ruecktritt: Spielende', () => {
      const state = makeState({ lowApprovalMonths: 4 });
      const result = resolveMisstrauensvotum(state, 'ruecktritt');
      expect(result.gameOver).toBe(true);
      expect(result.won).toBe(false);
      // #482: Rücktritt (Pfad B)
      expect(result.spielendeGrund).toBe('ruecktritt');
    });

    it('vertrauensfrage gescheitert: vorgezogene Neuwahl statt Spielende (#459)', () => {
      // coalition 10 + max. 20 Zufall = 30 < Schwelle 45 → scheitert immer
      const state = makeState({ coalition: 10, lowApprovalMonths: 4 });
      const result = resolveMisstrauensvotum(state, 'vertrauensfrage');
      expect(result.gameOver).toBe(false);
      expect(result.vorgezogeneNeuwahl).toBe(true);
      expect(result.vertrauensfrageGestellt).toBe(true);
    });

    it('vorgezogene Neuwahl: checkGameEnd wertet regulär aus, mit eigenem Grund (#459)', () => {
      const base = createInitialState(DEFAULT_CONTENT, 3);
      const state = { ...resolveMisstrauensvotum({ ...base, month: 30, coalition: 10, lowApprovalMonths: 4 }, 'vertrauensfrage') };
      expect(state.vorgezogeneNeuwahl).toBe(true);
      const ende = checkGameEnd(state, DEFAULT_CONTENT, 3);
      expect(ende.gameOver).toBe(true);
      expect(ende.spielendeGrund).toBe('vorgezogene_neuwahl');
      expect(ende.vorgezogeneNeuwahl).toBeUndefined();
      expect(ende.spielziel).toBeDefined();
      expect(ende.legislaturBilanz).toBeDefined();
      expect(typeof ende.wahlergebnis).toBe('number');
      expect(ende.legislaturErfolg).toBe(ende.won);
    });

    it('vorgezogene Neuwahl ohne Content: wartet auf den nächsten Tick mit Content (#459)', () => {
      const state = makeState({ coalition: 10, vorgezogeneNeuwahl: true });
      expect(checkGameEnd(state).vorgezogeneNeuwahl).toBe(true);
    });

    it('vertrauensfrage erfolgreich: kein Spielende-Grund (#482)', () => {
      // coalition 100 + min. 0 Zufall = 100 > Schwelle 45 → gelingt immer
      const state = makeState({ coalition: 100, lowApprovalMonths: 4 });
      const result = resolveMisstrauensvotum(state, 'vertrauensfrage');
      expect(result.gameOver).toBe(false);
      expect(result.spielendeGrund).toBeUndefined();
    });

    it('vertrauensfrage: Ergebnis abhängig von coalition', () => {
      // Bei sehr hoher coalition (100) fast immer Erfolg
      let successCount = 0;
      for (let i = 0; i < 50; i++) {
        const state = makeState({ coalition: 100, lowApprovalMonths: 4 });
        const result = resolveMisstrauensvotum(state, 'vertrauensfrage');
        if (!result.vorgezogeneNeuwahl) successCount++;
      }
      // Mit coalition 100 + bis zu 20 random (Schwelle 45) sollte es fast immer klappen
      expect(successCount).toBeGreaterThan(40);

      // Bei sehr niedriger coalition (0) fast immer Scheitern
      let failCount = 0;
      for (let i = 0; i < 50; i++) {
        const state = makeState({ coalition: 10, lowApprovalMonths: 4 });
        const result = resolveMisstrauensvotum(state, 'vertrauensfrage');
        if (result.vorgezogeneNeuwahl) failCount++;
      }
      expect(failCount).toBeGreaterThan(30);
    });

    it('vertrauensfrage erfolgreich: erhöht coalition um 15', () => {
      // Force high coalition for reliable success
      const state = makeState({ coalition: 80, lowApprovalMonths: 4 });
      // Run many times and check successful results
      let found = false;
      for (let i = 0; i < 100; i++) {
        const result = resolveMisstrauensvotum(state, 'vertrauensfrage');
        if (!result.vorgezogeneNeuwahl) {
          expect(result.coalition).toBe(95); // 80 + 15
          expect(result.misstrauensvotumAbgewendet).toBe(true);
          found = true;
          break;
        }
      }
      expect(found).toBe(true);
    });
  });
});
