/**
 * SMA-324: Medienklima-Sektion für Medien-Tab
 * Zeigt Wert, Verlauf-Chart (letzte 12 Monate), Opposition, ggf. aktive Skandale
 */
import { useTranslation } from 'react-i18next';
import { useGameStore } from '../../../store/gameStore';
import { featureActive } from '../../../core/systems/features';
import { AlertTriangle } from '../../icons';
import { formatMedienklima } from '../../lib/medienDisplay';
import { formatDelta, MK_SCHWELLE_KRITISCH, MK_SCHWELLE_POSITIV, MK_STATUS_KEY } from '../../lib/chartTheme';
import { medienklimaZone } from '../../../core/systems/medien/medienklimaSchwellen';
import styles from './MedienklimaSektion.module.css';

/** Stabile Fallback-Referenz — vermeidet neues `[]` pro Render. */
const EMPTY_MEDIEN_HISTORY: number[] = [];

export function MedienklimaSektion() {
  const { t, i18n } = useTranslation('game');
  const locale = i18n?.language === 'en' ? 'en-US' : 'de-DE';
  const complexity = useGameStore((s) => s.complexity);
  const state = useGameStore((s) => s.state);

  const history = state.medienKlimaHistory ?? EMPTY_MEDIEN_HISTORY;

  if (!featureActive(complexity, 'medienklima')) return null;

  const medienKlimaRaw = state.medienKlima ?? 55;
  const mkRounded = Math.round(medienKlimaRaw);
  // Der Verlauf selbst steht im Medienklima-Verlauf direkt darunter (mit Schwellen
  // und Tooltip). Die frühere zweite Linie hier zeigte dieselben Werte noch einmal.
  const vormonat = history.length >= 2 ? Math.round(history[history.length - 2]) : null;
  const deltaVormonat = vormonat !== null ? mkRounded - vormonat : null;

  const zone = medienklimaZone(mkRounded);
  const klimaClass = zone === 'positiv' ? styles.positiv : zone === 'neutral' ? styles.neutral : styles.negativ;
  const statusKey = MK_STATUS_KEY[zone];

  const oppositionStaerke = state.opposition?.staerke ?? 0;
  const oppositionLabel =
    oppositionStaerke > 70 ? 'stark' : oppositionStaerke > 40 ? 'aktiv' : 'schwach';

  const isSkandalAktiv = state.activeEvent?.id?.startsWith('medien_skandal') ?? false;

  return (
    <section className={`${styles.root} ${klimaClass}`}>
      <h3 className={styles.title}>{t('game:medienklima.label')}</h3>
      <div className={styles.content}>
        <div className={styles.wertRow}>
          <div className={`${styles.klimaBar} ${klimaClass}`}>
            <div className={styles.klimaFill} style={{ width: `${mkRounded}%` }} />
          </div>
          <span className={styles.wert}>{formatMedienklima(medienKlimaRaw)}/100</span>
        </div>
        <div className={styles.metaRow}>
          <span className={styles.status}>{t(`game:medienklima.${statusKey}`)}</span>
          {deltaVormonat !== null && (
            <span className={deltaVormonat > 0 ? styles.trendUp : deltaVormonat < 0 ? styles.trendDown : styles.trendFlat}>
              <span aria-hidden="true">{deltaVormonat > 0 ? '▲' : deltaVormonat < 0 ? '▼' : '→'}</span>{' '}
              {t('game:approvalChart.deltaVormonat', { delta: formatDelta(deltaVormonat, 0, locale) })}
            </span>
          )}
          <span className={styles.schwellen}>
            {t('game:medienklima.schwellenLegende', { kritisch: MK_SCHWELLE_KRITISCH, positiv: MK_SCHWELLE_POSITIV })}
          </span>
        </div>
        {featureActive(complexity, 'opposition') && (
          <span className={styles.opposition}>
            {t('game:medienklima.opposition')}:{' '}
            {oppositionLabel === 'stark' && <strong>{t('game:medienklima.oppositionStark')}</strong>}
            {oppositionLabel === 'aktiv' && <>{t('game:medienklima.oppositionAktiv')}</>}
            {oppositionLabel === 'schwach' && <span className={styles.oppositionSchwach}>{t('game:medienklima.oppositionSchwach')}</span>}
          </span>
        )}
        {featureActive(complexity, 'skandale') && isSkandalAktiv && (
          <span className={styles.skandal}>
            <AlertTriangle size={12} />
            Skandal-Ereignis aktiv
          </span>
        )}
      </div>
    </section>
  );
}
