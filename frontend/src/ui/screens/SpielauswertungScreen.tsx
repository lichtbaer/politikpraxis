/**
 * SMA-343: Vollständige Legislatur-Auswertung (6 Blöcke + Opt-In + Aktionen)
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import {
  berechneLegislaturBewertung,
  berechneMilieuBilanz,
  berechneTitel,
  berechneTop3Gesetze,
  berechneTopPolitikfeld,
} from '../../core/auswertung';
import { getKoalitionspartner } from '../../core/systems/koalition';
import {
  berechneWahlnachtParteienErgebnis,
  berechneWahlnachtKoalitionsoptionen,
  WAHLNACHT_SPERRKLAUSEL_PROZENT,
} from '../../core/systems/election/wahlnachtParteien';
import { checkAchievements, getAllAchievements } from '../../core/systems/achievements';
import { useGameStore } from '../../store/gameStore';
import { legislaturMisserfolgGrund } from '../../core/spielziel';
import { useAuthStore } from '../../store/authStore';
import { useContentStore } from '../../store/contentStore';
import type { Milieu } from '../../core/types';
import { BewertungRadarChart } from '../components/BewertungRadarChart/BewertungRadarChart';

const EMPTY_MILIEUS: Milieu[] = [];
import { fetchCommunityStats, getOrCreateStatsSessionId, postGameStats } from '../../services/stats';
import { useUIStore } from '../../store/uiStore';
import { PLAYTEST_CONFIG } from '../../config/playtest';
import { UserTestFeedbackModal } from '../components/UserTestFeedbackModal/UserTestFeedbackModal';
import styles from './SpielauswertungScreen.module.css';
import { UrteilTeilpunkteListe } from '../components/UrteilAuswertung/UrteilAuswertung';

type Props = {
  wahlergebnis: number;
  gewonnen: boolean;
  threshold: number;
  /**
   * #482: Regierung vorzeitig gestürzt — es fand keine Wahl statt, daher werden
   * Wahlergebnis, Wahlhürde und Parteien-Hochrechnung ausgeblendet.
   */
  vorzeitigesEnde?: boolean;
};

/**
 * berechneTitel liefert „Die Klimakanzlerin / Der Klimakanzler“ — angezeigt wird die Form,
 * die zur gewählten Anrede passt (they/them: beide Formen).
 */
function titelFuerAnrede(titel: string, geschlecht: 'sie' | 'er' | 'they' | undefined): string {
  const teile = titel.split(' / ');
  if (teile.length !== 2 || geschlecht === 'they') return titel;
  return geschlecht === 'er' ? teile[1] : teile[0];
}

export function SpielauswertungScreen({ wahlergebnis, gewonnen, threshold, vorzeitigesEnde = false }: Props) {
  const { t } = useTranslation(['game', 'common']);
  const { state, complexity, spielerPartei, content, resetGame } = useGameStore();
  const isLoggedIn = useAuthStore((s) => s.isLoggedIn);
  const accessToken = useAuthStore((s) => s.accessToken);
  const milieus = useContentStore((s) => s.milieus ?? EMPTY_MILIEUS);
  const navigate = useNavigate();
  const showToast = useUIStore((s) => s.showToast);

  const [optIn, setOptIn] = useState(false);
  const [showFeedbackModal, setShowFeedbackModal] = useState(false);
  const [gameStatId, setGameStatId] = useState<string | null>(null);
  const submittedRef = useRef(false);
  const [community, setCommunity] = useState<Awaited<ReturnType<typeof fetchCommunityStats>> | null>(
    null,
  );

  const achievements = useMemo(() => {
    checkAchievements(state);
    return getAllAchievements();
  }, [state]);

  const bewertung = berechneLegislaturBewertung(state);
  const titel = berechneTitel(state);
  const spielziel = state.spielziel;
  const wahlUeberHuerde = state.wahlUeberHuerde ?? (wahlergebnis >= threshold);
  const top3 = berechneTop3Gesetze(state);
  const topPf = berechneTopPolitikfeld(state);

  // Issue #266: Leichtes Verhältniswahl-Modell — nur ab Stufe 3, reine Auswertung/Präsentation.
  const parteienErgebnis = useMemo(
    () =>
      complexity >= 3 && !vorzeitigesEnde ? berechneWahlnachtParteienErgebnis(state, wahlergebnis) : [],
    [complexity, state, wahlergebnis, vorzeitigesEnde],
  );
  const koalitionsoptionen = useMemo(
    () => berechneWahlnachtKoalitionsoptionen(parteienErgebnis),
    [parteienErgebnis],
  );

  const milieuLabel = useCallback(
    (id: string) => {
      const m = milieus.find((x) => x.id === id);
      return m ? t(`game:milieu.${id}`, m.kurz ?? id) : id;
    },
    [milieus, t],
  );
  const { gewinner, verlierer } = berechneMilieuBilanz(state, milieuLabel);

  const beschlossen = state.gesetze.filter((g) => g.status === 'beschlossen').length;
  /** Am BT gescheitert (blockiert) */
  const gescheitert = state.gesetze.filter(
    (g) => g.status === 'blockiert' && g.blockiert === 'bundestag',
  ).length;
  const koalBruch = state.firedEvents?.includes('koalitionsbruch') ?? false;
  const saldo = state.haushalt?.saldo ?? 0;
  const saldoStart = -20;
  const konjunkturHistory = state.haushaltSaldoHistory ?? [];

  const buildPayload = useCallback(() => {
    const partei = spielerPartei?.id ?? 'sdp';
    return {
      session_id: getOrCreateStatsSessionId(),
      partei,
      complexity,
      gewonnen,
      wahlprognose: Math.round(wahlergebnis * 10) / 10,
      monate_gespielt: state.month,
      gesetze_beschlossen: beschlossen,
      gesetze_gescheitert: gescheitert,
      koalitionsbruch: koalBruch,
      saldo_final: saldo,
      gini_final: state.kpi.gi,
      arbeitslosigkeit_final: state.kpi.al,
      medienklima_final: Math.round(state.medienKlima ?? 50),
      skandale_gesamt: state.skandaleGesamt ?? 0,
      pk_verbraucht: state.pkVerbrauchtGesamt ?? 0,
      top_politikfeld: topPf,
      bewertung_gesamt: spielziel?.gesamtnote ?? bewertung.gesamtnote,
      spielziel_gesamtpunkte: spielziel?.gesamtpunkte,
      titel,
    };
  }, [
    beschlossen,
    bewertung.gesamtnote,
    spielziel,
    complexity,
    gescheitert,
    gewonnen,
    koalBruch,
    saldo,
    spielerPartei?.id,
    state.kpi.al,
    state.kpi.gi,
    state.medienKlima,
    state.month,
    state.pkVerbrauchtGesamt,
    state.skandaleGesamt,
    titel,
    topPf,
    wahlergebnis,
  ]);

  const sendStatsOnce = useCallback(async () => {
    if (submittedRef.current) return true;
    submittedRef.current = true;
    try {
      const result = await postGameStats({ ...buildPayload(), opt_in_community: optIn }, accessToken);
      setGameStatId(result.id ?? null);
      return true;
    } catch (e) {
      submittedRef.current = false;
      showToast(
        t('common:stats.submitError', 'Statistik konnte nicht gesendet werden.'),
        'warning',
      );
      console.warn(e);
      return false;
    }
  }, [accessToken, buildPayload, optIn, showToast, t]);

  useEffect(() => {
    if (!optIn) return;
    let cancelled = false;
    void (async () => {
      try {
        const c = await fetchCommunityStats();
        if (!cancelled) setCommunity(c);
      } catch {
        if (!cancelled) setCommunity(null);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [optIn]);

  const handleNeuesSpiel = async () => {
    await sendStatsOnce();
    resetGame();
    navigate('/setup');
  };

  const handleNochmalPartei = async () => {
    await sendStatsOnce();
    resetGame({ keepPartei: true });
    navigate('/setup');
  };

  const handleHauptmenue = async () => {
    await sendStatsOnce();
    resetGame();
    navigate('/');
  };

  const handleSaveAuswertung = async () => {
    const ok = await sendStatsOnce();
    if (ok) {
      showToast(t('common:stats.savedHint', 'Auswertung wurde übermittelt.'), 'success');
    }
  };

  const partnerName = getKoalitionspartner(content, state)?.name ?? '—';
  const misserfolgGrund = spielziel ? legislaturMisserfolgGrund(spielziel, complexity) : null;
  const maxBar = Math.max(1, ...konjunkturHistory.map((x) => Math.abs(x)));

  return (
    <div className={styles.wrap}>
      <div className={styles.block}>
        <div className={styles.grade}>
          {spielziel ? spielziel.gesamtnote : bewertung.gesamtnote}
        </div>
        <div className={styles.titel}>{titelFuerAnrede(titel, state.kanzlerGeschlecht)}</div>
        {spielziel ? (
          <>
            <p className={styles.muted}>
              {t(
                'game:auswertung.spielzielHint',
                'Gesamtnote aus Legislatur-Bilanz (30 %), Agenda (35 %) und historischem Urteil der Gesetze (35 %). Das Wahlergebnis wirkt als Bonus oder Malus: bis zu +15 Punkte über, bis zu −15 Punkte unter der Wahlhürde.',
              )}
            </p>
            <div className={styles.spielzielMeta}>
              <span>
                {t('game:auswertung.spielzielPunkte', '{{pts}} von 100 Punkten', {
                  pts: spielziel.gesamtpunkte.toFixed(1),
                })}
              </span>
            </div>
            <div className={styles.dimGrid}>
              <div className={styles.dimItem}>
                {t('game:auswertung.spielzielBilanz', 'Bilanz (30 %)')}: {spielziel.bilanzPunkte}
              </div>
              <div className={styles.dimItem}>
                {t('game:auswertung.spielzielAgenda', 'Agenda (35 %)')}: {spielziel.agendaPunkte}
              </div>
              <div className={styles.dimItem}>
                {t('game:auswertung.spielzielUrteil', 'Historisches Urteil (35 %)')}: {spielziel.urteilPunkte}
              </div>
              <div className={styles.dimItem}>
                {spielziel.wahlbonus < 0
                  ? `${t('game:auswertung.spielzielWahlmalus', 'Wahlmalus')}: −${Math.abs(spielziel.wahlbonus).toFixed(1)}`
                  : `${t('game:auswertung.spielzielWahlbonus', 'Wahlbonus')}: +${spielziel.wahlbonus.toFixed(1)}`}
              </div>
            </div>
            {(spielziel.agendaSpielerGesamt > 0 || spielziel.agendaKoalitionGesamt > 0) && (
              <p className={styles.muted}>
                {t('game:auswertung.spielzielAgendaDetail', 'Agenda erfüllt: Spieler {{sE}}/{{sG}}, Koalition {{kE}}/{{kG}}', {
                  sE: spielziel.agendaSpielerErfuellt,
                  sG: spielziel.agendaSpielerGesamt,
                  kE: spielziel.agendaKoalitionErfuellt,
                  kG: spielziel.agendaKoalitionGesamt,
                })}
              </p>
            )}
            {spielziel.beschlosseneGesetzeUrteil > 0 && (
              <p className={styles.muted}>
                {t(
                  'game:auswertung.spielzielUrteilDetail',
                  'Historisches Urteil über {{n}} beschlossene Gesetze: Wirksamkeit, Solidität, Legitimation und Kohärenz (je bis 25 Punkte).',
                  { n: spielziel.beschlosseneGesetzeUrteil },
                )}
              </p>
            )}
            {spielziel.urteilTeilpunkte && (
              <UrteilTeilpunkteListe teilpunkte={spielziel.urteilTeilpunkte} detail={spielziel.urteilDetail} />
            )}
          </>
        ) : (
          <p className={styles.muted}>
            {t('game:auswertung.noteHint', 'Note aus fünf Dimensionen (Demokratie, Wirtschaft, …).')}
          </p>
        )}
        <p className={styles.muted}>
          {t('game:auswertung.profilHint', 'Zusätzliche Profil-Einordnung (fünf Dimensionen):')}
        </p>
        <BewertungRadarChart dimensionen={bewertung.dimensionen} />
        <div className={styles.dimGrid}>
          {(
            [
              ['demokratie', bewertung.dimensionen.demokratie],
              ['wirtschaft', bewertung.dimensionen.wirtschaft],
              ['gesellschaft', bewertung.dimensionen.gesellschaft],
              ['kommunikation', bewertung.dimensionen.kommunikation],
              ['effizienz', bewertung.dimensionen.effizienz],
            ] as const
          ).map(([key, val]) => (
            <div key={key} className={styles.dimItem}>
              {t(`game:auswertung.dim.${key}`, key)}: {val}
            </div>
          ))}
        </div>
      </div>

      {!vorzeitigesEnde && (
        <div className={styles.block}>
          <h3>{t('game:auswertung.blockWahl', 'Wahlergebnis')}</h3>
          <p>
            {wahlUeberHuerde
              ? t('game:auswertung.wahlHuerdeJa', {
                  pct: wahlergebnis.toFixed(1),
                  threshold,
                  partei: spielerPartei?.kuerzel ?? '—',
                })
              : t('game:auswertung.wahlHuerdeNein', {
                  pct: wahlergebnis.toFixed(1),
                  threshold,
                  partei: spielerPartei?.kuerzel ?? '—',
                })}
          </p>
          {spielziel && (
            <p className={styles.muted}>
              {gewonnen
                ? t('game:auswertung.legislaturErfolgJa')
                : misserfolgGrund === 'kein_gesetz'
                  ? t('game:auswertung.legislaturErfolgNeinOhneGesetz')
                  : misserfolgGrund === 'agenda'
                    ? t('game:auswertung.legislaturErfolgNeinAgenda', {
                        erfuellt: spielziel.agendaSpielerErfuellt,
                        gesamt: spielziel.agendaSpielerGesamt,
                      })
                    : t('game:auswertung.legislaturErfolgNein')}
            </p>
          )}
          <p className={styles.muted}>
            {t('game:auswertung.koalition', 'Koalition: {{partner}}', { partner: partnerName })}
          </p>
        </div>
      )}

      {parteienErgebnis.length > 0 && (
        <div className={styles.block}>
          <h3>{t('game:auswertung.blockParteien', 'Wahlnacht: Parteien-Ergebnis')}</h3>
          <p className={styles.muted}>
            {t(
              'game:auswertung.parteienHuerdeHinweis',
              'Parteien unter {{schwelle}} % Stimmenanteil scheitern an der Sperrklausel und erhalten keine Sitze.',
              { schwelle: WAHLNACHT_SPERRKLAUSEL_PROZENT },
            )}
          </p>
          <div className={styles.parteienList}>
            {parteienErgebnis.map((p) => (
              <div
                key={p.id}
                className={`${styles.parteiRow} ${!p.ueberHuerde ? styles.parteiRowUnterHuerde : ''}`}
              >
                <span>{p.kuerzel}</span>
                <span className={styles.parteiBarTrack}>
                  <span
                    className={styles.parteiBarFill}
                    style={{ width: `${Math.min(100, p.stimmenanteil)}%` }}
                  />
                </span>
                <span>
                  {p.stimmenanteil.toFixed(1)}%
                  {!p.ueberHuerde && ` (${t('game:auswertung.unterHuerde', 'unter Hürde')})`}
                </span>
              </div>
            ))}
          </div>

          {koalitionsoptionen.length > 0 && (
            <>
              <p className={styles.muted}>
                {t('game:auswertung.koalitionsoptionenHinweis', 'Mögliche Koalitionen nach der Wahl:')}
              </p>
              <div className={styles.koalitionOptionen}>
                {koalitionsoptionen.map((option) => (
                  <div
                    key={option.partnerIds.join('-')}
                    className={`${styles.koalitionOption} ${option.mehrheitsfaehig ? styles.koalitionOptionMehrheit : ''}`}
                  >
                    {t(
                      'game:auswertung.koalitionsoptionZeile',
                      '{{partei}} + {{partner}} — {{sitze}} % ({{status}})',
                      {
                        partei: spielerPartei?.kuerzel ?? '—',
                        partner: option.partnerNamen.join(' + '),
                        sitze: option.sitzanteilSumme.toFixed(1),
                        status: option.mehrheitsfaehig
                          ? t('game:auswertung.mehrheitsfaehig', 'mehrheitsfähig')
                          : t('game:auswertung.keineMehrheit', 'keine Mehrheit'),
                      },
                    )}
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      )}

      <div className={styles.block}>
        <h3>{t('game:auswertung.blockBilanz', 'Regierungsbilanz')}</h3>
        <div className={styles.grid2}>
          <span>{t('game:auswertung.beschlossen', 'Gesetze beschlossen')}</span>
          <strong>{beschlossen}</strong>
          <span>{t('game:auswertung.gescheitert', 'Gesetze gescheitert')}</span>
          <strong>{gescheitert}</strong>
          <span>{t('game:auswertung.pk', 'PK verbraucht (geschätzt)')}</span>
          <strong>{state.pkVerbrauchtGesamt ?? 0}</strong>
          <span>{t('game:auswertung.koalBruch', 'Koalitionsbruch-Ereignis')}</span>
          <strong>{koalBruch ? t('common:yes', 'Ja') : t('common:no', 'Nein')}</strong>
          <span>{t('game:auswertung.skandale', 'Medien-Skandale')}</span>
          <strong>{state.skandaleGesamt ?? 0}</strong>
        </div>
        {vorzeitigesEnde && (
          <p className={styles.muted}>
            {t('game:auswertung.koalition', 'Koalition: {{partner}}', { partner: partnerName })}
          </p>
        )}
      </div>

      <div className={styles.block}>
        <h3>{t('game:auswertung.blockWirtschaft', 'Wirtschaft & Haushalt')}</h3>
        <div className={styles.grid2}>
          <span>{t('game:auswertung.saldoStart', 'Saldo zu Beginn (Beispiel)')}</span>
          <strong>{saldoStart} Mrd. €</strong>
          <span>{t('game:auswertung.saldoEnde', 'Saldo am Ende')}</span>
          <strong>{saldo.toFixed(1)} Mrd. €</strong>
          <span>{t('game:auswertung.al', 'Arbeitslosigkeit')}</span>
          <strong>{state.kpi.al.toFixed(1)}%</strong>
          <span>{t('game:auswertung.gini', 'Gini')}</span>
          <strong>{state.kpi.gi.toFixed(1)}</strong>
        </div>
        {konjunkturHistory.length > 0 && (
          <div>
            <p className={styles.muted}>{t('game:auswertung.konjunktur', 'Haushalt-Saldo-Verlauf')}</p>
            <div className={styles.chartRow} aria-hidden>
              {konjunkturHistory.slice(-24).map((v, i) => (
                <div
                  key={i}
                  className={styles.bar}
                  style={{ height: `${(Math.abs(v) / maxBar) * 100}%` }}
                />
              ))}
            </div>
          </div>
        )}
      </div>

      <div className={styles.block}>
        <h3>{t('game:auswertung.blockMilieu', 'Milieus — Gewinner & Verlierer')}</h3>
        <p className={styles.muted}>{t('game:auswertung.milieuHint', 'Zustimmung vs. Legislaturbeginn')}</p>
        <p>
          <strong>{t('game:auswertung.gewinner', 'Gewinner')}</strong>
        </p>
        <ul className={styles.list}>
          {gewinner.length === 0 ? (
            <li>—</li>
          ) : (
            gewinner.map((r) => (
              <li key={r.milieuId}>
                {r.label}: {r.start} → {r.ende} ({r.delta > 0 ? '+' : ''}
                {r.delta})
              </li>
            ))
          )}
        </ul>
        <p>
          <strong>{t('game:auswertung.verlierer', 'Verlierer')}</strong>
        </p>
        <ul className={styles.list}>
          {verlierer.length === 0 ? (
            <li>—</li>
          ) : (
            verlierer.map((r) => (
              <li key={r.milieuId}>
                {r.label}: {r.start} → {r.ende} ({r.delta})
              </li>
            ))
          )}
        </ul>
      </div>

      <div className={styles.block}>
        <h3>{t('game:auswertung.blockTopGesetze', 'Prägende Gesetze (Milieu-Impact)')}</h3>
        <ol className={styles.list}>
          {top3.length === 0 ? (
            <li>—</li>
          ) : (
            top3.map((e) => (
              <li key={e.gesetz.id}>
                {e.gesetz.kurz} ({e.impactScore.toFixed(0)} Impact)
              </li>
            ))
          )}
        </ol>
      </div>

      {optIn && community && community.gesamt > 0 && (
        <div className={styles.block}>
          <h3>{t('game:auswertung.blockCommunity', 'Vergleich (Community)')}</h3>
          <p className={styles.communityHint}>
            {t('game:auswertung.communityHint', 'Nur anonyme Opt-in-Daten.')}
          </p>
          <div className={styles.grid2}>
            <span>{t('game:auswertung.commGewinnrate', 'Ø Gewinnrate')}</span>
            <strong>{community.gewinnrate}%</strong>
            <span>{t('game:auswertung.commWahl', 'Ø Wahlprognose')}</span>
            <strong>{community.wahlprognose_avg}%</strong>
          </div>
        </div>
      )}

      {achievements.length > 0 && (
        <div className={styles.block}>
          <h3>{t('game:auswertung.blockAchievements', 'Errungenschaften')}</h3>
          <div className={styles.achievementGrid}>
            {achievements.map((a) => (
              <div
                key={a.id}
                className={`${styles.achievementTile} ${a.unlocked ? styles.achievementUnlocked : styles.achievementLocked}`}
                title={a.desc}
              >
                <span className={styles.achievementTitle}>{a.unlocked ? a.title : '???'}</span>
                <span className={styles.achievementDesc}>{a.unlocked ? a.desc : t('game:auswertung.achievementLocked', 'Noch nicht freigeschaltet')}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className={styles.noteRow}>
        <input
          id="stats-opt-in"
          type="checkbox"
          checked={optIn}
          onChange={(e) => setOptIn(e.target.checked)}
        />
        <label htmlFor="stats-opt-in">
          {t(
            'game:auswertung.optIn',
            'Ich möchte zu den anonymen Community-Statistiken beitragen. Es werden keine persönlichen Daten übertragen.',
          )}
        </label>
      </div>

      {PLAYTEST_CONFIG.playtest_modus && (
        <div className={styles.feedbackHint}>
          <span>{t('common:userTestFeedback.spielendeHinweis', 'Wie war dein Erlebnis?')}</span>
          <button
            type="button"
            className={styles.feedbackHintBtn}
            onClick={() => setShowFeedbackModal(true)}
          >
            🐛 {t('common:userTestFeedback.spielendeLink', 'Feedback geben')}
          </button>
        </div>
      )}

      <div className={styles.actions}>
        <button type="button" className={styles.btnPrimary} onClick={() => void handleNeuesSpiel()}>
          {t('game:endScreen.neueLegislatur', 'Neues Spiel')}
        </button>
        <button type="button" className={styles.btnSecondary} onClick={() => void handleNochmalPartei()}>
          {t('game:auswertung.nochmalPartei', 'Nochmal als {{partei}}', {
            partei: spielerPartei?.kuerzel ?? 'SDP',
          })}
        </button>
        {isLoggedIn && (
          <button type="button" className={styles.btnSecondary} onClick={() => void handleSaveAuswertung()}>
            {t('game:auswertung.save', 'Auswertung speichern')}
          </button>
        )}
        <button type="button" className={styles.btnSecondary} onClick={() => void handleHauptmenue()}>
          {t('game:endScreen.zumHauptmenue', 'Zum Hauptmenü')}
        </button>
      </div>

      {showFeedbackModal && (
        <UserTestFeedbackModal
          kontext="spielende"
          gameStatId={gameStatId}
          onClose={() => setShowFeedbackModal(false)}
        />
      )}
    </div>
  );
}
