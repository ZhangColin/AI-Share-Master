# 智投助手 (ZhiTou Assistant)

A股 智能股票跟踪与AI信号分析系统：自选股、持仓、AI信号、策略跟踪、市场洞察，云端同步。

## Run & Operate
- Dev: `npm run dev` (Vite, port 5000) — exposed via "Start application" workflow
- Build: `npm run build`
- Start (prod): `npm start`
- Typecheck: `npm run check`
- DB push: `npm run db:push`
- Required env: Replit-provided `DATABASE_URL` (PostgreSQL) and `SESSION_SECRET`.

## Stack
React 19 + TypeScript + Vite 7, Tailwind 3 + shadcn/ui, Zustand, React Router 7, Dexie (IndexedDB), Replit PostgreSQL (cloud sync and auth), Hono backend, Drizzle ORM + PostgreSQL.

## Where things live
- `src/` — frontend (pages, components, lib, store, hooks, services)
- `api/` — Hono server entry (`boot.ts`), tRPC routers
- `db/schema.ts` — Drizzle schema (source of truth)
- `contracts/` — shared types
- `public/` — static assets
- See `README.md` for full feature/structure list.

## Architecture decisions
- Vite dev server uses `@hono/vite-dev-server` so `/api/*` is served by Hono in-process.
- `react-router-dom` is aliased to `src/lib/router-compat.tsx` for compat.
- Vite configured `host 0.0.0.0`, port 5000, `allowedHosts: true` so Replit's proxied iframe preview works.

## Gotchas
- The app uses Replit's managed PostgreSQL `DATABASE_URL`; do not restore the old Kimi/TiDB private-link connection.
- Always restart "Start application" workflow after changes to `vite.config.ts` or backend code.

## Pointers
- Workflows: `.local/skills/workflows/SKILL.md`
- Deployment: `.local/skills/deployment/SKILL.md`
- Secrets: `.local/skills/environment-secrets/SKILL.md`
