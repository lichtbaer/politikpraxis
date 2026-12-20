import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useShallow } from 'zustand/react/shallow';
import { useGameStore } from '../../store/gameStore';
import { useContentStore } from '../../store/contentStore';
import { useGameActions } from '../hooks/useGameActions';
import { featureActive } from '../../core/systems/features';
import { offeneUmsetzungen, EU_UMSETZUNG_PK } from '../../core/systems/eu';
import { VorbereitungModal } from '../components/VorbereitungModal/VorbereitungModal';
import type { Law, RouteType } from '../../core/types';
import type { TFunction } from 'i18next';
import { PolitikfeldIcon } from '../icons';
import styles from './EbeneView.module.css';

const STAEDTEBUENDNIS_PK = 10;
const KOMMUNAL_KONFERENZ_PK = 8;
const LAENDER_GIPFEL_PK = 12;
const PILOT_BESCHLEUNIGEN_PK = 6;
const LAENDER_PILOT_PK = 12;
const LAENDER_PILOT_MONATE = 5;

/** Vollständiger Gesetz-Titel; Kürzel nur wenn es vom Titel abweicht (SMA-402). */
function ebeneGesetzAnzeige(law: Law, t: TFunction<'game'>): { titel: string; kuerzelKlammer?: string } {
  const titel = law.titel || t(`game:laws.${law.id}.titel`, law.kurz);
  const kuerzel = law.kurz || t(`game:laws.${law.id}.kurz`, '');
  const kuerzelKlammer =
    kuerzel && kuerzel.trim() !== titel.trim() ? kuerzel : undefined;
  return { titel, kuerzelKlammer };
}

interface EbeneViewProps {
  type: 'eu' | 'land' | 'kommune';
}

const COLOR_VAR: Record<RouteType, string> = {
  eu: 'var(--eu-c)',
  land: 'var(--land-c)',
  kommune: 'var(--kom-c)',
};

export function EbeneView({ type }: EbeneViewProps) {
  const { t } = useTranslation('game');
  const { state, complexity } = useGameStore(useShallow((s) => ({ state: s.state, complexity: s.complexity })));
  const content = useContentStore();
  const actions = useGameActions();
  const activeLaws = state.gesetze.filter(
    (g) => g.status === 'ausweich' && g.route === type
  );
  const color = COLOR_VAR[type];
  const eu = state.eu;
  const showEUKlima = type === 'eu' && featureActive(complexity, 'eu_klima');
  const aktiveRoute = eu?.aktiveRoute;
  const umsetzungen = type === 'eu' ? offeneUmsetzungen(state) : [];
  const politikfelder = content.politikfelder ?? [];

  const hasKommunalPilot = featureActive(complexity, 'kommunal_pilot');
  const hasLaenderPilot = featureActive(complexity, 'laender_pilot');
  const jahr = Math.floor(state.month / 12);
  const kommunalKonferenzVerfuegbar =
    hasKommunalPilot && (state.kommunalKonferenzJahr ?? -1) < jahr;

  const vorstufenTyp = type === 'kommune' ? 'kommunal' : type === 'land' ? 'laender' : 'eu';
  const potentialLaws =
    complexity >= 2
      ? state.gesetze.filter((g) => {
          if (g.status !== 'entwurf') return false;
          const projekt = state.gesetzProjekte?.[g.id];
          const hatAktivenPilot = projekt?.aktiveVorstufen?.some(
            (v) => v.typ === vorstufenTyp && !v.abgeschlossen
          );
          if (hatAktivenPilot) return false;
          if (type === 'kommune') return g.kommunal_pilot_moeglich !== false;
          if (type === 'land') return g.laender_pilot_moeglich !== false;
          if (type === 'eu') return featureActive(complexity, 'eu_route') && g.eu_initiative_moeglich !== false;
          return false;
        })
      : [];

  const aktiveVorstufe =
    type === 'kommune' || type === 'land'
      ? Object.entries(state.gesetzProjekte ?? {}).find(([, p]) =>
          p.aktiveVorstufen.some(
            (v) => !v.abgeschlossen && v.typ === (type === 'kommune' ? 'kommunal' : 'laender')
          )
        )
      : null;

  const [selectedLaw, setSelectedLaw] = useState<Law | null>(null);
  const [alleAnzeigen, setAlleAnzeigen] = useState(false);

  const getGesetz = (id: string) => state.gesetze.find((g) => g.id === id);

  return (
    <div className={styles.root}>
      <h1 className={styles.title} style={{ color }}>
        {t(`game:routes.${type}`)}
      </h1>
      <p className={styles.desc}>{t(`game:ebene.${type}`)}</p>

      {showEUKlima && eu?.klima && Object.keys(eu.klima).length > 0 && (
        <div className={styles.euKlimaGrid}>
          <h3 className={styles.euKlimaTitle}>{t('game:eu.klimaTitle')}</h3>
          <p className={styles.euKlimaHint}>
            {t('game:eu.klimaHinweis', 'Wie offen die EU-Partner je Politikfeld für eine Initiative sind (0–100). Über 60 gut, unter 40 schwierig.')}
          </p>
          <div className={styles.euKlimaItems}>
            {(politikfelder.length > 0 ? politikfelder : Object.keys(eu.klima).map((id) => ({ id }))).map(
              (feld) => {
                const klimaVal = eu.klima[feld.id] ?? 50;
                const klimaClass =
                  klimaVal > 60 ? styles.klimaGut : klimaVal > 40 ? styles.klimaMittel : styles.klimaSchlecht;
                return (
                  <div key={feld.id} className={styles.euKlimaItem}>
                    <div className={styles.euKlimaKopf}>
                      <span className={styles.feldIcon}><PolitikfeldIcon feldId={feld.id} size={16} /></span>
                      <span className={styles.feldKurz}>
                        {t(`game:politikfeld.${feld.id}`, feld.id)}
                      </span>
                      <span className={styles.euKlimaWert}>{Math.round(klimaVal)}</span>
                    </div>
                    <div
                      className={styles.euKlimaBar}
                      role="meter"
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={Math.round(klimaVal)}
                      aria-label={t(`game:politikfeld.${feld.id}`, feld.id)}
                    >
                      <div
                        className={`${styles.euKlimaFill} ${klimaClass}`}
                        style={{ width: `${klimaVal}%` }}
                      />
                    </div>
                  </div>
                );
              }
            )}
          </div>
        </div>
      )}

      {type === 'kommune' && hasKommunalPilot && (
        <div className={styles.aktionen}>
          <h3 className={styles.aktionenTitle}>{t('game:ebene.aktionen')}</h3>
          <div className={styles.aktionenRow}>
            <button
              type="button"
              className={styles.aktionBtn}
              style={{ borderColor: color }}
              disabled={state.pk < STAEDTEBUENDNIS_PK}
              onClick={() => actions.staedtebuendnis()}
            >
              {t('game:ebene.staedtebuendnis')} ({STAEDTEBUENDNIS_PK} PK)
            </button>
            <button
              type="button"
              className={styles.aktionBtn}
              style={{ borderColor: color }}
              disabled={state.pk < KOMMUNAL_KONFERENZ_PK || !kommunalKonferenzVerfuegbar}
              onClick={() => actions.kommunalKonferenz()}
            >
              {t('game:ebene.kommunalKonferenz')} ({KOMMUNAL_KONFERENZ_PK} PK)
            </button>
            {aktiveVorstufe && (
              <button
                type="button"
                className={styles.aktionBtn}
                style={{ borderColor: color }}
                disabled={state.pk < PILOT_BESCHLEUNIGEN_PK}
                onClick={() => actions.pilotBeschleunigen(aktiveVorstufe[0], 'kommunal')}
              >
                {t('game:ebene.pilotBeschleunigen')} ({PILOT_BESCHLEUNIGEN_PK} PK)
              </button>
            )}
          </div>
        </div>
      )}

      {type === 'land' && hasLaenderPilot && (
        <div className={styles.aktionen}>
          <h3 className={styles.aktionenTitle}>{t('game:ebene.aktionen')}</h3>
          <div className={styles.aktionenRow}>
            <button
              type="button"
              className={styles.aktionBtn}
              style={{ borderColor: color }}
              disabled={state.pk < LAENDER_GIPFEL_PK}
              onClick={() => actions.laenderGipfel()}
            >
              {t('game:ebene.laenderGipfel')} ({LAENDER_GIPFEL_PK} PK)
            </button>
            {aktiveVorstufe && (
              <button
                type="button"
                className={styles.aktionBtn}
                style={{ borderColor: color }}
                disabled={state.pk < PILOT_BESCHLEUNIGEN_PK}
                onClick={() => actions.pilotBeschleunigen(aktiveVorstufe[0], 'laender')}
              >
                {t('game:ebene.pilotBeschleunigen')} ({PILOT_BESCHLEUNIGEN_PK} PK)
              </button>
            )}
          </div>
        </div>
      )}

      {type === 'eu' && aktiveRoute && (
        <div className={styles.euRouteAktiv}>
          <h3 className={styles.euRouteTitle}>{t('game:eu.aktiveRoute')}</h3>
          <div className={styles.euRouteCard}>
            <span className={styles.euRouteGesetz}>
              {getGesetz(aktiveRoute.gesetzId)?.titel ?? getGesetz(aktiveRoute.gesetzId)?.kurz ?? aktiveRoute.gesetzId}
            </span>
            <div className={styles.euRouteProgress}>
              <div className={styles.progressTrack}>
                <div
                  className={styles.progressFill}
                  style={{
                    width: `${Math.min(100, ((state.month - aktiveRoute.startMonat) / aktiveRoute.dauer) * 100)}%`,
                    backgroundColor: color,
                  }}
                />
              </div>
              <span className={styles.euRouteMonate}>
                {t('game:ebene.monate', {
                  progress: Math.min(aktiveRoute.dauer, state.month - aktiveRoute.startMonat),
                  duration: aktiveRoute.dauer,
                })}
              </span>
            </div>
            <span
              className={styles.euRouteChance}
              title={t(`game:euRechtsform.${aktiveRoute.rechtsform ?? 'richtlinie'}Tooltip`)}
            >
              {t('game:euRechtsform.aktiv', {
                rechtsform: t(`game:euRechtsform.${aktiveRoute.rechtsform ?? 'richtlinie'}`),
              })}
            </span>
            <span className={styles.euRouteChance}>
              {t('game:eu.erfolgschance', {
                pct: Math.round(aktiveRoute.erfolgschance * 100),
                  })}
            </span>
            <div className={styles.euRouteActions}>
              <button
                type="button"
                className={styles.euBtn}
                disabled={state.pk < 10}
                onClick={() => actions.euLobbyingRunde(aktiveRoute.gesetzId)}
              >
                {t('game:eu.lobbyingRunde')} (10 PK)
              </button>
              <button
                type="button"
                className={styles.euBtn}
                onClick={() => actions.euKompromissAnbieten(aktiveRoute.gesetzId)}
              >
                {t('game:eu.kompromissAnbieten')}
              </button>
            </div>
          </div>
        </div>
      )}

      {umsetzungen.length > 0 && (
        <div className={styles.euRouteAktiv}>
          <h3 className={styles.euRouteTitle}>{t('game:eu.umsetzung.titel')}</h3>
          <p className={styles.potentialHint}>{t('game:eu.umsetzung.hinweis')}</p>
          {umsetzungen.map((u) => {
            const rest = u.fristMonat - state.month;
            const stufe = u.verfahrensStufe ?? 0;
            return (
              <div key={u.gesetzId} className={styles.euRouteCard}>
                <span className={styles.euRouteGesetz}>
                  {getGesetz(u.gesetzId)?.titel ?? getGesetz(u.gesetzId)?.kurz ?? u.gesetzId}
                </span>
                <span className={styles.euRouteChance}>
                  {rest >= 0
                    ? t('game:eu.umsetzung.frist', { count: rest })
                    : t('game:eu.umsetzung.ueberfaellig', { count: -rest })}
                </span>
                {stufe > 0 && (
                  <span className={styles.euRouteChance} title={t('game:eu.umsetzung.verfahrenTooltip')}>
                    {t(`game:eu.umsetzung.stufe${stufe}`)}
                  </span>
                )}
                <div className={styles.euRouteActions}>
                  <button
                    type="button"
                    className={styles.euBtn}
                    disabled={state.pk < EU_UMSETZUNG_PK}
                    onClick={() => actions.richtlinieUmsetzen(u.gesetzId)}
                  >
                    {t('game:eu.umsetzung.button')} ({EU_UMSETZUNG_PK} PK)
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {potentialLaws.length > 0 && (
        <div className={styles.potential}>
          <h3 className={styles.potentialTitle}>{t('game:ebene.potentialTitle')}</h3>
          <p className={styles.potentialHint}>
            {t(`game:ebene.potentialHintTyp.${type}`, { defaultValue: t('game:ebene.potentialHint') })}
          </p>
          <div className={styles.potentialGrid}>
            {(alleAnzeigen ? potentialLaws : potentialLaws.slice(0, 8)).map((law) => {
              const zeile = ebeneGesetzAnzeige(law, t);
              return (
                <div key={law.id} className={styles.potentialCard}>
                  <span className={styles.potentialName}>
                    {zeile ? (
                      <>
                        {zeile.titel}
                        {zeile.kuerzelKlammer && (
                          <span className={styles.potentialKuerzel}> ({zeile.kuerzelKlammer})</span>
                        )}
                      </>
                    ) : (
                      law.kurz || law.titel || t(`game:laws.${law.id}.kurz`)
                    )}
                  </span>
                  <button
                    type="button"
                    className={styles.potentialBtn}
                    style={{ borderColor: color }}
                    title={
                      type === 'land'
                        ? t('game:vorbereitungModal.laenderPilotTooltip', {
                            cost: LAENDER_PILOT_PK,
                            duration: LAENDER_PILOT_MONATE,
                          })
                        : undefined
                    }
                    onClick={() => setSelectedLaw(law)}
                  >
                    {t(`game:ebene.startPilot.${type}`)}
                    {type === 'land' && (
                      <span className={styles.potentialKosten}> · {LAENDER_PILOT_PK} PK · {LAENDER_PILOT_MONATE} Mo.</span>
                    )}
                  </button>
                </div>
              );
            })}
          </div>
          {potentialLaws.length > 8 && (
            <button
              type="button"
              className={styles.mehrAnzeigen}
              onClick={() => setAlleAnzeigen((v) => !v)}
              aria-expanded={alleAnzeigen}
            >
              {alleAnzeigen
                ? t('game:ebene.wenigerAnzeigen', 'Weniger anzeigen')
                : t('game:ebene.alleAnzeigen', { count: potentialLaws.length, defaultValue: `Alle ${potentialLaws.length} anzeigen` })}
            </button>
          )}
        </div>
      )}

      <div className={styles.list}>
        {activeLaws.length === 0 ? (
          potentialLaws.length === 0 ? (
            <p className={styles.empty}>{t('game:ebene.empty')}</p>
          ) : null
        ) : (
          activeLaws.map((law) => {
            const routeProgress =
              type === 'eu' && aktiveRoute?.gesetzId === law.id
                ? Math.min(aktiveRoute.dauer, state.month - aktiveRoute.startMonat)
                : law.rprog;
            const routeDur = type === 'eu' && aktiveRoute?.gesetzId === law.id ? aktiveRoute.dauer : law.rdur;

            const lawTitleZeile = ebeneGesetzAnzeige(law, t);

            return (
              <div key={law.id} className={styles.lawCard}>
                <div className={styles.lawHeader}>
                  <span className={styles.lawTitle}>
                    {lawTitleZeile ? (
                      <>
                        {lawTitleZeile.titel}
                        {lawTitleZeile.kuerzelKlammer && (
                          <span className={styles.lawTitleKuerzel}> ({lawTitleZeile.kuerzelKlammer})</span>
                        )}
                      </>
                    ) : (
                      law.kurz || law.titel || t(`game:laws.${law.id}.kurz`)
                    )}
                  </span>
                  <span className={styles.lawProgress}>
                    {t('game:ebene.monate', { progress: routeProgress, duration: routeDur })}
                  </span>
                </div>
                <div className={styles.progressTrack}>
                  <div
                    className={styles.progressFill}
                    style={{
                      width: `${(routeProgress / routeDur) * 100}%`,
                      backgroundColor: color,
                    }}
                  />
                </div>
              </div>
            );
          })
        )}
      </div>

      {selectedLaw && (
        <VorbereitungModal
          law={selectedLaw}
          filter={vorstufenTyp}
          onClose={() => setSelectedLaw(null)}
        />
      )}
    </div>
  );
}
