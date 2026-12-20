import { useTranslation } from 'react-i18next';
import { useShallow } from 'zustand/react/shallow';
import { useGameStore } from '../../../store/gameStore';
import { useGameActions } from '../../hooks/useGameActions';
import { gesetzKongruenz } from '../../../core/ideologie';
import { featureActive } from '../../../core/systems/features';
import { getVorstufenBoni } from '../../../core/systems/legislation/gesetzLebenszyklus';
import { isVerfassungsgerichtBlockiert, berechneJaBreakdown } from '../../../core/systems/parliament/parliament';
import { einbringenPkKosten } from '../../../core/commands/einbringen';
import { isEinspruchsgesetz } from '../../../core/systems/institutions/bundesrat';
import { istVerfassungsaendernd, brauchtBundesrat, erreichtBundestagsQuorum } from '../../../core/systems/institutions/gesetzgebungsverfahren';
import { empfohleneAusweichroute, laenderRouteErfolgschance } from '../../../core/systems/levels';
import { bewerteEURoute } from '../../../core/systems/eu';
import {
  kannGesetzEingebracht,
  getFehlendeRequires,
  getAusschliessendeExcludes,
  getAktiveEnhances,
} from '../../../core/gesetz';
import { GesetzStepper } from '../GesetzStepper/GesetzStepper';
import { AgendaCardEffects } from './AgendaCardEffects';
import { AgendaCardProgress } from './AgendaCardProgress';
import { AgendaCardActions } from './AgendaCardActions';
import type { Law, LawStatus, KoalitionsStanz } from '../../../core/types';
import { formatMrd } from '../../../utils/format';
import { BarChart3, Lock, Ban, Zap } from '../../icons';
import styles from './AgendaCard.module.css';

interface AgendaCardProps {
  law: Law;
  isRecommended?: boolean;
  showKongruenz?: boolean;
  recommendationScore?: number;
  koalitionsStanz?: KoalitionsStanz;
}

const STATUS_KEYS: Partial<Record<LawStatus, string>> = {
  entwurf: 'game.status.entwurf',
  eingebracht: 'game.status.eingebracht',
  aktiv: 'game.status.aktiv',
  bt_passed: 'game.status.bt_passed',
  blockiert: 'game.status.blockiert',
  beschlossen: 'game.status.beschlossen',
  ausweich: 'game.status.ausweich',
  br_einspruch: 'game.status.br_einspruch',
  ausfertigung: 'game.status.ausfertigung',
};

const STATUS_CLASS: Partial<Record<LawStatus, string>> = {
  entwurf: styles.statusEntwurf,
  eingebracht: styles.statusEingebracht,
  aktiv: styles.statusAktiv,
  bt_passed: styles.statusAktiv,
  blockiert: styles.statusBlockiert,
  beschlossen: styles.statusBeschlossen,
  ausweich: styles.statusAusweich,
  br_einspruch: styles.statusBlockiert,
  ausfertigung: styles.statusBlockiert,
};

const STANZ_CLASS: Record<KoalitionsStanz, string> = {
  priorisiert: styles.stanzPriorisiert,
  moeglich: styles.stanzMoeglich,
  abgelehnt: styles.stanzAbgelehnt,
};

/** #456: Farbe der Bundesrats-Stellungnahme (erster Durchgang) */
const STELLUNGNAHME_CLASS: Record<'wohlwollend' | 'kritisch' | 'ablehnend', string> = {
  wohlwollend: styles.stellungnahmeWohlwollend,
  kritisch: styles.stellungnahmeKritisch,
  ablehnend: styles.stellungnahmeAblehnend,
};

export function AgendaCard({ law, isRecommended, showKongruenz, recommendationScore, koalitionsStanz }: AgendaCardProps) {
  const { t } = useTranslation(['common', 'game']);
  const { state, content, complexity, ausrichtung } = useGameStore(useShallow((s) => ({ state: s.state, content: s.content, complexity: s.complexity, ausrichtung: s.ausrichtung })));
  const actions = useGameActions();
  const gesetzRelationen = content.gesetzRelationen;
  const expanded = law.expanded;
  const pk = state.pk;

  const kongruenz = gesetzKongruenz(ausrichtung, law);
  const projekt = state.gesetzProjekte?.[law.id];
  const boni = getVorstufenBoni(state, law.id);
  const hasFraming = featureActive(complexity, 'framing') && (law.framing_optionen?.length ?? 0) > 0;
  const routeErfolgschancen = law.status === 'blockiert' && law.blockiert === 'bundesrat'
    ? {
      land: laenderRouteErfolgschance(state),
      eu: bewerteEURoute(state, law.id, [], complexity).erfolgschance,
    }
    : undefined;
  const euBewertungen = routeErfolgschancen && featureActive(complexity, 'eu_route')
    ? {
      richtlinie: bewerteEURoute(state, law.id, [], complexity, 'richtlinie'),
      verordnung: bewerteEURoute(state, law.id, [], complexity, 'verordnung'),
    }
    : undefined;
  // #281: Solange der Spieler noch nie eine Ausweichroute genommen hat, markiert die Karte die
  // Route, die das Berater-Memo empfiehlt (geführter Einstieg, keine Mechanik).
  const empfohleneRoute = routeErfolgschancen && !state.gesetze.some((g) => g.route != null)
    ? empfohleneAusweichroute(law, pk)
    : null;

  const haushalt = state.haushalt;
  const spielraum = haushalt?.spielraum ?? 0;
  const jahresbudget = haushalt ? haushalt.einnahmen - haushalt.pflichtausgaben : 0;

  // Dieselbe Formel wie beim Einbringen selbst — Button und Kosten stimmen überein
  const geschaetztePkKosten =
    law.status === 'entwurf' ? einbringenPkKosten(state, law.id, ausrichtung, complexity) : 0;

  const handleHeaderClick = () => actions.toggleAgenda(law.id);

  const verfassungsgerichtBlockiert = isVerfassungsgerichtBlockiert(state, law);
  const canEinbringenRelationen = kannGesetzEingebracht(state, law.id, gesetzRelationen);
  const canEinbringen =
    law.status === 'entwurf' &&
    pk >= geschaetztePkKosten &&
    !verfassungsgerichtBlockiert &&
    canEinbringenRelationen;
  const canLobbying = (law.status === 'entwurf' || law.status === 'aktiv' || law.status === 'eingebracht') && pk >= 12;

  const fehlendeRequires = law.status === 'entwurf' ? getFehlendeRequires(state, law.id, gesetzRelationen) : null;
  const ausschliessendeExcludes = law.status === 'entwurf' ? getAusschliessendeExcludes(state, law.id, gesetzRelationen) : null;
  const aktiveEnhances = law.status === 'entwurf' ? getAktiveEnhances(state, law.id, gesetzRelationen) : [];
  const isLocked = !!fehlendeRequires;
  const isExcluded = !!ausschliessendeExcludes;
  const hasSynergy = aktiveEnhances.length > 0;

  const getGesetzTitel = (id: string) => content.laws?.find((l) => l.id === id)?.titel ?? t(`game:laws.${id}.titel`, id);

  const einbringenTooltip = !canEinbringen && law.status === 'entwurf'
    ? verfassungsgerichtBlockiert
      ? t('game:gesetz.blockiertVerfassungsgericht')
      : !canEinbringenRelationen && fehlendeRequires
        ? t('game:gesetz.benoetigt', { gesetz: getGesetzTitel(fehlendeRequires.targetId), defaultValue: `Benötigt: ${getGesetzTitel(fehlendeRequires.targetId)}` })
        : !canEinbringenRelationen && ausschliessendeExcludes
          ? t('game:gesetz.ausgeschlossen', { gesetz: getGesetzTitel(ausschliessendeExcludes.targetId), defaultValue: `Nicht möglich: Du hast bereits ${getGesetzTitel(ausschliessendeExcludes.targetId)} beschlossen` })
          : pk < geschaetztePkKosten
            ? t('game:gesetz.pkNichtGenug', { required: geschaetztePkKosten, current: pk })
            : ''
    : '';
  const lobbyingTooltip = !canLobbying
    ? pk < 12
      ? t('game:gesetz.pkNichtGenug', { required: 12, current: pk })
      : ''
    : '';

  // Kopfzeile: Status + nächster Schritt + die entscheidenden Zahlen, ohne die Karte aufzuklappen
  const mitBundesrat = brauchtBundesrat(complexity);
  const imVerfahren = law.status === 'entwurf' || law.status === 'eingebracht' || law.status === 'aktiv';
  const effektivJa = imVerfahren
    ? berechneJaBreakdown(state, law, law.id, complexity, { milieus: [], complexity, gesetzRelationen, content }).effectiveJa
    : 0;
  const kopfInfos: Array<{ key: string; text: string; tone?: 'gut' | 'schlecht' | 'warn' | 'gold' }> = [];
  const eingebrachtInfo = state.eingebrachteGesetze?.find((e) => e.gesetzId === law.id);
  const gekoppelt = state.gekoppelteGesetze?.[law.id];
  if (law.status === 'entwurf') {
    if (fehlendeRequires) {
      kopfInfos.push({ key: 'lock', tone: 'warn', text: t('game:gesetz.benoetigt', { gesetz: getGesetzTitel(fehlendeRequires.targetId) }) });
    } else if (ausschliessendeExcludes) {
      kopfInfos.push({ key: 'excl', tone: 'schlecht', text: t('game:gesetz.ausgeschlossen', { gesetz: getGesetzTitel(ausschliessendeExcludes.targetId) }) });
    } else {
      kopfInfos.push({
        key: 'pk',
        tone: pk >= geschaetztePkKosten ? 'gold' : 'schlecht',
        text: t('game:gesetzAgenda.kopf.einbringenKosten', { pk: geschaetztePkKosten, defaultValue: `Einbringen: ${geschaetztePkKosten} PK` }),
      });
    }
  }
  if (law.status === 'eingebracht' && eingebrachtInfo) {
    const monate = Math.max(0, eingebrachtInfo.abstimmungMonat - state.month);
    kopfInfos.push({ key: 'next', text: t('game:gesetzAgenda.kopf.abstimmungIn', { count: monate, defaultValue: `Abstimmung in ${monate} Mo.` }) });
  }
  if (imVerfahren) {
    const mehrheit = erreichtBundestagsQuorum(law, effektivJa);
    kopfInfos.push({
      key: 'ja',
      tone: mehrheit ? 'gut' : 'schlecht',
      text: t('game:gesetzAgenda.kopf.jaQuote', { ja: effektivJa, defaultValue: `Ja-Quote ${effektivJa} %` }),
    });
  }
  if (law.status === 'entwurf' && law.effekte && Object.values(law.effekte).some((v) => v)) {
    kopfInfos.push({ key: 'lag', text: t('game:gesetzAgenda.kopf.wirkungNach', { count: law.lag, defaultValue: `Wirkung nach ${law.lag} Mo.` }) });
  }
  if (law.status === 'bt_passed' && law.brVoteMonth != null) {
    const monate = Math.max(0, law.brVoteMonth - state.month);
    kopfInfos.push({ key: 'next', text: t('game:gesetzAgenda.kopf.bundesratIn', { count: monate, defaultValue: `Bundesrat entscheidet in ${monate} Mo.` }) });
  }
  if (law.status === 'br_einspruch') {
    kopfInfos.push({ key: 'next', tone: 'warn', text: t('game:gesetzAgenda.kopf.entscheidungNoetig', 'Entscheidung nötig — Karte öffnen') });
  }
  if (law.status === 'blockiert' && law.blockiert) {
    kopfInfos.push({
      key: 'block',
      tone: 'schlecht',
      text: t('game:agenda.blockiertDurch', { blocker: law.blockiert === 'bundestag' ? t('game:agenda.blockerBundestag') : t('game:agenda.blockerBundesrat') }),
    });
    if (routeErfolgschancen) {
      kopfInfos.push({ key: 'route', tone: 'warn', text: t('game:gesetzAgenda.kopf.ausweichMoeglich', 'Ausweichroute möglich') });
    }
  }
  if (law.status === 'ausweich' && law.route) {
    kopfInfos.push({ key: 'route', text: t('game:agenda.routeFormat', { route: t(`game:routes.${law.route}`), progress: law.rprog, duration: law.rdur }) });
  }
  if (law.status === 'beschlossen') {
    const offen = state.pending.filter((pe) => pe.label === law.kurz).map((pe) => pe.month - state.month);
    const naechste = offen.length > 0 ? Math.max(0, Math.min(...offen)) : null;
    kopfInfos.push(
      naechste != null
        ? { key: 'wirkung', tone: 'gold', text: t('game:gesetzAgenda.kopf.wirktIn', { count: naechste, defaultValue: `Wirkung in ${naechste} Mo.` }) }
        : { key: 'wirkung', tone: 'gut', text: t('game:gesetzAgenda.kopf.inKraft', 'In Kraft') },
    );
  }
  if (gekoppelt && gekoppelt.length > 0) {
    kopfInfos.push({ key: 'kopplung', tone: 'warn', text: t('game:gesetz.wartetAuf', { gesetz: gekoppelt.map((id) => getGesetzTitel(id)).join(', ') }) });
  }

  return (
    <div
      className={`${styles.card} ${isLocked || isExcluded ? styles.gesetzLocked : ''} ${hasSynergy ? styles.gesetzSynergy : ''}`}
      title={isLocked && fehlendeRequires ? getGesetzTitel(fehlendeRequires.targetId) : isExcluded && ausschliessendeExcludes ? getGesetzTitel(ausschliessendeExcludes.targetId) : undefined}
    >
      <header
        className={styles.header}
        onClick={handleHeaderClick}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            handleHeaderClick();
          }
        }}
        role="button"
        tabIndex={0}
        aria-expanded={expanded}
      >
        <GesetzStepper
          status={law.status}
          brauchtBundesrat={mitBundesrat}
          blockiert={law.blockiert}
          compact
        />
        <div className={styles.headMain}>
          <div className={styles.titleRow}>
            <h3 className={styles.title}>{law.titel || t(`game:laws.${law.id}.titel`)}</h3>
            {isRecommended && (
              <span className={styles.empfohlenBadge} title={t('game:gesetzAgenda.empfohlenTooltip')}>
                ★ {t('game:gesetzAgenda.empfohlen')}
              </span>
            )}
            {koalitionsStanz != null && (
              <span
                className={`${styles.stanzBadge} ${STANZ_CLASS[koalitionsStanz]}`}
                title={t(`game:koalition.stanzTooltip.${koalitionsStanz}`, { defaultValue: koalitionsStanz })}
              >
                {t(`game:koalition.stanz.${koalitionsStanz}`, { defaultValue: koalitionsStanz })}
              </span>
            )}
            {(law.steuer_id || ((law.einnahmeeffekt ?? 0) > 0 && (law.kosten_laufend ?? 0) <= 0)) && (
              <span className={styles.steuergesetzBadge}>
                <BarChart3 size={12} aria-hidden /> {t('game:gesetz.steuergesetz', 'Steuergesetz')}
                {(law.einnahmeeffekt ?? 0) > 0 && (
                  <> {formatMrd(law.einnahmeeffekt!)}/J</>
                )}
              </span>
            )}
          </div>
          <div className={styles.metaRow}>
            <span className={`${styles.statusText} ${STATUS_CLASS[law.status] ?? ''}`}>
              {t(STATUS_KEYS[law.status] ?? law.status, { ns: 'common' })}
            </span>
            {kopfInfos.map((info) => (
              <span key={info.key} className={`${styles.metaItem} ${info.tone ? styles[`meta_${info.tone}`] : ''}`}>
                {info.text}
              </span>
            ))}
          </div>
        </div>
        <div className={styles.headSide}>
          {recommendationScore != null && (
            <span
              className={styles.scoreBadge}
              title={t('game:gesetzAgenda.scoreTip', { score: recommendationScore, defaultValue: `Empfehlungswert: ${recommendationScore}/100 (KPI-Bedarf, Erfolgschance, Kongruenz, Effizienz)` })}
            >
              <span className={styles.sideLabel}>{t('game:gesetzAgenda.scoreLabel', 'Eignung')}</span>
              <span className={styles.sideValue}>{recommendationScore}</span>
            </span>
          )}
          {showKongruenz && (
            <span
              className={styles.kongruenzBadge}
              title={t('game:gesetzAgenda.kongruenzTooltip')}
            >
              <span className={styles.sideLabel}>{t('game:gesetzAgenda.kongruenzLabel')}</span>
              <span className={styles.sideValue}>
                {t('game:gesetzAgenda.kongruenz', { percent: kongruenz })}%
              </span>
            </span>
          )}
        </div>
        <span className={styles.arrow} aria-hidden>{expanded ? '▲' : '▼'}</span>
      </header>

      {expanded && (
        <div className={styles.body}>
          <GesetzStepper status={law.status} brauchtBundesrat={mitBundesrat} blockiert={law.blockiert} />
          {law.status === 'entwurf' && (
            <>
              {fehlendeRequires && (
                <div className={styles.gesetzLockedBadge}>
                  <Lock size={12} aria-hidden /> {t('game:gesetz.benoetigt', { gesetz: getGesetzTitel(fehlendeRequires.targetId), defaultValue: `Benötigt: ${getGesetzTitel(fehlendeRequires.targetId)}` })}
                </div>
              )}
              {ausschliessendeExcludes && (
                <div className={styles.gesetzExcludedBadge}>
                  <Ban size={12} aria-hidden /> {t('game:gesetz.ausgeschlossen', { gesetz: getGesetzTitel(ausschliessendeExcludes.targetId), defaultValue: `Ausgeschlossen durch: ${getGesetzTitel(ausschliessendeExcludes.targetId)}` })}
                </div>
              )}
              {hasSynergy && aktiveEnhances.map((rel) => (
                <div key={rel.targetId} className={styles.gesetzSynergyBadge}>
                  <Zap size={12} aria-hidden /> {t('game:gesetz.synergie', {
                    pct: Math.round(((rel.enhancesFaktor ?? 1) - 1) * 100),
                    gesetz: getGesetzTitel(rel.targetId),
                    defaultValue: `Synergieeffekt +${Math.round(((rel.enhancesFaktor ?? 1) - 1) * 100)}% mit ${getGesetzTitel(rel.targetId)}`,
                  })}
                </div>
              ))}
            </>
          )}
          <p className={styles.desc}>{law.desc || t(`game:laws.${law.id}.desc`)}</p>

          <AgendaCardEffects
            law={law}
            complexity={complexity}
            kongruenz={kongruenz}
            geschaetztePkKosten={geschaetztePkKosten}
            spielraum={spielraum}
            jahresbudget={jahresbudget}
          />

          <div className={styles.tags}>
            {law.tags.map((tag) => (
              <span key={tag} className={styles.tag}>
                {t(`game.tags.${tag}`, { ns: 'common' }) ?? tag}
              </span>
            ))}
            {featureActive(complexity, 'einspruch_vs_zustimmung') && (
              <span
                className={styles.tag}
                title={t(
                  isEinspruchsgesetz(law)
                    ? 'game:bundesrat.einspruchsgesetzTooltip'
                    : 'game:bundesrat.zustimmungsgesetzTooltip',
                )}
              >
                {t(isEinspruchsgesetz(law) ? 'game:bundesrat.einspruchsgesetz' : 'game:bundesrat.zustimmungsgesetz')}
              </span>
            )}
            {istVerfassungsaendernd(law) && (
              <span className={styles.tag} title={t('game:bundesrat.verfassungsaenderungTooltip')}>
                {t('game:bundesrat.verfassungsaenderung')}
              </span>
            )}
            {law.brStellungnahme && law.status !== 'beschlossen' && (
              <span
                className={`${styles.tag} ${STELLUNGNAHME_CLASS[law.brStellungnahme.tendenz]}`}
                title={t('game:bundesrat.stellungnahmeTooltip')}
              >
                {t(`game:bundesrat.stellungnahme.${law.brStellungnahme.tendenz}`)}
              </span>
            )}
          </div>

          <AgendaCardProgress
            law={law}
            state={state}
            complexity={complexity}
            projekt={projekt}
            boni={boni}
            actions={actions}
            getGesetzTitel={getGesetzTitel}
            gesetzRelationen={gesetzRelationen}
            content={content}
          />

          <AgendaCardActions
            law={law}
            pk={pk}
            complexity={complexity}
            canEinbringen={canEinbringen}
            canLobbying={canLobbying}
            einbringenTooltip={einbringenTooltip}
            lobbyingTooltip={lobbyingTooltip}
            geschaetztePkKosten={geschaetztePkKosten}
            hasFraming={hasFraming}
            routeErfolgschancen={routeErfolgschancen}
          euBewertungen={euBewertungen}
            empfohleneRoute={empfohleneRoute}
            actions={actions}
          />
        </div>
      )}
    </div>
  );
}
