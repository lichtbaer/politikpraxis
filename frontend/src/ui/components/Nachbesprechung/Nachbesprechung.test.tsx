import { useState } from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import type { GameState } from '../../../core/types';
import { useUIStore } from '../../../store/uiStore';
import { Nachbesprechung, type Notizen } from './Nachbesprechung';

vi.mock('react-i18next', () => ({
  initReactI18next: { type: '3rdParty', init: () => {} },
  useTranslation: () => ({
    t: (k: string, p?: Record<string, unknown>) => (p ? `${k} ${Object.values(p).join(' ')}` : k),
  }),
}));

const K = 'game:nachbesprechung';
const voll = {
  month: 48,
  spielendeGrund: 'legislatur',
  wahlergebnis: 40,
  gesetze: [{
    id: 'a', titel: 'Testgesetz', kurz: 'TG', status: 'beschlossen', route: null, blockiert: null,
    urteil_perspektiven: [{ stimme: 'umwelt', haltung: 'positiv', text: 'Gut' }, { stimme: 'recht', haltung: 'kritisch', text: 'Nein' }],
  }],
  urteilVerlauf: { a: { blockaden: 0, beschlossenMonat: 12 } },
  eventEntscheidungen: [
    { monat: 7, eventId: 'streik', namespace: 'events', titel: '', optionIndex: 1, option: '' },
  ],
} as unknown as GameState;

const onWeiter = vi.fn();
function Huelle({ state }: { state: GameState }) {
  const [notizen, setNotizen] = useState<Notizen>({});
  return <Nachbesprechung state={state} notizen={notizen} onNotizen={setNotizen} onWeiter={onWeiter} />;
}
const klick = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
const titel = () => screen.getByRole('heading', { level: 2 });

beforeEach(() => {
  onWeiter.mockClear();
  localStorage.clear();
  useUIStore.getState().setPlayerSettings({ vertiefungImmer: false });
});
afterEach(() => cleanup());

describe('Nachbesprechung (#562)', () => {
  it('Schicht 1: zwei Karten, danach zur Auswertung', () => {
    render(<Huelle state={voll} />);
    expect(titel()).toHaveTextContent(`${K}.karte.legislatur.titel`);
    expect(screen.getByText(`${K}.fortschritt 1 2`)).toBeInTheDocument();
    klick(`${K}.weiter`);
    expect(titel()).toHaveTextContent(`${K}.karte.wertung.titel`);
    klick(`${K}.zurAuswertung`);
    expect(onWeiter).toHaveBeenCalledOnce();
  });

  it('ist ab der ersten Karte überspringbar', () => {
    render(<Huelle state={voll} />);
    klick(`${K}.ueberspringen`);
    expect(onWeiter).toHaveBeenCalledOnce();
  });

  it('Vertiefung auf Knopfdruck: drei weitere Karten, Fokus auf der Überschrift', () => {
    render(<Huelle state={voll} />);
    klick(`${K}.weiter`);
    klick(`${K}.vertiefen 3`);
    expect(titel()).toHaveTextContent(`${K}.karte.entscheidungen.titel`);
    expect(titel()).toHaveFocus();
    // Leere Protokolltexte kommen aus der Übersetzung des Ereignisses
    expect(screen.getByText(/game:events\.streik\.choices\.1\.label/)).toBeInTheDocument();
    klick(`${K}.weiter`);
    for (const link of screen.getAllByRole('link')) expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    klick(`${K}.weiter`);
    expect(screen.getByText('Gut')).toBeInTheDocument();
    expect(screen.getByText('Nein')).toBeInTheDocument();
  });

  it('Notizen überstehen den Kartenwechsel und landen nicht im Browser-Speicher', () => {
    render(<Huelle state={voll} />);
    klick(`${K}.weiter`);
    klick(`${K}.vertiefen 3`);
    const feld = () => screen.getByLabelText(`${K}.karte.entscheidungen.notizLabel`);
    fireEvent.change(feld(), { target: { value: 'geheim' } });
    klick(`${K}.weiter`);
    klick(`${K}.zurueck`);
    expect(feld()).toHaveValue('geheim');
    expect(JSON.stringify({ ...localStorage })).not.toContain('geheim');
  });

  it('dauerhafte Einstellung: alle fünf Karten, Wertung zuletzt', () => {
    useUIStore.getState().setPlayerSettings({ vertiefungImmer: true });
    render(<Huelle state={voll} />);
    expect(screen.getByText(`${K}.fortschritt 1 5`)).toBeInTheDocument();
    for (let i = 0; i < 4; i++) klick(`${K}.weiter`);
    expect(titel()).toHaveTextContent(`${K}.karte.wertung.titel`);
  });

  it('leere Partie: keine Vertiefung angeboten', () => {
    render(<Huelle state={{ month: 5, gesetze: [] } as unknown as GameState} />);
    expect(screen.getByText(`${K}.karte.legislatur.leer`)).toBeInTheDocument();
    klick(`${K}.weiter`);
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /vertiefen/ })).not.toBeInTheDocument();
  });
});
