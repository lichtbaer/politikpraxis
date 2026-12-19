import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, cleanup, screen } from '@testing-library/react';
import { makeLaw, makeState } from '../../../core/test-helpers';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (k: string, p?: Record<string, unknown>) => (p ? `${k} ${JSON.stringify(p)}` : k),
  }),
  initReactI18next: { type: '3rdParty', init: () => {} },
}));

import { GameTips } from './GameTips';
import { useGameStore } from '../../../store/gameStore';
import { useUIStore } from '../../../store/uiStore';

function setze(complexity: number, gesetze = [makeLaw({ id: 'g1', kurz: 'G1', tags: ['bund'], status: 'blockiert', blockiert: 'bundesrat' })]) {
  // Alle Tipps außer dem zur ersten Blockade als gesehen markieren
  vi.spyOn(localStorage, 'getItem').mockReturnValue(
    JSON.stringify(['erstes_gesetz', 'geschwindigkeit', 'kabinett_intro', 'pk_knapp', 'gesetz_wirkung', 'erstes_ultimatum',
      'koalition_warnung', 'haushalt_erklaerung', 'haushalt_defizit', 'medienklima_intro', 'bundesrat_info']),
  );
  useGameStore.setState({
    state: makeState({ month: 12, pk: 100, gesetze, gameOver: false }),
    phase: 'playing',
    complexity,
  } as never);
  useUIStore.setState({ introTourActive: false, playerSettings: { ...useUIStore.getState().playerSettings, hintsEnabled: true } });
}

describe('#281 GameTips: geführte erste Blockade', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('empfiehlt nach der ersten Bundesrats-Blockade genau eine Route mit Kosten und Wirkung', () => {
    setze(2);
    render(<GameTips />);
    expect(screen.getByText('tips.ersteBlockadeRoute.title')).toBeTruthy();
    const text = screen.getByText(/^tips\.ersteBlockadeRoute\.text/).textContent!;
    // Ohne Kommunal-Bezug ist das Städtebündnis gesperrt → Länder-Pilot
    expect(text).toContain('"gesetz":"G1"');
    expect(text).toContain('"route":"routes.land"');
    expect(text).toContain('"kosten":18');
    expect(text).toContain('"wirkung":70');
  });

  it('erscheint nicht auf Stufe 1 und nicht ohne Bundesrats-Blockade', () => {
    setze(1);
    const { unmount } = render(<GameTips />);
    expect(screen.queryByText('tips.ersteBlockadeRoute.title')).toBeNull();
    unmount();
    setze(2, [makeLaw({ id: 'g1', status: 'blockiert', blockiert: 'bundestag' })]);
    render(<GameTips />);
    expect(screen.queryByText('tips.ersteBlockadeRoute.title')).toBeNull();
  });
});
