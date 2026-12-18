/**
 * Mehrperspektiven-Urteil: Aufschlüsselung der vier Urteils-Kriterien (Teil B) und die
 * Stimmen gesellschaftlicher Gruppen zu den beschlossenen Gesetzen (Teil A, nur Anzeige).
 */
import { useTranslation } from 'react-i18next';
import type { Law, UrteilDetail, UrteilHaltung, UrteilTeilpunkte } from '../../../core/types';
import { AUSSAGEKRAFT_VOLL_AB_GESETZE } from '../../../core/urteil';
import styles from './UrteilAuswertung.module.css';

const KRITERIEN = ['wirksamkeit', 'soliditaet', 'legitimation', 'kohaerenz'] as const;

/** Haltung nie nur über Farbe: Icon + Text (Barrierefreiheit) */
const HALTUNG_ICON: Record<UrteilHaltung, string> = {
  positiv: '▲',
  gemischt: '◆',
  kritisch: '▼',
};

const fmt = (x: number) => (Math.round(x * 10) / 10).toLocaleString(undefined, { maximumFractionDigits: 1 });

type TeilpunkteProps = {
  teilpunkte: UrteilTeilpunkte;
  detail: UrteilDetail | null | undefined;
};

export function UrteilTeilpunkteListe({ teilpunkte, detail }: TeilpunkteProps) {
  const { t } = useTranslation('game');
  const params: Record<(typeof KRITERIEN)[number], Record<string, string | number>> = {
    wirksamkeit: { eingetreten: detail?.wirksamEingetreten ?? '–', gesetze: detail?.gesetze ?? '–' },
    soliditaet: {
      fin: detail ? fmt(detail.finanzierung) : '–',
      sb: detail ? fmt(detail.schuldenbremse) : '–',
      vf: detail ? fmt(detail.verfassung) : '–',
    },
    legitimation: { glatt: detail?.glattBeschlossen ?? '–', gesetze: detail?.gesetze ?? '–' },
    kohaerenz: { treu: detail?.agendaTreu ?? '–', gesetze: detail?.gesetze ?? '–' },
  };
  return (
    <div className={styles.block}>
      <p className={styles.hinweis}>{t('urteil.erklaerung')}</p>
      <ul className={styles.kriterien} data-testid="urteil-teilpunkte">
        {KRITERIEN.map((k) => (
          <li key={k} className={styles.kriterium}>
            <div className={styles.kriteriumKopf}>
              <span className={styles.kriteriumName}>{t(`urteil.kriterium.${k}`)}</span>
              <strong className={styles.kriteriumPunkte}>
                {t('urteil.punkte', { pts: fmt(teilpunkte[k]) })}
              </strong>
            </div>
            <div
              className={styles.balken}
              role="progressbar"
              aria-label={t(`urteil.kriterium.${k}`)}
              aria-valuemin={0}
              aria-valuemax={25}
              aria-valuenow={teilpunkte[k]}
            >
              <span style={{ width: `${(teilpunkte[k] / 25) * 100}%` }} />
            </div>
            <p className={styles.kriteriumText}>{t(`urteil.erklaerungKriterium.${k}`, params[k])}</p>
          </li>
        ))}
      </ul>
      {detail?.haushaltsFaktor !== undefined && detail.haushaltsFaktor < 1 && (
        <p className={styles.hinweis}>{t('urteil.haushaltslage', { f: fmt(detail.haushaltsFaktor) })}</p>
      )}
      {detail?.summe !== undefined && (
        <p className={styles.hinweis} data-testid="urteil-staffelung">
          {t('urteil.staffelung', { summe: fmt(detail.summe) })}
        </p>
      )}
      {detail && detail.aussagekraft < 1 && (
        <p className={styles.hinweis}>
          {t('urteil.aussagekraft', { n: AUSSAGEKRAFT_VOLL_AB_GESETZE, f: fmt(detail.aussagekraft) })}
        </p>
      )}
    </div>
  );
}

type PerspektivenProps = {
  gesetze: Law[];
  /** Höchstens so viele Gesetze anzeigen (Reihenfolge wie übergeben) */
  max?: number;
};

export function UrteilPerspektivenListe({ gesetze, max }: PerspektivenProps) {
  const { t } = useTranslation('game');
  const mit = gesetze.filter((g) => (g.urteil_perspektiven?.length ?? 0) > 0);
  const anzeigen = max != null ? mit.slice(0, max) : mit;
  return (
    <div className={styles.block}>
      <h4 className={styles.titel}>{t('urteil.perspektivenTitel')}</h4>
      <p className={styles.hinweis}>{t('urteil.perspektivenHinweis')}</p>
      {anzeigen.length === 0 ? (
        <p className={styles.hinweis}>{t('urteil.keinePerspektiven')}</p>
      ) : (
        anzeigen.map((g) => (
          <section key={g.id} className={styles.gesetz} aria-label={g.titel}>
            <h5 className={styles.gesetzTitel}>{g.titel}</h5>
            <ul className={styles.stimmen}>
              {g.urteil_perspektiven!.map((p, i) => (
                <li key={`${p.stimme}-${i}`} className={`${styles.stimme} ${styles[`haltung_${p.haltung}`]}`}>
                  <div className={styles.stimmeKopf}>
                    <span className={styles.stimmeName}>{t(`urteil.stimme.${p.stimme}`)}</span>
                    <span className={styles.haltung}>
                      <span aria-hidden>{HALTUNG_ICON[p.haltung]}</span> {t(`urteil.haltung.${p.haltung}`)}
                    </span>
                  </div>
                  <p className={styles.stimmeText}>{p.text}</p>
                </li>
              ))}
            </ul>
          </section>
        ))
      )}
    </div>
  );
}
