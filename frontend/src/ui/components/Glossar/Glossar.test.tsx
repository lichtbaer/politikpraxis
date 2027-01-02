import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, within } from '@testing-library/react';
import { GLOSSAR } from '../../../data/glossar';
import { Glossar } from './Glossar';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));

const E = 'game:glossar.entries';
const eintrag = (key: string) => screen.getByText(`${E}.${key}.term`).closest('details')!;
const eintraege = () => document.querySelectorAll('details');

afterEach(() => cleanup());

describe('Glossar (#564)', () => {
  it('zeigt alle Begriffe zugeklappt und setzt den Fokus in die Suche', () => {
    render(<Glossar onClose={() => {}} />);
    expect(eintraege()).toHaveLength(GLOSSAR.length);
    expect(document.querySelectorAll('details[open]')).toHaveLength(0);
    expect(screen.getByRole('searchbox')).toHaveFocus();
  });

  it('öffnet mit startKey genau diesen Eintrag und fokussiert ihn, die übrigen bleiben erreichbar', () => {
    render(<Glossar startKey="schuldenbremse" onClose={() => {}} />);
    expect([...document.querySelectorAll('details[open]')]).toEqual([eintrag('schuldenbremse')]);
    expect(screen.getByText(`${E}.schuldenbremse.term`)).toHaveFocus();
    expect(eintraege()).toHaveLength(GLOSSAR.length);
  });

  it('verlinkt Quellen und kennzeichnet reine Spielbegriffe', () => {
    render(<Glossar onClose={() => {}} />);
    const links = within(eintrag('schuldenbremse')).getAllByRole('link', { hidden: true });
    expect(links.map((a) => a.getAttribute('href'))).toEqual([
      'https://www.gesetze-im-internet.de/gg/art_109.html',
      'https://www.gesetze-im-internet.de/gg/art_115.html',
    ]);
    expect(within(eintrag('pk')).getByText('game:glossar.spielbegriff')).toBeInTheDocument();
  });

  it('sucht, filtert und meldet leere Treffer', () => {
    render(<Glossar onClose={() => {}} />);
    const suche = screen.getByRole('searchbox');
    fireEvent.change(suche, { target: { value: 'gini.term' } });
    expect(eintraege()).toHaveLength(1);
    expect(eintrag('gini').open).toBe(true);
    fireEvent.change(suche, { target: { value: 'xyz' } });
    expect(screen.getByText('game:glossar.keineTreffer')).toBeInTheDocument();
    fireEvent.change(suche, { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: 'game:glossar.categories.organe' }));
    expect(eintraege()).toHaveLength(GLOSSAR.filter((e) => e.kategorie === 'organe').length);
  });
});
