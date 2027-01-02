/** Inhalte der fünf Nachbesprechungskarten, gemeinsam für Bildschirm, Ausdruck und Halbzeit-Stopp. */
import { useCallback, useId, useState } from 'react';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import type { EventEntscheidung, Law } from '../../../core/types';
import type { Schluesselmoment } from '../../../core/nachbesprechung';
import {
  MODELLANNAHMEN,
  modellannahmenWerte,
  type ModellannahmeId,
} from '../../../data/nachbesprechung/modellannahmen';
import type { GlossarKey } from '../../../data/glossar';
import { MODELLGRENZEN, type ModellgrenzeId } from '../../../data/nachbesprechung/modellgrenzen';
import { Glossar } from '../Glossar/Glossar';
import { UrteilPerspektivenListe } from '../UrteilAuswertung/UrteilAuswertung';
import styles from './Nachbesprechung.module.css';

/** Freitext je Ereignis-ID. Liegt nur im Arbeitsspeicher und wird nie übertragen. */
export type Notizen = Record<string, string>;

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

export function LegislaturKarte({ momente }: { momente: Schluesselmoment[] }) {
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

export function WertungKarte({ druck = false }: { druck?: boolean }) {
  const { t } = useTranslation('game');
  if (druck) return <Annahmen ids={[...ANNAHMEN_SOFORT, ...ANNAHMEN_WEITERE]} />;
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

export function EntscheidungenKarte({
  entscheidungen,
  notizen,
  onNotizen,
}: {
  entscheidungen: EventEntscheidung[];
  notizen: Notizen;
  /** Fehlt im Ausdruck: Notizen stehen dort als Text, leere als Feld zum Ausfüllen */
  onNotizen?: (notizen: Notizen) => void;
}) {
  const { t } = useTranslation('game');
  const id = useId();
  if (entscheidungen.length === 0) return <p>{t('game:nachbesprechung.karte.entscheidungen.leer')}</p>;
  return (
    <>
      {onNotizen && <p className={styles.hinweis}>{t('game:nachbesprechung.karte.entscheidungen.notizHinweis')}</p>}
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
              {onNotizen ? (
                <>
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
                </>
              ) : (
                <p className={styles.notizDruck}>{notizen[e.eventId]}</p>
              )}
            </li>
          );
        })}
      </ul>
    </>
  );
}

export function RealitaetKarte({ ids, druck = false }: { ids: ModellgrenzeId[]; druck?: boolean }) {
  const { t } = useTranslation('game');
  const [glossarKey, setGlossarKey] = useState<GlossarKey | null>(null);
  const schliesseGlossar = useCallback(() => setGlossarKey(null), []);
  if (ids.length === 0) return <p>{t('game:nachbesprechung.karte.realitaet.leer')}</p>;
  return (
    <>
      <ul className={styles.liste}>
        {ids.map((id) => {
          const k = `game:nachbesprechung.modellgrenzen.${id}`;
          const { quelle, glossar } = MODELLGRENZEN.find((g) => g.id === id)!;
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
              {!druck && (
                <button type="button" className={styles.glossarLink} onClick={() => setGlossarKey(glossar)}>
                  {t('game:nachbesprechung.karte.realitaet.glossar', { begriff: t(`game:glossar.entries.${glossar}.term`) })}
                </button>
              )}
            </li>
          );
        })}
      </ul>
      {glossarKey && <Glossar startKey={glossarKey} onClose={schliesseGlossar} />}
    </>
  );
}

export function SichtenKarte({ gesetz }: { gesetz: Law | null }) {
  const { t } = useTranslation('game');
  if (!gesetz) return <p>{t('game:nachbesprechung.karte.sichten.leer')}</p>;
  return <UrteilPerspektivenListe gesetze={[gesetz]} ohneTitel />;
}
