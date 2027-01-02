/**
 * #563: Druckfassung der Nachbesprechung. Auf dem Bildschirm unsichtbar; beim Drucken ersetzt
 * sie die ganze Seite (Regeln in `styles/global.css`). Die Note fehlt bewusst, weil die Karten
 * vor den Punkten stehen.
 */
import { useEffect, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import type { GameState } from '../../../core/types';
import styles from './RundenDruck.module.css';

type Props = { state: GameState; karten: { id: string; inhalt: ReactNode }[] };

export function RundenDruck({ state, karten }: Props) {
  const { t } = useTranslation('game');
  useEffect(() => {
    document.body.classList.add('druckansicht');
    return () => document.body.classList.remove('druckansicht');
  }, []);

  const runde = state.moderierteRunde;
  if (!runde) return null;
  const angaben = [
    state.kanzlerName,
    state.spielerPartei?.kuerzel,
    t('game:moderierteRunde.druckStufe', { stufe: runde.stufe, start: runde.start }),
    state.wahlergebnis != null
      ? t('game:moderierteRunde.druckWahl', { prozent: state.wahlergebnis.toFixed(1) })
      : t('game:moderierteRunde.druckEnde', { monat: state.month }),
  ].filter(Boolean);

  return createPortal(
    <article className={`druckbogen ${styles.bogen}`}>
      <h1>{t('game:moderierteRunde.druckTitel')}</h1>
      <p>{angaben.join(' · ')}</p>
      {karten.map(({ id, inhalt }) => (
        <section key={id} className={styles.karte}>
          <h2>{t(`game:nachbesprechung.karte.${id}.titel`)}</h2>
          <p className={styles.frage}>{t(`game:nachbesprechung.karte.${id}.frage`)}</p>
          {inhalt}
        </section>
      ))}
    </article>,
    document.body,
  );
}
