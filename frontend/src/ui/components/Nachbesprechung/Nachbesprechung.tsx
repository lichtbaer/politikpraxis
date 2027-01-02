/**
 * #562: Nachbesprechung zwischen Wahlnacht und Punkten. Schicht 1 (zwei Karten) sehen alle,
 * die Vertiefung auf Knopfdruck oder dauerhaft per Einstellung.
 * #563: In der moderierten Runde erscheinen immer alle fünf Karten, dazu eine Druckansicht.
 * Konzept: `docs/game-design/didaktik.md`.
 */
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { GameState } from '../../../core/types';
import {
  erlebteModellgrenzen,
  praegendesGesetzMitStimmen,
  waehleEntscheidungen,
  waehleSchluesselmomente,
} from '../../../core/nachbesprechung';
import { useUIStore } from '../../../store/uiStore';
import {
  EntscheidungenKarte,
  LegislaturKarte,
  RealitaetKarte,
  SichtenKarte,
  WertungKarte,
  type Notizen,
} from './Karten';
import { RundenDruck } from './RundenDruck';
import styles from './Nachbesprechung.module.css';

type Karte = 'legislatur' | 'wertung' | 'entscheidungen' | 'realitaet' | 'sichten';

type Props = {
  state: GameState;
  notizen: Notizen;
  onNotizen: (notizen: Notizen) => void;
  onWeiter: () => void;
};

export function Nachbesprechung({ state, notizen, onNotizen, onWeiter }: Props) {
  const { t } = useTranslation('game');
  const vertiefungImmer = useUIStore((s) => s.playerSettings.vertiefungImmer);
  const moderiert = state.moderierteRunde != null;
  const setPlayerSettings = useUIStore((s) => s.setPlayerSettings);

  const momente = useMemo(() => waehleSchluesselmomente(state), [state]);
  const entscheidungen = useMemo(() => waehleEntscheidungen(state), [state]);
  const grenzen = useMemo(() => erlebteModellgrenzen(state), [state]);
  const gesetz = useMemo(() => praegendesGesetzMitStimmen(state), [state]);

  // Karten ohne Inhalt entfallen (z. B. „Ein Gesetz, viele Sichten“ ohne beschlossenes Gesetz).
  // In der moderierten Runde bleiben alle fünf, damit die Gruppe dieselben Karten vor sich hat.
  const vertiefung: Karte[] = [
    ...(moderiert || entscheidungen.length > 0 ? (['entscheidungen'] as const) : []),
    ...(moderiert || grenzen.length > 0 ? (['realitaet'] as const) : []),
    ...(moderiert || gesetz ? (['sichten'] as const) : []),
  ];

  // Nur der Startwert zählt: Umschalten der Einstellung ordnet laufende Karten nicht um.
  const [modus, setModus] = useState<'kurz' | 'erweitert' | 'alle'>(moderiert || vertiefungImmer ? 'alle' : 'kurz');
  const [index, setIndex] = useState(0);
  const karten: Karte[] =
    modus === 'alle'
      ? ['legislatur', ...vertiefung, 'wertung']
      : ['legislatur', 'wertung', ...(modus === 'erweitert' ? vertiefung : [])];
  const karte = karten[index];
  const letzte = index === karten.length - 1;

  // Beim Kartenwechsel nach oben scrollen und die Überschrift fokussieren (Tastatur, Screenreader)
  const wrapRef = useRef<HTMLElement>(null);
  const titelRef = useRef<HTMLHeadingElement>(null);
  const ersterRender = useRef(true);
  useEffect(() => {
    if (ersterRender.current) {
      ersterRender.current = false;
      return;
    }
    titelRef.current?.focus({ preventScroll: true });
    wrapRef.current?.scrollIntoView?.({ block: 'start' });
  }, [index]);

  const inhalt: Record<Karte, () => ReactNode> = {
    legislatur: () => <LegislaturKarte momente={momente} />,
    wertung: () => <WertungKarte />,
    entscheidungen: () => (
      <EntscheidungenKarte entscheidungen={entscheidungen} notizen={notizen} onNotizen={onNotizen} />
    ),
    realitaet: () => <RealitaetKarte ids={grenzen} />,
    sichten: () => <SichtenKarte gesetz={gesetz} />,
  };

  return (
    <section ref={wrapRef} className={styles.wrap} aria-label={t('game:nachbesprechung.ueberschrift')}>
      <div className={styles.kopf}>
        <span className={styles.fortschritt}>
          {t('game:nachbesprechung.fortschritt', { nr: index + 1, gesamt: karten.length })}
        </span>
        {!letzte && !moderiert && (
          <button type="button" className={styles.btnText} onClick={onWeiter}>
            {t('game:nachbesprechung.ueberspringen')}
          </button>
        )}
      </div>

      <h2 ref={titelRef} tabIndex={-1} className={styles.titel}>
        {t(`game:nachbesprechung.karte.${karte}.titel`)}
      </h2>
      <p className={styles.frage}>{t(`game:nachbesprechung.karte.${karte}.frage`)}</p>
      {inhalt[karte]()}

      {letzte && !moderiert && vertiefung.length > 0 && (
        <div className={styles.vertiefung}>
          {modus === 'kurz' && (
            <button
              type="button"
              className={styles.btn}
              onClick={() => {
                setModus('erweitert');
                setIndex(index + 1);
              }}
            >
              {t('game:nachbesprechung.vertiefen', { count: vertiefung.length })}
            </button>
          )}
          <label className={styles.einstellung}>
            <input
              type="checkbox"
              checked={vertiefungImmer}
              onChange={(e) => setPlayerSettings({ vertiefungImmer: e.target.checked })}
            />
            <span>{t('game:nachbesprechung.immerVertiefen')}</span>
          </label>
        </div>
      )}

      {letzte && moderiert && (
        <div className={styles.vertiefung}>
          <button type="button" className={styles.btn} onClick={() => window.print()}>
            {t('game:moderierteRunde.drucken')}
          </button>
          <span className={styles.hinweis}>{t('game:moderierteRunde.druckenHinweis')}</span>
        </div>
      )}
      {moderiert && (
        <RundenDruck
          state={state}
          karten={karten.map((id) => ({
            id,
            inhalt:
              id === 'wertung' ? <WertungKarte druck />
              : id === 'realitaet' ? <RealitaetKarte ids={grenzen} druck />
              : id === 'entscheidungen' ? <EntscheidungenKarte entscheidungen={entscheidungen} notizen={notizen} />
              : inhalt[id](),
          }))}
        />
      )}

      <div className={styles.aktionen}>
        {index > 0 && (
          <button type="button" className={styles.btn} onClick={() => setIndex(index - 1)}>
            {t('game:nachbesprechung.zurueck')}
          </button>
        )}
        <button
          type="button"
          className={styles.btnPrimary}
          onClick={() => (letzte ? onWeiter() : setIndex(index + 1))}
        >
          {t(letzte ? 'game:nachbesprechung.zurAuswertung' : 'game:nachbesprechung.weiter')}
        </button>
      </div>
    </section>
  );
}
