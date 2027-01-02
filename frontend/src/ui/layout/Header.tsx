import { useCallback, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useTranslation } from 'react-i18next';
import { useGameStore } from '../../store/gameStore';
import { useAuthStore } from '../../store/authStore';
import { useUIStore } from '../../store/uiStore';
import { upsertSaveSlot } from '../../services/saves';
import { saveGame } from '../../services/localStorageSave';
import { useGameActions } from '../hooks/useGameActions';
import { featureActive } from '../../core/systems/features';
import { berechnePkRegen } from '../../core/constants';
import { PLAYTEST_CONFIG } from '../../config/playtest';
import { PressemitteilungModal } from '../components/PressemitteilungModal/PressemitteilungModal';
import { Glossar } from '../components/Glossar/Glossar';
import { Erklaerung } from '../components/Erklaerung/Erklaerung';
import { LoginModal } from '../components/LoginModal/LoginModal';
import { UserTestFeedbackModal } from '../components/UserTestFeedbackModal/UserTestFeedbackModal';
import type { SpeedLevel } from '../../core/types';
import { Megaphone, Bug, Save, Keyboard } from '../icons';
import { Pause, FastForward, History } from 'lucide-react';
import styles from './Header.module.css';

export function Header() {
  const { t } = useTranslation();
  const { t: tGame } = useTranslation('game');
  const accessToken = useAuthStore((s) => s.accessToken);
  const [manualSlot, setManualSlot] = useState(2);
  const [showPressemitteilungModal, setShowPressemitteilungModal] = useState(false);
  const [manualGlossarOpen, setManualGlossarOpen] = useState(false);
  const [dismissedGlossarRequestId, setDismissedGlossarRequestId] = useState(0);
  const [showLoginModal, setShowLoginModal] = useState(false);
  const [showFeedbackModal, setShowFeedbackModal] = useState(false);
  const isLoggedIn = useAuthStore((s) => s.isLoggedIn);
  const email = useAuthStore((s) => s.email);
  const logout = useAuthStore((s) => s.logout);
  const deleteAccount = useAuthStore((s) => s.deleteAccount);
  const { month, speed, pk, letztesPressemitteilungMonat, zustG, letzterMonatsDiff } = useGameStore(
    useShallow(s => ({
      month: s.state.month,
      speed: s.state.speed,
      pk: s.state.pk,
      letztesPressemitteilungMonat: s.state.letztesPressemitteilungMonat,
      zustG: s.state.zust.g,
      letzterMonatsDiff: s.state.letzterMonatsDiff,
    })),
  );
  const setOpenMonatszusammenfassung = useUIStore((s) => s.setOpenMonatszusammenfassung);
  const fastForwardActive = useUIStore((s) => s.fastForwardActive);
  const setFastForwardActive = useUIStore((s) => s.setFastForwardActive);
  const openGlossarKey = useUIStore((s) => s.openGlossarKey);
  const openGlossarRequestId = useUIStore((s) => s.openGlossarRequestId);
  const complexity = useGameStore((s) => s.complexity);
  const playerName = useGameStore((s) => s.playerName);
  const ausrichtung = useGameStore((s) => s.ausrichtung);
  const spielerPartei = useGameStore((s) => s.spielerPartei);
  const kanzlerGeschlecht = useGameStore((s) => s.kanzlerGeschlecht);
  const { setSpeed, doPressemitteilung } = useGameActions();

  const manualSave = () => {
    const tok = useAuthStore.getState().accessToken;
    if (!tok) return;
    const { state } = useGameStore.getState();
    void upsertSaveSlot(tok, manualSlot, {
      gameState: state,
      complexity,
      playerName,
      ausrichtung,
      spielerPartei,
      kanzlerGeschlecht: state.kanzlerGeschlecht ?? kanzlerGeschlecht,
    })
      .then((item) => {
        useGameStore.getState().setCloudSaveId(item.id);
        useUIStore.getState().showToast(t('game.manualSaveOk'), 'success');
      })
      .catch(() => {
        saveGame({
          gameState: state,
          playerName: state.kanzlerName ?? playerName,
          complexity,
          ausrichtung,
          spielerPartei: state.spielerPartei,
          kanzlerGeschlecht: state.kanzlerGeschlecht ?? kanzlerGeschlecht,
        });
        useUIStore.getState().showToast(t('game.manualSaveFallback'), 'warning');
      });
  };

  const pkRegen = berechnePkRegen(zustG, complexity);
  const pkRegenTooltip = t('game:headerUI.pkRegenTooltip', {
    regen: pkRegen,
    approval: Math.round(zustG),
  });

  const canPressemitteilung =
    featureActive(complexity, 'pressemitteilung') &&
    letztesPressemitteilungMonat !== month &&
    pk >= 5;
  const year = 2025 + Math.floor((month - 1) / 12);

  /** Tooltips aus common.json (game.speed.*) — game.speed.* in game.json existiert nicht */
  const pauseTooltip = t('game.speed.pauseTitle');
  const speeds: { level: SpeedLevel; label: string; title: string; shortcut: string }[] = [
    { level: 0, label: t('game.speed.pause'), title: pauseTooltip, shortcut: '␣' },
    { level: 1, label: t('game.speed.slow'), title: t('game.speed.slowTitle'), shortcut: '1' },
    { level: 2, label: t('game.speed.fast'), title: t('game.speed.fastTitle'), shortcut: '2' },
  ];
  /** #282: „Weiter bis zum nächsten Ereignis" umschalten */
  const toggleFastForward = () => {
    if (fastForwardActive) {
      setFastForwardActive(false);
      return;
    }
    if (speed === 0) setSpeed(1);
    setFastForwardActive(true);
  };

  /**
   * #281: Glossar auf Anfrage (z. B. aus einem GameTip) direkt beim passenden Eintrag öffnen.
   *
   * Abgeleitet statt per Effekt gesetzt: eine offene Anfrage ist eine, deren
   * `openGlossarRequestId` noch nicht weggeklickt wurde. Das Schließen merkt
   * sich die zuletzt gesehene ID; die nächste Anfrage erhöht sie wieder und
   * öffnet das Glossar erneut.
   */
  const glossarRequestOpen =
    openGlossarRequestId !== 0 &&
    openGlossarRequestId !== dismissedGlossarRequestId &&
    !!openGlossarKey;
  // Stabil halten: Die Kopfzeile rendert in jedem Monat neu, und ein neues onClose würde den
  // Fokus im offenen Dialog zurücksetzen (useModalA11y).
  const schliesseGlossar = useCallback(() => {
    setManualGlossarOpen(false);
    setDismissedGlossarRequestId(openGlossarRequestId);
  }, [openGlossarRequestId]);
  const showGlossar = manualGlossarOpen || glossarRequestOpen;

  return (
    <header className={styles.header}>
      <div className={styles.titleRow}>
        <div className={styles.title}>{t('app.title')}</div>
        <span className={styles.betaBadge} title={t('beta.notice')}>{t('beta.inGame')}</span>
      </div>

      {/* Spielstatus: Zeit, Zeitsteuerung, Ressource — die drei Dinge, die man während
          des Spielens ständig im Blick braucht, stehen als Gruppe in der Mitte. */}
      <div className={styles.status}>
        <div className={styles.monthRow}>
          <span className={styles.monthLabel}>{t('header.monthFormat', { month, year })}</span>
          {letzterMonatsDiff && (
            <button
              type="button"
              className={styles.monatsSummaryBtn}
              onClick={() => setOpenMonatszusammenfassung(true)}
              title={tGame('monatszusammenfassung.topBarTitle', { monat: letzterMonatsDiff.monat })}
            >
              <History size={14} aria-hidden />
              <span className={styles.collapsibleLabel}>{tGame('monatszusammenfassung.topBarButton')}</span>
            </button>
          )}
        </div>
        <div className={styles.speedRow} role="group" aria-label={t('header.timeControls')}>
          {speed === 0 && (
            <span className={styles.pauseBadge}>{t('header.paused')}</span>
          )}
          {speeds.map(s => (
            <button
              key={s.level}
              type="button"
              className={`${styles.spd} ${speed === s.level ? styles.on : ''}`}
              onClick={() => setSpeed(s.level)}
              title={s.title}
              aria-label={s.level === 0 ? pauseTooltip : undefined}
              aria-pressed={speed === s.level}
            >
              {s.level === 0 ? <Pause size={14} aria-hidden /> : s.label}
              <kbd className={styles.kbd} aria-hidden>{s.shortcut}</kbd>
            </button>
          ))}
          <button
            type="button"
            className={`${styles.spd} ${fastForwardActive ? styles.on : ''}`}
            onClick={toggleFastForward}
            title={fastForwardActive ? t('game.speed.forwardTitleActive') : t('game.speed.forwardTitle')}
            aria-label={fastForwardActive ? t('game.speed.forwardTitleActive') : t('game.speed.forwardTitle')}
            aria-pressed={fastForwardActive}
          >
            <FastForward size={14} aria-hidden />
            <kbd className={styles.kbd} aria-hidden>F</kbd>
          </button>
        </div>
        <div className={styles.pk} title={pkRegenTooltip}>
          <Erklaerung begriff="pk" kinder="PK" inline /> <span className={styles.pkValue}>{pk}</span>
          <div className={styles.pkBar} aria-hidden>
            <div className={styles.pkBarFill} style={{ width: `${Math.min(100, (pk / 150) * 100)}%` }} />
          </div>
          <span className={styles.pkRegen}>{t('game:headerUI.pkRegen', { regen: pkRegen })}</span>
        </div>
      </div>

      {/* Werkzeuge: Rückmeldung, Konto, Hilfe — bewusst rechts und leiser als der Spielstatus. */}
      <div className={styles.actions}>
        {canPressemitteilung && (
          <button
            type="button"
            className={styles.pressemitteilungBtn}
            onClick={() => setShowPressemitteilungModal(true)}
            title={t('game:pressemitteilung.button')}
          >
            <Megaphone size={14} aria-hidden />
            <span className={styles.collapsibleLabelLate}>{t('game:pressemitteilung.button')}</span>
          </button>
        )}
        {PLAYTEST_CONFIG.playtest_modus && (
          <button
            type="button"
            className={styles.playtestFeedbackBtn}
            onClick={() => setShowFeedbackModal(true)}
            title={t('header.playtestFeedback')}
          >
            <Bug size={14} aria-hidden />
            <span className={styles.collapsibleLabel}>{t('header.playtestFeedback')}</span>
          </button>
        )}
        <div className={styles.authSlot}>
          {!isLoggedIn ? (
            <button type="button" className={styles.authBtn} onClick={() => setShowLoginModal(true)}>
              {t('auth.signIn')}
            </button>
          ) : (
            // Abmelden und Konto löschen lagen offen in der Kopfzeile — eine destruktive
            // Aktion neben der Zeitsteuerung. Jetzt hinter einem Konto-Menü.
            <details className={styles.userMenu}>
              <summary className={styles.userMenuSummary} title={email ?? ''}>
                <span className={styles.userEmail}>
                  {email && email.length > 28 ? `${email.slice(0, 26)}…` : (email ?? t('header.accountMenu'))}
                </span>
              </summary>
              <div className={styles.userMenuPanel}>
                <button type="button" className={styles.authBtnSecondary} onClick={() => void logout()}>
                  {t('auth.signOut')}
                </button>
                <button
                  type="button"
                  className={styles.authBtnDanger}
                  onClick={() => {
                    if (window.confirm(t('auth.deleteConfirm'))) {
                      void deleteAccount();
                    }
                  }}
                >
                  {t('auth.deleteAccount')}
                </button>
              </div>
            </details>
          )}
        </div>
        {isLoggedIn && accessToken && (
          <div className={styles.cloudSave}>
            <select
              className={styles.saveSlotSelect}
              value={manualSlot}
              onChange={(e) => setManualSlot(Number(e.target.value))}
              aria-label={t('game.manualSaveSlotLabel')}
            >
              <option value={1}>1</option>
              <option value={2}>2</option>
              <option value={3}>3</option>
            </select>
            <button
              type="button"
              className={styles.saveCloudBtn}
              onClick={manualSave}
              title={t('game.manualSaveTooltip')}
              aria-label={t('game.manualSaveTooltip')}
            >
              <Save size={15} aria-hidden />
            </button>
          </div>
        )}
        <button
          type="button"
          className={styles.glossarBtn}
          onClick={() => setManualGlossarOpen(true)}
          title={t('game:headerUI.glossarTitle')}
          aria-label={t('game:headerUI.glossarTitle')}
        >
          ?
        </button>
        <button
          type="button"
          className={styles.glossarBtn}
          onClick={() => useUIStore.getState().setShowShortcutHelp(true)}
          title={t('game:shortcuts.headerButton')}
          aria-label={t('game:shortcuts.headerButton')}
        >
          <Keyboard size={15} aria-hidden />
        </button>
      </div>
      {showPressemitteilungModal && (
        <PressemitteilungModal
          onConfirm={(thema) => doPressemitteilung(thema)}
          onClose={() => setShowPressemitteilungModal(false)}
        />
      )}
      {showGlossar && (
        <Glossar
          startKey={glossarRequestOpen ? openGlossarKey : null}
          onClose={schliesseGlossar}
        />
      )}
      {showLoginModal && <LoginModal onClose={() => setShowLoginModal(false)} />}
      {showFeedbackModal && (
        <UserTestFeedbackModal kontext="header" onClose={() => setShowFeedbackModal(false)} />
      )}
    </header>
  );
}
