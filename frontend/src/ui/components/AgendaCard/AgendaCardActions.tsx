import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { featureActive } from '../../../core/systems/features';
import { ROUTE_BUNDESANTEIL } from '../../../core/constants';
import { haushaltsposten, haushaltsWegFuerRoute } from '../../../core/gesetzHaushalt';
import { formatMrd } from '../../../utils/format';
import { ROUTE_INFO, ROUTE_EFFEKT_ANTEIL, routeSperrgrund } from '../../../core/systems/levels';
import {
  istEinspruchsverfahren,
  kannEinspruchZurueckweisen,
} from '../../../core/systems/institutions/gesetzgebungsverfahren';
import {
  PK_VERFASSUNGSKOMPROMISS,
  VERFASSUNGS_KOMPROMISS_ARTEN,
  verfassungskompromissAktiv,
  type VerfassungsKompromissArt,
} from '../../../core/systems/legislation/verfassungskompromiss';
import { istVerfassungsaendernd } from '../../../core/systems/institutions/gesetzgebungsverfahren';
import { VorbereitungModal } from '../VorbereitungModal/VorbereitungModal';
import { FramingModal } from '../FramingModal/FramingModal';
import { ConfirmDialog } from '../ConfirmDialog/ConfirmDialog';
import type { EURoutenBewertung } from '../../../core/systems/eu';
import { EU_UMSETZUNGSFRIST_MONATE } from '../../../core/systems/eu';
import type { EURechtsform, Law, RouteType, ViewName } from '../../../core/types';
import styles from './AgendaCard.module.css';

interface AgendaCardActionsProps {
  law: Law;
  pk: number;
  complexity: number;
  canEinbringen: boolean;
  canLobbying: boolean;
  einbringenTooltip: string;
  lobbyingTooltip: string;
  geschaetztePkKosten: number;
  hasFraming: boolean;
  /** Erfolgschancen der Ausweichrouten (0–1), Kommune ist sicher */
  routeErfolgschancen?: { eu?: number; land?: number };
  /** #462: Bewertung der EU-Route je Rechtsform (Richtlinie/Verordnung) */
  euBewertungen?: Record<EURechtsform, EURoutenBewertung>;
  /** #281: vom Berater-Memo empfohlene Route (nur bis zur ersten genutzten Route) */
  empfohleneRoute?: RouteType | null;
  actions: {
    einbringen: (lawId: string) => void;
    einbringenMitFraming: (lawId: string, framingKey: string | null) => void;
    lobbying: (lawId: string) => void;
    abstimmen: (lawId: string) => void;
    setView: (view: ViewName) => void;
    startRoute: (lawId: string, route: RouteType, rechtsform?: EURechtsform) => void;
    vermittlungsausschuss: (lawId: string) => void;
    ueberstimmeBReinspruch: (lawId: string) => void;
    verfassungskompromiss: (lawId: string, art: VerfassungsKompromissArt) => void;
  };
}

export function AgendaCardActions({
  law, pk, complexity, canEinbringen, canLobbying,
  einbringenTooltip, lobbyingTooltip, geschaetztePkKosten,
  hasFraming, routeErfolgschancen, euBewertungen, empfohleneRoute, actions,
}: AgendaCardActionsProps) {
  const { t } = useTranslation(['common', 'game']);
  const [showVorbereitungModal, setShowVorbereitungModal] = useState(false);
  const [showFramingModal, setShowFramingModal] = useState(false);
  const [euRechtsform, setEuRechtsform] = useState<EURechtsform>('richtlinie');
  const [pendingAction, setPendingAction] = useState<{ title: string; message: string; cost: number; action: () => void } | null>(null);

  return (
    <>
      <div className={styles.actions}>
        {law.status === 'entwurf' && (
          <>
            {featureActive(complexity, 'kommunal_pilot') && law.kommunal_pilot_moeglich !== false && (
              <button
                type="button"
                className={styles.btn}
                onClick={() => setShowVorbereitungModal(true)}
              >
                + {t('game:vorstufen.vorbereitung')}
              </button>
            )}
            <button
              type="button"
              className={`${styles.btn} ${styles.btnPrimary}`}
              disabled={!canEinbringen}
              title={einbringenTooltip}
              onClick={() => {
                const doEinbringen = () => {
                  if (hasFraming) {
                    setShowFramingModal(true);
                  } else {
                    actions.einbringen(law.id);
                  }
                };
                // Mit Framing zeigt der Framing-Dialog Kosten und Abbruch — keine zweite Abfrage davor
                if (geschaetztePkKosten > 10 && !hasFraming) {
                  setPendingAction({
                    title: t('game:agenda.einbringen'),
                    message: t('game:confirm.einbringenMessage', { name: law.titel || t(`game:laws.${law.id}.titel`), defaultValue: `Gesetz "${law.titel || t(`game:laws.${law.id}.titel`)}" wirklich einbringen?` }),
                    cost: geschaetztePkKosten,
                    action: doEinbringen,
                  });
                } else {
                  doEinbringen();
                }
              }}
            >
              {t('game:agenda.einbringen')} ({geschaetztePkKosten} PK)
            </button>
          </>
        )}
        {(law.status === 'entwurf' || law.status === 'aktiv' || law.status === 'eingebracht') && (
          <button
            type="button"
            className={styles.btn}
            disabled={!canLobbying}
            title={lobbyingTooltip}
            onClick={() => {
              setPendingAction({
                title: t('game:agenda.lobbying'),
                message: t('game:confirm.lobbyingMessage', { name: law.titel || t(`game:laws.${law.id}.titel`), defaultValue: `Lobbying für "${law.titel || t(`game:laws.${law.id}.titel`)}" durchführen?` }),
                cost: 12,
                action: () => actions.lobbying(law.id),
              });
            }}
          >
            {t('game:agenda.lobbying')} (12 PK)
          </button>
        )}
        {verfassungskompromissAktiv(complexity) && istVerfassungsaendernd(law)
          && (law.status === 'entwurf' || law.status === 'aktiv' || law.status === 'eingebracht') && (
          // #528 / Art. 79 Abs. 2 GG: 2/3 im Bundestag gibt es nur mit der Opposition
          <div className={styles.einspruchActions} data-testid="verfassungskompromiss">
            {law.verfassungsKompromiss ? (
              <p className={styles.einspruchHint}>
                {t('game:verfassungskompromiss.vereinbart', {
                  art: t(`game:verfassungskompromiss.art.${law.verfassungsKompromiss}.label`),
                })}
              </p>
            ) : (
              <>
                <p className={styles.einspruchHint}>{t('game:verfassungskompromiss.hinweis')}</p>
                {VERFASSUNGS_KOMPROMISS_ARTEN.map((art) => (
                  <button
                    key={art}
                    type="button"
                    className={styles.btn}
                    disabled={pk < PK_VERFASSUNGSKOMPROMISS}
                    title={t(`game:verfassungskompromiss.art.${art}.desc`)}
                    onClick={() => {
                      setPendingAction({
                        title: t('game:verfassungskompromiss.titel'),
                        message: t(`game:verfassungskompromiss.art.${art}.desc`),
                        cost: PK_VERFASSUNGSKOMPROMISS,
                        action: () => actions.verfassungskompromiss(law.id, art),
                      });
                    }}
                  >
                    {t(`game:verfassungskompromiss.art.${art}.label`)} ({PK_VERFASSUNGSKOMPROMISS} PK)
                  </button>
                ))}
              </>
            )}
          </div>
        )}
        {law.status === 'aktiv' && (
          <button
            type="button"
            className={styles.btn}
            onClick={() => actions.abstimmen(law.id)}
          >
            {t('game:agenda.abstimmen')}
          </button>
        )}
        {law.status === 'bt_passed' && (
          <button
            type="button"
            className={styles.btn}
            onClick={() => actions.setView('bundesrat')}
          >
            {t('game:agenda.bundesratLobbying')}
          </button>
        )}
        {law.status === 'br_einspruch' && (
          <div className={styles.einspruchActions}>
            <p className={styles.einspruchHint}>
              {law.brEinspruchQualifiziert
                ? t('game:agenda.brEinspruchQualifiziertHint')
                : t('game:agenda.brEinspruchHint')}
            </p>
            <button
              type="button"
              className={styles.btn}
              disabled={pk < 15 || !kannEinspruchZurueckweisen(law)}
              title={!kannEinspruchZurueckweisen(law)
                ? t(law.brEinspruchQualifiziert ? 'game:agenda.ueberstimmenKeineZweidrittel' : 'game:agenda.ueberstimmenKeineMehrheit')
                : undefined}
              onClick={() => actions.ueberstimmeBReinspruch(law.id)}
            >
              {t('game:agenda.ueberstimmen')} (15 PK)
            </button>
          </div>
        )}
        {law.status === 'blockiert' && law.blockiert === 'bundesrat'
          && featureActive(complexity, 'vermittlungsausschuss')
          && !istEinspruchsverfahren(law, complexity)
          && !law.vermittlungDurchRegierung && (
          // Art. 77 Abs. 2 S. 4 GG: Bundesregierung ruft den Ausschuss nur bei Zustimmungsgesetzen an
          <button
            type="button"
            className={styles.btn}
            disabled={pk < 20}
            title={t('game:agenda.vermittlungsausschussTooltip')}
            onClick={() => actions.vermittlungsausschuss(law.id)}
          >
            {t('game:agenda.vermittlungsausschuss')} (20 PK)
          </button>
        )}
        {law.status === 'blockiert' && law.blockiert === 'bundesrat' && (
          <div className={styles.routeTableScroll}>
          <table className={styles.routeTable}>
            <thead>
              <tr>
                <th>{t('game:agenda.routeName')}</th>
                <th>{t('game:agenda.routeKosten')}</th>
                <th>{t('game:agenda.routeDauer')}</th>
                <th>{t('game:agenda.routeWirkung')}</th>
                <th>{t('game:agenda.routeHaushalt')}</th>
                <th>{t('game:agenda.routeErfolg')}</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {(['eu', 'land', 'kommune'] as RouteType[]).map((route) => {
                const info = ROUTE_INFO[route];
                const overrides = law.route_overrides?.[route];
                // #462: Die EU-Route rechnet je Rechtsform mit der echten EU-Bewertung (eu.ts)
                const euBew = route === 'eu' ? euBewertungen?.[euRechtsform] : undefined;
                const cost = euBew?.pkKosten ?? overrides?.cost ?? info.cost;
                const dur = euBew?.dauer ?? overrides?.dur ?? info.dur;
                const sperrgrund = routeSperrgrund(law, route);
                const canRoute = pk >= cost && !sperrgrund;
                const chance = route === 'kommune' ? 1 : euBew?.erfolgschance ?? routeErfolgschancen?.[route];
                const kofinanzierung = euBew?.kofinanzierung ?? 0;
                const posten = haushaltsposten(law, route === 'eu'
                  ? { wirkung: ROUTE_EFFEKT_ANTEIL.eu, bund: ROUTE_BUNDESANTEIL.eu, kofinanzierung }
                  : haushaltsWegFuerRoute(route));
                const proJahr = posten.laufend + posten.pflichtausgaben - posten.einnahmen;
                const kostenZeilen = [
                  ...(Math.abs(proJahr) >= 0.05 ? [t('game:agenda.routeHaushaltJahr', { betrag: formatMrd(-proJahr) })] : []),
                  ...(Math.abs(posten.einmalig) >= 0.05 ? [t('game:agenda.routeHaushaltEinmalig', { betrag: formatMrd(-posten.einmalig) })] : []),
                ];
                return (
                  <tr key={route}>
                    <td>
                      {t(`game:routes.${route}`)}
                      {route === empfohleneRoute && (
                        <span className={styles.routeEmpfohlen} title={t('game:agenda.routeEmpfohlenTooltip')}>
                          {t('game:agenda.routeEmpfohlen')}
                        </span>
                      )}
                      {sperrgrund && (
                        <span className={styles.routeSperrgrund}>
                          {t(`game:agenda.routeGesperrt.${sperrgrund}`)}
                        </span>
                      )}
                      {euBew && (
                        <span
                          className={styles.euRechtsform}
                          role="radiogroup"
                          aria-label={t('game:euRechtsform.label')}
                        >
                          {(['richtlinie', 'verordnung'] as EURechtsform[]).map((rf) => (
                            <button
                              key={rf}
                              type="button"
                              role="radio"
                              aria-checked={euRechtsform === rf}
                              className={euRechtsform === rf ? styles.euRechtsformAktiv : undefined}
                              title={t(`game:euRechtsform.${rf}Tooltip`)}
                              onClick={() => setEuRechtsform(rf)}
                            >
                              {t(`game:euRechtsform.${rf}`)}
                            </button>
                          ))}
                        </span>
                      )}
                    </td>
                    <td className={pk < cost ? styles.routeCostInsufficient : undefined}>{cost} PK</td>
                    <td>
                      {euBew?.umsetzungManuell ? (
                        <span title={t('game:euRechtsform.umsetzungManuellTooltip', { monate: EU_UMSETZUNGSFRIST_MONATE })}>
                          {dur} + {t('game:euRechtsform.umsetzungManuellKurz')}
                        </span>
                      ) : euBew && euBew.umsetzungsMonate > 0 ? (
                        <span title={t('game:euRechtsform.umsetzungTooltip', { monate: euBew.umsetzungsMonate })}>
                          {dur} + {euBew.umsetzungsMonate}
                        </span>
                      ) : dur}
                    </td>
                    <td>{Math.round(ROUTE_EFFEKT_ANTEIL[route] * 100)} %</td>
                    <td title={t(`game:agenda.routeHaushaltTooltip.${route}`, { kofinanzierung: Math.round(kofinanzierung * 100) })}>
                      {kostenZeilen.length === 0
                        ? t('game:agenda.routeHaushaltKeine')
                        : kostenZeilen.map((zeile) => <div key={zeile}>{zeile}</div>)}
                    </td>
                    <td>
                      {chance == null
                        ? t('game:agenda.routeErfolgUnsicher')
                        : chance >= 1
                          ? t('game:agenda.routeErfolgSicher')
                          : `${Math.round(chance * 100)} %`}
                    </td>
                    <td>
                      <button
                        type="button"
                        className={styles.btn}
                        disabled={!canRoute}
                        onClick={() => (euBew
                          ? actions.startRoute(law.id, route, euRechtsform)
                          : actions.startRoute(law.id, route))}
                      >
                        {t('game:agenda.routeStarten')}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          </div>
        )}
      </div>

      {pendingAction && (
        <ConfirmDialog
          title={pendingAction.title}
          message={pendingAction.message}
          cost={pendingAction.cost}
          currentPk={pk}
          onConfirm={() => {
            pendingAction.action();
            setPendingAction(null);
          }}
          onCancel={() => setPendingAction(null)}
        />
      )}
      {showVorbereitungModal && (
        <VorbereitungModal law={law} onClose={() => setShowVorbereitungModal(false)} />
      )}
      {showFramingModal && hasFraming && (
        <FramingModal
          law={law}
          onConfirm={(framingKey) => {
            actions.einbringenMitFraming(law.id, framingKey);
            setShowFramingModal(false);
          }}
          onClose={() => setShowFramingModal(false)}
          pkKosten={geschaetztePkKosten}
          currentPk={pk}
        />
      )}
    </>
  );
}
