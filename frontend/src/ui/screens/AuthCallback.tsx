import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuthStore } from '../../store/authStore';

/**
 * Nach Magic-Link-Redirect: Session per Refresh-Cookie aufbauen. Hat die erste
 * Bestätigung der Adresse ein altes Passwort ersetzt, erst darauf hinweisen.
 */
export function AuthCallback() {
  const { t } = useTranslation('common');
  const navigate = useNavigate();
  const [showNotice, setShowNotice] = useState(false);
  const [params] = useSearchParams();
  const bootstrap = useAuthStore((s) => s.bootstrap);

  useEffect(() => {
    const magic = params.get('magic');
    if (magic !== 'success') {
      navigate('/', { replace: true });
      return;
    }
    void (async () => {
      await bootstrap();
      if (params.get('password') === 'reset') {
        setShowNotice(true);
        return;
      }
      navigate('/', { replace: true });
    })();
  }, [bootstrap, navigate, params]);

  if (showNotice) {
    return (
      <div role="status" style={{ padding: 24, maxWidth: 480, fontFamily: 'var(--sans, sans-serif)', color: 'var(--text2)' }}>
        <p style={{ marginBottom: 16 }}>{t('auth.callbackPasswordDropped')}</p>
        <button type="button" onClick={() => navigate('/', { replace: true })}>
          {t('auth.callbackContinue')}
        </button>
      </div>
    );
  }

  return (
    <div style={{ padding: 24, fontFamily: 'var(--sans, sans-serif)', color: 'var(--text2)' }}>
      {t('auth.callbackLoading')}
    </div>
  );
}
