import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useGameStore } from '../../store/gameStore';
import { useUIStore, type Theme } from '../../store/uiStore';
import { PARTEI_STARTPUNKTE, SPIELBARE_PARTEIEN } from '../../data/defaults/parteien';
import { GeschlechtAuswahl, type KanzlerGeschlecht } from '../components/GeschlechtAuswahl/GeschlechtAuswahl';
import { StufenAuswahl } from '../components/StufenAuswahl/StufenAuswahl';
import { istStufeVerfuegbar } from '../../config/playtest';
import { istGleicheRunde, rundeAusLink } from '../../core/moderierteRunde';
import { loadGame } from '../../services/localStorageSave';
import { STUFEN } from '../lib/stufen';
import styles from './GameSetup.module.css';

const THEMES: { id: Theme; swatches: [string, string, string] }[] = [
  { id: 'amtsstube', swatches: ['#1c1a15', '#c8a84a', '#5a9870'] },
  { id: 'bruessel',  swatches: ['#0e1520', '#4a7ce0', '#3a9870'] },
  { id: 'redaktion', swatches: ['#09090c', '#e63946', '#22c55e'] },
  { id: 'lageraum',  swatches: ['#0d1117', '#22d3a0', '#38bdf8'] },
];

/**
 * SMA-289: Stufe 1: init mit SDP. Stufe 2+: init erst im Onboarding (Partei-Auswahl).
 * #563: `moderiert` liest Stufe, Zufallsstart und Halbzeit-Stopp aus dem Link.
 */
export function GameSetup({ moderiert = false }: { moderiert?: boolean }) {
  const { t } = useTranslation('game');
  const navigate = useNavigate();
  const { init, setPlayerName, setKanzlerGeschlecht, setComplexity, setSpielerPartei, setAusrichtung, setRunde, loadSaveFromFile } = useGameStore();
  const { search } = useLocation();
  const link = moderiert ? rundeAusLink(new URLSearchParams(search)) : null;
  const runde = link && istStufeVerfuegbar(link.stufe) ? link : null;

  const { theme, setTheme } = useUIStore();
  const [name, setName] = useState('');
  const [geschlecht, setGeschlecht] = useState<KanzlerGeschlecht>('sie');
  const [selectedComplexity, setSelectedComplexity] = useState<number>(() =>
    STUFEN.find((l) => istStufeVerfuegbar(l.id))?.id ?? 1,
  );
  const stufe = runde?.stufe ?? selectedComplexity;

  // Nach einem Neuladen mitten in der Runde: begonnene Partie aus diesem Browser anbieten
  const [gespeichert] = useState(() => {
    const save = runde ? loadGame() : null;
    const gespielt = save?.ok ? save.data.gameState.moderierteRunde : undefined;
    return save?.ok && runde && gespielt && istGleicheRunde(gespielt, runde) ? save.data : null;
  });

  const handleKandidaturAnnehmen = () => {
    setPlayerName(name.trim().slice(0, 30));
    setKanzlerGeschlecht(geschlecht);
    setComplexity(stufe);
    setRunde(runde);
    if (stufe === 1) {
      const sdp = SPIELBARE_PARTEIEN.find((p) => p.id === 'sdp')!;
      setSpielerPartei({ id: sdp.id, kuerzel: sdp.kuerzel, farbe: sdp.farbe, name: sdp.name });
      setAusrichtung(PARTEI_STARTPUNKTE.sdp);
      init();
    }
    navigate('/game');
  };

  if (moderiert && !runde) {
    return (
      <div className={styles.root}>
        <div className={styles.content}>
          <h1 className={styles.title}>{t('moderierteRunde.ungueltigTitel')}</h1>
          <p>{t('moderierteRunde.ungueltigText')}</p>
          <button type="button" className={styles.back} onClick={() => navigate('/')}>
            {t('endScreen.zumHauptmenue')}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className={styles.root}>
      <div className={styles.content}>
        <h1 className={styles.title}>{t('gameSetup.title')}</h1>
        <p className={styles.subtitle}>{t('gameSetup.subtitle')}</p>

        {runde && (
          <section className={styles.runde} aria-labelledby="runde-titel">
            <h2 id="runde-titel" className={styles.rundeTitel}>{t('moderierteRunde.titel')}</h2>
            <p>
              {t('moderierteRunde.festgelegt', { stufe: runde.stufe, name: t(`gameSetup.complexity${runde.stufe}Title`), start: runde.start })}
              {runde.halbzeit && ` ${t('moderierteRunde.festgelegtHalbzeit')}`}
            </p>
            <p>{t('moderierteRunde.keinUpload')}</p>
            {gespeichert && (
              <button
                type="button"
                className={styles.fortsetzen}
                onClick={() => {
                  loadSaveFromFile(gespeichert);
                  navigate('/game');
                }}
              >
                {t('moderierteRunde.fortsetzen', { monat: gespeichert.gameState.month })}
              </button>
            )}
          </section>
        )}

        {/* Block A — Name */}
        <section className={styles.block}>
          <label htmlFor="player-name" className={styles.label}>
            {t('gameSetup.nameLabel')}
          </label>
          <input
            id="player-name"
            type="text"
            className={styles.input}
            value={name}
            onChange={(e) => setName(e.target.value.slice(0, 30))}
            placeholder={t('gameSetup.namePlaceholder')}
            maxLength={30}
          />
        </section>

        {/* Block A2 — Geschlecht (SMA-327) */}
        <section className={styles.block}>
          <label className={styles.label}>
            {t('gameSetup.geschlechtLabel')}
          </label>
          <GeschlechtAuswahl value={geschlecht} onChange={setGeschlecht} />
        </section>

        {/* Block B — Komplexitätsstufe (SMA-289: Ausrichtung/Partei im Onboarding) */}
        {!runde && (
          <section className={styles.block}>
            <h2 className={styles.blockTitle}>{t('gameSetup.complexityTitle')}</h2>
            <StufenAuswahl value={selectedComplexity} onChange={setSelectedComplexity} />
          </section>
        )}

        {/* Block C — Design / Spielstil */}
        <section className={styles.block}>
          <h2 className={styles.blockTitle}>{t('setup.themeLabel')}</h2>
          <div className={styles.themeGrid}>
            {THEMES.map(({ id, swatches }) => (
              <button
                key={id}
                type="button"
                className={`${styles.themeCard} ${theme === id ? styles.themeCardActive : ''}`}
                onClick={() => setTheme(id)}
              >
                <div className={styles.swatches}>
                  {swatches.map((color) => (
                    <span
                      key={color}
                      className={styles.swatch}
                      style={{ background: color }}
                    />
                  ))}
                </div>
                <span className={styles.themeName}>{t(`setup.theme_${id}`)}</span>
                <span className={styles.themeDesc}>{t(`setup.theme_${id}_desc`)}</span>
              </button>
            ))}
          </div>
        </section>

        <button type="button" className={styles.primary} onClick={handleKandidaturAnnehmen}>
          {t('gameSetup.kandidaturAnnehmen')}
        </button>

        <button type="button" className={styles.back} onClick={() => navigate('/')}>
          {t('gameSetup.back')}
        </button>
      </div>
    </div>
  );
}
