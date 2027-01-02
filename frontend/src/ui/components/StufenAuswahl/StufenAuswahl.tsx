import { useTranslation } from 'react-i18next';
import { istStufeVerfuegbar } from '../../../config/playtest';
import { STUFEN } from '../../lib/stufen';
import styles from './StufenAuswahl.module.css';

type Props = { value: number; onChange: (stufe: number) => void };

export function StufenAuswahl({ value, onChange }: Props) {
  const { t } = useTranslation('game');
  return (
    <div className={styles.complexityGrid}>
      {STUFEN.map((level) => {
        const verfuegbar = istStufeVerfuegbar(level.id);
        return (
          <button
            key={level.id}
            type="button"
            aria-pressed={value === level.id}
            className={`${styles.complexityTile} ${value === level.id ? styles.complexityTileSelected : ''} ${!verfuegbar ? styles.complexityTileLocked : ''}`}
            onClick={() => verfuegbar && onChange(level.id)}
            disabled={!verfuegbar}
            title={!verfuegbar ? t('gameSetup.baldVerfuegbar') : undefined}
          >
            <span className={styles.complexityNum}>{level.id}</span>
            <span className={styles.complexityTitle}>{t(level.titleKey)}</span>
            <ul className={styles.complexityBullets}>
              {level.bulletsKey.map((key) => (
                <li key={key}>{t(key)}</li>
              ))}
            </ul>
            <span className={styles.complexityThreshold}>
              {verfuegbar
                ? t('gameSetup.wahlhuerde', { percent: level.threshold })
                : t('gameSetup.baldVerfuegbar')}
            </span>
          </button>
        );
      })}
    </div>
  );
}
