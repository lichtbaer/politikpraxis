import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, cleanup, screen, within, fireEvent } from '@testing-library/react';
import type { Law } from '../../../core/types';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (k: string) => k }),
  initReactI18next: { type: '3rdParty', init: () => {} },
}));
vi.mock('../VorbereitungModal/VorbereitungModal', () => ({ VorbereitungModal: () => null }));
vi.mock('../FramingModal/FramingModal', () => ({ FramingModal: () => null }));
vi.mock('../ConfirmDialog/ConfirmDialog', () => ({ ConfirmDialog: () => null }));

import { AgendaCardActions } from './AgendaCardActions';

function blockedLaw(overrides: Partial<Law> = {}): Law {
  return {
    id: 'g1', titel: 'G', kurz: 'G', desc: '', tags: ['bund', 'kommunen'],
    politikfeldId: 'digital_infrastruktur', status: 'blockiert', ja: 40, nein: 60,
    effekte: { zf: 1 }, lag: 2, expanded: true, route: null, rprog: 0, rdur: 0,
    blockiert: 'bundesrat', ...overrides,
  };
}

const actions = {
  einbringen: vi.fn(), einbringenMitFraming: vi.fn(), lobbying: vi.fn(), abstimmen: vi.fn(),
  setView: vi.fn(), startRoute: vi.fn(), vermittlungsausschuss: vi.fn(), ueberstimmeBReinspruch: vi.fn(),
  verfassungskompromiss: vi.fn(),
};

function renderActions(law: Law, empfohleneRoute: 'eu' | 'land' | 'kommune' | null = null) {
  return render(
    <AgendaCardActions
      law={law} pk={100} complexity={4} canEinbringen={false} canLobbying={false}
      einbringenTooltip="" lobbyingTooltip="" geschaetztePkKosten={0} hasFraming={false}
      routeErfolgschancen={{ land: 0.6, eu: 0.55 }} empfohleneRoute={empfohleneRoute} actions={actions}
    />,
  );
}

function routeRow(routeKey: string): HTMLElement {
  return screen.getByText(routeKey).closest('tr') as HTMLElement;
}

describe('AgendaCardActions: Ausweichrouten', () => {
  afterEach(cleanup);

  it('zeigt Wirkung und Erfolgschance je Route', () => {
    renderActions(blockedLaw());
    expect(within(routeRow('game:routes.kommune')).getByText('45 %')).toBeTruthy();
    expect(within(routeRow('game:routes.kommune')).getByText('game:agenda.routeErfolgSicher')).toBeTruthy();
    expect(within(routeRow('game:routes.land')).getByText('70 %')).toBeTruthy();
    expect(within(routeRow('game:routes.land')).getByText('60 %')).toBeTruthy();
    expect(within(routeRow('game:routes.eu')).getByText('100 %')).toBeTruthy();
    expect(within(routeRow('game:routes.eu')).getByText('55 %')).toBeTruthy();
  });

  it('zeigt die Kosten für den Bundeshaushalt je Route', () => {
    renderActions(blockedLaw({ kosten_laufend: 4 }));
    expect(within(routeRow('game:routes.kommune')).getByText('game:agenda.routeHaushaltJahr')).toBeTruthy();
    cleanup();
    renderActions(blockedLaw());
    expect(within(routeRow('game:routes.kommune')).getByText('game:agenda.routeHaushaltKeine')).toBeTruthy();
  });

  it('Städtebündnis aktiv bei kommunal passendem Gesetz', () => {
    renderActions(blockedLaw());
    const btn = within(routeRow('game:routes.kommune')).getByRole('button') as HTMLButtonElement;
    expect(btn.disabled).toBe(false);
  });

  it('Städtebündnis deaktiviert mit sichtbarem Grund bei unpassendem Gesetz', () => {
    renderActions(blockedLaw({ tags: ['bund'], politikfeldId: 'wirtschaft_finanzen' }));
    const row = routeRow('game:routes.kommune');
    expect((within(row).getByRole('button') as HTMLButtonElement).disabled).toBe(true);
    expect(within(row).getByText('game:agenda.routeGesperrt.keinKommunalBezug')).toBeTruthy();
    // Andere Routen bleiben verfügbar
    expect((within(routeRow('game:routes.land')).getByRole('button') as HTMLButtonElement).disabled).toBe(false);
  });

  it('#281: markiert genau die vom Berater-Memo empfohlene Route', () => {
    renderActions(blockedLaw(), 'kommune');
    expect(within(routeRow('game:routes.kommune')).getByText('game:agenda.routeEmpfohlen')).toBeTruthy();
    expect(screen.getAllByText('game:agenda.routeEmpfohlen')).toHaveLength(1);
  });

  it('#281: ohne Empfehlung keine Markierung', () => {
    renderActions(blockedLaw());
    expect(screen.queryByText('game:agenda.routeEmpfohlen')).toBeNull();
  });
});

describe('AgendaCardActions: Verfassungskompromiss (#528)', () => {
  afterEach(cleanup);

  it('zeigt bei einer GG-Änderung im Entwurf die drei Kompromisse', () => {
    renderActions(blockedLaw({ id: 'schuldenbremse_reform', status: 'entwurf', blockiert: null }));
    const box = screen.getByTestId('verfassungskompromiss');
    expect(within(box).getByText('game:verfassungskompromiss.hinweis')).toBeTruthy();
    expect(within(box).getAllByRole('button')).toHaveLength(3);
  });

  it('zeigt nach der Einigung nur den vereinbarten Kompromiss', () => {
    renderActions(blockedLaw({
      id: 'schuldenbremse_reform', status: 'eingebracht', blockiert: null, verfassungsKompromiss: 'laenderanteil',
    }));
    const box = screen.getByTestId('verfassungskompromiss');
    expect(within(box).getByText('game:verfassungskompromiss.vereinbart')).toBeTruthy();
    expect(within(box).queryAllByRole('button')).toHaveLength(0);
  });

  it('kein Kompromiss-Block bei einfachen Gesetzen', () => {
    renderActions(blockedLaw({ status: 'entwurf', blockiert: null }));
    expect(screen.queryByTestId('verfassungskompromiss')).toBeNull();
  });
});

describe('AgendaCardActions: EU-Rechtsform (#462)', () => {
  afterEach(() => {
    cleanup();
    actions.startRoute.mockClear();
  });

  const euBewertungen = {
    richtlinie: { pkKosten: 28, dauer: 8, erfolgschance: 0.6, umsetzungsMonate: 4 },
    verordnung: { pkKosten: 28, dauer: 8, erfolgschance: 0.45, umsetzungsMonate: 0 },
  };

  function renderMitEU() {
    return render(
      <AgendaCardActions
        law={blockedLaw()} pk={100} complexity={4} canEinbringen={false} canLobbying={false}
        einbringenTooltip="" lobbyingTooltip="" geschaetztePkKosten={0} hasFraming={false}
        routeErfolgschancen={{ land: 0.6, eu: 0.6 }} euBewertungen={euBewertungen}
        empfohleneRoute={null} actions={actions}
      />,
    );
  }

  it('Richtlinie ist vorausgewählt und zeigt Umsetzungszeit und Erfolgschance', () => {
    renderMitEU();
    const row = routeRow('game:routes.eu');
    expect(within(row).getByRole('radio', { name: 'game:euRechtsform.richtlinie' }).getAttribute('aria-checked')).toBe('true');
    expect(within(row).getByText('8 + 4')).toBeTruthy();
    expect(within(row).getByText('60 %')).toBeTruthy();
    expect(within(row).getByRole('radio', { name: 'game:euRechtsform.richtlinie' }).getAttribute('title'))
      .toBe('game:euRechtsform.richtlinieTooltip');
  });

  it('Wahl der Verordnung ändert Werte und startet die Route mit dieser Rechtsform', () => {
    renderMitEU();
    const row = routeRow('game:routes.eu');
    fireEvent.click(within(row).getByRole('radio', { name: 'game:euRechtsform.verordnung' }));
    expect(within(row).getByText('45 %')).toBeTruthy();
    expect(within(row).queryByText('8 + 4')).toBeNull();
    fireEvent.click(within(row).getByRole('button', { name: 'game:agenda.routeStarten' }));
    expect(actions.startRoute).toHaveBeenCalledWith('g1', 'eu', 'verordnung');
  });

  it('Start mit Richtlinie übergibt die Richtlinie', () => {
    renderMitEU();
    fireEvent.click(within(routeRow('game:routes.eu')).getByRole('button', { name: 'game:agenda.routeStarten' }));
    expect(actions.startRoute).toHaveBeenCalledWith('g1', 'eu', 'richtlinie');
  });
});
