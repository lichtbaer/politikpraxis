import { create } from 'zustand';
import { logger } from '../utils/logger';
import i18n from '../i18n';
import type { GameState, ContentBundle, GameEvent, EventChoice, SpeedLevel, RouteType, EURechtsform, ViewName, SpielerParteiState, KoalitionspartnerParteiId } from '../core/types';
import { createInitialState } from '../core/state';
import { seedRng } from '../core/rng';
import { beendeHalbzeitStopp, mitRunde, pruefeHalbzeitStopp, type ModerierteRunde } from '../core/moderierteRunde';
import { merkeRunde } from '../services/rundenSession';
import { ELECTION_THRESHOLDS_BY_COMPLEXITY, DEFAULT_ELECTION_THRESHOLD } from '../core/constants';
import { tick, addLog } from '../core/engine';
import { getFastForwardStopReason } from '../core/fastForward';
import { lobbying, abstimmen, fraktionssitzung, type GesetzBeschlussContext } from '../core/systems/parliament/parliament';
import type { GegenfinanzierungsOption } from '../core/systems/economics/gegenfinanzierung';
import {
  einbringenCommand,
  gegenfinanzierungAuswaehlenCommand,
  partnerWiderstandTrotzdemCommand,
  partnerWiderstandKoalitionsverhandlungCommand,
} from '../core/commands/einbringen';
import {
  updateKoalitionsvertragScore,
  koalitionsrunde,
  prioritaetsgespraech,
  koalitionsZugestaendnis,
} from '../core/systems/koalition';
import { startRoute } from '../core/systems/levels';
import {
  startEURoute,
  euLobbyingRunde,
  euKompromissAnbieten,
  umsetzenRichtlinie,
  setRatsvorsitzPrioritaeten,
} from '../core/systems/eu';
import { resolveEvent } from '../core/systems/events/events';
import { medienkampagne, type MilieuKey } from '../core/systems/medien/media';
import { lobbyLand, lobbyFraktion, ueberstimmeBReinspruch, bundeslandGespraech } from '../core/systems/institutions/bundesrat';
import { verbandGespraech, verbandTradeoff, verbandLobbyAbstimmung } from '../core/systems/verbaende';
import { applyAusrichtung, type Ausrichtung } from '../core/systems/ausrichtung';
import type { LobbyTradeoffOptions } from '../core/types';
import { getContentBundle, istContentVersionAbweichend, useContentStore } from './contentStore';
import { DEFAULT_CONTENT } from '../data/defaults/scenarios';
import { SPIELBARE_PARTEIEN } from '../data/defaults/parteien';
import { type SaveFile, saveGameDebounced } from '../services/localStorageSave';
import { useAuthStore } from './authStore';
import { checkAutosave, registerAutosaveCloudSaveHandler, resetAutosaveFailures } from '../core/autosave';
import { migrateGameState, validateGameState, syncMediaState } from '../core/state';
import {
  setHaushaltsdebattePrioritaeten,
  advanceHaushaltsdebattePhase,
  schliessenHaushaltsdebatte,
  applySteuerquoteChange,
} from '../core/systems/economics/haushalt';
import {
  startKommunalPilot,
  startLaenderPilot,
  startEUInitiativeAlsVorstufe,
  abbrechenVorstufe,
} from '../core/systems/legislation/gesetzLebenszyklus';
import {
  staedtebuendnis,
  kommunalKonferenz,
  laenderGipfel,
  pilotBeschleunigen,
} from '../core/systems/ebeneActions';
import {
  wahlkampfRede,
  wahlkampfKoalition,
  wahlkampfMedienoffensive,
} from '../core/systems/election/wahlkampf';
import {
  pressemitteilung,
  doMedienAktion,
  medienAktionCooldownVerbleibend,
  type MedienSpielerAktionKey,
} from '../core/systems/medien/medienAktionen';
import { kabinettsgespraech } from '../core/systems/kabinett/characters';
import { entlasseMinister } from '../core/systems/kabinett/kabinett';
import { vermittlungsausschuss } from '../core/systems/legislation/vermittlung';
import {
  verhandleVerfassungskompromiss,
  type VerfassungsKompromissArt,
} from '../core/systems/legislation/verfassungskompromiss';
import { regierungserklaerung, vertrauensfrage } from '../core/systems/institutions/regierung';
import { loeseVorgezogeneNeuwahlAus } from '../core/systems/election/election';
import { checkAchievements } from '../core/systems/achievements';
import { useUIStore } from './uiStore';

export type GamePhase = 'onboarding' | 'playing';

/** Convenience: fire-and-forget toast from game actions. `major`: #284 — größeres, längeres Feedback für große Momente. */
const toast = (msg: string, type?: 'info' | 'success' | 'warning' | 'danger', major?: boolean) =>
  useUIStore.getState().showToast(msg, type, { major });

/**
 * #244: Nicht-blockierende Warnung, wenn ein Spielstand mit anderem Content
 * gespielt wurde als dem aktuell geladenen (z.B. nach einer Content-Migration).
 * Der Spielstand wird trotzdem geladen; seine `contentVersion` bleibt die des
 * Spielbeginns, denn Gesetze/Chars im State stammen weiterhin von dort.
 */
function warneBeiContentVersionAbweichung(gespeichert: string | undefined): void {
  if (istContentVersionAbweichend(gespeichert, useContentStore.getState().contentVersion)) {
    toast(i18n.t('common:game.contentVersionMismatch'), 'warning');
  }
}

/** Warnung bei fehlgeschlagenem lokalen Autosave nur einmal pro Sitzung. */
let localSaveWarned = false;

const DEFAULT_AUSRICHTUNG: Ausrichtung = { wirtschaft: 0, gesellschaft: 0, staat: 0 };

interface GameStore {
  state: GameState;
  content: ContentBundle;
  phase: GamePhase;
  playerName: string;
  /** SMA-327: Kanzler-Geschlecht (sie/er/they) für Pronomen/Anrede */
  kanzlerGeschlecht: 'sie' | 'er' | 'they';
  complexity: number;
  ausrichtung: Ausrichtung;
  ausrichtungApplied: boolean;
  /** SMA-289: Gewählte Partei (Stufe 1: SDP default) */
  spielerPartei: SpielerParteiState | null;
  /** #283: Vom Spieler gewählte Koalitionskonstellation im Onboarding (Stufe 3+), sonst automatisch */
  koalitionspartnerOverride: KoalitionspartnerParteiId | null;
  /** #563: Moderierte Runde für das nächste `init()`; laufende Partien lesen `state.moderierteRunde` */
  runde: ModerierteRunde | null;
  setRunde: (runde: ModerierteRunde | null) => void;
  doHalbzeitWeiter: () => void;
  /** Cloud-Spielstand-UUID (game_saves.id), z. B. für POST /api/game/{id}/agenda */
  cloudSaveId: string | null;
  setCloudSaveId: (id: string | null) => void;

  init: (content?: ContentBundle) => void;
  startGame: () => void;
  setPlayerName: (name: string) => void;
  setKanzlerGeschlecht: (g: 'sie' | 'er' | 'they') => void;
  setComplexity: (c: number) => void;
  setAusrichtung: (a: Ausrichtung) => void;
  setSpielerPartei: (partei: SpielerParteiState | null) => void;
  setKoalitionspartnerOverride: (parteiId: KoalitionspartnerParteiId | null) => void;
  /** SMA-503: Spieler-Agenda nach Onboarding (Ziel-IDs) */
  setSpielerAgendaIds: (ids: string[]) => void;
  gameTick: () => void;
  setSpeed: (speed: SpeedLevel) => void;
  /** SMA-295: Pause/Play umschalten — bei Pause wird vorheriger Speed wiederhergestellt */
  togglePause: () => void;
  setView: (view: ViewName) => void;
  /** SMA-344: Einmaliger Bundestag-/NF-Hinweis */
  acknowledgeBundestagHinweis: () => void;

  doEinbringen: (lawId: string) => void;
  /** SMA-335: Einbringen mit vorheriger Gegenfinanzierung */
  doGegenfinanzierungAuswaehlen: (gesetzId: string, option: GegenfinanzierungsOption, subOption?: string) => void;
  doGegenfinanzierungAbbrechen: () => void;
  doLobbying: (lawId: string) => void;
  doAbstimmen: (lawId: string) => void;
  /** Fraktionsdisziplin: Fraktionssitzung einberufen (Abweichler-Risiko halbieren) */
  doFraktionssitzung: (gesetzId: string) => void;
  doStartRoute: (lawId: string, route: RouteType, rechtsform?: EURechtsform) => void;
  doStartEURoute: (lawId: string, option: 'direkt' | 'verband' | 'bilateral') => void;
  doEULobbyingRunde: (gesetzId: string) => void;
  doEUKompromissAnbieten: (gesetzId: string) => void;
  /** #539: EU-Richtlinie national umsetzen (PK) */
  doRichtlinieUmsetzen: (gesetzId: string) => void;
  doSetRatsvorsitzPrioritaeten: (feldIds: string[]) => void;
  doResolveEvent: (event: GameEvent, choice: EventChoice) => void;
  doMedienkampagne: (milieu: MilieuKey) => void;
  doLobbyLand: (landId: string) => void;
  doBundeslandGespraech: (landId: string) => void;
  doLobbyFraktion: (fraktionId: string, gesetzeId: string, schicht: 1 | 2 | 'beziehungspflege' | 'reparatur', tradeoffOptions?: LobbyTradeoffOptions) => void;
  doKoalitionsrunde: () => void;
  doPrioritaetsgespraech: (gesetzId: string) => void;
  doKoalitionsZugestaendnis: (forderungId: string) => void;
  doVerbandGespraech: (verbandId: string) => void;
  doVerbandTradeoff: (verbandId: string, tradeoffKey: string) => void;
  doVerbandLobbyAbstimmung: (verbandId: string, gesetzId: string) => number;
  toggleAgenda: (lawId: string) => void;
  doHaushaltsdebattePrioritaeten: (feldIds: string[]) => void;
  doHaushaltsdebatteNext: () => void;
  doHaushaltsdebatteSchliessen: () => void;
  doSteuerquoteChange: (deltaMrd: number) => void;
  doStartKommunalPilot: (gesetzId: string, stadttyp: 'progressiv' | 'konservativ' | 'industrie', stadtname?: string) => void;
  doStartLaenderPilot: (gesetzId: string, fraktionId: string) => void;
  doStartEUInitiativeAlsVorstufe: (gesetzId: string) => void;
  doAbbrechenVorstufe: (gesetzId: string, typ: 'kommunal' | 'laender' | 'eu') => void;
  doStaedtebuendnis: () => void;
  doKommunalKonferenz: () => void;
  doLaenderGipfel: () => void;
  doPilotBeschleunigen: (gesetzId: string, typ: 'kommunal' | 'laender') => void;
  doWahlkampfRede: (milieuId: string) => void;
  doWahlkampfKoalition: () => void;
  doWahlkampfMedienoffensive: () => void;
  doPressemitteilung: (thema: 'haushalt' | 'koalition' | 'politikfeld' | 'opposition') => void;
  doMedienAktion: (aktion: MedienSpielerAktionKey) => void;
  doSetWahlkampfBotschaften: (botschaften: string[]) => void;
  doEinbringenMitFraming: (lawId: string, framingKey: string | null) => void;
  /** SMA-403: Partner-Widerstand-Modal */
  doPartnerWiderstandAbbrechen: () => void;
  doPartnerWiderstandTrotzdem: () => void;
  doPartnerWiderstandKoalitionsverhandlung: () => void;
  doPartnerWiderstandAnpassen: () => void;
  doKabinettsgespraech: (charId: string) => void;
  doEntlasseMinister: (charId: string) => void;
  doVermittlungsausschuss: (lawId: string) => void;
  /** #528 / Art. 79 Abs. 2 GG: Verfassungskompromiss mit der Opposition aushandeln */
  doVerfassungskompromiss: (lawId: string, art: VerfassungsKompromissArt) => void;
  /** Art. 77 GG: Bundestag überstimmt BR-Einspruch (nur bei Einspruchsgesetzen) */
  doUeberstimmeBReinspruch: (lawId: string) => void;
  doRegierungserklaerung: () => void;
  doVertrauensfrage: () => void;
  loadSave: (savedState: GameState) => void;
  loadSaveFromFile: (save: SaveFile) => void;
  /**
   * Setzt das Spiel nach Legislaturende sauber zurück (statt location.reload()):
   * Phase zurück auf Onboarding, frischer State, Cloud-Save-Bindung gelöst.
   * keepPartei: Partei behalten („Nochmal als X“), sonst freie Neuwahl.
   */
  resetGame: (options?: { keepPartei?: boolean }) => void;
}

export const useGameStore = create<GameStore>((set, get) => ({
  state: createInitialState(DEFAULT_CONTENT),
  content: DEFAULT_CONTENT,

  phase: 'onboarding',
  playerName: '',
  kanzlerGeschlecht: 'sie',
  complexity: 2,
  ausrichtung: DEFAULT_AUSRICHTUNG,
  ausrichtungApplied: false,
  spielerPartei: null,
  koalitionspartnerOverride: null,
  runde: null,
  cloudSaveId: null,

  init: (content?: ContentBundle) => {
    const { ausrichtung, ausrichtungApplied, complexity, spielerPartei, playerName, kanzlerGeschlecht, koalitionspartnerOverride, runde } = get();
    const c = content ?? getContentBundle();
    const spielerParteiState =
      spielerPartei ??
      (() => {
        const p = SPIELBARE_PARTEIEN.find((x) => x.id === 'sdp');
        return p ? { id: p.id, kuerzel: p.kuerzel, farbe: p.farbe, name: p.name } : undefined;
      })();
    const kanzlerName = playerName.trim() || undefined;
    // Schon die Auswahl des Ereignis-Pools würfelt
    if (runde) seedRng(runde.start);
    let initial = createInitialState(
      c,
      complexity,
      ausrichtung,
      spielerParteiState ?? undefined,
      kanzlerName,
      kanzlerGeschlecht,
      koalitionspartnerOverride ?? undefined,
    );
    if (runde) initial = mitRunde(initial, runde);
    if (!ausrichtungApplied && (ausrichtung.wirtschaft !== 0 || ausrichtung.gesellschaft !== 0 || ausrichtung.staat !== 0)) {
      initial = applyAusrichtung(initial, ausrichtung);
      set({ ausrichtungApplied: true });
    }
    /** SMA-321: Kein "50 Gesetzentwürfe in Vorbereitung" beim Start — nur bei aktiv eingebrachten Gesetzen */
    const withLogs = addLog(
      addLog(initial, 'game:logs.legislaturBegonnen', 'hi'),
      'game:logs.koalitionsvertrag', 'g',
    );
    const electionThreshold =
      ELECTION_THRESHOLDS_BY_COMPLEXITY[get().complexity] ?? DEFAULT_ELECTION_THRESHOLD;
    const ersterMonatTicker = i18n.exists('game:onboarding.erster_monat')
      ? i18n.t('game:onboarding.erster_monat')
      : 'Neue Legislaturperiode. Koalitionsvertrag unterzeichnet.';
    // #244: Content-Version des Spielbeginns im Spielstand festhalten
    const contentVersion = useContentStore.getState().contentVersion;
    const withExpanded = {
      ...withLogs,
      gesetze: withLogs.gesetze.map((g, i) => i === 0 ? { ...g, expanded: true } : g),
      electionThreshold,
      ticker: ersterMonatTicker,
      ...(kanzlerName && { kanzlerName }),
      kanzlerGeschlecht,
      ...(contentVersion && { contentVersion }),
    };
    set({ state: withExpanded, content: c, cloudSaveId: null });
  },

  startGame: () => set({ phase: 'playing' }),

  resetGame: (options) => {
    const content = getContentBundle();
    // Fehlerzähler des Cloud-Autosaves gehört zum alten Spiel; sonst bleibt ein
    // Spieler nach 3 Fehlern für die restliche Sitzung ohne Cloud-Save.
    resetAutosaveFailures();
    get().setRunde(null);
    set({
      phase: 'onboarding',
      state: createInitialState(content, get().complexity),
      content,
      ausrichtungApplied: false,
      cloudSaveId: null,
      ...(options?.keepPartei ? {} : { spielerPartei: null, koalitionspartnerOverride: null }),
    });
  },

  setCloudSaveId: (cloudSaveId) => set({ cloudSaveId }),

  setRunde: (runde) => {
    merkeRunde(runde);
    set({ runde });
  },

  doHalbzeitWeiter: () => set((prev) => ({ state: beendeHalbzeitStopp(prev.state) })),

  setPlayerName: (playerName) => set({ playerName }),

  setKanzlerGeschlecht: (kanzlerGeschlecht) => set({ kanzlerGeschlecht }),

  setComplexity: (complexity) => set({ complexity }),

  setAusrichtung: (ausrichtung) => set({ ausrichtung, ausrichtungApplied: false }),
  setSpielerPartei: (spielerPartei) => set({ spielerPartei }),
  setKoalitionspartnerOverride: (koalitionspartnerOverride) => set({ koalitionspartnerOverride }),

  setSpielerAgendaIds: (ids) =>
    set((prev) => ({
      state: { ...prev.state, spielerAgenda: [...ids] },
    })),

  gameTick: () => {
    const { state: s, content, phase, playerName, complexity, ausrichtung, spielerPartei, kanzlerGeschlecht } = get();
    if (s.gameOver || s.speed === 0) return;
    const prevMonth = s.month;
    let nextState = tick(s, content, complexity, ausrichtung);
    // #282: „Weiter bis zum nächsten Ereignis" — bei aktivem Vorlauf nach jedem Tick
    // prüfen, ob ein Stopp-Kriterium erreicht wurde, und ggf. anhalten.
    if (useUIStore.getState().fastForwardActive) {
      const stopReason = getFastForwardStopReason(s, nextState, {
        monatszusammenfassungEnabled: useUIStore.getState().playerSettings.monatszusammenfassung,
      });
      if (stopReason) {
        useUIStore.getState().setFastForwardActive(false);
        if (nextState.speed !== 0) {
          nextState = { ...nextState, speed: 0, speedBeforePause: nextState.speed };
        }
        if (stopReason !== 'event') {
          toast(i18n.t(`game:fastForward.stopped.${stopReason}`), 'info');
        }
      }
    }
    const vorHalbzeit = nextState;
    nextState = pruefeHalbzeitStopp(nextState);
    const halbzeitStopp = nextState !== vorHalbzeit;
    if (halbzeitStopp) {
      useUIStore.getState().setFastForwardActive(false);
      useUIStore.getState().setOpenMonatszusammenfassung(false);
    }
    set({ state: nextState });
    // Notify player when an engine system crashed during tick
    const engineFehler = (nextState.engineDiagnostics ?? []).filter(d => d.month === nextState.month);
    if (engineFehler.length > 0) {
      toast(`Spielfehler in ${engineFehler.length} System(en) — Fortschritt gesichert`, 'warning');
    }
    // #284: Achievements schalten sich im Moment der Erfüllung frei (Toast + Persistenz),
    // statt nur retrospektiv in der Legislatur-Auswertung.
    if (phase === 'playing') {
      for (const achievement of checkAchievements(nextState)) {
        toast(i18n.t('game:auswertung.achievementUnlockedToast', { title: achievement.title }), 'success', true);
      }
    }
    const diff = nextState.letzterMonatsDiff;
    if (
      phase === 'playing' &&
      !nextState.gameOver &&
      !halbzeitStopp &&
      nextState.month > prevMonth &&
      diff &&
      useUIStore.getState().playerSettings.monatszusammenfassung
    ) {
      useUIStore.getState().setOpenMonatszusammenfassung(true);
    }
    if (phase === 'playing' && !nextState.gameOver) {
      const cloudSaveId = get().cloudSaveId;
      saveGameDebounced(
        {
          gameState: nextState,
          playerName: nextState.kanzlerName ?? playerName,
          complexity,
          ausrichtung,
          spielerPartei: nextState.spielerPartei,
          kanzlerGeschlecht: nextState.kanzlerGeschlecht ?? kanzlerGeschlecht ?? 'sie',
          ...(cloudSaveId ? { cloudSaveId } : {}),
        },
        (ok) => {
          // Speicher voll/blockiert: einmal pro Sitzung warnen, statt Fortschritt
          // still zu verlieren (vorher lag diese Warnung im toten useAutoSave-Pfad).
          if (!ok && !localSaveWarned) {
            localSaveWarned = true;
            toast(i18n.t('common:game.autoSaveFailed'), 'warning');
          }
        },
      );
      checkAutosave(nextState.month, useAuthStore.getState().accessToken, nextState, {
        playerName: nextState.kanzlerName ?? playerName,
        complexity,
        ausrichtung,
        spielerPartei: nextState.spielerPartei ?? spielerPartei,
        kanzlerGeschlecht: nextState.kanzlerGeschlecht ?? kanzlerGeschlecht ?? 'sie',
      });
    }
  },

  setSpeed: (speed) => set(prev => ({ state: { ...prev.state, speed } })),
  togglePause: () =>
    set(prev => {
      const { speed, speedBeforePause } = prev.state;
      if (speed === 0) {
        const resume = (speedBeforePause ?? 1) as SpeedLevel;
        return { state: { ...prev.state, speed: resume, speedBeforePause: undefined } };
      }
      return { state: { ...prev.state, speed: 0, speedBeforePause: speed } };
    }),
  setView: (view) => set(prev => ({ state: { ...prev.state, view } })),

  acknowledgeBundestagHinweis: () =>
    set((prev) => ({
      state: { ...prev.state, bundestagTabHinweisGezeigt: true },
    })),

  doEinbringen: (lawId) =>
    set((prev) => {
      const { state, effect } = einbringenCommand(prev.state, {
        lawId,
        ausrichtung: prev.ausrichtung,
        complexity: prev.complexity,
        content: prev.content,
      });
      if (effect.type === 'toast') toast(effect.message, effect.variant);
      return { state };
    }),
  doGegenfinanzierungAuswaehlen: (gesetzId, option, subOption) =>
    set((prev) => {
      const { state, effect } = gegenfinanzierungAuswaehlenCommand(prev.state, {
        gesetzId,
        option,
        subOption,
        ausrichtung: prev.ausrichtung,
        complexity: prev.complexity,
        content: prev.content,
      });
      if (effect.type === 'toast') toast(effect.message, effect.variant);
      // Ministerial-Initiative: Mit der Auswahl ist auch das Ereignis erledigt → weiterlaufen
      const ereignisErledigt = prev.state.activeEvent != null && state.activeEvent == null;
      if (ereignisErledigt && state.speed === 0 && state.speedBeforePause != null) {
        return { state: { ...state, speed: state.speedBeforePause, speedBeforePause: undefined } };
      }
      return { state };
    }),
  doGegenfinanzierungAbbrechen: () =>
    set((prev) => ({
      state: { ...prev.state, pendingGegenfinanzierung: undefined },
    })),
  doEinbringenMitFraming: (lawId, framingKey) =>
    set((prev) => {
      const { state, effect } = einbringenCommand(prev.state, {
        lawId,
        ausrichtung: prev.ausrichtung,
        complexity: prev.complexity,
        content: prev.content,
        framingKey,
      });
      if (effect.type === 'toast') toast(effect.message, effect.variant);
      return { state };
    }),

  doPartnerWiderstandAbbrechen: () =>
    set((prev) => ({
      state: { ...prev.state, pendingPartnerWiderstand: undefined },
    })),

  doPartnerWiderstandTrotzdem: () =>
    set((prev) => {
      const { state, effect } = partnerWiderstandTrotzdemCommand(prev.state, {
        ausrichtung: prev.ausrichtung,
        complexity: prev.complexity,
        content: prev.content,
      });
      if (effect.type === 'toast') toast(effect.message, effect.variant);
      return { state };
    }),

  doPartnerWiderstandKoalitionsverhandlung: () =>
    set((prev) => {
      const { state, effect } = partnerWiderstandKoalitionsverhandlungCommand(prev.state, {
        ausrichtung: prev.ausrichtung,
        complexity: prev.complexity,
        content: prev.content,
      });
      if (effect.type === 'toast') toast(effect.message, effect.variant);
      return { state };
    }),

  doPartnerWiderstandAnpassen: () =>
    set((prev) => ({
      state: { ...prev.state, pendingPartnerWiderstand: undefined },
    })),

  doLobbying: (lawId) => set(prev => {
    const nextState = lobbying(prev.state, lawId);
    const newLaw = nextState.gesetze.find(g => g.id === lawId);
    const oldLaw = prev.state.gesetze.find(g => g.id === lawId);
    if (newLaw && oldLaw) {
      const gain = newLaw.ja - oldLaw.ja;
      if (gain > 0) toast(`Lobbying: Zustimmung +${gain}%`, 'info');
    }
    return { state: nextState };
  }),
  doFraktionssitzung: (gesetzId) => set(prev => {
    const nextState = fraktionssitzung(prev.state, gesetzId);
    if (nextState.pk < prev.state.pk) {
      toast('Fraktionssitzung einberufen — Abweichler-Risiko halbiert', 'info');
    }
    return { state: nextState };
  }),
  doAbstimmen: (lawId) =>
    set((prev) => {
      const ctx: GesetzBeschlussContext | undefined = prev.content.milieus
        ? {
            milieus: prev.content.milieus,
            complexity: prev.complexity,
            gesetzRelationen: prev.content.gesetzRelationen,
            content: prev.content,
          }
        : undefined;
      let state = abstimmen(prev.state, lawId, ctx);
      const newLaw = state.gesetze.find(g => g.id === lawId);
      if (newLaw?.status === 'beschlossen') {
        state = updateKoalitionsvertragScore(state, lawId, prev.content, prev.complexity);
        toast(`${newLaw.kurz} beschlossen! Wirkung in ${newLaw.lag} Monaten`, 'success', true);
      } else if (newLaw?.status === 'blockiert') {
        toast(`${newLaw.kurz}: Mehrheit verfehlt (${newLaw.ja}%)`, 'danger', true);
      } else if (newLaw?.status === 'bt_passed') {
        toast(`${newLaw.kurz} passiert Bundestag — weiter zum Bundesrat`, 'info');
      }
      return { state };
    }),
  doStartRoute: (lawId, route, rechtsform) =>
    set((prev) => {
      if (route === 'eu') {
        return { state: startEURoute(prev.state, lawId, 'direkt', prev.content, prev.complexity, rechtsform) };
      }
      return { state: startRoute(prev.state, lawId, route) };
    }),
  doStartEURoute: (lawId, option) =>
    set((prev) => ({
      state: startEURoute(prev.state, lawId, option, prev.content, prev.complexity),
    })),
  doEULobbyingRunde: (gesetzId) =>
    set((prev) => ({
      state: euLobbyingRunde(prev.state, gesetzId, prev.complexity),
    })),
  doEUKompromissAnbieten: (gesetzId) =>
    set((prev) => ({
      state: euKompromissAnbieten(prev.state, gesetzId, prev.complexity),
    })),
  doRichtlinieUmsetzen: (gesetzId) =>
    set((prev) => ({
      state: umsetzenRichtlinie(prev.state, gesetzId),
    })),
  doSetRatsvorsitzPrioritaeten: (feldIds) =>
    set((prev) => ({
      state: setRatsvorsitzPrioritaeten(prev.state, feldIds, prev.content, prev.complexity),
    })),

  doResolveEvent: (event, choice) =>
    set(prev => {
      let next = resolveEvent(prev.state, event, choice, {
        complexity: prev.complexity,
        content: prev.content,
        contentBundle: prev.content,
      });
      // #459: gescheiterte Vertrauensfrage im Misstrauensvotum → sofort vorgezogene Neuwahl
      next = loeseVorgezogeneNeuwahlAus(next, prev.content, prev.complexity);
      const pkDelta = next.pk - prev.state.pk;
      if (pkDelta !== 0) {
        const sign = pkDelta > 0 ? '+' : '';
        toast(`${event.title ?? 'Ereignis'}: ${sign}${pkDelta} PK`, pkDelta > 0 ? 'success' : 'warning');
      }
      // SMA-295: Auto-Resume nach Event-Auflösung (nicht, solange die Gegenfinanzierung offen ist)
      if (!next.pendingGegenfinanzierung && next.speed === 0 && next.speedBeforePause != null) {
        next = { ...next, speed: next.speedBeforePause, speedBeforePause: undefined };
      }
      // Freigeschaltete Gesetze in state.gesetze einfügen
      if (choice.unlocks_laws?.length && prev.content.laws) {
        for (const lawId of choice.unlocks_laws) {
          if (!next.gesetze.some(g => g.id === lawId)) {
            const lawDef = prev.content.laws.find(l => l.id === lawId);
            if (lawDef) {
              next = {
                ...next,
                gesetze: [...next.gesetze, {
                  ...lawDef,
                  status: 'entwurf' as const,
                  expanded: false,
                  route: null,
                  rprog: 0,
                  rdur: 0,
                  blockiert: null,
                }],
              };
            }
          }
        }
      }
      return { state: next };
    }),

  doMedienkampagne: (milieu) => set(prev => ({ state: medienkampagne(prev.state, milieu) })),
  doLobbyLand: (landId) => set(prev => ({ state: lobbyLand(prev.state, landId) })),
  doBundeslandGespraech: (landId) =>
    set((prev) => ({ state: bundeslandGespraech(prev.state, landId) })),
  doLobbyFraktion: (fraktionId, gesetzeId, schicht, tradeoffOptions) =>
    set(prev => ({ state: lobbyFraktion(prev.state, fraktionId, gesetzeId, schicht, tradeoffOptions) })),

  doKoalitionsrunde: () =>
    set(prev => ({ state: koalitionsrunde(prev.state, prev.content, prev.complexity) })),
  doPrioritaetsgespraech: (gesetzId: string) =>
    set(prev => ({ state: prioritaetsgespraech(prev.state, gesetzId, prev.complexity) })),
  doKoalitionsZugestaendnis: (forderungId: string) =>
    set(prev => ({ state: koalitionsZugestaendnis(prev.state, forderungId, prev.content, prev.complexity) })),
  doVerbandGespraech: (verbandId) =>
    set(prev => ({
      state: verbandGespraech(prev.state, verbandId, prev.content.verbaende ?? [], prev.complexity),
    })),
  doVerbandTradeoff: (verbandId, tradeoffKey) =>
    set(prev => ({
      state: verbandTradeoff(prev.state, verbandId, tradeoffKey, prev.content.verbaende ?? [], prev.complexity, prev.content),
    })),
  doVerbandLobbyAbstimmung: (verbandId, gesetzId) => {
    const { state, content, complexity } = get();
    const { state: newState, bonus } = verbandLobbyAbstimmung(state, verbandId, gesetzId, content.verbaende ?? [], complexity);
    set({ state: newState });
    return bonus;
  },

  toggleAgenda: (lawId) =>
    set(prev => ({
      state: {
        ...prev.state,
        gesetze: prev.state.gesetze.map(g =>
          g.id === lawId ? { ...g, expanded: !g.expanded } : g,
        ),
      },
    })),

  doHaushaltsdebattePrioritaeten: (feldIds) =>
    set(prev => ({
      state: setHaushaltsdebattePrioritaeten(prev.state, feldIds),
    })),
  doHaushaltsdebatteNext: () =>
    set(prev => ({
      state: advanceHaushaltsdebattePhase(prev.state),
    })),
  doHaushaltsdebatteSchliessen: () =>
    set(prev => ({
      state: schliessenHaushaltsdebatte(prev.state),
    })),

  doSteuerquoteChange: (deltaMrd) =>
    set(prev => ({
      state: applySteuerquoteChange(prev.state, deltaMrd, prev.complexity),
    })),

  doStartKommunalPilot: (gesetzId, stadttyp, stadtname) =>
    set(prev => ({
      state: startKommunalPilot(prev.state, gesetzId, stadttyp, stadtname, prev.complexity),
    })),
  doStartLaenderPilot: (gesetzId, fraktionId) =>
    set(prev => ({
      state: startLaenderPilot(prev.state, gesetzId, fraktionId, prev.complexity),
    })),
  doStartEUInitiativeAlsVorstufe: (gesetzId) =>
    set(prev => ({
      state: startEUInitiativeAlsVorstufe(prev.state, gesetzId, prev.content, prev.complexity),
    })),
  doAbbrechenVorstufe: (gesetzId, typ) =>
    set(prev => ({
      state: abbrechenVorstufe(prev.state, gesetzId, typ),
    })),

  doStaedtebuendnis: () =>
    set(prev => {
      const next = staedtebuendnis(prev.state, prev.complexity);
      return next !== prev.state ? { state: next } : {};
    }),
  doKommunalKonferenz: () =>
    set(prev => {
      const next = kommunalKonferenz(prev.state, prev.complexity);
      return next !== prev.state ? { state: next } : {};
    }),
  doLaenderGipfel: () =>
    set(prev => {
      const next = laenderGipfel(prev.state, prev.complexity);
      return next !== prev.state ? { state: next } : {};
    }),
  doPilotBeschleunigen: (gesetzId, typ) =>
    set(prev => {
      const next = pilotBeschleunigen(prev.state, gesetzId, typ, prev.complexity);
      return next !== prev.state ? { state: next } : {};
    }),

  doWahlkampfRede: (milieuId) =>
    set(prev => ({
      state: wahlkampfRede(
        prev.state,
        milieuId,
        prev.content,
        prev.ausrichtung,
        prev.complexity,
      ),
    })),
  doWahlkampfKoalition: () =>
    set(prev => ({
      state: wahlkampfKoalition(prev.state, prev.content, prev.complexity),
    })),
  doWahlkampfMedienoffensive: () =>
    set(prev => ({
      state: syncMediaState(wahlkampfMedienoffensive(prev.state, prev.content, prev.complexity)),
    })),
  doPressemitteilung: (thema) =>
    set(prev => {
      const next = pressemitteilung(prev.state, thema, prev.complexity, prev.content);
      return next ? { state: syncMediaState(next) } : {};
    }),
  doMedienAktion: (aktion) =>
    set(prev => {
      const wrapped = doMedienAktion(prev.state, aktion, prev.complexity, prev.content);
      if (!wrapped) return {};
      const { state: next, outcome } = wrapped;
      if (!outcome.ok) {
        if (outcome.reason === 'cooldown') {
          const cd = medienAktionCooldownVerbleibend(prev.state, aktion);
          const freiAb = prev.state.month + cd;
          const labels: Record<MedienSpielerAktionKey, string> = {
            oeffentlich_talkshow: 'ÖR-Talkshow',
            boulevard_interview: 'Boulevard-Interview',
            social_kampagne: 'Social-Media-Kampagne',
            qualitaet_gespraech: 'Qualitätspresse-Gespräch',
          };
          toast(`${labels[aktion]} wieder verfügbar in Monat ${freiAb}`, 'warning');
        }
        return {};
      }
      if (outcome.backlash) {
        toast(
          '📱 Backlash! Social-Media-Kampagne nach hinten losgegangen — Öffentliche Medien (Social) Stimmung −20',
          'danger',
        );
        return { state: syncMediaState(next) };
      }
      switch (outcome.aktion) {
        case 'oeffentlich_talkshow':
          toast(
            '📺 ÖR-Talkshow gebucht — Öffentliche Medien +5, sichtbare Milieus je +1 (−10 PK)',
            'success',
          );
          break;
        case 'boulevard_interview':
          toast(
            '🗞️ Boulevard-Interview erscheint nächsten Monat — Boulevard +10 (2 Mon.), Qualitätspresse −3 (−15 PK)',
            'success',
          );
          break;
        case 'social_kampagne':
          toast('📱 Social-Media-Kampagne gestartet — Social +15 (1 Mon.) (−20 PK)', 'success');
          break;
        case 'qualitaet_gespraech':
          toast(
            '💻 Hintergrundgespräch mit Qualitätspresse vereinbart — Qualität +8, Milieu „Etablierte” +3 (−15 PK)',
            'success',
          );
          break;
      }
      return { state: syncMediaState(next) };
    }),
  doKabinettsgespraech: (charId) =>
    set(prev => ({ state: kabinettsgespraech(prev.state, charId) })),

  doEntlasseMinister: (charId) =>
    set(prev => {
      const contentChars = prev.content.characters;
      const next = entlasseMinister(prev.state, charId, prev.complexity, contentChars);
      return next !== prev.state ? { state: next } : {};
    }),

  doVermittlungsausschuss: (lawId) =>
    set(prev => {
      const next = vermittlungsausschuss(prev.state, lawId, prev.complexity);
      if (next !== prev.state) {
        toast('Vermittlungsausschuss einberufen — Ausgang offen, Ergebnis in 2 Monaten', 'info');
      }
      return next !== prev.state ? { state: next } : {};
    }),

  doVerfassungskompromiss: (lawId, art) =>
    set(prev => {
      const next = verhandleVerfassungskompromiss(prev.state, lawId, art, prev.complexity);
      if (next === prev.state) return {};
      toast(i18n.t(`game:verfassungskompromiss.toast.${art}`), 'info');
      return { state: next };
    }),

  doUeberstimmeBReinspruch: (lawId) =>
    set(prev => {
      const voteContext = prev.content.milieus
        ? { milieus: prev.content.milieus, complexity: prev.complexity, gesetzRelationen: prev.content.gesetzRelationen }
        : undefined;
      const next = ueberstimmeBReinspruch(prev.state, lawId, voteContext);
      if (next !== prev.state) {
        const law = next.gesetze.find(g => g.id === lawId);
        if (law?.status === 'beschlossen') {
          toast('Bundestag weist BR-Einspruch zurück (Art. 77 Abs. 4 GG)', 'success');
        } else {
          toast(
            law?.brEinspruchQualifiziert
              ? 'Zweidrittelmehrheit im Bundestag nicht erreicht'
              : 'Absolute Mehrheit im Bundestag nicht erreicht',
            'danger',
          );
        }
      }
      return next !== prev.state ? { state: next } : {};
    }),

  doRegierungserklaerung: () =>
    set(prev => {
      const next = regierungserklaerung(prev.state, prev.complexity);
      return next !== prev.state ? { state: next } : {};
    }),

  doVertrauensfrage: () =>
    set(prev => {
      // #459: Scheitert sie, folgt sofort die vorgezogene Neuwahl mit Auswertung
      const next = loeseVorgezogeneNeuwahlAus(vertrauensfrage(prev.state, prev.complexity), prev.content, prev.complexity);
      return next !== prev.state ? { state: next } : {};
    }),

  doSetWahlkampfBotschaften: (botschaften) =>
    set(prev => ({
      state: { ...prev.state, wahlkampfBotschaften: botschaften },
    })),

  loadSave: (savedState) => {
    try {
      resetAutosaveFailures();
      const validated = validateGameState(savedState);
      const initial = createInitialState(getContentBundle(), get().complexity);
      const state = migrateGameState({
        ...validated,
        bundesratFraktionen: validated.bundesratFraktionen ?? initial.bundesratFraktionen,
        firedBundesratEvents: validated.firedBundesratEvents ?? [],
        electionThreshold: validated.electionThreshold ?? DEFAULT_ELECTION_THRESHOLD,
      });
      set({ state, content: getContentBundle() });
      warneBeiContentVersionAbweichung(state.contentVersion);
    } catch {
      logger.warn('Ungültiger Spielstand – Laden abgebrochen');
    }
  },

  loadSaveFromFile: (save) => {
    try {
      resetAutosaveFailures();
      const validated = validateGameState(save.gameState);
      const complexity = Math.max(1, Math.min(4, Number(save.complexity) || 4));
      const initial = createInitialState(getContentBundle(), complexity);
      const state = migrateGameState({
        ...validated,
        // Die Stufe aus den Save-Metadaten ist maßgeblich (sie steuert auch den Tick)
        complexity,
        bundesratFraktionen: validated.bundesratFraktionen ?? initial.bundesratFraktionen,
        firedBundesratEvents: validated.firedBundesratEvents ?? [],
        electionThreshold: validated.electionThreshold ?? DEFAULT_ELECTION_THRESHOLD,
      });
      const spielerPartei = save.spielerPartei ?? state.spielerPartei ?? null;
      const kanzlerGeschlecht = save.kanzlerGeschlecht ?? state.kanzlerGeschlecht ?? 'sie';
      set({
        state: { ...state, kanzlerGeschlecht },
        content: getContentBundle(),
        playerName: String(save.playerName ?? state.kanzlerName ?? '').slice(0, 100),
        complexity,
        ausrichtung: save.ausrichtung ?? { wirtschaft: 0, gesellschaft: 0, staat: 0 },
        ausrichtungApplied: true,
        spielerPartei,
        kanzlerGeschlecht,
        cloudSaveId: save.cloudSaveId ?? null,
        phase: 'playing',
      });
      get().setRunde(state.moderierteRunde ?? null);
      warneBeiContentVersionAbweichung(state.contentVersion);
    } catch {
      logger.warn('Ungültiger Spielstand – Laden abgebrochen (loadSaveFromFile)');
    }
  },
}));

registerAutosaveCloudSaveHandler((id) => {
  useGameStore.getState().setCloudSaveId(id);
});
