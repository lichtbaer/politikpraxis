# CLAUDE.md — Project Guide for AI Assistants

## Project Overview

**politikpraxis** is a browser-based political simulation game called **Bundesrepublik**. The player leads a German federal government through a 4-year legislative term, passing laws through a multi-stage political system while managing cabinet, coalition partners, Bundesrat, EU level, and municipalities — with the goal of re-election.

Full-stack app: React/TypeScript frontend + FastAPI/Python backend + PostgreSQL database.

## Quick Commands

### Frontend (run from `frontend/`)

```bash
npm install          # Install dependencies
npm run dev          # Vite dev server (http://localhost:5173)
npm run build        # TypeScript check + Vite production build
npm run lint         # ESLint
npm run test         # Vitest unit suite (single run, without balance simulation)
npm run test:watch   # Vitest watch mode
npm run test:coverage # Vitest with v8 coverage + per-directory thresholds (CI gate)
npm run test:balance # Monte Carlo balance simulation (slow, runs in balance-check.yml)
npm run gen:api-types # Regenerate src/types/api-generated.ts from the backend OpenAPI schema
npm run check:api-types # Fail if the generated API types drift from the backend schema (CI)
```

### Backend (run from `backend/`)

```bash
pip install -r requirements-dev.txt               # App + Test-Dependencies (pytest, httpx)
alembic upgrade head                              # Apply DB migrations
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000  # Dev server
python -m pytest --tb=short                       # Run tests
ruff check app tests                              # Lint
ruff format app tests                             # Format
mypy app                                          # Type check
```

### Docker

```bash
docker compose up --build                         # Production-like stack (ports: http://localhost:8080)
docker compose -f docker-compose.dev.yml up --build  # Dev with HMR
docker compose down                               # Stop
```

### Documentation (run from root)

```bash
pip install -r docs/requirements.txt
mkdocs serve          # Local docs at http://127.0.0.1:8000
mkdocs build          # Static build to site/
```

## Project Structure

```
/
├── frontend/                    # React/TypeScript SPA (Vite)
│   └── src/
│       ├── core/                # Game logic engine (pure TS, heavily tested)
│       │   ├── engine.ts        # Main game tick engine
│       │   ├── state.ts         # Core game state
│       │   ├── types/           # All game types (GameState, Law, Character, etc.)
│       │   └── systems/         # Game subsystems (called by engine.tick)
│       ├── store/               # Zustand stores (gameStore, uiStore, authStore, contentStore)
│       ├── services/            # API client (api.ts), auth, content, saves
│       ├── ui/                  # React components
│       │   ├── screens/         # Full-page screens
│       │   ├── components/      # Reusable UI components
│       │   ├── views/           # View components
│       │   ├── panels/          # Sidebar/panel components
│       │   ├── layout/          # Layout wrappers
│       │   ├── hooks/           # Custom React hooks
│       │   └── lib/             # UI utilities
│       ├── data/                # Game scenarios, laws, events, characters
│       ├── constants/           # Static constants
│       ├── types/               # Content type definitions
│       ├── config/              # App configuration
│       ├── styles/              # global.css, tokens.css (CSS variables)
│       └── i18n.ts              # i18next config (de/en, fallback: de)
├── backend/                     # FastAPI backend
│   └── app/
│       ├── main.py              # App init, router mounting
│       ├── config.py            # Pydantic Settings (env vars)
│       ├── dependencies.py      # FastAPI dependency injection
│       ├── limiter.py           # Rate limiting (slowapi)
│       ├── routes/              # API endpoints (auth, saves, content, admin, analytics, mods)
│       ├── models/              # SQLAlchemy ORM models
│       ├── schemas/             # Pydantic request/response schemas
│       ├── services/            # Business logic layer
│       ├── db/                  # Database setup + Alembic migrations
│       └── content/             # Game content loading
├── docs/                        # MkDocs documentation (German)
│   ├── game-design/             # Concept, core loop, systems, roadmap
│   └── entwicklung/             # Setup, architecture, project structure
├── nginx/                       # Production nginx config (TLS, CSP headers)
├── .github/workflows/           # CI/CD (lint, deploy, balance-check, docs)
├── bundesrepublik_gdd.md        # Game Design Document (single source of truth)
├── AGENTS.md                    # AI agent instructions (German)
└── docker-compose*.yml          # Docker orchestration (dev/prod)
```

## Architecture & Patterns

### Frontend

- **State management**: Zustand stores — never Redux. Game state changes only through `gameStore` actions (`gameTick`, `doEinbringen`, `doLobbying`, etc.)
- **Tick system**: `engine.tick(state, content)` in `core/engine.ts` calls subsystems in `core/systems/` sequentially
- **Data fetching**: TanStack React Query for server state
- **API client**: Generic `apiFetch<T>()` in `services/api.ts` wrapping fetch with auth headers. Base URL from `VITE_API_URL`
- **Styling**: CSS Modules (`.module.css` per component)
- **i18n**: i18next with HTTP backend, namespaces `common` and `game`, fallback language `de`
- **Routing**: React Router v7
- **Charts**: ECharts (separate vendor chunk in Vite config)
- **File naming**: Components in PascalCase (`KPITile.tsx`), stores in camelCase with Store suffix, tests with `.test.ts`

### Backend

- **Framework**: FastAPI (async), app in `app/main.py`
- **ORM**: SQLAlchemy 2 with async sessions (`asyncpg`), `Mapped` column style
- **Migrations**: Alembic (run `alembic upgrade head` before starting)
- **Validation**: Pydantic v2 schemas for all request/response models
- **Auth**: JWT bearer tokens (short-lived) + HttpOnly refresh cookies + magic link email login
- **Admin**: HTTP Basic Auth (separate from user auth)
- **Rate limiting**: slowapi decorators on routes
- **DB sessions**: `AsyncSession` via `Depends(get_db)` with auto commit/rollback
- **Content localization**: i18n suffix tables (e.g., `Char` + `CharI18n`), validated with `validate_locale()` dependency

### Database

- PostgreSQL 16 with async driver (asyncpg)
- Models in `backend/app/models/` (User, Save, Char, Gesetz, Event, Bundesrat, etc.)
- Each content model has an i18n counterpart table

## CI/CD Pipelines

| Workflow | Trigger | What it does |
|----------|---------|--------------|
| `lint.yml` | Push to main, PRs | Ruff check/format + MyPy + pip-audit + Bandit + content validation (backend), pytest with coverage gate against Postgres, ESLint + build + Vitest with coverage thresholds + npm audit (frontend), API-types-drift, gitleaks secret scan, Trivy container image scan |
| `deploy.yml` | After a green `lint.yml` run on main | npm build, then SSH deploy via `scripts/deploy.sh` (health gate + rollback) |
| `balance-check.yml` | Changes to content/core/scripts/workflow | Monte Carlo simulation (`npm run test:balance`, N=200) + balance report artifact |
| `docs.yml` | Push to main, PRs | `mkdocs build --strict`, deploy to GitHub Pages on push (only if repo variable `DOCS_PAGES_ENABLED=true`) |

## Environment Variables

### Backend (`backend/.env`, see `.env.example`)
- `DATABASE_URL` — PostgreSQL asyncpg connection string
- `SECRET_KEY` — JWT secret
- `CORS_ORIGINS` — JSON array of allowed origins
- `ADMIN_USER` / `ADMIN_PASSWORD` — Admin API basic auth
- `SMTP_*` — Email configuration for magic links
- `DEBUG` — Enable debug mode
- `CONTENT_DIR` — Game content directory
- `SENTRY_DSN` / `SENTRY_ENVIRONMENT` / `SENTRY_TRACES_SAMPLE_RATE` — Optional error tracking (no-op if `SENTRY_DSN` unset), see `docs/entwicklung/observability.md`
- `LOG_JSON` — Force structured JSON logs on/off (default: on unless `DEBUG`)

### Frontend (`frontend/.env`, see `.env.example`)
- `VITE_API_URL` — Backend API base URL (e.g., `http://localhost:8000/api`)
- `VITE_SENTRY_DSN` / `VITE_SENTRY_ENVIRONMENT` — Optional error tracking (no-op if `VITE_SENTRY_DSN` unset)

## Code Conventions

- **Language**: Code comments and commit messages may be in German or English — stay consistent within a file/commit
- **Commit style**: `feat:`, `fix:`, or descriptive messages; optional scope like `(SMA-XXX):`
- **Game design reference**: Always check `bundesrepublik_gdd.md` and `docs/game-design/` before implementing new features
- **State changes**: Only through gameStore actions — no direct mutations
- **API sync**: Keep backend routes and frontend services in sync when changing API contracts
- **API types (content)**: The frontend content-API types (`frontend/src/types/content.ts`) are generated from the backend OpenAPI schema (Pydantic schemas in `backend/app/schemas/content.py` are the single source of truth). When you change a content schema, regenerate with `npm run gen:api-types` and commit `frontend/src/types/api-generated.ts` + `backend/openapi.json`. The `api-types-drift` CI job (`npm run check:api-types`) fails on drift. Do not hand-edit `api-generated.ts`.
- **Content snapshot (balance simulation)**: The balance simulation runs on `frontend/src/core/simulation/content-snapshot.json` (raw content-API responses from a freshly migrated DB). When a migration changes game content, regenerate it (`cd backend && python scripts/export_content_snapshot.py`) and commit it; CI checks drift with `--check`.
- **Documentation**: Update `docs/` for significant changes
- **Testing**: Frontend game logic in `core/` should have unit tests (Vitest). Backend uses pytest with async fixtures and `AsyncClient`
- **Python style**: Ruff formatting (line length 88), type hints required, MyPy checked
- **TypeScript style**: Strict mode, no unused locals/parameters, ESLint flat config
- **Unused variables**: Prefix with `_` to suppress lint warnings (both Python and TypeScript)

## Key Reference Files

| File | Purpose |
|------|---------|
| `bundesrepublik_gdd.md` | Game Design Document — single source of truth for game mechanics |
| `docs/game-design/` | Detailed game design docs (concept, core loop, systems, roadmap) |
| `docs/entwicklung/architektur.md` | Architecture documentation |
| `docs/entwicklung/setup.md` | Development environment setup |
| `frontend/src/core/types/` | All game type definitions (state.ts, law.ts, character.ts, …) |
| `frontend/src/core/engine.ts` | Game tick engine |
| `backend/app/config.py` | Backend configuration (all env vars) |
| `backend/app/main.py` | FastAPI app initialization and router setup |

## GitHub Issues Workflow (AI Agent)

Wenn aus einem GitHub-Issue heraus gearbeitet wird, gilt dieses Standardvorgehen:

1. **Issue wählen**: Offene Issues abrufen (`mcp__github__list_issues`, state=OPEN, orderBy=CREATED_AT ASC). Das Issue mit der niedrigsten Nummer nehmen. Kommentare lesen (`issue_read` → `get_comments`).
2. **Code prüfen**: Relevante Dateien und bestehende Muster im Code untersuchen, bevor etwas implementiert wird.
3. **Planen**: Im Plan-Modus einen Implementierungsplan erstellen und vom Nutzer genehmigen lassen.
4. **Branch**: Alle Änderungen auf dem vorgegebenen Feature-Branch entwickeln (z. B. `claude/github-issues-review-*`). Branch anlegen falls er nicht existiert.
5. **Implementieren & committen**: Änderungen umsetzen, committen (`feat:`/`fix:`/`ci:` etc.) und pushen (`git push -u origin <branch>`).
6. **PR erstellen**: Pull Request gegen `main` erstellen (`mcp__github__create_pull_request`). Titel enthält Issue-Referenz, Body listet Akzeptanzkriterien und schließt das Issue mit `Closes #NNN`.
7. **PR abonnieren**: Direkt nach PR-Erstellung `mcp__github__subscribe_pr_activity` aufrufen, um CI-Status und Review-Kommentare zu empfangen.
8. **Issue kommentieren**: Einen kurzen Kommentar auf dem Issue hinterlassen, der auf die PR verweist (`mcp__github__add_issue_comment`).
9. **CI abwarten & Issue schließen**: Wenn CI grün ist, Issue schließen (`mcp__github__issue_write`, state=closed, state_reason=completed). Bei CI-Fehlern: Ursache analysieren, Fix pushen, erneut prüfen.

## API Overview

- `GET /api/health` — Health check
- `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me` — Auth
- `GET /api/saves`, `GET/POST/DELETE /api/saves/{slot}` — Game saves (JWT, slot 1–3; POST creates or overwrites)
- `GET /api/content/game?locale=de` — Full game content bundle
- `GET /api/content/{chars,gesetze,events,bundesrat,milieus,politikfelder,verbaende}` — Individual content
- `POST /api/analytics/batch` — Analytics events
- `GET /api/admin/*` — Admin CRUD (Basic Auth)
- Swagger UI: `/api/docs`
