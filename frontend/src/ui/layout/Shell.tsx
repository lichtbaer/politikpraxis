import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Header } from './Header';
import { EbenenTabBar } from '../components/EbenenTabBar/EbenenTabBar';
import { LeftPanel } from '../panels/LeftPanel';
import { CenterPanel } from '../panels/CenterPanel';
import { RightPanel } from '../panels/RightPanel';
import { CharacterDetail } from '../components/CharacterDetail/CharacterDetail';
import { WahlnachtScreen } from '../screens/WahlnachtScreen';
import { Toast } from '../components/Toast/Toast';
import { GameTips } from '../components/GameTips/GameTips';
import { IntroTour } from '../components/IntroTour/IntroTour';
import { HaushaltsdebatteScreen } from '../screens/HaushaltsdebatteScreen';
import { LegislaturBilanzScreen } from '../screens/LegislaturBilanzScreen';
import { useGameTick } from '../hooks/useGameTick';
import { useChromeHeight } from '../hooks/useChromeHeight';
import { useGameStore } from '../../store/gameStore';
import { useUIStore } from '../../store/uiStore';
import type { ViewName } from '../../core/types';
import { Menu } from '../icons';
import { ScrollText } from 'lucide-react';
import { MonatszusammenfassungModal } from '../components/MonatszusammenfassungModal/MonatszusammenfassungModal';
import { Modal } from '../components/Modal/Modal';
import { HalbzeitStopp } from '../components/HalbzeitStopp/HalbzeitStopp';
import styles from './Shell.module.css';

/** Alt+number/letter → view tab mapping */
const ALT_VIEW_MAP: Record<string, ViewName> = {
  '1': 'agenda',
  '2': 'bundestag',
  '3': 'kabinett',
  '4': 'haushalt',
  '5': 'medien',
  '6': 'verbaende',
  '7': 'bundesrat',
  '8': 'laender',
  '9': 'kommunen',
  '0': 'eu',
  'w': 'wahlkampf',
};

export function Shell() {
  const { t } = useTranslation('game');
  useGameTick();
  const chromeRef = useRef<HTMLDivElement>(null);
  useChromeHeight(chromeRef);
  const aktivesStrukturEvent = useGameStore((s) => s.state.aktivesStrukturEvent);
  const letzterMonatsDiff = useGameStore((s) => s.state.letzterMonatsDiff);
  const laws = useGameStore((s) => s.content.laws);
  const halbzeitStopp = useGameStore((s) => s.state.moderierteRunde?.halbzeitStopp === 'aktiv');
  const setSpeed = useGameStore((s) => s.setSpeed);
  const togglePause = useGameStore((s) => s.togglePause);
  const speed = useGameStore((s) => s.state.speed);
  const doResolveEvent = useGameStore((s) => s.doResolveEvent);
  const setView = useGameStore((s) => s.setView);
  const openMonatszusammenfassung = useUIStore((s) => s.openMonatszusammenfassung);
  const setOpenMonatszusammenfassung = useUIStore((s) => s.setOpenMonatszusammenfassung);
  const requestFocusEreignisprotokoll = useUIStore((s) => s.requestFocusEreignisprotokoll);

  const [leftOpen, setLeftOpen] = useState(false);
  const [rightOpen, setRightOpen] = useState(false);
  const showShortcuts = useUIStore((s) => s.showShortcutHelp);
  const setShowShortcuts = useUIStore((s) => s.setShowShortcutHelp);
  const fastForwardActive = useUIStore((s) => s.fastForwardActive);
  const setFastForwardActive = useUIStore((s) => s.setFastForwardActive);

  const closeDrawers = () => {
    setLeftOpen(false);
    setRightOpen(false);
  };

  // SMA-295: Keyboard-Shortcuts für Zeitsteuerung + Event-Auswahl
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      // #563: Während des Halbzeit-Stopps bleiben Zeit und Ereignisse stehen
      if (useGameStore.getState().state.moderierteRunde?.halbzeitStopp === 'aktiv') return;
      const target = e.target;
      if (
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target instanceof HTMLSelectElement ||
        (target instanceof HTMLElement && target.isContentEditable)
      ) return;
      // Leertaste/Enter auf einem fokussierten Bedienelement gehören dem Element: sonst
      // pausierte die Leertaste das Spiel, statt den per Tab angesteuerten Button
      // („Einbringen“, Event-Option …) auszulösen — Tastaturbedienung war so blockiert.
      const onControl =
        target instanceof HTMLElement &&
        !!target.closest('button, a[href], summary, [role="button"], [role="tab"], [role="checkbox"], [role="radio"], [role="switch"], [role="menuitem"]');
      if (onControl && (e.code === 'Space' || e.key === 'Enter')) return;

      // Escape: Drawers schließen
      if (e.key === 'Escape') {
        closeDrawers();
        return;
      }

      const { activeEvent, pk } = useGameStore.getState().state;

      // Event-Shortcuts: Ziffern 1-3 wählen Choice, Enter bestätigt bei einzelner Choice
      if (activeEvent) {
        if (e.key === 'Enter' && activeEvent.choices.length === 1) {
          const choice = activeEvent.choices[0];
          if (pk >= (choice.cost || 0)) {
            e.preventDefault();
            doResolveEvent(activeEvent, choice);
          }
          return;
        }
        const choiceIdx = parseInt(e.key, 10) - 1;
        if (choiceIdx >= 0 && choiceIdx < activeEvent.choices.length) {
          const choice = activeEvent.choices[choiceIdx];
          if (pk >= (choice.cost || 0)) {
            e.preventDefault();
            doResolveEvent(activeEvent, choice);
          }
          return;
        }
      }

      // ? — Shortcut-Hilfe anzeigen
      if (e.key === '?' || (e.shiftKey && e.code === 'Slash')) {
        e.preventDefault();
        setShowShortcuts(!useUIStore.getState().showShortcutHelp);
        return;
      }

      // Alt + Ziffer — Tab-Wechsel
      if (e.altKey && ALT_VIEW_MAP[e.key]) {
        e.preventDefault();
        setView(ALT_VIEW_MAP[e.key]);
        return;
      }

      // Geschwindigkeits-Steuerung (nur wenn kein Event aktiv)
      if (e.code === 'Space') {
        e.preventDefault();
        togglePause();
      }
      if (e.key === '1') setSpeed(1);
      if (e.key === '2') setSpeed(2);
      // #282: „Weiter bis zum nächsten Ereignis" umschalten
      if (e.key === 'f' || e.key === 'F') {
        if (fastForwardActive) {
          setFastForwardActive(false);
        } else {
          if (useGameStore.getState().state.speed === 0) setSpeed(1);
          setFastForwardActive(true);
        }
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [setSpeed, togglePause, doResolveEvent, setView, setShowShortcuts, fastForwardActive, setFastForwardActive]);

  return (
    <>
      {/* Header und Tableiste als eine sticky Einheit — sonst muesste die Tableiste
          ihren Abstand zum Header fest in px kennen (war `top: 48px` und stimmte
          nicht mehr, sobald der Header umbrach oder ein Banner darueber stand). */}
      <div ref={chromeRef} className={styles.chrome}>
        <Header />
        <EbenenTabBar />
      </div>
      <div className={`${styles.shell} ${speed === 0 ? styles.shellPaused : ''}`}>
        {speed === 0 && (
          <div className={styles.pauseOverlay} aria-hidden="true" />
        )}
        <div id="shell-left-panel" className={`${styles.left} ${leftOpen ? styles.open : ''}`}>
          <LeftPanel />
        </div>
        <CenterPanel />
        <div id="shell-right-panel" className={`${styles.right} ${rightOpen ? styles.open : ''}`}>
          <RightPanel />
        </div>
      </div>

      {(leftOpen || rightOpen) && (
        // ESC ist bereits über den globalen keydown-Handler oben abgedeckt (schließt Drawers).
        // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions
        <div className={styles.drawerOverlay} onClick={closeDrawers} />
      )}

      <button
        type="button"
        className={`${styles.drawerToggle} ${styles.toggleLeft}`}
        onClick={() => { setLeftOpen(!leftOpen); setRightOpen(false); }}
        aria-label={t('shortcuts.toggleKennzahlen')}
        title={t('shortcuts.toggleKennzahlen')}
        aria-expanded={leftOpen}
        aria-controls="shell-left-panel"
      >
        <Menu size={18} aria-hidden />
      </button>
      <button
        type="button"
        className={`${styles.drawerToggle} ${styles.toggleRight}`}
        onClick={() => { setRightOpen(!rightOpen); setLeftOpen(false); }}
        aria-label={t('shortcuts.toggleProtokoll')}
        title={t('shortcuts.toggleProtokoll')}
        aria-expanded={rightOpen}
        aria-controls="shell-right-panel"
      >
        <ScrollText size={18} aria-hidden />
      </button>

      <CharacterDetail />
      <WahlnachtScreen />
      <Toast />
      <IntroTour />
      <GameTips />
      {aktivesStrukturEvent && <HaushaltsdebatteScreen />}
      <LegislaturBilanzScreen />
      {halbzeitStopp && <HalbzeitStopp />}

      {openMonatszusammenfassung && letzterMonatsDiff && (
        <MonatszusammenfassungModal
          diff={letzterMonatsDiff}
          laws={laws}
          onWeiter={() => setOpenMonatszusammenfassung(false)}
          onDetails={() => {
            setOpenMonatszusammenfassung(false);
            setRightOpen(true);
            setLeftOpen(false);
            requestFocusEreignisprotokoll();
          }}
        />
      )}

      {/* Keyboard Shortcuts Help */}
      {showShortcuts && (
        <Modal
          onClose={() => setShowShortcuts(false)}
          overlayClassName={styles.shortcutOverlay}
          dialogClassName={styles.shortcutModal}
          ariaLabelledBy="shortcut-help-title"
        >
          <h3 id="shortcut-help-title" className={styles.shortcutTitle}>{t('shortcuts.title')}</h3>
          <div className={styles.shortcutGrid}>
            <kbd>{t('shortcuts.space')}</kbd><span>{t('shortcuts.pauseResume')}</span>
            <kbd>1</kbd><span>{t('shortcuts.slowSpeed')}</span>
            <kbd>2</kbd><span>{t('shortcuts.fastSpeed')}</span>
            <kbd>F</kbd><span>{t('shortcuts.fastForward')}</span>
            <kbd>Esc</kbd><span>{t('shortcuts.closeDrawer')}</span>
            <kbd>1-3</kbd><span>{t('shortcuts.eventChoice')}</span>
            <kbd>Enter</kbd><span>{t('shortcuts.confirmOnly')}</span>
            <kbd>Alt+1–0</kbd><span>{t('shortcuts.switchTab')}</span>
            <kbd>?</kbd><span>{t('shortcuts.showHelp')}</span>
          </div>
          <button
            type="button"
            className={styles.shortcutClose}
            onClick={() => setShowShortcuts(false)}
          >
            {t('shortcuts.close')}
          </button>
        </Modal>
      )}
    </>
  );
}
