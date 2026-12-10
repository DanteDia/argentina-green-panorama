# Green Panorama - Development Guide

> **Start here for context**: [README.md](./README.md) is the project overview (products, prototype, architecture). [EMBED.md](./EMBED.md) is the developer integration guide for hosts embedding an event map on their own site. This file is the AI-session rule set — parallel work, git, env vars, key file pointers.

## Parallel Work Rules

This repo has two Claude sessions working simultaneously:

- **Session 1 (CLI terminal):** works on `main` branch — frontend, verification flow, Vercel deployment
- **Session 2 (VSCode):** works on `feature/research-agents` branch — KiloClaw agent setup, backend agent code

### Git Rules
- NEVER force push
- Always `git pull` before pushing
- Session 2: create branch `git checkout -b feature/research-agents` before making changes
- Merge to main via fast-forward or PR when ready
- Session 2 should only modify files in `backend/` directory

## Escena cases (every real application improves the platform)

Escena (`/arte`) improves through real applications. Each one is a case in `docs/arte/casos/` (index and template in its README).

- Before touching Escena, read the open items in `docs/arte/casos/README.md`.
- When the artist reports a problem while applying, write it into that application's case, in their words.
- A fix ships with a test pinned to the case's real material, named `[caso:<id>] ...`. The PR updates the case's "What changed" table and removes the item from the open items.
- No PR removes or weakens a case test without saying why in its description.
- Run them all: `cd frontend && rg -l 'caso:' lib app components -g '*.test.*' | xargs npx vitest run -t "caso:" --maxWorkers=1` (loads only the files that hold case tests).

## Project Overview

Verifiable Industries — protocol for AI-discovered, on-chain-verified industry maps. Green Panorama (Argentina's green sector) is the prototype. EventsVerified is the monetizable product: per-conference maps rendered inside organizers' own sites via the embed widget. Full overview in [README.md](./README.md).

## Tech Stack
- **Frontend:** Next.js 16, React 19, Tailwind 4, react-force-graph-2d
- **Backend:** Python FastAPI, OpenRouter API (key in backend/.env)
- **Database:** Supabase (PostgreSQL), project `iedjqmfbjegvlklslbtm` — provisioned through the **Vercel Marketplace** integration on the `darolas-projects` team (Vercel account aroladante). It is NOT in any standalone Supabase account: the Supabase CLI/MCP can't see it. See "Production database access" below.
- **Blockchain:** GenLayer Studionet — contract at `0x57C566b552e528d86b230de35dbd847476f829c4`
- **Deploy:** Vercel (frontend at green-panorama-ar.vercel.app)

## Key Files

### Frontend
- `frontend/lib/genlayer.ts` — GenLayer SDK client (studionet, 4-step verification chain)
- `frontend/lib/event-configs.ts` — `EVENT_CONFIGS` registry (add new event slugs here)
- `frontend/app/api/verify/` — Verification API routes (existence + description + sector + recency)
- `frontend/app/api/event/[slug]/opportunities/route.ts` — 5-phase opportunity matching pipeline
- `frontend/components/event/OpportunityPanel.tsx` — Opportunity panel with BD contact cards + one-click send
- `frontend/app/event/[slug]/page.tsx` — full event map

### Backend agents (Python, Docker on VPS)
- `backend/agents/research_daemon.py` — 24/7 research + verification cycles (10 min)
- `backend/agents/event_daemon.py` — Event intelligence + verification + connection discovery (15 min)
- `backend/agents/health_monitor.py` — Health checks + Telegram alerts + auto-unstick (30 min)
- `backend/agents/bd_contact_finder.py` — BD people search (Serper → Perplexity → DDG dorks)
- `backend/agents/outbound_writer.py` — 3-variant outbound message generator (X DM, LinkedIn, email)
- `backend/agents/research_agent.py` — Spider + company classifier (+ `research_company_for_event()`)
- `backend/agents/funding_researcher.py` — Perplexity deep discovery (parameterized for any industry/region)
- `backend/main.py` — FastAPI server with `/api/outbound/bd-contacts` endpoint

### Contracts
- `contracts/verifiable_industries.py` — GenLayer v7 contract (7 verification methods, custom validators)
- `contracts/green_panorama_qa.py` — Legacy hackathon contract (Argentina-specific)

### Docker
- `backend/deploy/docker/docker-compose.yml` — 4 services: research, event, health-monitor, outbound-api

## Docs
- `README.md` — project overview + sub-products + architecture
- `EMBED.md` — developer integration guide for hosts embedding event maps
- `PITCH.md` — demo flow, full pitch, data model
- `STRATEGY.md` — business, partnerships, monetization, action items
- `MILESTONES.md` — chronological build log

## Production database access
- The Vercel project behind industriesverified.com is **`green-panorama-ar`** (`green-panorama` is the older green-panorama.vercel.app).
- Vercel injects the Supabase credentials into that project (`SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `POSTGRES_URL_NON_POOLING`, …). Open the database from the Vercel dashboard: project → Storage → the Supabase store → "Open in Supabase" (SQL editor).
- The Vercel MCP connector gets 403 on env vars and integrations; the Vercel CLI logged in as the owner can read them.
- Apply a migration to production (run by the owner; never print or commit the URL):
  ```bash
  cd /tmp && rm -rf ivprod && mkdir ivprod && cd ivprod \
    && vercel link --yes --scope darolas-projects --project green-panorama-ar \
    && vercel env pull .env.prod --environment=production --yes \
    && psql "$(grep '^POSTGRES_URL_NON_POOLING=' .env.prod | cut -d= -f2- | tr -d '"')" -v ON_ERROR_STOP=1 \
         -f /Users/Macbook/artme/industriesverified/frontend/supabase/migrations/<file>.sql; \
    cd /tmp && rm -rf ivprod
  ```
- Migrations in `frontend/supabase/migrations/` are written to be re-runnable; production does not run them automatically on deploy.

## Environment Variables
- `backend/.env`: OPENROUTER_API_KEY, SUPABASE_URL, SUPABASE_KEY, SERPER_API_KEY (Google search for BD contacts)
- `frontend/.env.local`: NEXT_PUBLIC_GENLAYER_CONTRACT, NEXT_PUBLIC_GENLAYER_EXPLORER, OUTBOUND_BACKEND_URL (VPS FastAPI, e.g. `http://72.61.216.166:8000`)
- Vercel project `green-panorama-ar` (Arte): `ANTHROPIC_API_KEY` (AI drafts: statement, bios, translations, letters, CV paste, written by Claude through the official SDK, model `claude-opus-5-5` or the one in `ARTE_CLAUDE_MODEL`; a rejected key logs `[arte/llm] Claude <status>` in the runtime logs), `OPENROUTER_API_KEY` (used for the drafts only when there is no Anthropic key, with optional `ARTE_LLM_MODEL`, comma-separated OpenRouter model ids, the first three tried in order; a rejected one logs `[arte/llm] OpenRouter <status>`), `HIKERAPI_KEY` (Instagram import, paid per call) and `NEXT_PUBLIC_SITE_URL`. With neither AI key the drafts answer "no pudimos generarlo" and log nothing. The Anthropic key is set for Production only, so preview deployments take the OpenRouter path. `ARTE_CLAUDE_MODEL` must name a model that accepts the same request as Opus 5.5 (`lib/arte/llm.ts`). The pipeline has its own model variable, `ARTE_MODELO`, on the VPS.
- Vercel project `green-panorama-ar`: `R2_ACCOUNT_ID`, `R2_READ_KEY_ID`, `R2_READ_SECRET` (read-only token for the private Cloudflare R2 bucket `escena`). Public scene profiles (`/arte/escena/<id>`) read `ficha/<id>.json` from it, published by the pipeline's `publicar_r2.py`; without them they query Supabase.

## VPS (Hostinger)
- IP: `72.61.216.166`, SSH key at `/Users/Macbook/Openclaw Master/hostingerVpsSsh`
- 4 Docker containers: research-agent, event-daemon, health-monitor, outbound-api
- OpenClaw gateway running (Telegram bot for health alerts)
- Deploy: `scp` files to `/root/green-panorama/backend/` then `docker compose up -d --build <service>`
