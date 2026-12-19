/**
 * Balance-Simulation: Testet Gewinnraten mit der echten Game-Engine.
 *
 * Jede Strategie wird N-mal durchgespielt.
 * Ziel-Gewinnrate: 20–80% (weder zu leicht noch zu schwer).
 *
 * Test-Blöcke:
 *   A) Basis-Tests: Crash-Freiheit + bekannte Gewinnraten (bestehend)
 *   B) Gewinnvarianten: wahlUeberHuerde vs. legislaturErfolg, Erdrutschsieg
 *   C) Verlust-Varianten: Koalitionsbruch, schlechte Bilanz
 *   D) Komplexitäts-Skalierung: Stufen 1–3
 *   E) Score-Dimensionen: bilanzPunkte, agendaPunkte, urteilPunkte
 *   F) Mechanik-Coverage: Vermittlungsausschuss, event-locked Gesetze
 *   G) Echter Content: DB-Snapshot (content-snapshot.json) statt Test-Fixture
 *
 * Die Blöcke A–F laufen auf dem Test-Fixture `SIM_CONTENT` (19 Gesetze) und prüfen
 * Engine-Invarianten. Die Balance-Aussagen im Report (`npm run balance:report`)
 * stammen seit dem Umstieg aus dem echten Content — Block G sichert dessen Grundlagen ab.
 */
import { describe, it, expect, vi, beforeEach, afterAll } from 'vitest';
import { monteCarlo, waehlbareKonstellationen, konstellationLabel } from './balanceSim';
import { alleStrategien } from './strategien';
import { SIM_CONTENT, SIM_CONTENT_WITH_UNLOCK_EVENTS } from './testContent';
import { echterContent } from './echterContent';
import { createInitialState } from '../state';
import { berechneOptionen, brauchtGegenfinanzierung } from '../systems/economics/gegenfinanzierung';
import { mulberry32 } from '../rng';
import { ELECTION_THRESHOLDS_BY_COMPLEXITY } from '../constants';
import { KONSTELLATION_STRATEGIEN } from '../../../scripts/balanceReportCore';

const N = 200;
const COMPLEXITY = 4;

// Monte-Carlo über die echte Engine: einzelne Strategien brauchen unter
// Coverage-Instrumentierung > 5 s (Vitest-Default) — sonst rot aus Zufall.
vi.setConfig({ testTimeout: 60_000 });

// Deterministisch wie der Report: Math.random je Test seeden. Die Gewinnraten sind damit
// reproduzierbar — ein rotes Zielband ist eine echte Änderung, kein Monte-Carlo-Rauschen
// (vorher lag z. B. random auf Stufe 1 je nach Lauf mal unter, mal über der 60-%-Grenze).
const originalRandom = Math.random;
beforeEach(() => {
  Math.random = mulberry32(42);
});
afterAll(() => {
  Math.random = originalRandom;
});

describe('Balance-Simulation (echte Engine)', () => {
  const strategien = alleStrategien();

  for (const [name, strategy] of Object.entries(strategien)) {
    it(`${name}: keine Crashes und keine Engine-Fehler`, () => {
      const result = monteCarlo(SIM_CONTENT, strategy, N, COMPLEXITY);
      expect(result.crashes).toBe(0);
      expect(result.engineErrors).toBe(0);
    });
  }

  it('Alle Strategien: keine abgefangenen Engine-Systemfehler', () => {
    for (const [name, strategy] of Object.entries(strategien)) {
      const result = monteCarlo(SIM_CONTENT, strategy, N, COMPLEXITY);
      if (result.engineErrors > 0) {
        throw new Error(
          `Strategie "${name}": ${result.engineErrors} Engine-Systemfehler – ` +
          (result.engineErrorDetails ?? []).slice(0, 5).join('; ')
        );
      }
    }
  }, 120_000);

  it('Übersicht: Gewinnraten aller Strategien', () => {
    const report: Record<string, { gewinnRate: number; median: number; saldo: number }> = {};

    for (const [name, strategy] of Object.entries(strategien)) {
      const result = monteCarlo(SIM_CONTENT, strategy, N, COMPLEXITY);
      report[name] = {
        gewinnRate: Math.round(result.gewinnRate * 100),
        median: Math.round(result.wahlprognose.median),
        saldo: Math.round(result.saldo.median),
      };
    }

    console.table(report);

    // Musterschüler sollte mindestens so gut abschneiden wie passive Strategien
    expect(report['musterschueler'].gewinnRate).toBeGreaterThanOrEqual(
      report['pk_horten'].gewinnRate
    );
  }, 120_000);

  it('musterschueler: Gewinnrate über 50% — gutes Spiel wird zuverlässig belohnt', () => {
    const result = monteCarlo(SIM_CONTENT, strategien['musterschueler'], N, COMPLEXITY);
    expect(result.gewinnRate).toBeGreaterThan(0.5);
  });

  it('pk_horten (nichts tun): Gewinnrate unter 50% — Passivität gewinnt nicht', () => {
    // Ohne beschlossene Gesetze fällt das historische Urteil schlecht aus (URTEIL_OHNE_GESETZE)
    const result = monteCarlo(SIM_CONTENT, strategien['pk_horten'], N, COMPLEXITY);
    expect(result.gewinnRate).toBeLessThan(0.5);
  });

  it('pk_horten (nichts tun): mediane Wahlprognose unter 55%', () => {
    const result = monteCarlo(SIM_CONTENT, strategien['pk_horten'], N, COMPLEXITY);
    // Passives Spielen sollte keine hohe Wahlprognose liefern
    expect(result.wahlprognose.median).toBeLessThan(55);
  });

  it('random: mediane Wahlprognose unter 60%', () => {
    const result = monteCarlo(SIM_CONTENT, strategien['random'], N, COMPLEXITY);
    expect(result.wahlprognose.median).toBeLessThan(60);
  });

  it('allrounder: Smoke — keine Crashes und keine Engine-Fehler, moderate Stichprobe (Gewinnrate stark varianzbehaftet)', () => {
    const result = monteCarlo(SIM_CONTENT, strategien['allrounder'], N, COMPLEXITY);
    expect(result.crashes).toBe(0);
    expect(result.engineErrors).toBe(0);
    expect(result.gewinnRate).toBeGreaterThanOrEqual(0);
    expect(result.gewinnRate).toBeLessThanOrEqual(1);
  });

  it('medienstratege: medianer Wahlprognose besser als medienmogul', () => {
    const medien = monteCarlo(SIM_CONTENT, strategien['medienstratege'], N, COMPLEXITY);
    const mogul = monteCarlo(SIM_CONTENT, strategien['medienmogul'], N, COMPLEXITY);
    expect(medien.wahlprognose.median).toBeGreaterThanOrEqual(mogul.wahlprognose.median);
  });

  it('kabinettspfleger: Gewinnrate über 50%', () => {
    const result = monteCarlo(SIM_CONTENT, strategien['kabinettspfleger'], N, COMPLEXITY);
    expect(result.gewinnRate).toBeGreaterThan(0.5);
  });

  // Wahlhürde differenziert (wahlkaempfer vs. pk_horten) — seit Einführung der Amtsabnutzung
  // im Block „Echter Content“: Mit dem 19-Gesetze-Fixture erreicht auf Stufe 4 keine Strategie
  // mehr die Hürde (zu wenig Hebel für die Prognose), die Aussage ist nur am echten Content sinnvoll.
});

// =============================================================================
// Block B: Gewinnvarianten
// Testet verschiedene Wege zum Sieg über Score-Qualität und Wahlprognose.
// Die Sim läuft mit der realen Wahlhürde der Stufe (44 % bei Komplexität 4).
// =============================================================================
describe('Gewinnvarianten', () => {
  const strategien = alleStrategien();

  it('musterschueler: medianer Gesamtscore besser als pk_horten', () => {
    const aktiv = monteCarlo(SIM_CONTENT, strategien['musterschueler'], N, COMPLEXITY);
    const passiv = monteCarlo(SIM_CONTENT, strategien['pk_horten'], N, COMPLEXITY);
    // Aktives Spielen soll höhere Gesamtpunkte erzielen als vollständige Passivität
    expect(aktiv.gesamtpunkte.median).toBeGreaterThanOrEqual(passiv.gesamtpunkte.median);
  });

  it('wahlkaempfer: medianer wahlprognose mindestens so hoch wie musterschueler', () => {
    const wahlk = monteCarlo(SIM_CONTENT, strategien['wahlkaempfer'], N, COMPLEXITY);
    const muster = monteCarlo(SIM_CONTENT, strategien['musterschueler'], N, COMPLEXITY);
    // Wahlkämpfer spezialisiert sich auf Kampagne — sollte bei Prognose gleichziehen
    expect(wahlk.wahlprognose.median).toBeGreaterThanOrEqual(muster.wahlprognose.median - 5);
  });

  // „Erdrutschsieg möglich“ (obere Prognose-Quantile über der Wahlhürde) — ebenfalls in den
  // Block „Echter Content“ verschoben: Mit Amtsabnutzung liegt das Fixture strukturell darunter.

  it('koalitionsmanager: medianer agendaPunkte ≥ koalitionsbrecher', () => {
    const manager = monteCarlo(SIM_CONTENT, strategien['koalitionsmanager'], N, COMPLEXITY);
    const brecher = monteCarlo(SIM_CONTENT, strategien['koalitionsbrecher'], N, COMPLEXITY);
    // Koalitionsmanager pflegt Koalitionsvertrag → bessere Agenda-Erfüllung
    expect(manager.agendaPunkte.median).toBeGreaterThanOrEqual(brecher.agendaPunkte.median);
  }, 30_000);
});

// =============================================================================
// Block C: Verlust-Varianten
// Prüft, dass destruktive Strategien schlechter abschneiden und
// die verschiedenen Verlustgründe auftreten können.
// =============================================================================
describe('Verlust-Varianten', () => {
  const strategien = alleStrategien();

  it('koalitionsbrecher: medianer agendaPunkte ≤ musterschueler', () => {
    const brecher = monteCarlo(SIM_CONTENT, strategien['koalitionsbrecher'], N, COMPLEXITY);
    const muster = monteCarlo(SIM_CONTENT, strategien['musterschueler'], N, COMPLEXITY);
    // Koalitionsbrecher erfüllt Koalitionsagenda schlechter durch ideologische Reibung
    expect(brecher.agendaPunkte.median).toBeLessThanOrEqual(muster.agendaPunkte.median);
  }, 30_000);

  it('pk_horten: medianer wahlprognose unter 55% (bereits als bestehender Test)', () => {
    const result = monteCarlo(SIM_CONTENT, strategien['pk_horten'], N, COMPLEXITY);
    // Passives Spielen soll keine hohe Wahlprognose liefern
    expect(result.wahlprognose.median).toBeLessThan(55);
  });

  it('schuldenmacher: medianer saldo schlechter als musterschueler', () => {
    const schuld = monteCarlo(SIM_CONTENT, strategien['schuldenmacher'], N, COMPLEXITY);
    const muster = monteCarlo(SIM_CONTENT, strategien['musterschueler'], N, COMPLEXITY);
    // Schuldenmacher soll den Haushalt stärker belasten
    expect(schuld.saldo.median).toBeLessThanOrEqual(muster.saldo.median);
  });

  it('schuldenmacher: keine Crashes und keine Engine-Fehler (auch bei Haushaltskrise stabil)', () => {
    const result = monteCarlo(SIM_CONTENT, strategien['schuldenmacher'], N, COMPLEXITY);
    expect(result.crashes).toBe(0);
    expect(result.engineErrors).toBe(0);
  });
});

// =============================================================================
// Block D: Komplexitäts-Skalierung
// Prüft, dass die Engine auf allen Schwierigkeitsstufen stabil läuft.
// =============================================================================
describe('Komplexitäts-Skalierung', () => {
  const strategien = alleStrategien();

  for (const complexity of [1, 2, 3] as const) {
    it(`musterschueler auf COMPLEXITY=${complexity}: keine Crashes und keine Engine-Fehler`, () => {
      const result = monteCarlo(SIM_CONTENT, strategien['musterschueler'], N, complexity);
      expect(result.crashes).toBe(0);
      expect(result.engineErrors).toBe(0);
    });

    it(`musterschueler auf COMPLEXITY=${complexity}: Gewinnrate mindestens 20%`, () => {
      const result = monteCarlo(SIM_CONTENT, strategien['musterschueler'], N, complexity);
      expect(result.gewinnRate).toBeGreaterThanOrEqual(0.20);
    });

    it(`allrounder auf COMPLEXITY=${complexity}: keine Crashes und keine Engine-Fehler`, () => {
      const result = monteCarlo(SIM_CONTENT, strategien['allrounder'], N, complexity);
      expect(result.crashes).toBe(0);
      expect(result.engineErrors).toBe(0);
    });
  }
}, 120_000);

// =============================================================================
// Block E: Score-Dimensionen
// Testet die drei Gewichtungsachsen des Spielziels:
// Bilanz (30%), Agenda (35%), Historisches Urteil (35%).
// =============================================================================
describe('Score-Dimensionen', () => {
  const strategien = alleStrategien();

  it('musterschueler: Übersicht Score-Dimensionen (console.table)', () => {
    const result = monteCarlo(SIM_CONTENT, strategien['musterschueler'], N, COMPLEXITY);
    const report = {
      gewinnRate: Math.round(result.gewinnRate * 100) + '%',
      wahlUeberHuerde: Math.round(result.wahlUeberHuerdeRate * 100) + '%',
      gesamtpunkte_median: Math.round(result.gesamtpunkte.median),
      bilanz_median: Math.round(result.bilanzPunkte.median),
      agenda_median: Math.round(result.agendaPunkte.median),
      urteil_median: Math.round(result.urteilPunkte.median),
    };
    console.table(report);
    // Gesamtpunkte sollten im gültigen Bereich liegen
    expect(result.gesamtpunkte.median).toBeGreaterThanOrEqual(0);
    expect(result.gesamtpunkte.median).toBeLessThanOrEqual(100);
  });

  it('historiker: medianer urteilPunkte mindestens so hoch wie random', () => {
    const hist = monteCarlo(SIM_CONTENT, strategien['historiker'], N, COMPLEXITY);
    const rand = monteCarlo(SIM_CONTENT, strategien['random'], N, COMPLEXITY);
    // Historiker priorisiert langzeit_score — Urteilspunkte sollten besser sein
    expect(hist.urteilPunkte.median).toBeGreaterThanOrEqual(rand.urteilPunkte.median);
  }, 30_000);

  it('historiker: keine Crashes und keine Engine-Fehler', () => {
    const result = monteCarlo(SIM_CONTENT, strategien['historiker'], N, COMPLEXITY);
    expect(result.crashes).toBe(0);
    expect(result.engineErrors).toBe(0);
  });

  it('koalitionsmanager: medianer agendaPunkte mindestens so hoch wie koalitionsbrecher', () => {
    const manager = monteCarlo(SIM_CONTENT, strategien['koalitionsmanager'], N, COMPLEXITY);
    const brecher = monteCarlo(SIM_CONTENT, strategien['koalitionsbrecher'], N, COMPLEXITY);
    // Koalitionsmanager pflegt Partner — Koalitionsagenda sollte besser erfüllt sein
    expect(manager.agendaPunkte.median).toBeGreaterThanOrEqual(brecher.agendaPunkte.median);
  }, 30_000);

  // SMA-269: Die Balance-Sim setzte bisher nie eine Spieler-Agenda (`setSpielerAgendaIds`
  // passiert im echten Spiel im Onboarding, nicht in der Sim) — die Agenda-Säule blieb dadurch
  // konstant beim Default-Wert (55), egal welche Strategie spielte. `monteCarlo`/`runSingleSim`
  // akzeptieren jetzt optionale `spielerAgendaIds`, sodass die Sim eine echte Spieler-Agenda
  // messen kann.
  it('Spieler-Agenda gesetzt: agenda-fokussiertes Spiel (musterschueler) erzielt deutlich höhere agendaPunkte als agenda-ignorantes (pk_horten)', () => {
    const agenda = ['ag_gesetz_breit_regieren', 'ag_milieu_mitte'];
    const aktiv = monteCarlo(SIM_CONTENT, strategien['musterschueler'], N, COMPLEXITY, agenda);
    const passiv = monteCarlo(SIM_CONTENT, strategien['pk_horten'], N, COMPLEXITY, agenda);
    expect(aktiv.agendaPunkte.median).toBeGreaterThan(passiv.agendaPunkte.median + 20);
  }, 30_000);

  // Seit #267 zählt jedes Agendaziel gleich (vorher Spieler- und Koalitionsziele 50/50):
  // Ohne Spieler-Agenda bleiben nur die (für pk_horten roten) Koalitionsziele, der Vergleich
  // „mit vs. ohne“ sagt daher nichts mehr aus. Geprüft wird die eigentliche Absicht:
  // reine Passivität liegt mit gesetzter Agenda unter dem neutralen Default 55.
  it('Spieler-Agenda gesetzt: pk_horten liegt unter dem neutralen Agenda-Default (55)', () => {
    const mitAgenda = monteCarlo(
      SIM_CONTENT,
      strategien['pk_horten'],
      N,
      COMPLEXITY,
      ['ag_gesetz_breit_regieren', 'ag_milieu_mitte'],
    );
    expect(mitAgenda.agendaPunkte.median).toBeLessThan(55);
  }, 30_000);

  it('Gesamtübersicht aller Strategien: Score-Dimensionen (console.table)', () => {
    const alle = alleStrategien();
    const report: Record<string, { gewinn: string; punkte: number; bilanz: number; agenda: number; urteil: number }> = {};
    for (const [name, strat] of Object.entries(alle)) {
      const r = monteCarlo(SIM_CONTENT, strat, N, COMPLEXITY);
      report[name] = {
        gewinn: Math.round(r.gewinnRate * 100) + '%',
        punkte: Math.round(r.gesamtpunkte.median),
        bilanz: Math.round(r.bilanzPunkte.median),
        agenda: Math.round(r.agendaPunkte.median),
        urteil: Math.round(r.urteilPunkte.median),
      };
    }
    console.table(report);
    // Jede Strategie soll einen gültigen Gesamtpunkte-Median liefern
    for (const [_name, row] of Object.entries(report)) {
      expect(row.punkte).toBeGreaterThanOrEqual(0);
      expect(row.punkte).toBeLessThanOrEqual(100);
    }
  }, 180_000);
});

// =============================================================================
// Block F: Mechanik-Coverage
// Prüft Mechanismen, die bisher nicht von Strategien genutzt wurden.
// =============================================================================
describe('Mechanik-Coverage', () => {
  const strategien = alleStrategien();

  it('vermittlungsprofi: keine Crashes und keine Engine-Fehler', () => {
    const result = monteCarlo(SIM_CONTENT, strategien['vermittlungsprofi'], N, COMPLEXITY);
    expect(result.crashes).toBe(0);
    expect(result.engineErrors).toBe(0);
  });

  it('vermittlungsprofi: Gewinnrate im gültigen Bereich', () => {
    const result = monteCarlo(SIM_CONTENT, strategien['vermittlungsprofi'], N, COMPLEXITY);
    expect(result.gewinnRate).toBeGreaterThanOrEqual(0);
    expect(result.gewinnRate).toBeLessThanOrEqual(1);
  });

  it('Mit Unlock-Events: musterschueler bleibt crash-frei und stabil', () => {
    // SIM_CONTENT_WITH_UNLOCK_EVENTS schaltet event-locked Gesetze frei
    const result = monteCarlo(SIM_CONTENT_WITH_UNLOCK_EVENTS, strategien['musterschueler'], N, COMPLEXITY);
    expect(result.crashes).toBe(0);
    expect(result.engineErrors).toBe(0);
    expect(result.gewinnRate).toBeGreaterThanOrEqual(0.15);
  });

  it('Mit Unlock-Events: allrounder bleibt crash-frei und ohne Engine-Fehler', () => {
    const result = monteCarlo(SIM_CONTENT_WITH_UNLOCK_EVENTS, strategien['allrounder'], N, COMPLEXITY);
    expect(result.crashes).toBe(0);
    expect(result.engineErrors).toBe(0);
  });
});

// =============================================================================
// Block G: Ressourcen-Balance
// Verifiziert die PK-Regen-Rekalibrierung (zustimmungsabhängig) und dass
// weder PK-Dauerbankrott noch eine ZF-Abwärtsspirale auftreten.
// =============================================================================
describe('Ressourcen-Balance', () => {
  const strategien = alleStrategien();

  it('musterschueler Stufe 4: kein PK-Dauerbankrott (Median < 24 knappe Monate)', () => {
    const result = monteCarlo(SIM_CONTENT, strategien['musterschueler'], N, COMPLEXITY);
    expect(result.pkKnappeMonate.median).toBeLessThan(24);
  });

  it('pk_horten: PK-System liefert über die Legislatur netto Ressourcen', () => {
    // Passive Strategie gibt fast nichts aus — Endstand muss klar über Start (~100) liegen
    const result = monteCarlo(SIM_CONTENT, strategien['pk_horten'], N, COMPLEXITY);
    expect(result.pkEnde.median).toBeGreaterThan(100);
  });

  it('keine ZF-Abwärtsspirale: passive Strategie endet über dem ZF-Boden', () => {
    const result = monteCarlo(SIM_CONTENT, strategien['pk_horten'], N, COMPLEXITY);
    // KPI_ZF_BOUNDS[0] = 20; Bodenbildung + Erholung müssen deutlich darüber halten
    expect(result.zfEnde.median).toBeGreaterThan(25);
  });

  it('PK-Regen ist zustimmungsgekoppelt: musterschueler regeneriert mehr als pk_horten', () => {
    // musterschueler hält die Zustimmung hoch → muss kumuliert mehr PK erhalten
    const muster = monteCarlo(SIM_CONTENT, strategien['musterschueler'], N, COMPLEXITY);
    const passiv = monteCarlo(SIM_CONTENT, strategien['pk_horten'], N, COMPLEXITY);
    expect(muster.pkRegenSumme.median).toBeGreaterThan(passiv.pkRegenSumme.median);
  });

  it('Übersicht Ressourcen-Metriken (console.table)', () => {
    const report: Record<string, { pkEnde: number; pkKnapp: number; regenSumme: number; zfEnde: number }> = {};
    for (const name of ['musterschueler', 'pk_horten', 'allrounder', 'wahlkaempfer'] as const) {
      const r = monteCarlo(SIM_CONTENT, strategien[name], N, COMPLEXITY);
      report[name] = {
        pkEnde: Math.round(r.pkEnde.median),
        pkKnapp: Math.round(r.pkKnappeMonate.median),
        regenSumme: Math.round(r.pkRegenSumme.median),
        zfEnde: Math.round(r.zfEnde.median * 10) / 10,
      };
    }
    console.table(report);
    expect(Object.keys(report).length).toBe(4);
  }, 120_000);
});

describe('Echter Content (DB-Snapshot)', () => {
  const strategien = alleStrategien();
  const N_ECHT = 40;
  // Wie im Report; runSingleSim kürzt je Stufe auf die Onboarding-Anzahl.
  const AGENDA = ['ag_gesetz_breit_regieren', 'ag_milieu_mitte', 'ag_gesetz_klimawende'];

  it('Snapshot liefert den vollen Content — nicht das 19-Gesetze-Fixture', () => {
    const content = echterContent();
    expect(content.laws.length).toBeGreaterThan(100);
    expect(content.laws.filter(g => g.locked_until_event).length).toBeGreaterThan(0);
    // Story-Arc-Einstiege und EU-Events sind im Pool (vorher gefiltert bzw. nie geladen)
    expect(content.events.some(e => e.arcId && (e.arcStage ?? 1) === 1)).toBe(true);
    expect(content.euEvents?.length ?? 0).toBeGreaterThan(0);
  });

  it('#272: alle Story-Arcs sind mit Einstieg im Pool und ihre Fortsetzungen erreichbar', () => {
    const content = echterContent();
    const ids = new Set(content.events.map(e => e.id));
    const arcs = new Set(content.events.filter(e => e.arcId && (e.arcStage ?? 1) === 1).map(e => e.arcId));
    expect([...arcs].sort()).toEqual(['beraterskandal', 'ruestungsexport', 'stahlkrise']);
    const fortsetzungen = content.events
      .filter(e => e.arcId)
      .flatMap(e => e.choices.map(c => c.followup_event_id))
      .filter((id): id is string => !!id);
    expect(fortsetzungen.filter(id => !ids.has(id))).toEqual([]);
  });

  // Hänger = eine Strategie will Monat für Monat dasselbe Gesetz einbringen, und es bleibt
  // im Entwurf (gesperrt, unfinanzierbar, Modal nie aufgelöst). Damit misst die Sim nicht
  // mehr die Spielweise, sondern den eigenen Deadlock.
  const MAX_HAENGER_MONATE = 6;

  for (const complexity of [1, 4]) {
    it(`Stufe ${complexity}: keine Crashes, keine Engine-Fehler, keine Einbringen-Hänger (alle Strategien)`, () => {
      for (const [name, strategy] of Object.entries(strategien)) {
        const result = monteCarlo(echterContent(), strategy, 10, complexity, AGENDA);
        if (result.crashes > 0 || result.engineErrors > 0) {
          throw new Error(
            `${name} (Stufe ${complexity}): ${result.crashes} Crashes, ${result.engineErrors} Engine-Fehler – ` +
            (result.engineErrorDetails ?? []).slice(0, 3).join('; '),
          );
        }
        if (result.einbringenHaengerMax > MAX_HAENGER_MONATE) {
          throw new Error(
            `${name} (Stufe ${complexity}): hängt ${result.einbringenHaengerMax} Monate am selben Gesetz`,
          );
        }
      }
    }, 180_000);
  }

  it('Stufe 4: gutes Spiel schlägt passives Spiel', () => {
    const muster = monteCarlo(echterContent(), strategien['musterschueler'], N_ECHT, 4, AGENDA);
    const passiv = monteCarlo(echterContent(), strategien['pk_horten'], N_ECHT, 4, AGENDA);
    expect(muster.gewinnRate).toBeGreaterThan(passiv.gewinnRate);
  }, 120_000);

  // Wahl als Bonus und Malus: Amtsabnutzung + Wahlhürde trennen passives von aktivem Spiel.
  describe('Wahlhürde (Amtsabnutzung)', () => {
    const huerde = (name: string, stufe: number, n: number) =>
      monteCarlo(echterContent(), strategien[name], n, stufe, AGENDA).wahlUeberHuerdeRate;
    const pct = (r: number) => `${(r * 100).toFixed(0)} %`;

    it('Stufe 4: wahlkaempfer schafft die Hürde deutlich öfter als pk_horten', () => {
      const aktiv = huerde('wahlkaempfer', 4, N_ECHT);
      const passiv = huerde('pk_horten', 4, N_ECHT);
      expect(aktiv).toBeGreaterThan(passiv + 0.25);
    }, 120_000);

    it('Erdrutschsieg möglich: obere Prognose-Quantile von wahlkaempfer klar über der Hürde (Stufe 4)', () => {
      const result = monteCarlo(echterContent(), strategien['wahlkaempfer'], N_ECHT, 4, AGENDA);
      expect(result.wahlprognose.p90).toBeGreaterThan(ELECTION_THRESHOLDS_BY_COMPLEXITY[4] + 5);
      expect(result.crashes).toBe(0);
    }, 120_000);

    it('Stufe 1: Nichtstun schafft die Hürde nicht sicher', () => {
      const r = huerde('pk_horten', 1, N_ECHT);
      if (r > 0.8) throw new Error(`pk_horten Stufe 1: Wahlhürde ${pct(r)} > 80 %`);
    }, 120_000);

    it('Stufe 2–4: passive Strategien verfehlen die Hürde überwiegend, gutes Spiel schafft sie überwiegend', () => {
      for (const stufe of [2, 3, 4]) {
        for (const passiv of ['pk_horten', 'nur_sparen', 'medienmogul']) {
          const r = huerde(passiv, stufe, N_ECHT);
          if (r >= 0.5) throw new Error(`${passiv} Stufe ${stufe}: Wahlhürde ${pct(r)} ≥ 50 %`);
        }
        for (const gut of ['musterschueler', 'koalitionsmanager']) {
          const r = huerde(gut, stufe, N_ECHT);
          if (r <= 0.5) throw new Error(`${gut} Stufe ${stufe}: Wahlhürde ${pct(r)} ≤ 50 %`);
        }
      }
    }, 400_000);
  });

  // Zielbänder (#267, #475, #483, #484) — Math.random ist geseedet (siehe oben).
  describe('Zielbänder', () => {
    const rate = (name: string, stufe: number, n: number) =>
      monteCarlo(echterContent(), strategien[name], n, stufe, AGENDA).gewinnRate;
    const pct = (r: number) => `${(r * 100).toFixed(0)} %`;

    it('Stufe 1: Nichtstun verliert, Zufall gewinnt weniger als die Hälfte, agenda-bewusstes Spiel meist', () => {
      const n = 100;
      expect(rate('pk_horten', 1, n)).toBeLessThanOrEqual(0.1);
      expect(rate('nur_sparen', 1, n)).toBeLessThanOrEqual(0.1);
      const zufall = rate('random', 1, n);
      expect(zufall).toBeLessThan(0.5);
      // #484: agenda_fokus verfolgt die eigenen Ziele wie eine Spielerin mit Blick auf die Sidebar
      const fokus = rate('agenda_fokus', 1, n);
      expect(fokus).toBeGreaterThanOrEqual(0.7);
      expect(fokus).toBeGreaterThan(zufall + 0.3);
      expect(rate('musterschueler', 1, n)).toBeGreaterThanOrEqual(0.6);
    }, 240_000);

    it('Stufe 2–4: Nichtstun verliert immer, Zufall höchstens 40 %, gutes Spiel mindestens 60 %', () => {
      for (const stufe of [2, 3, 4]) {
        expect(rate('pk_horten', stufe, 40)).toBe(0);
        // #475: Ziele, die schon zum Start erfüllt waren, trugen Zufallsspiel auf 69–92 %.
        // Wahl-Malus + Amtsabnutzung: random liegt im Report bei 14–27 % (Ziel < 30 %);
        // Schwelle 40 % lässt Spielraum für Monte-Carlo-Rauschen bei n = 100.
        const zufall = rate('random', stufe, 100);
        if (zufall > 0.4) throw new Error(`random auf Stufe ${stufe}: ${pct(zufall)} > 40 %`);
        for (const gut of ['agenda_fokus', 'musterschueler', 'koalitionsmanager']) {
          const r = rate(gut, stufe, 60);
          if (r < 0.6) throw new Error(`${gut} auf Stufe ${stufe}: ${pct(r)} < 60 %`);
        }
      }
    }, 400_000);

    // #483: Für dieselbe Strategie darf Stufe 4 nicht leichter sein als Stufe 3. Geprüft für
    // Strategien, die die Koalition pflegen; Strategien, die den Partner ignorieren
    // (immer_einbringen, speed_runner, nur_ausgaben), liegen auf Stufe 4 bis ~25 Pp. höher —
    // bewusst hingenommen, siehe docs/entwicklung/balance-simulation.md und den Test unten.
    it('Stufe 3 → 4: Stufe 4 ist für koalitionsbewusstes Spiel nicht leichter (Toleranz 10 Pp.)', () => {
      for (const name of ['agenda_fokus', 'musterschueler', 'koalitionsmanager', 'allrounder', 'bundesrat_profi', 'stapler']) {
        const r3 = rate(name, 3, 60);
        const r4 = rate(name, 4, 60);
        if (r4 > r3 + 0.1) throw new Error(`${name}: Stufe 3 ${pct(r3)} vs. Stufe 4 ${pct(r4)}`);
      }
    }, 400_000);

    // #483 (Entscheidung: hinnehmen): Stufe 4 hat je Partie ~5 Events mehr, deren partnerfreundliche
    // Optionen die Sim auch bei sonst partnerignorantem Spiel wählt (netto ~+3,5 Beziehung). Die
    // Lücke (Report N=200: 8–25 Pp.) ist dokumentiert; dieser Test fängt nur ein weiteres Aufgehen.
    it('Stufe 3 → 4: Lücke für partnerignorantes Spiel bleibt begrenzt (Toleranz 30 Pp.)', () => {
      for (const name of ['immer_einbringen', 'nur_ausgaben', 'speed_runner']) {
        const r3 = rate(name, 3, 100);
        const r4 = rate(name, 4, 100);
        if (r4 > r3 + 0.3) throw new Error(`${name}: Stufe 3 ${pct(r3)} vs. Stufe 4 ${pct(r4)}`);
      }
    }, 400_000);
  });

  it('Jedes Gesetz mit Gegenfinanzierungspflicht bekommt zum Start eine verfügbare Option', () => {
    const content = echterContent();
    const state = createInitialState(content, 2, { wirtschaft: -20, gesellschaft: -40, staat: -15 });
    const ohneOption = content.laws
      .filter(g => brauchtGegenfinanzierung(g))
      .filter(g => !berechneOptionen(state, g, content, 2).some(o => o.verfuegbar))
      .map(g => g.id);
    expect(ohneOption).toEqual([]);
  });

  it('Jedes gesperrte Gesetz hat im Zufalls-Pool ein Event, das es freischaltet', () => {
    const content = echterContent();
    const freischaltbar = new Set(
      content.events.flatMap(e => e.choices.flatMap(c => c.unlocks_laws ?? [])),
    );
    const unerreichbar = content.laws
      .filter(g => g.locked_until_event && !freischaltbar.has(g.id))
      .map(g => g.id);
    expect(unerreichbar).toEqual([]);
  });
});

// =============================================================================
// #466: jede wählbare Konstellation (Spielerpartei + Partner) ist spielbar
// =============================================================================
describe('Konstellationen (#466)', () => {
  const strategien = alleStrategien();
  const AGENDA = ['ag_gesetz_breit_regieren', 'ag_milieu_mitte', 'ag_gesetz_klimawende'];
  const N_K = 5;

  for (const complexity of [2, 3, 4]) {
    it(`Stufe ${complexity}: keine Konstellation erzeugt Crashes, Engine-Fehler oder Einbringen-Hänger`, () => {
      const content = echterContent();
      const fehler: string[] = [];
      for (const k of waehlbareKonstellationen(complexity)) {
        for (const name of KONSTELLATION_STRATEGIEN) {
          const r = monteCarlo(content, strategien[name], N_K, complexity, AGENDA, k);
          if (r.crashes > 0 || r.engineErrors > 0 || r.einbringenHaengerMax > 6) {
            fehler.push(
              `${konstellationLabel(k)} / ${name}: ${r.crashes} Crashes, ${r.engineErrors} Engine-Fehler, ` +
              `Hänger ${r.einbringenHaengerMax} – ${(r.engineErrorDetails ?? []).slice(0, 2).join('; ')}`,
            );
          }
        }
      }
      expect(fehler).toEqual([]);
    }, 300_000);
  }

  it('Stufe 4: in jeder Konstellation schlägt gutes Spiel das Nichtstun beim Gesamtscore', () => {
    const content = echterContent();
    for (const k of waehlbareKonstellationen(4)) {
      const aktiv = monteCarlo(content, strategien['agenda_fokus'], 20, 4, AGENDA, k);
      const passiv = monteCarlo(content, strategien['pk_horten'], 20, 4, AGENDA, k);
      expect(aktiv.gewinnRate, konstellationLabel(k)).toBeGreaterThanOrEqual(passiv.gewinnRate);
    }
  }, 300_000);

  it('ebenenwechsler nutzt nach Bundesrats-Blockaden die Ausweichrouten (Stufe 2)', () => {
    const r = monteCarlo(echterContent(), strategien['ebenenwechsler'], 40, 2, AGENDA);
    const gestartet = r.routen.gestartet.kommune + r.routen.gestartet.land + r.routen.gestartet.eu;
    expect(gestartet).toBeGreaterThan(0);
    // Jede Route endet beschlossen, gescheitert (Länder-Pilot) oder läuft bei Legislaturende noch
    const beschlossen = r.routen.beschlossen.kommune + r.routen.beschlossen.land + r.routen.beschlossen.eu;
    expect(beschlossen).toBeLessThanOrEqual(gestartet);
  });
});
