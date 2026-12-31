import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (k: string, defaultOrOpts?: string | object, _opts?: object): string => {
      if (typeof defaultOrOpts === 'string') return defaultOrOpts;
      return k;
    },
  }),
}));
vi.mock('react-router-dom', () => ({ useNavigate: vi.fn() }));
vi.mock('../../store/gameStore', () => ({ useGameStore: vi.fn() }));
vi.mock('../../store/authStore', () => ({ useAuthStore: vi.fn() }));
vi.mock('../../store/contentStore', () => ({ useContentStore: vi.fn() }));
vi.mock('../../store/uiStore', () => ({ useUIStore: vi.fn() }));
vi.mock('../../services/stats', () => ({
  postGameStats: vi.fn(() => Promise.resolve({ id: 'stat-1' })),
  fetchCommunityStats: vi.fn(() => Promise.resolve(null)),
  getOrCreateStatsSessionId: vi.fn(() => 'session-test'),
}));
vi.mock('../../core/auswertung', () => ({
  berechneMilieuBilanz: vi.fn(() => ({ gewinner: [], verlierer: [] })),
  berechneTitel: vi.fn(() => 'Kanzler der Mitte'),
  berechneTop3Gesetze: vi.fn(() => []),
  berechneTopPolitikfeld: vi.fn(() => null),
}));
vi.mock('../../core/systems/koalition', () => ({
  getKoalitionspartner: vi.fn(() => null),
}));
vi.mock('../../core/systems/achievements', () => ({
  checkAchievements: vi.fn(),
  getAllAchievements: vi.fn(() => []),
}));
vi.mock('../components/UserTestFeedbackModal/UserTestFeedbackModal', () => ({
  UserTestFeedbackModal: () => null,
}));
vi.mock('../../config/playtest', () => ({ PLAYTEST_CONFIG: { enabled: false } }));

import { SpielauswertungScreen } from './SpielauswertungScreen';
import { useGameStore } from '../../store/gameStore';
import { useAuthStore } from '../../store/authStore';
import { useContentStore } from '../../store/contentStore';
import { useUIStore } from '../../store/uiStore';
import { useNavigate } from 'react-router-dom';
import { postGameStats } from '../../services/stats';

const mockResetGame = vi.fn();
const mockNavigate = vi.fn();

const baseState = {
  gesetze: [],
  kpi: { al: 5.2, gi: 28.0 },
  haushalt: { saldo: -5.0 },
  haushaltSaldoHistory: [],
  medienKlima: 50,
  skandaleGesamt: 0,
  pkVerbrauchtGesamt: 0,
  month: 48,
  firedEvents: [],
  wahlUeberHuerde: null,
  koalitionspartner: null,
  spielziel: null,
};

function setupMocks(
  overrides: { gewonnen?: boolean; state?: Record<string, unknown>; complexity?: number } = {},
) {
  const gs = {
    state: { ...baseState, ...overrides.state },
    complexity: overrides.complexity ?? 1,
    spielerPartei: { id: 'sdp', kuerzel: 'SDP', farbe: '#e3000f', name: 'SDP' },
    content: { laws: [], koalitionsZiele: [] },
    resetGame: mockResetGame,
  };
  (vi.mocked(useGameStore) as ReturnType<typeof vi.fn>).mockImplementation(
    (sel?: (s: typeof gs) => unknown) => (sel ? sel(gs) : gs),
  );
  (vi.mocked(useAuthStore) as ReturnType<typeof vi.fn>).mockImplementation(
    (sel?: (s: { isLoggedIn: boolean; accessToken: null }) => unknown) => {
      const s = { isLoggedIn: false, accessToken: null };
      return sel ? sel(s) : s;
    },
  );
  (vi.mocked(useContentStore) as ReturnType<typeof vi.fn>).mockImplementation(
    (sel?: (s: { milieus: unknown[] }) => unknown) => {
      const s: { milieus: unknown[] } = { milieus: [] };
      return sel ? sel(s) : s;
    },
  );
  (vi.mocked(useUIStore) as ReturnType<typeof vi.fn>).mockImplementation(
    (sel?: (s: { showToast: () => void }) => unknown) => {
      const s = { showToast: vi.fn() };
      return sel ? sel(s) : s;
    },
  );
  vi.mocked(useNavigate).mockReturnValue(mockNavigate);
  return overrides;
}

const defaultProps = { wahlergebnis: 42.5, gewonnen: true, threshold: 40 };

afterEach(() => cleanup());

beforeEach(() => {
  vi.clearAllMocks();
  setupMocks();
});

describe('SpielauswertungScreen — Rendering', () => {
  it('rendert ohne Crash', () => {
    render(<SpielauswertungScreen {...defaultProps} />);
    expect(document.body).toBeInTheDocument();
  });

  it('zeigt den Kanzler-Titel', () => {
    render(<SpielauswertungScreen {...defaultProps} />);
    expect(screen.getByText('Kanzler der Mitte')).toBeInTheDocument();
  });

  it('zeigt nur die Note aus dem Spielziel', () => {
    setupMocks({ state: { spielziel: { gesamtpunkte: 70, gesamtnote: 'B', wahlbonus: 0 } } });
    render(<SpielauswertungScreen {...defaultProps} />);
    expect(screen.getByText('B')).toBeInTheDocument();
  });

  it('ohne Spielziel (vorzeitiges Ende): keine Note, sondern eine Erklärung (#561)', () => {
    render(<SpielauswertungScreen {...defaultProps} gewonnen={false} vorzeitigesEnde />);
    expect(screen.queryByText(/^[A-F]$/)).not.toBeInTheDocument();
    expect(screen.getByText(/Keine Gesamtnote/)).toBeInTheDocument();
  });

  it('zeigt Bilanz-Werte (Gesetze beschlossen/gescheitert)', () => {
    render(<SpielauswertungScreen {...defaultProps} />);
    expect(screen.getByText('Gesetze beschlossen')).toBeInTheDocument();
    expect(screen.getByText('Gesetze gescheitert')).toBeInTheDocument();
  });

  it('zeigt Haushalt-KPI (Arbeitslosigkeit)', () => {
    render(<SpielauswertungScreen {...defaultProps} />);
    expect(screen.getByText('Arbeitslosigkeit')).toBeInTheDocument();
  });
});

describe('SpielauswertungScreen — Grund für eine verfehlte Legislatur (#267)', () => {
  const spielziel = {
    gesamtpunkte: 70,
    gesamtnote: 'B',
    bilanzPunkte: 70,
    agendaPunkte: 58,
    urteilPunkte: 60,
    wahlbonus: 1,
    agendaSpielerErfuellt: 1,
    agendaSpielerGesamt: 2,
    agendaKoalitionErfuellt: 0,
    agendaKoalitionGesamt: 0,
    beschlosseneGesetzeUrteil: 6,
  };
  const verloren = { ...defaultProps, gewonnen: false };

  it('Stufe 1: nennt die unerfüllte Agenda', () => {
    setupMocks({ state: { spielziel }, complexity: 1 });
    render(<SpielauswertungScreen {...verloren} />);
    expect(screen.getByText('game:auswertung.legislaturErfolgNeinAgenda')).toBeInTheDocument();
  });

  it('ohne beschlossenes Gesetz: nennt das fehlende Gesetz', () => {
    setupMocks({ state: { spielziel: { ...spielziel, beschlosseneGesetzeUrteil: 0 } }, complexity: 2 });
    render(<SpielauswertungScreen {...verloren} />);
    expect(screen.getByText('game:auswertung.legislaturErfolgNeinOhneGesetz')).toBeInTheDocument();
  });

  it('ab Stufe 2: die Agenda allein ist kein Grund — allgemeiner Text', () => {
    setupMocks({ state: { spielziel: { ...spielziel, gesamtpunkte: 30 } }, complexity: 2 });
    render(<SpielauswertungScreen {...verloren} />);
    expect(screen.getByText('game:auswertung.legislaturErfolgNein')).toBeInTheDocument();
  });
});

describe('SpielauswertungScreen — Wahl als Bonus und Malus', () => {
  const basis = {
    gesamtpunkte: 55,
    gesamtnote: 'C',
    bilanzPunkte: 60,
    agendaPunkte: 58,
    urteilPunkte: 60,
    agendaSpielerErfuellt: 2,
    agendaSpielerGesamt: 2,
    agendaKoalitionErfuellt: 0,
    agendaKoalitionGesamt: 0,
    beschlosseneGesetzeUrteil: 6,
  };

  it('positiver Wert: als Wahlbonus mit Plus', () => {
    setupMocks({ state: { spielziel: { ...basis, wahlbonus: 7.5 } }, complexity: 2 });
    render(<SpielauswertungScreen {...defaultProps} />);
    expect(screen.getByText(/^Wahlbonus: \+7\.5$/)).toBeInTheDocument();
  });

  it('negativer Wert: als Wahlmalus mit Minus', () => {
    setupMocks({ state: { spielziel: { ...basis, wahlbonus: -12 } }, complexity: 2 });
    render(<SpielauswertungScreen {...defaultProps} />);
    expect(screen.getByText(/^Wahlmalus: −12\.0$/)).toBeInTheDocument();
    expect(screen.queryByText(/^Wahlbonus:/)).not.toBeInTheDocument();
  });
});

describe('SpielauswertungScreen — vorzeitiges Spielende (#482)', () => {
  it('ohne Wahl: kein Wahlergebnis-/Wahlhürden-Block', () => {
    render(<SpielauswertungScreen {...defaultProps} gewonnen={false} vorzeitigesEnde />);
    expect(screen.queryByText('Wahlergebnis')).not.toBeInTheDocument();
    expect(screen.queryByText('game:auswertung.wahlHuerdeJa')).not.toBeInTheDocument();
    expect(screen.queryByText('game:auswertung.wahlHuerdeNein')).not.toBeInTheDocument();
    // Koalitionspartner bleibt sichtbar (im Bilanz-Block)
    expect(screen.getByText('Koalition: {{partner}}')).toBeInTheDocument();
    // Restliche Auswertung bleibt
    expect(screen.getByText('Gesetze beschlossen')).toBeInTheDocument();
  });

  it('ohne Wahl: keine Parteien-Hochrechnung (auch ab Stufe 3)', () => {
    setupMocks({ complexity: 4 });
    render(<SpielauswertungScreen {...defaultProps} gewonnen={false} vorzeitigesEnde />);
    expect(screen.queryByText('Wahlnacht: Parteien-Ergebnis')).not.toBeInTheDocument();
  });

  it('reguläres Ende (Default): Wahlergebnis-Block wie bisher', () => {
    render(<SpielauswertungScreen {...defaultProps} />);
    expect(screen.getByText('Wahlergebnis')).toBeInTheDocument();
    expect(screen.getByText('game:auswertung.wahlHuerdeJa')).toBeInTheDocument();
  });
});

describe('SpielauswertungScreen — Aktionsbuttons', () => {
  it('zeigt "Neues Spiel"-Button', () => {
    render(<SpielauswertungScreen {...defaultProps} />);
    expect(screen.getByText('Neues Spiel')).toBeInTheDocument();
  });

  it('"Neues Spiel" ruft resetGame() auf und navigiert zu /setup', async () => {
    render(<SpielauswertungScreen {...defaultProps} />);
    fireEvent.click(screen.getByText('Neues Spiel'));

    await waitFor(() => {
      expect(mockResetGame).toHaveBeenCalled();
      expect(mockNavigate).toHaveBeenCalledWith('/setup');
    });
  });

  it('"Zum Hauptmenü" navigiert zu /', async () => {
    render(<SpielauswertungScreen {...defaultProps} />);
    fireEvent.click(screen.getByText('Zum Hauptmenü'));

    await waitFor(() => {
      expect(mockNavigate).toHaveBeenCalledWith('/');
    });
  });

  it('zeigt keinen "Auswertung speichern"-Button wenn nicht eingeloggt', () => {
    render(<SpielauswertungScreen {...defaultProps} />);
    expect(screen.queryByText('Auswertung speichern')).not.toBeInTheDocument();
  });
});

describe('SpielauswertungScreen — postGameStats nicht sofort', () => {
  it('postGameStats wird nicht ohne optIn aufgerufen (kein useEffect-Trigger)', () => {
    render(<SpielauswertungScreen {...defaultProps} />);
    expect(vi.mocked(postGameStats)).not.toHaveBeenCalled();
  });
});

describe('SpielauswertungScreen — moderierte Runde (#563)', () => {
  it('überträgt nichts und führt zur selben Runde zurück', async () => {
    setupMocks({ state: { moderierteRunde: { stufe: 2, start: 7, halbzeit: true } } });
    render(<SpielauswertungScreen {...defaultProps} />);
    expect(screen.queryByRole('checkbox')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'game:moderierteRunde.nochmal' }));
    await waitFor(() => expect(mockNavigate).toHaveBeenCalledWith('/runde?stufe=2&start=7&halbzeit=1'));
    fireEvent.click(screen.getByRole('button', { name: 'Zum Hauptmenü' }));
    await waitFor(() => expect(mockNavigate).toHaveBeenCalledWith('/'));
    expect(postGameStats).not.toHaveBeenCalled();
  });
});
