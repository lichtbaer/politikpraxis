import { useState } from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, within } from '@testing-library/react';
import type { GameState } from '../../../core/types';
import { useUIStore } from '../../../store/uiStore';
import { Nachbesprechung } from './Nachbesprechung';
import type { Notizen } from './Karten';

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

  it('Realitätskarte öffnet den passenden Glossareintrag (#564)', () => {
    useUIStore.getState().setPlayerSettings({ vertiefungImmer: true });
    render(<Huelle state={voll} />);
    klick(`${K}.weiter`);
    klick(`${K}.weiter`);
    klick(`${K}.karte.realitaet.glossar game:glossar.entries.wahlhuerde.term`);
    const dialog = screen.getByRole('dialog');
    expect([...dialog.querySelectorAll('details[open] > summary')].map((s) => s.textContent)).toEqual(['game:glossar.entries.wahlhuerde.term']);
    fireEvent.keyDown(dialog, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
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

describe('Moderierte Runde (#563)', () => {
  const RUNDE = { stufe: 2, start: 4711, halbzeit: false };
  // Der Druckbogen hängt außerhalb direkt am body, daher nur im Kartenbereich suchen
  const karte = () => within(screen.getByRole('region', { name: `${K}.ueberschrift` }));

  it('zeigt immer alle fünf Karten in fester Reihenfolge, auch ohne Inhalt', () => {
    const leer = { month: 5, gesetze: [], eventEntscheidungen: [], moderierteRunde: RUNDE } as unknown as GameState;
    render(<Huelle state={leer} />);
    expect(karte().queryByRole('button', { name: `${K}.ueberspringen` })).toBeNull();
    for (const [i, name] of ['legislatur', 'entscheidungen', 'realitaet', 'sichten', 'wertung'].entries()) {
      expect(karte().getByRole('heading', { level: 2 })).toHaveTextContent(`${K}.karte.${name}.titel`);
      if (i < 4) fireEvent.click(karte().getByRole('button', { name: `${K}.weiter` }));
    }
    expect(karte().queryByRole('checkbox')).toBeNull();
  });

  it('druckt alle fünf Karten samt Notizen und räumt danach auf', () => {
    const drucken = vi.spyOn(window, 'print').mockImplementation(() => {});
    const { unmount } = render(<Huelle state={{ ...voll, moderierteRunde: RUNDE }} />);
    fireEvent.click(karte().getByRole('button', { name: `${K}.weiter` }));
    fireEvent.change(karte().getByRole('textbox'), { target: { value: 'Meine Gründe' } });
    for (let i = 0; i < 3; i++) fireEvent.click(karte().getByRole('button', { name: `${K}.weiter` }));

    const bogen = document.querySelector<HTMLElement>('body > .druckbogen')!;
    expect(within(bogen).getAllByRole('heading', { level: 2 })).toHaveLength(5);
    expect(bogen).toHaveTextContent('Meine Gründe');
    expect(bogen.querySelector('textarea, details, button')).toBeNull();
    fireEvent.click(karte().getByRole('button', { name: 'game:moderierteRunde.drucken' }));
    expect(drucken).toHaveBeenCalledOnce();

    unmount();
    expect(document.body).not.toHaveClass('druckansicht');
  });

  it('ohne Runde gibt es keinen Druckbogen', () => {
    render(<Huelle state={voll} />);
    expect(document.querySelector('.druckbogen')).toBeNull();
  });
});
