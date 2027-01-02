import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { useGameStore } from '../../store/gameStore';
import { useContentStore } from '../../store/contentStore';
import { GameSetup } from './GameSetup';
import { GameView } from './GameView';
import { RundeErstellen } from './RundeErstellen';

vi.mock('react-i18next', () => ({
  initReactI18next: { type: '3rdParty', init: () => {} },
  useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'de' } }),
}));
vi.mock('./WahlnachtOnboarding', () => ({ WahlnachtOnboarding: () => <p>Onboarding</p> }));

const zeige = (pfad: string) =>
  render(
    <MemoryRouter initialEntries={[pfad]}>
      <Routes>
        <Route path="/runde" element={<GameSetup moderiert />} />
        <Route path="/runde/neu" element={<RundeErstellen />} />
        <Route path="/setup" element={<GameSetup />} />
        <Route path="/game" element={<GameView />} />
      </Routes>
    </MemoryRouter>,
  );

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  useGameStore.getState().resetGame();
  useContentStore.setState({ loaded: true });
});
afterEach(() => cleanup());

describe('Start über den Link (#563)', () => {
  it('übernimmt die Einstellungen, ohne nach der Stufe zu fragen', () => {
    zeige('/runde?stufe=3&start=4711&halbzeit=1');
    expect(screen.getByText('moderierteRunde.titel')).toBeInTheDocument();
    expect(screen.queryByText('gameSetup.complexityTitle')).toBeNull();
    fireEvent.click(screen.getByText('gameSetup.kandidaturAnnehmen'));
    expect(screen.getByText('Onboarding')).toBeInTheDocument();
    expect(useGameStore.getState()).toMatchObject({
      complexity: 3,
      runde: { stufe: 3, start: 4711, halbzeit: true },
    });
  });

  it('startet bei kaputtem Link keine normale Partie', () => {
    zeige('/runde?stufe=3');
    expect(screen.getByText('moderierteRunde.ungueltigTitel')).toBeInTheDocument();
    expect(screen.queryByText('gameSetup.kandidaturAnnehmen')).toBeNull();
  });

  it('führt nach einem Neuladen zur Runde zurück; ein normaler Start vergisst sie', () => {
    useGameStore.getState().setRunde({ stufe: 2, start: 7, halbzeit: false });
    useGameStore.setState({ runde: null }); // wie nach dem Neuladen: nur sessionStorage bleibt
    zeige('/game');
    expect(screen.getByText('moderierteRunde.titel')).toBeInTheDocument();
    cleanup();
    zeige('/setup');
    fireEvent.click(screen.getByText('gameSetup.kandidaturAnnehmen'));
    expect(sessionStorage.length).toBe(0);
  });
});

describe('Link erstellen', () => {
  it('schreibt alle Einstellungen in den Link', () => {
    zeige('/runde/neu');
    const link = () => screen.getByLabelText<HTMLInputElement>('moderierteRunde.erstellen.linkLabel').value;
    const start = screen.getByLabelText('moderierteRunde.erstellen.startLabel');
    fireEvent.change(start, { target: { value: '12' } });
    expect(link()).toBe(`${window.location.origin}/runde?stufe=2&start=12&halbzeit=1`);
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(screen.getByText('gameSetup.complexity4Title'));
    expect(link()).toMatch(/stufe=4&start=12$/);
    fireEvent.change(start, { target: { value: '0' } });
    expect(link()).toBe('');
    expect(screen.getByText('moderierteRunde.erstellen.kopieren')).toBeDisabled();
  });
});
