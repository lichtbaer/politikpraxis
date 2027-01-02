import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { GLOSSAR, GLOSSAR_KATEGORIEN, glossarWerte, type GlossarKategorie, type GlossarKey } from '../../../data/glossar';
import { QUELLEN } from '../../../data/quellen';
import { X as XIcon } from '../../icons';
import { Modal } from '../Modal/Modal';
import styles from './Glossar.module.css';

/** Bis zu so vielen Treffern klappt die Suche die Einträge gleich auf */
const TREFFER_AUFGEKLAPPT = 3;

interface GlossarProps {
  onClose: () => void;
  /** #564: Eintrag, der beim Öffnen aufgeklappt und fokussiert wird (Spieltipp, Realitätskarte) */
  startKey?: GlossarKey | null;
}

export function Glossar({ onClose, startKey = null }: GlossarProps) {
  const { t } = useTranslation('game');
  const [filter, setFilter] = useState<GlossarKategorie | 'alle'>('alle');
  const [searchQuery, setSearchQuery] = useState('');
  const startRef = useRef<HTMLElement>(null);

  useEffect(() => {
    startRef.current?.focus({ preventScroll: true });
    startRef.current?.scrollIntoView?.({ block: 'start' });
  }, []);

  const suche = searchQuery.trim().toLowerCase();
  const filtered = GLOSSAR.map((e) => ({
    ...e,
    term: t(`game:glossar.entries.${e.key}.term`),
    spiel: t(`game:glossar.entries.${e.key}.spiel`, glossarWerte),
    echt: t(`game:glossar.entries.${e.key}.echt`),
  })).filter(
    (e) =>
      (filter === 'alle' || e.kategorie === filter) &&
      [e.term, e.spiel, e.echt].some((text) => text.toLowerCase().includes(suche)),
  );
  const sucheOeffnet = suche !== '' && filtered.length <= TREFFER_AUFGEKLAPPT;

  // Direkt am body: Aus der Nachbesprechung geöffnet, säße der Dialog sonst im Wahlnacht-Fenster fest.
  return createPortal(
    <Modal
      onClose={onClose}
      overlayClassName={styles.overlay}
      dialogClassName={styles.modal}
      ariaLabelledBy="glossar-title"
    >
      <header className={styles.header}>
        <h2 id="glossar-title" className={styles.title}>{t('game:glossar.title')}</h2>
        <button type="button" className={styles.closeBtn} onClick={onClose} aria-label={t('game:glossar.close')}>
          <XIcon size={16} />
        </button>
      </header>
      <div className={styles.searchRow}>
        {/* Suchfeld ist die primäre Interaktion dieses Dialogs — initialer Fokus statt
            des generischen Modal-Fokus (Schließen-Button) ist hier bewusst gewünscht. */}
        <input
          type="search"
          className={styles.searchInput}
          placeholder={t('game:glossar.searchPlaceholder')}
          aria-label={t('game:glossar.searchPlaceholder')}
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          // eslint-disable-next-line jsx-a11y/no-autofocus
          autoFocus={!startKey}
        />
      </div>
      <div className={styles.filters}>
        {(['alle', ...GLOSSAR_KATEGORIEN] as const).map((kat) => (
          <button
            key={kat}
            type="button"
            aria-pressed={filter === kat}
            className={`${styles.filterBtn} ${filter === kat ? styles.filterActive : ''}`}
            onClick={() => setFilter(kat)}
          >
            {kat === 'alle' ? t('game:glossar.all') : t(`game:glossar.categories.${kat}`)}
          </button>
        ))}
      </div>
      <div className={styles.entries}>
        {filtered.length === 0 && <p className={styles.leer}>{t('game:glossar.keineTreffer')}</p>}
        {filtered.map((e) => (
          <details key={e.key} className={styles.entry} open={sucheOeffnet || e.key === startKey}>
            <summary ref={e.key === startKey ? startRef : undefined} className={styles.term}>{e.term}</summary>
            <dl className={styles.texte}>
              <dt>{t('game:glossar.imSpiel')}</dt>
              <dd>{e.spiel}</dd>
              <dt>{t('game:glossar.inEcht')}</dt>
              <dd>{e.echt}</dd>
            </dl>
            {e.quellen.length === 0 ? (
              <p className={styles.quellen}>{t('game:glossar.spielbegriff')}</p>
            ) : (
              <p className={styles.quellen}>
                {t('game:glossar.quellen')}{' '}
                {e.quellen.map((id, i) => (
                  <span key={id}>
                    {i > 0 && ' · '}
                    <a href={QUELLEN[id].url} target="_blank" rel="noopener noreferrer">
                      {QUELLEN[id].name}
                      <span className={styles.srOnly}> ({t('game:glossar.neuerTab')})</span>
                    </a>
                  </span>
                ))}
              </p>
            )}
          </details>
        ))}
      </div>
    </Modal>,
    document.body,
  );
}
