import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (k: string, opts?: Record<string, unknown>): string =>
      opts && Object.keys(opts).length > 0 ? `${k}:${JSON.stringify(opts)}` : k,
  }),
}));

import { UrteilPerspektivenListe, UrteilTeilpunkteListe } from './UrteilAuswertung';
import type { Law, UrteilDetail } from '../../../core/types';

afterEach(cleanup);

const law = (over: Partial<Law>): Law => ({
  id: 'g1',
  titel: 'Mindestlohngesetz',
  kurz: 'ML',
  desc: '',
  tags: ['bund'],
  status: 'beschlossen',
  ja: 60,
  nein: 40,
  effekte: {},
  lag: 3,
  expanded: false,
  route: null,
  rprog: 0,
  rdur: 0,
  blockiert: null,
  ...over,
});

const detail: UrteilDetail = {
  wirksamEingetreten: 4,
  gesetze: 5,
  finanzierung: 10.5,
  schuldenbremse: 6,
  verfassung: 5,
  gekippt: 0,
  glattBeschlossen: 3,
  agendaTreu: 2,
  aussagekraft: 1,
};

describe('UrteilTeilpunkteListe', () => {
  it('zeigt alle vier Kriterien mit Punkten und Erklärung', () => {
    render(
      <UrteilTeilpunkteListe
        teilpunkte={{ wirksamkeit: 18, soliditaet: 21.5, legitimation: 20, kohaerenz: 12 }}
        detail={detail}
      />,
    );
    for (const k of ['wirksamkeit', 'soliditaet', 'legitimation', 'kohaerenz']) {
      expect(screen.getByText(`urteil.kriterium.${k}`)).toBeTruthy();
    }
    expect(screen.getByText(/urteil\.erklaerungKriterium\.wirksamkeit.*"eingetreten":4/)).toBeTruthy();
    expect(screen.getAllByRole('progressbar')).toHaveLength(4);
    expect(screen.queryByText(/urteil\.aussagekraft/)).toBeNull();
  });

  it('weist auf gedämpfte Aussagekraft bei wenigen Gesetzen hin', () => {
    render(
      <UrteilTeilpunkteListe
        teilpunkte={{ wirksamkeit: 8, soliditaet: 12, legitimation: 12, kohaerenz: 10 }}
        detail={{ ...detail, gesetze: 1, aussagekraft: 0.5 }}
      />,
    );
    expect(screen.getByText(/urteil\.aussagekraft/)).toBeTruthy();
  });

  it('zeigt Rohsumme mit Staffelungs-Hinweis, Altstände ohne; keine Haushaltsdämpfung mehr (#526)', () => {
    const { unmount } = render(
      <UrteilTeilpunkteListe
        teilpunkte={{ wirksamkeit: 18, soliditaet: 10, legitimation: 20, kohaerenz: 12 }}
        detail={{ ...detail, summe: 60, haushaltsFaktor: 0.5 }}
      />,
    );
    expect(screen.getByTestId('urteil-staffelung')).toBeTruthy();
    expect(screen.queryByText(/urteil\.haushaltslage/)).toBeNull();
    unmount();
    render(
      <UrteilTeilpunkteListe
        teilpunkte={{ wirksamkeit: 18, soliditaet: 10, legitimation: 20, kohaerenz: 12 }}
        detail={detail}
      />,
    );
    expect(screen.queryByTestId('urteil-staffelung')).toBeNull();
    expect(screen.queryByText(/urteil\.haushaltslage/)).toBeNull();
  });
});

describe('UrteilPerspektivenListe', () => {
  it('zeigt Stimme, Haltung (Icon + Text) und Text sowie den Hinweis, dass Stimmen nicht zählen', () => {
    render(
      <UrteilPerspektivenListe
        gesetze={[
          law({
            urteil_perspektiven: [
              { stimme: 'arbeitnehmer', haltung: 'positiv', text: 'Mehr Kaufkraft.' },
              { stimme: 'arbeitgeber', haltung: 'kritisch', text: 'Höhere Kosten.' },
            ],
          }),
          law({ id: 'g2', titel: 'Ohne Stimmen' }),
        ]}
      />,
    );
    expect(screen.getByText('urteil.perspektivenHinweis')).toBeTruthy();
    expect(screen.getByText('Mindestlohngesetz')).toBeTruthy();
    expect(screen.queryByText('Ohne Stimmen')).toBeNull();
    expect(screen.getByText('urteil.stimme.arbeitnehmer')).toBeTruthy();
    expect(screen.getByText(/urteil\.haltung\.positiv/)).toBeTruthy();
    expect(screen.getByText(/urteil\.haltung\.kritisch/)).toBeTruthy();
    expect(screen.getByText('▲')).toBeTruthy();
    expect(screen.getByText('Höhere Kosten.')).toBeTruthy();
  });

  it('Hinweis, wenn keine Stimmen hinterlegt sind', () => {
    render(<UrteilPerspektivenListe gesetze={[law({})]} />);
    expect(screen.getByText('urteil.keinePerspektiven')).toBeTruthy();
  });
});
