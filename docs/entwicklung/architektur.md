# Architektur

Überblick über State-Management, Engine-Pipeline, Datenfluss und Backend-Rolle.

---

## Frontend: State und Spiel-Logik

### Zustand-Stores

- **gameStore** (`frontend/src/store/gameStore.ts`):
  Hält `state: GameState` und `content: ContentBundle`. Bietet Aktionen wie `init`, `gameTick`, `setSpeed`, `setView`, `doEinbringen`, `doLobbying`, `doAbstimmen`, `doStartRoute`, `doResolveEvent`, `doMedienkampagne`, `doLobbyLand`, `toggleAgenda`, `loadSave`. Der Spielzustand wird **ausschließlich** über diese Aktionen geändert — keine direkten Mutationen von außerhalb des Stores.
- **uiStore** (`frontend/src/store/uiStore.ts`):
  UI-Zustand (z. B. Modals, Toasts), getrennt vom Spielstate.
- **authStore** (`frontend/src/store/authStore.ts`):
  Authentifizierung (JWT, Login-Status).
- **contentStore** (`frontend/src/store/contentStore.ts`):
  Lädt und hält das `ContentBundle` (Szenario, Gesetze, Events, Charaktere, Bundesrat, Milieus, …) über die einzelnen `GET /api/content/*`-Endpoints, dazu die `contentVersion`, mit lokalem Fallback (siehe [Frontend ↔ Backend](#frontend-backend)).

### Store vs. Core — Verantwortung

Die Trennung zwischen `store/` und `core/` ist bewusst:

| Schicht | Verantwortung |
|---|---|
| **`core/`** (Engine, State, Systems) | Reine, deterministische TypeScript-Funktionen ohne UI- oder Framework-Abhängigkeit. Nimmt einen `GameState` + `ContentBundle` entgegen und liefert einen neuen `GameState` zurück (`s = system(s)`, keine In-Place-Mutation). Vollständig unit-testbar ohne React/Zustand. |
| **`store/gameStore.ts`** | Bindeglied zwischen UI und Core: hält den aktuellen `GameState` als Zustand, ruft bei Aktionen (`gameTick`, `doEinbringen`, …) die entsprechenden `core/`-Funktionen auf und schreibt das Ergebnis zurück in den Store. Enthält selbst **keine** Spiellogik, nur Orchestrierung + Persistenz-Trigger (Autosave, `services/saves.ts`). |
| **UI (`ui/`)** | Liest Store-Zustand über Hooks/Selektoren, löst Aktionen aus. Kennt `GameState`-Interna nur über Typen aus `core/types/`, nie über eigene Kopien der Logik. |

Diese Trennung erlaubt es, die komplette Spiellogik (inkl. Balance-Simulation, siehe unten) ohne DOM/Browser laufen zu lassen.

### Game-State und Typen

Die Struktur des Spielzustands ist im GDD unter [Technischer Stack (Spiel) → State-Architektur](../game-design/tech-stack.md#63-state-architektur) beschrieben. Die TypeScript-Definitionen liegen in `frontend/src/core/types/` (aufgeteilt nach Domäne: `state.ts`, `law.ts`, `character.ts`, `event.ts`, `politics.ts`, `wirtschaft.ts`, `agenda.ts`, `common.ts`, re-exportiert über `index.ts`). Der initiale State wird in `frontend/src/core/state.ts` aus einem `ContentBundle` erzeugt.

#### GameState-Domänenkarte

`GameState` (`core/types/state.ts`) bündelt mehrere fachliche Domänen in einem flachen Objekt:

```mermaid
flowchart TB
  GS[GameState]
  GS --> Zeit["Zeit & Tempo<br/>month, speed, gameOver, won"]
  GS --> Wirtschaft["Wirtschaft & Haushalt<br/>kpi, kpiHistory, haushalt,<br/>konjunkturIndexHistory"]
  GS --> Zustimmung["Zustimmung & Wahl<br/>zust, zustOffsets, coalition,<br/>spielziel, electionThreshold"]
  GS --> Akteure["Akteure<br/>chars, koalitionspartner,<br/>bundesrat, bundesratFraktionen"]
  GS --> Gesetze["Gesetzgebung<br/>gesetze, eingebrachteGesetze,<br/>spielerAgenda, koalitionsAgenda"]
  GS --> Events["Events<br/>activeEvent, firedEvents,<br/>eventCooldowns, pending"]
  GS --> Milieus["Öffentlichkeit<br/>milieuZustimmung, medienKlima,<br/>verbandsBeziehungen"]
  GS --> Diagnose["Diagnose & Log<br/>tickLog, engineDiagnostics, log"]
```

Jede Domäne wird primär von den gleichnamigen Modulen in `core/systems/` gelesen/geschrieben (z. B. `haushalt.ts` ↔ Wirtschaft & Haushalt, `bundesrat.ts` ↔ Akteure, `events.ts` ↔ Events). Neue Felder gehören in die Domäne, deren System sie primär pflegt — vermeidet Querzugriffe zwischen Systemen auf fremde State-Bereiche.

### Engine-Pipeline (`tick()`)

Ein Spieltick (ein Monat) läuft in `frontend/src/core/engine.ts` über eine **deklarative Pipeline-Registry** (`ENGINE_PIPELINE`): eine geordnete Liste von `EnginePhase`n, jede mit benannten `EngineSystem`en. `tick(state, content)` iteriert generisch darüber — Reihenfolge, Feature-Gating (`feature`-Key + `featureActive()`) und Early-Exit (`checkAbort`) sind deklarativ in der Registry hinterlegt statt in imperativem Code. Systeme mit `safe: true` laufen in `try/catch`: ein einzelner Fehler wird geloggt (`ctx.failedSystems`, sichtbar in `engineDiagnostics`) und bricht den Tick nicht ab.

```mermaid
flowchart TB
  Start([tick month]) --> P1
  P1["Phase 1 — Pre-Tick<br/>Cooldowns, Game-End-Check,<br/>Pending-Effekte"] --> P2
  P2["Phase 2 — Policy & Legislation<br/>Abstimmungen, Vermittlungsausschuss,<br/>Routen (Länder/EU), Gesetz-Vorstufen"] --> P3
  P3["Phase 3 — Economy & Budget<br/>Konjunktur, Haushalt, Schuldenbremse,<br/>Politikfeld-Druck, PK-Regen, KPI-Drift"] --> P4
  P4["Phase 4 — Actors & Institutions<br/>Char-Boni, Koalition, Verbände,<br/>Ministerial-Initiativen, Sachverständigenrat, EU"] --> P5
  P5["Phase 5 — Public & Media<br/>Medienklima, Kommunal-/Steuer-Events,<br/>Random-/Followup-Events"] --> P6
  P6["Phase 6 — Election & Game End<br/>Wahlkampf-Ablauf, Zustimmungs-<br/>Neuberechnung, Milieu-Drift"] --> P7
  P7["Phase 7 — History & Diagnostics<br/>Approval-/KPI-Historie,<br/>Verfassungsgericht-Cleanup"] --> End([neuer GameState])
```

Die konkreten Systeme je Phase (Funktionsnamen, Feature-Gates) stehen im `ENGINE_PIPELINE`-Array in `engine.ts` selbst — dort ist die Reihenfolge die Quelle der Wahrheit; dieses Dokument beschreibt nur die Struktur. Die einzelnen Regeln liegen in `frontend/src/core/systems/` (u. a. economy, wahlprognose, characters, coalition, koalition, levels, events, election, parliament, bundesrat, media, medienklima, procgen, gesetzLebenszyklus, haushalt, wirtschaft, ministerialInitiativen, ministerAgenden, eu, politikfeldDruck, verbaende, sachverstaendigenrat, vermittlung, milieus). Die UI triggert Ticks über einen Timer (`frontend/src/ui/hooks/useGameTick.ts`).

Nach jedem Tick wird über `core/monatszusammenfassung.ts` ein `MonatsDiff` (Ursachen für KPI-/Zustimmungsänderungen) aus dem State vor/nach dem Tick berechnet — Basis für die Monatszusammenfassung in der UI.

Zustimmung, Koalitionsstabilität und Medienklima schlüsselt die Monatszusammenfassung nach Ursache auf (#270). Dafür misst `runSystem` vor und nach jedem System des Ticks diese drei Werte und schreibt die Differenz mit der Quelle des Systems in ein `metrikLog` (`core/ursachenTracking.ts`, Zuordnung in `SYSTEM_QUELLE`). Das ist reine Beobachtung, sie ändert keinen State und zieht keine Zufallszahl. Weil die Engine `zust.g` erst im `zustimmungBlock` neu berechnet, misst `prognoseRoh` bis dahin den Wert, den dieser Block aus dem aktuellen Stand ergäbe. Der Abstand zum Tick-Start teilt sich auf in Amtsabnutzung und „seit dem Vormonat“ (Entscheidungen zwischen den Ticks und Milieu-Trends vom Ende des Vormonats). Die Summe aller Quellen ergibt exakt die Änderung im Monat (Test `ursachenTracking.test.ts`). Neue Engine-Systeme brauchen einen Eintrag in `SYSTEM_QUELLE`, sonst landen ihre Wirkungen unter „Sonstiges“.

### Datenfluss (vereinfacht)

```mermaid
flowchart LR
  subgraph UI [UI]
    Shell[Shell]
    Views[Views]
    Actions[useGameActions]
  end
  subgraph Store [Stores]
    GameStore[gameStore]
    ContentStore[contentStore]
  end
  subgraph Core [Core]
    Engine[engine.tick]
    State[state]
    Systems[systems]
  end
  Shell --> Views
  Views --> Actions
  Actions --> GameStore
  GameStore --> Engine
  Engine --> Systems
  Systems --> State
  State --> GameStore
  ContentStore -.ContentBundle.-> GameStore
```

- Nutzerinteraktionen laufen über Aktionen aus dem gameStore (direkt oder über Hooks).
- `gameTick` ruft `tick(state, content)` auf und schreibt den neuen State zurück in den Store.
- Kein Redux; der gameStore hält eine einzige Quelle der Wahrheit für den Spielzustand.

### Balance-Simulation & Report-Pipeline

Die Spielbalance wird über eine Monte-Carlo-Simulation gegen die **echte** Engine geprüft (nicht über ein separates Modell):

- `frontend/src/core/simulation/balanceSim.ts` führt vordefinierte Strategien (`strategien.ts`) gegen die reale `tick()`-Funktion aus `core/engine.ts` aus — inklusive echter Commands (`doEinbringen`, Lobbying, Medienkampagne, Wahlkampf-Aktionen etc.).
- `balanceSim.test.ts` / `balanceReport.test.ts` (Vitest) prüfen Kennzahlen wie Sieg-/Niederlagequote je Komplexitätsstufe.
- `frontend/scripts/balanceReport.ts` (CLI, `npm run balance:report`) führt die Simulation mit seedbarem PRNG (deterministisch reproduzierbar) über alle Strategien und Komplexitätsstufen 1–4 und schreibt einen Markdown-Report.
- Der CI-Workflow **`balance-check.yml`** (siehe [CI/CD](#cicd)) führt bei Änderungen an Content oder `core/` den Simulation-Testlauf aus und lädt den generierten `balance-report.md` als Artefakt hoch.

---

## Frontend ↔ Backend

Das Frontend spricht die API über `frontend/src/services/api.ts` an (`apiFetch`, Basis-URL aus `VITE_API_URL`). JWT-Access-Token aus dem `authStore` werden mitgeschickt, Refresh läuft über ein HttpOnly-Cookie. Content wird beim Start parallel über die einzelnen Endpoints `GET /api/content/{chars,gesetze,events,bundesrat,milieus,…}?locale=` geladen (`contentStore.load`, Umwandlung in `contentDatenAusApi`); sind alle kritischen Endpoints nicht erreichbar, greift ein lokaler Offline-Fallback (`frontend/src/data/defaults/`) mit eingeschränktem Content (siehe #244 zur geplanten Reduktion dieses Fallbacks). Die Produktion baut das Frontend und liefert es über nginx aus; API-Anfragen werden per Proxy an den Backend-Container weitergeleitet (`/api` → Backend).

**Content-Version im Spielstand (#244):** `GET /api/content/version` liefert `{ "content_version": "<16 Hex-Zeichen>" }` — einen SHA-256-Kurzhash über genau den Content, den `contentStore.load` abruft (Chars, Gesetze, Events inkl. Choices, Bundesrat inkl. Tradeoffs, Milieus, Politikfelder, Verbände, Gesetz-Relationen, Medienakteure, Bundesländer, Agenda-/Koalitionsziele, EU-Events). Der Hash wird immer über die Basis-Locale `de` berechnet und ist damit **sprachunabhängig**: Ein auf Deutsch begonnener Spielstand, der auf Englisch geladen wird, läuft mit identischen Zahlen und soll nicht als „anderer Content“ gelten. Objektlisten werden vor dem Hashen nach `id`/`key` sortiert (die DB liefert Zeilen teils ohne `ORDER BY`), Dict-Keys über `sort_keys`. Jede Content-Migration, die gelieferte Daten ändert (Zahlen, Referenzen, aber auch deutsche Texte), ändert die Version. Das Frontend lädt sie nicht-kritisch mit (`contentVersion`, `null` bei Fehler, `'offline'` im Fallback), schreibt sie bei Spielstart (`gameStore.init`) in `GameState.contentVersion` und zeigt beim Laden eines Spielstands mit abweichender Version einen nicht-blockierenden Warn-Toast (`common:game.contentVersionMismatch`). Alte Spielstände ohne Feld, `'offline'` oder eine unbekannte aktuelle Version lösen keine Warnung aus. Der ältere `contentVersion`-Wert in `GET /api/content/game` ist davon unabhängig (sprachabhängig, überwiegend Texte) und wird vom Frontend nicht genutzt.

**Server-State-Entscheidung (siehe #259):** Server-State, der von UI-Komponenten gerendert wird — Cloud-Spielstände (`SaveSlots`), Community-Statistiken (`StatistikenPage`) und Highscores (`HighscoresPage`) — läuft über **React Query** (`useQuery`/`useMutation`, `QueryClientProvider` in `main.tsx`). Das ersetzt manuelles `useEffect`+`useState`-Fetching inkl. Race-Condition-Guards durch Caching/Retry/Dedup aus der Library. Die Session-Bootstrap-Logik (`authStore.bootstrap`/`getMe`, Token-Refresh) bleibt bewusst in Zustand: Sie läuft teilweise außerhalb des React-Baums (`setTokenRefresher` in `services/api.ts` wird von einem 401-Interceptor aufgerufen, nicht von einer Komponente) und gated den App-weiten Auth-Zustand, nicht das Rendering einer einzelnen View — kein klassischer Query-Fall. Der eigentliche Spielzustand (`gameStore`) bleibt selbstverständlich Zustand-basiert, da er kein Server-State ist.

---

## Backend (Struktur)

Das Backend wird mit **FastAPI** betrieben (`uvicorn app.main:app`). Paket `app` unter `backend/` mit:

- **`app/main.py`** — FastAPI-Instanz, CORS, Security-Header-Middleware, Router unter `/api/*`; Health unter `/api/health`
- **`app/config.py`** — Einstellungen (Pydantic Settings)
- **`app/dependencies.py`** — Abhängigkeiten für Routen (u. a. DB-Session, aktueller User, Locale-Validierung)
- **`app/limiter.py`** — Rate-Limiting (slowapi)
- **`app/routes/`** — auth, saves, content, analytics, mods, admin
- **`app/models/`** — SQLAlchemy-Modelle (User, GameSave, Content-Tabellen inkl. i18n-Varianten, Analytics, Mod)
- **`app/schemas/`** — Pydantic-Schemas pro Modul
- **`app/services/`** — auth_service, save_service, content_service, content_db_service, analytics_service, mod_validator, …
- **`app/db/`** — database.py, migrations/ (Alembic)
- **`app/content/`** — YAML-Rohdaten (scenarios/, laws/, characters/, events/), von `content_db_service` in die DB importiert

Datenbankzugriff per **SQLAlchemy 2** (async, Treiber **asyncpg**), Migrationen mit **Alembic**. Umgebungsvariablen (siehe [Lokales Setup](setup.md)): `DATABASE_URL`, `SECRET_KEY`, `CORS_ORIGINS`, `ADMIN_USER`/`ADMIN_PASSWORD`, `SMTP_*`, optional `DEBUG`. OpenAPI-Dokumentation: `/api/docs`, Spezifikation `/api/openapi.json`.

### Rolle des Backends: Content, Saves, Auth — keine Simulation

Wichtige Abgrenzung: **Das Backend führt zu keinem Zeitpunkt die Spielsimulation (`tick()`) aus.** Die gesamte Spiellogik läuft ausschließlich im Frontend (`core/engine.ts`). Das Backend übernimmt vier Rollen:

1. **Content-Auslieferung** — YAML-Content wird in die DB geladen und über `GET /api/content/*` (inkl. des gebündelten `GET /api/content/game`) als JSON an das Frontend ausgeliefert; Admin-CRUD (`/api/admin/*`, Basic Auth) pflegt Content in der DB.
2. **Spielstände (Saves)** — `POST/GET/PUT/DELETE /api/saves/{id}` persistiert den vom Frontend übergebenen `GameState` als **opakes JSONB-Blob** (`models/save.py: GameSave.game_state`). Das Backend interpretiert oder validiert den State fachlich nicht — es speichert und liefert ihn unverändert zurück.
3. **Auth** — JWT-Access-Token (kurzlebig) + HttpOnly-Refresh-Cookie + Magic-Link-Login.
4. **Analytics** — Sammelt anonyme Client-Events (`POST /api/analytics/batch`) für Community-Stats/Highscores.

Für die Spiellogik selbst ist das Backend also reiner Datenspeicher/-lieferant, keine "Autorität" — Balance und Spielregeln werden vollständig clientseitig in `core/` bestimmt und getestet (siehe Balance-Simulation oben).

### Content-Cache (In-Memory, pro Worker)

Alle `fetch_*`-Funktionen sowie `get_game_content_from_db` in `content_db_service.py` cachen ihr Ergebnis für `CACHE_TTL` (60 Sekunden) in einem Prozess-lokalen Dict (`_content_cache`, Key `(entity, locale)`). Admin-Writes (`admin_*.py`) rufen `content_cache_clear()` auf, um den Cache nach Änderungen sofort zu leeren.

**Bekannter Trade-off (#249):** Der Cache liegt in Prozess-Memory. Bei mehreren Uvicorn-Workern (`docker-compose.prod.yml`, `--workers 2`) hat jeder Worker seinen eigenen Cache — `content_cache_clear()` nach einem Admin-Write leert nur den Cache des Workers, der den Request bearbeitet hat. Die übrigen Worker liefern bis zu `CACHE_TTL` (60s) veralteten Content aus, bis ihr eigener Cache regulär abläuft. Für Admin-Content-Änderungen (seltene, manuelle Aktion) wird dies bewusst in Kauf genommen statt eine geteilte Cache-Infrastruktur (Redis o. ä.) einzuführen — die TTL wurde deshalb bewusst kurz gehalten statt der ursprünglichen 1h, um das worker-übergreifende Staleness-Fenster klein zu halten. Sollte auch das zum Problem werden, ist ein geteilter Cache mit Pub/Sub-Invalidierung der nächste Schritt (siehe auch #231 zu geteiltem Storage für Rate-Limits — eine gemeinsame Redis-Instanz könnte beide Themen lösen).

### DB-Connection-Pool & Stats-Indizes

Die async Engine (`app/db/database.py`) wird mit explizitem Pooling betrieben (`DB_POOL_SIZE`, `DB_MAX_OVERFLOW`, `DB_POOL_RECYCLE_SECONDS`, `DB_POOL_PRE_PING` in `config.py`/`.env`) statt SQLAlchemy-Defaults — wichtig bei mehreren Uvicorn-Workern und um nach DB-Neustarts/Idle-Timeouts keine toten Connections auszuliefern (`pool_pre_ping`).

`game_stats` (`models/game_stat.py`) trägt partielle Indizes (`WHERE opt_in_community`), da `stats_service.get_community_stats()`/`get_highscores()` ausschließlich mit `opt_in_community=true` filtern:

- `ix_game_stats_community` auf `(partei, gewonnen, complexity)` (bereits seit SMA-343) — trägt die Gruppierung nach Partei in `get_community_stats()`.
- `ix_game_stats_optin_wahlprognose` auf `(opt_in_community, wahlprognose, created_at)` — trägt die Sortierung nach Wahlprognose/Datum in `get_highscores()`.

---

## CI/CD

| Workflow | Trigger | Was es tut |
|---|---|---|
| `lint.yml` | Push auf `main`, PRs | Ruff check/format + MyPy + pip-audit + Bandit (Backend), ESLint + npm audit (Frontend), API-Types-Drift-Check, Gitleaks-Secret-Scan, Trivy-Container-Scan |
| `deploy.yml` | Push auf `main` | pytest + npm build, danach SSH-Deploy auf den Server |
| `balance-check.yml` | Änderungen an Content/`core/`/Balance-Scripts/Workflow | Monte-Carlo-Simulation (siehe oben) + Balance-Report als Artefakt |
| `docs.yml` | Push auf `main` | MkDocs-Build und -Deploy |

Es gibt **keine** `scenarios.yml`-Pipeline — das war ein veralteter Verweis (siehe #233).
