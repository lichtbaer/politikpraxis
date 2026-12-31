import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';

const bootstrap = vi.hoisted(() => vi.fn(() => Promise.resolve()));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));
vi.mock('../../store/authStore', () => ({
  useAuthStore: (select: (s: { bootstrap: typeof bootstrap }) => unknown) => select({ bootstrap }),
}));

import { AuthCallback } from './AuthCallback';

function renderAt(url: string) {
  return render(
    <MemoryRouter initialEntries={[url]}>
      <Routes>
        <Route path="/auth/callback" element={<AuthCallback />} />
        <Route path="/" element={<p>Startseite</p>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('AuthCallback', () => {
  beforeEach(() => {
    bootstrap.mockClear();
  });
  afterEach(cleanup);

  it('leitet nach der Anmeldung direkt weiter', async () => {
    renderAt('/auth/callback?magic=success');
    await waitFor(() => expect(screen.getByText('Startseite')).toBeTruthy());
    expect(bootstrap).toHaveBeenCalledOnce();
  });

  it('zeigt vor dem Weiterleiten den Hinweis zum Passwort', async () => {
    renderAt('/auth/callback?magic=success&password=reset');
    await waitFor(() => expect(screen.getByText('auth.callbackPasswordDropped')).toBeTruthy());
    fireEvent.click(screen.getByText('auth.callbackContinue'));
    expect(screen.getByText('Startseite')).toBeTruthy();
  });

  it('meldet ohne Erfolgsparameter nicht an', async () => {
    renderAt('/auth/callback');
    await waitFor(() => expect(screen.getByText('Startseite')).toBeTruthy());
    expect(bootstrap).not.toHaveBeenCalled();
  });
});
