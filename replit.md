# 智投助手 (ZhiTou Assistant)

A股 智能股票跟踪与AI信号分析系统：自选股、持仓、AI信号、策略跟踪、市场洞察，云端同步。

## Run & Operate
- Dev: `npm run dev` (Vite, port 5000) — exposed via "Start application" workflow
- Build: `npm run build`
- Start (prod): `npm start`
- Typecheck: `npm run check`
- DB push: `npm run db:push`
- Required env (see `.env.example`): `APP_ID`, `APP_SECRET`, `DATABASE_URL` (MySQL). Frontend Supabase login also needs `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` (not yet set).

## Stack
React 19 + TypeScript + Vite 7, Tailwind 3 + shadcn/ui, Zustand, React Router 7, Dexie (IndexedDB), Supabase (cloud sync), tRPC + Hono backend, Drizzle ORM + MySQL.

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
- Default `.env` carries Kimi-platform values (TiDB privatelink DSN unreachable from Replit). Replace `DATABASE_URL` and add Supabase vars before publishing.
- Always restart "Start application" workflow after changes to `vite.config.ts` or backend code.

## Pointers
- Workflows: `.local/skills/workflows/SKILL.md`
- Deployment: `.local/skills/deployment/SKILL.md`
- Secrets: `.local/skills/environment-secrets/SKILL.md`
