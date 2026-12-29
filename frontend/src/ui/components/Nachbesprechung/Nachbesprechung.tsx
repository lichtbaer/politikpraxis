/**
 * #562: Nachbesprechung zwischen Wahlnacht und Punkten. Schicht 1 (zwei Karten) sehen alle,
 * die Vertiefung auf Knopfdruck oder dauerhaft per Einstellung.
 * Konzept: `docs/game-design/didaktik.md`.
 */
import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import type { EventEntscheidung, GameState } from '../../../core/types';
import {
  erlebteModellgrenzen,
  praegendesGesetzMitStimmen,
  waehleEntscheidungen,
  waehleSchluesselmomente,
  type Schluesselmoment,
} from '../../../core/nachbesprechung';
import {
  MODELLANNAHMEN,
  modellannahmenWerte,
  type ModellannahmeId,
} from '../../../data/nachbesprechung/modellannahmen';
import { MODELLGRENZEN, type ModellgrenzeId } from '../../../data/nachbesprechung/modellgrenzen';
import { useUIStore } from '../../../store/uiStore';
import { UrteilPerspektivenListe } from '../UrteilAuswertung/UrteilAuswertung';
import styles from './Nachbesprechung.module.css';

type Karte = 'legislatur' | 'wertung' | 'entscheidungen' | 'realitaet' | 'sichten';

/** Freitext je Ereignis-ID. Liegt nur im Arbeitsspeicher und wird nie übertragen. */
export type Notizen = Record<string, string>;

type Props = {
  state: GameState;
  notizen: Notizen;
  onNotizen: (notizen: Notizen) => void;
  onWeiter: () => void;
};

/** Sofort sichtbar, damit Schicht 1 unter einer Minute bleibt; der Rest ist aufklappbar. */
const ANNAHMEN_SOFORT: readonly ModellannahmeId[] = ['gesamtnote', 'zustimmung', 'wirkung', 'legitimation'];
const ANNAHMEN_WEITERE = MODELLANNAHMEN.filter((id) => !ANNAHMEN_SOFORT.includes(id));
const NOTIZ_MAX = 1000;

/** Titel und Option sind im Protokoll leer, wenn das Ereignis seine Texte aus der Übersetzung bezieht. */
function entscheidungsTexte(t: TFunction, e: EventEntscheidung): { titel: string; option: string } {
  const basis = `game:${e.namespace}.${e.eventId}`;
  return {
    titel: e.titel || t(`${basis}.title`),
    option: e.option || t(`${basis}.choices.${e.optionIndex}.label`),
  };
}

function momentText(t: TFunction, m: Schluesselmoment): string {
  const k = 'game:nachbesprechung.moment';
  switch (m.art) {
    case 'umweg':
      return t(`${k}.umweg.${m.weg}`, { gesetz: m.gesetz.titel });
    case 'gescheitert':
      return t(`${k}.gescheitert.${m.organ}`, { gesetz: m.gesetz.titel });
    case 'verfassung':
      return t(`${k}.verfassung.${m.urteil}`, { gesetz: m.gesetz.titel });
    case 'umschwung':
      return t(`${k}.${m.bis > m.von ? 'umschwungHoch' : 'umschwungRunter'}`, { von: m.von, bis: m.bis, monate: m.monate });
    case 'entscheidung':
      return t(`${k}.entscheidung`, entscheidungsTexte(t, m.entscheidung));
    case 'praegend':
    case 'gesetz':
    case 'schulden':
      return t(`${k}.${m.art}`, { gesetz: m.gesetz.titel });
    default:
      return t(`${k}.${m.art}`);
  }
}

function LegislaturKarte({ momente }: { momente: Schluesselmoment[] }) {
  const { t } = useTranslation('game');
  if (momente.length === 0) return <p>{t('game:nachbesprechung.karte.legislatur.leer')}</p>;
  return (
    <ol className={styles.zeitstrahl}>
      {momente.map((m, i) => (
        <li key={i} className={styles.moment}>
          <span className={styles.monat}>{t('game:nachbesprechung.monat', { monat: m.monat })}</span>
          <span>{momentText(t, m)}</span>
        </li>
      ))}
    </ol>
  );
}

function Annahmen({ ids }: { ids: readonly ModellannahmeId[] }) {
  const { t } = useTranslation('game');
  return (
    <ul className={styles.liste}>
      {ids.map((id) => {
        const k = `game:nachbesprechung.modellannahmen.${id}`;
        return (
          <li key={id} className={styles.eintrag}>
            <h3 className={styles.eintragTitel}>{t(`${k}.titel`)}</h3>
            <p>{t(`${k}.regel`, modellannahmenWerte)}</p>
            <p className={styles.einwand}>{t(`${k}.einwand`)}</p>
          </li>
        );
      })}
    </ul>
  );
}

function WertungKarte() {
  const { t } = useTranslation('game');
  return (
    <>
      <Annahmen ids={ANNAHMEN_SOFORT} />
      <details className={styles.weitere}>
        <summary>{t('game:nachbesprechung.karte.wertung.weitere', { n: ANNAHMEN_WEITERE.length })}</summary>
        <Annahmen ids={ANNAHMEN_WEITERE} />
      </details>
    </>
  );
}

function EntscheidungenKarte({
  entscheidungen,
  notizen,
  onNotizen,
}: { entscheidungen: EventEntscheidung[] } & Pick<Props, 'notizen' | 'onNotizen'>) {
  const { t } = useTranslation('game');
  const id = useId();
  return (
    <>
      <p className={styles.hinweis}>{t('game:nachbesprechung.karte.entscheidungen.notizHinweis')}</p>
      <ul className={styles.liste}>
        {entscheidungen.map((e, i) => {
          const { titel, option } = entscheidungsTexte(t, e);
          return (
            <li key={e.eventId} className={styles.eintrag}>
              <h3 className={styles.eintragTitel}>
                <span className={styles.monat}>{t('game:nachbesprechung.monat', { monat: e.monat })}</span> {titel}
              </h3>
              <p>{t('game:nachbesprechung.karte.entscheidungen.gewaehlt', { option })}</p>
              <p id={`${id}-frage-${i}`} className={styles.reflexion}>
                {t(`game:nachbesprechung.karte.entscheidungen.fragen.${i}`)}
              </p>
              <label className={styles.notizLabel} htmlFor={`${id}-notiz-${i}`}>
                {t('game:nachbesprechung.karte.entscheidungen.notizLabel')}
              </label>
              <textarea
                id={`${id}-notiz-${i}`}
                className={styles.notiz}
                aria-describedby={`${id}-frage-${i}`}
                rows={2}
                maxLength={NOTIZ_MAX}
                value={notizen[e.eventId] ?? ''}
                onChange={(ev) => onNotizen({ ...notizen, [e.eventId]: ev.target.value })}
              />
            </li>
          );
        })}
      </ul>
    </>
  );
}

function RealitaetKarte({ ids }: { ids: ModellgrenzeId[] }) {
  const { t } = useTranslation('game');
  return (
    <ul className={styles.liste}>
      {ids.map((id) => {
        const k = `game:nachbesprechung.modellgrenzen.${id}`;
        const { quelle } = MODELLGRENZEN.find((g) => g.id === id)!;
        return (
          <li key={id} className={styles.eintrag}>
            <h3 className={styles.eintragTitel}>{t(`${k}.titel`)}</h3>
            <dl className={styles.vergleich}>
              <dt>{t('game:nachbesprechung.karte.realitaet.imSpiel')}</dt>
              <dd>{t(`${k}.imSpiel`)}</dd>
              <dt>{t('game:nachbesprechung.karte.realitaet.inEcht')}</dt>
              <dd>{t(`${k}.inEcht`)}</dd>
            </dl>
            <a className={styles.quelle} href={quelle.url} target="_blank" rel="noopener noreferrer">
              {t('game:nachbesprechung.karte.realitaet.quelle', { name: quelle.name })}
              <span className={styles.srOnly}> ({t('game:nachbesprechung.karte.realitaet.neuerTab')})</span>
            </a>
          </li>
        );
      })}
    </ul>
  );
}

export function Nachbesprechung({ state, notizen, onNotizen, onWeiter }: Props) {
  const { t } = useTranslation('game');
  const vertiefungImmer = useUIStore((s) => s.playerSettings.vertiefungImmer);
  const setPlayerSettings = useUIStore((s) => s.setPlayerSettings);

  const momente = useMemo(() => waehleSchluesselmomente(state), [state]);
  const entscheidungen = useMemo(() => waehleEntscheidungen(state), [state]);
  const grenzen = useMemo(() => erlebteModellgrenzen(state), [state]);
  const gesetz = useMemo(() => praegendesGesetzMitStimmen(state), [state]);

  // Karten ohne Inhalt entfallen (z. B. „Ein Gesetz, viele Sichten“ ohne beschlossenes Gesetz)
  const vertiefung: Karte[] = [
    ...(entscheidungen.length > 0 ? (['entscheidungen'] as const) : []),
    ...(grenzen.length > 0 ? (['realitaet'] as const) : []),
    ...(gesetz ? (['sichten'] as const) : []),
  ];

  // Nur der Startwert zählt: Umschalten der Einstellung ordnet laufende Karten nicht um.
  const [modus, setModus] = useState<'kurz' | 'erweitert' | 'alle'>(vertiefungImmer ? 'alle' : 'kurz');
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
    sichten: () => gesetz && <UrteilPerspektivenListe gesetze={[gesetz]} ohneTitel />,
  };

  return (
    <section ref={wrapRef} className={styles.wrap} aria-label={t('game:nachbesprechung.ueberschrift')}>
      <div className={styles.kopf}>
        <span className={styles.fortschritt}>
          {t('game:nachbesprechung.fortschritt', { nr: index + 1, gesamt: karten.length })}
        </span>
        {!letzte && (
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

      {letzte && vertiefung.length > 0 && (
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
