/** #563: Gemeinsamer Halt nach Monat 24 in der moderierten Runde. Weiter geht es nur per Knopf. */
import { useEffect, useMemo, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useGameStore } from '../../../store/gameStore';
import { waehleSchluesselmomente } from '../../../core/nachbesprechung';
import { Modal } from '../Modal/Modal';
import { LegislaturKarte } from '../Nachbesprechung/Karten';
import styles from './HalbzeitStopp.module.css';

/** ESC schließt hier nicht, damit niemand die Pause versehentlich überspringt. */
const nichtSchliessen = () => {};

export function HalbzeitStopp() {
  const { t } = useTranslation('game');
  const state = useGameStore((s) => s.state);
  const weiter = useGameStore((s) => s.doHalbzeitWeiter);
  const momente = useMemo(() => waehleSchluesselmomente(state), [state]);

  // Nicht den Knopf fokussieren: Die Leertaste pausiert sonst das Spiel und würde hier weiterspielen
  const titelRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => titelRef.current?.focus(), []);

  return (
    <Modal
      onClose={nichtSchliessen}
      closeOnBackdropClick={false}
      overlayClassName={styles.overlay}
      dialogClassName={styles.dialog}
      ariaLabelledBy="halbzeit-titel"
    >
      <h2 ref={titelRef} tabIndex={-1} id="halbzeit-titel" className={styles.titel}>{t('game:moderierteRunde.halbzeit.titel')}</h2>
      <p>{t('game:moderierteRunde.halbzeit.text')}</p>
      <h3 className={styles.zwischentitel}>{t('game:moderierteRunde.halbzeit.bisher')}</h3>
      <LegislaturKarte momente={momente} />
      <h3 className={styles.zwischentitel}>{t('game:moderierteRunde.halbzeit.besprechen')}</h3>
      <ul className={styles.fragen}>
        {[0, 1, 2].map((i) => (
          <li key={i}>{t(`game:moderierteRunde.halbzeit.fragen.${i}`)}</li>
        ))}
      </ul>
      <button type="button" className={styles.weiter} onClick={weiter}>
        {t('game:moderierteRunde.halbzeit.weiter')}
      </button>
    </Modal>
  );
}
