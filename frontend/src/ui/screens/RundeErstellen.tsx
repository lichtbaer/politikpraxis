/** #563: Link für eine moderierte Runde zusammenstellen. Alles passiert im Browser. */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { RUNDEN_START_MAX, rundenPfad, validiereRunde } from '../../core/moderierteRunde';
import { istStufeVerfuegbar } from '../../config/playtest';
import { StufenAuswahl } from '../components/StufenAuswahl/StufenAuswahl';
import { STUFEN } from '../lib/stufen';
import { LegalPageShell } from './LegalPageShell';
import legal from './LegalPage.module.css';
import styles from './RundeErstellen.module.css';

const neuerStart = () => String(Math.floor(Math.random() * RUNDEN_START_MAX) + 1);

export function RundeErstellen() {
  const { t } = useTranslation('game');
  // Stufe 2 ist die erste mit Bundesrat
  const [stufe, setStufe] = useState<number>(
    () => STUFEN.find((l) => l.id >= 2 && istStufeVerfuegbar(l.id))?.id ?? 1,
  );
  const [halbzeit, setHalbzeit] = useState(true);
  const [start, setStart] = useState(neuerStart);
  const [meldung, setMeldung] = useState('');

  const runde = validiereRunde({ stufe, start: start === '' ? null : Number(start), halbzeit });
  const pfad = runde ? rundenPfad(runde) : null;
  const url = pfad ? window.location.origin + pfad : '';

  const kopieren = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setMeldung(t('moderierteRunde.erstellen.kopiert'));
    } catch {
      setMeldung(t('moderierteRunde.erstellen.kopierenFehler'));
    }
  };
  const aendern = (aktion: () => void) => {
    aktion();
    setMeldung('');
  };

  return (
    <LegalPageShell title={t('moderierteRunde.titel')}>
      <div className={legal.prose}>
        <p>{t('moderierteRunde.erstellen.intro')}</p>

        <h2>{t('gameSetup.complexityTitle')}</h2>
        <StufenAuswahl value={stufe} onChange={(s) => aendern(() => setStufe(s))} />

        <h2>{t('moderierteRunde.erstellen.halbzeitTitel')}</h2>
        <label className={styles.haken}>
          <input
            type="checkbox"
            checked={halbzeit}
            onChange={(e) => aendern(() => setHalbzeit(e.target.checked))}
          />
          <span>{t('moderierteRunde.erstellen.halbzeitLabel')}</span>
        </label>

        <h2>
          <label htmlFor="runde-start">{t('moderierteRunde.erstellen.startLabel')}</label>
        </h2>
        <p id="runde-start-hinweis">{t('moderierteRunde.erstellen.startHinweis')}</p>
        <div className={styles.zeile}>
          <input
            id="runde-start"
            className={styles.feld}
            inputMode="numeric"
            maxLength={6}
            aria-describedby="runde-start-hinweis"
            aria-invalid={!runde}
            value={start}
            onChange={(e) => aendern(() => setStart(e.target.value.replace(/\D/g, '')))}
          />
          <button type="button" className={styles.btn} onClick={() => aendern(() => setStart(neuerStart()))}>
            {t('moderierteRunde.erstellen.neuerStart')}
          </button>
        </div>

        <h2>
          <label htmlFor="runde-link">{t('moderierteRunde.erstellen.linkLabel')}</label>
        </h2>
        <div className={styles.zeile}>
          <input
            id="runde-link"
            className={`${styles.feld} ${styles.link}`}
            readOnly
            value={url}
            placeholder={t('moderierteRunde.erstellen.startFehlt')}
            onFocus={(e) => e.target.select()}
          />
          <button type="button" className={styles.btnPrimary} disabled={!pfad} onClick={() => void kopieren()}>
            {t('moderierteRunde.erstellen.kopieren')}
          </button>
        </div>
        <p role="status" className={styles.meldung}>{meldung}</p>
        {pfad && (
          <p>
            <a href={pfad} target="_blank" rel="noopener noreferrer">
              {t('moderierteRunde.erstellen.testen')}
            </a>
          </p>
        )}

        <h2>{t('moderierteRunde.erstellen.ablaufTitel')}</h2>
        <ul>
          {[0, 1, 2, 3].map((i) => (
            <li key={i}>{t(`moderierteRunde.erstellen.ablauf.${i}`)}</li>
          ))}
        </ul>
      </div>
    </LegalPageShell>
  );
}
