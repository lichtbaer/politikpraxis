import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import { makeState } from '../../core/test-helpers';
import { DEFAULT_CONTENT } from '../../data/defaults/scenarios';
import type { GameState } from '../../core/types';

vi.mock('react-i18next', async (importOriginal) => ({
  ...(await importOriginal<typeof import('react-i18next')>()),
  useTranslation: () => ({ t: (k: string) => k }),
}));
vi.mock('../../store/gameStore', () => ({ useGameStore: vi.fn() }));
vi.mock('../hooks/useGameActions', () => ({ useGameActions: () => ({}) }));
vi.mock('../views/GesetzAgendaView', () => ({ GesetzAgendaView: () => <div data-testid="agenda" /> }));
vi.mock('../views/BundesratView', () => ({ BundesratView: () => null }));
vi.mock('../views/BundestagView', () => ({ BundestagView: () => null }));
vi.mock('../views/HaushaltView', () => ({ HaushaltView: () => null }));
vi.mock('../views/EbeneView', () => ({ EbeneView: () => null }));
vi.mock('../views/MediaView', () => ({ MediaView: () => null }));

import { CenterPanel } from './CenterPanel';
import { useGameStore } from '../../store/gameStore';

function zeige(overrides: Partial<GameState>) {
  const store = { state: { ...makeState(), view: 'agenda', ...overrides }, content: DEFAULT_CONTENT, setView: vi.fn(), complexity: 4 };
  vi.mocked(useGameStore as unknown as (sel: (s: typeof store) => unknown) => unknown).mockImplementation((sel) => sel(store));
  render(<CenterPanel />);
}

afterEach(cleanup);

describe('CenterPanel', () => {
  it.each<[string, Partial<GameState>]>([
    ['Partner-Widerstand', { pendingPartnerWiderstand: { gesetzId: 'x', partnerId: 'gp', intensitaet: 'widerstand', koalitionsMalus: -5 } as unknown as GameState['pendingPartnerWiderstand'] }],
    ['Gegenfinanzierung', { pendingGegenfinanzierung: { gesetzId: 'x', optionen: [], kosten: 5, pkKosten: 10 } as unknown as GameState['pendingGegenfinanzierung'] }],
  ])('lässt die Agenda hinter dem Dialog „%s“ stehen', (_name, pending) => {
    zeige(pending);
    expect(screen.getByRole('dialog')).toBeTruthy();
    expect(screen.getByTestId('agenda')).toBeTruthy();
  });
});
