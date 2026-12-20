/**
 * Gesetzgebungsverfahren als Fortschritt: Entwurf → Bundestag → (Bundesrat) → Beschlossen.
 *
 * Bildet genau die Stationen ab, die das Spiel modelliert (`core/systems/parliament`):
 * eingebracht/aktiv = Bundestag (Ausschuss + Abstimmung), bt_passed = zweiter Durchgang im
 * Bundesrat (nur auf Stufen mit Bundesrat), ausfertigung = Bundespräsident, beschlossen.
 * Blockaden werden an der Station markiert, an der sie entstanden sind.
 */
import { useTranslation } from 'react-i18next';
import type { LawStatus } from '../../../core/types';
import styles from './GesetzStepper.module.css';

type StepKey = 'entwurf' | 'bundestag' | 'bundesrat' | 'beschlossen';
type StepState = 'done' | 'active' | 'pending' | 'blocked' | 'ausweich';

interface GesetzStepperProps {
  status: LawStatus;
  /** Ob der Bundesrat auf dieser Stufe am Verfahren beteiligt ist */
  brauchtBundesrat?: boolean;
  /** Wo ein blockiertes Gesetz gescheitert ist */
  blockiert?: 'bundestag' | 'bundesrat' | null;
  /** Kompakte Variante für den Kartenkopf: nur Punkte + Linie, Beschriftung als Tooltip */
  compact?: boolean;
}

/** Position der aktuellen Station im Verfahren (Index in der Schrittliste). */
function aktuellerSchritt(status: LawStatus, steps: StepKey[], blockiert: 'bundestag' | 'bundesrat' | null | undefined): number {
  const idx = (k: StepKey) => Math.max(0, steps.indexOf(k));
  switch (status) {
    case 'entwurf':
      return 0;
    case 'eingebracht':
    case 'aktiv':
      return idx('bundestag');
    case 'bt_passed':
    case 'br_einspruch':
      return steps.includes('bundesrat') ? idx('bundesrat') : idx('bundestag');
    case 'blockiert':
    case 'ausweich':
      return blockiert === 'bundesrat' && steps.includes('bundesrat') ? idx('bundesrat') : idx('bundestag');
    case 'ausfertigung':
    case 'beschlossen':
      return idx('beschlossen');
    default:
      return 0;
  }
}

function schrittZustand(i: number, current: number, status: LawStatus): StepState {
  if (i < current) return 'done';
  if (i > current) return 'pending';
  if (status === 'beschlossen') return 'done';
  if (status === 'blockiert' || status === 'br_einspruch') return 'blocked';
  if (status === 'ausweich' || status === 'ausfertigung') return 'ausweich';
  return 'active';
}

export function GesetzStepper({ status, brauchtBundesrat, blockiert, compact }: GesetzStepperProps) {
  const { t } = useTranslation('game');
  const steps: StepKey[] = brauchtBundesrat
    ? ['entwurf', 'bundestag', 'bundesrat', 'beschlossen']
    : ['entwurf', 'bundestag', 'beschlossen'];
  const current = aktuellerSchritt(status, steps, blockiert);
  const labels: Record<StepKey, string> = {
    entwurf: t('gesetzStepper.schritt.entwurf', 'Entwurf'),
    bundestag: t('gesetzStepper.schritt.bundestag', 'Bundestag'),
    bundesrat: t('gesetzStepper.schritt.bundesrat', 'Bundesrat'),
    beschlossen: t('gesetzStepper.schritt.beschlossen', 'Beschlossen'),
  };
  const zusammenfassung = steps
    .map((k, i) => `${labels[k]}${i === current ? ` (${t('gesetzStepper.aktuell', 'aktuell')})` : ''}`)
    .join(' → ');

  return (
    <div
      className={`${styles.stepper} ${compact ? styles.compact : ''}`}
      role="img"
      aria-label={`${t('gesetzStepper.ariaLabel', 'Gesetzgebungsverfahren')}: ${zusammenfassung}`}
      title={compact ? zusammenfassung : undefined}
    >
      {steps.map((key, i) => {
        const zustand = schrittZustand(i, current, status);
        return (
          <div key={key} className={`${styles.step} ${styles[zustand]}`}>
            <div className={styles.track}>
              <span className={`${styles.line} ${i === 0 ? styles.lineHidden : ''} ${i <= current ? styles.lineDone : ''}`} />
              <span className={styles.dot} aria-hidden>
                {zustand === 'done' ? '✓' : zustand === 'blocked' ? '✕' : ''}
              </span>
              <span className={`${styles.line} ${i === steps.length - 1 ? styles.lineHidden : ''} ${i < current ? styles.lineDone : ''}`} />
            </div>
            {!compact && <span className={styles.label}>{labels[key]}</span>}
          </div>
        );
      })}
      {!compact && status === 'blockiert' && (
        <div className={styles.blockedBadge}>{t('gesetzStepper.blockiert')}</div>
      )}
      {!compact && status === 'ausweich' && (
        <div className={styles.ausweichBadge}>{t('gesetzStepper.ausweichroute')}</div>
      )}
    </div>
  );
}
