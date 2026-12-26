# Contributing to Pare

Thanks for wanting to improve Pare. Bug reports, thoughtful UX refinements, catalog additions, and clean pull requests are all welcome.

## Local Setup

Requirements: **Node 22+** and **pnpm 10+**.

```bash
git clone https://github.com/XahidEx/Pare.git
cd Pare
pnpm install
PARE_LOCAL_MODE=true PARE_SEED_DEMO=true pnpm dev
```

Open `http://localhost:3000`.

## Before Opening a Pull Request

Run the full local check suite—the same commands run in CI:

```bash
pnpm test
pnpm typecheck
pnpm build
```

## Guidelines

- **Keep it self-hostable in one container:** Avoid adding mandatory external services (Redis, separate DB containers, third-party telemetry, or CDN-hosted assets).
- **Keep money exact:** Store prices as integer cents (`amountCents`) and keep pure date/ledger logic in `src/lib/` with Vitest coverage.
- **Schema changes:** Append a new entry to `MIGRATIONS` in `src/db/index.ts` alongside `src/db/schema.ts` so existing SQLite databases upgrade cleanly without data loss.
- **Respect the aesthetic:** Favor restrained typography, `tabular-nums` alignment, hairline hierarchy, and crisp light/dark parity over heavy shadows or decorative gradients.
