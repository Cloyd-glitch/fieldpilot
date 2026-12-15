# FieldPilot

A zero-cost learning project: chat-to-booking software for small aircon cleaning and
repair businesses, built with TypeScript and Node.js.

The full plan, with a test checkpoint for every phase, is in
[docs/FieldPilot_Build_Guide.pdf](docs/FieldPilot_Build_Guide.pdf).

## Start (Phase 0)

1. Install Git, VS Code, Docker Desktop, Node.js 24 LTS (24.15 or newer) and pnpm
   (`npm install -g pnpm`).
2. Copy `.env.example` to `.env` (if ports `5432` or `6379` are already in use on
   your machine, set `POSTGRES_PORT` / `REDIS_PORT` and update the URLs in `.env`).
3. Run `pnpm install`.
4. Run `docker compose up -d`.
5. Verify the Phase 0 checkpoints (`P0-1` to `P0-5`):
   - `node -v` (`24.15+` or `26`) and `pnpm -v`
   - `docker compose ps` (`db` and `redis` running)
   - `docker compose exec db psql -U postgres -d fieldpilot -c "\du"` (`fieldpilot_app` without Superuser or Bypass RLS)
   - `docker compose exec redis redis-cli ping` (`PONG`)
   - `git status` (`.env` is not listed)

Only use made-up data. Never commit `.env`.
