import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, cleanup, screen, within } from '@testing-library/react';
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
