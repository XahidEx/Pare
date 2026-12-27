# Changelog

All notable changes to Pare are documented in this file.

## [0.2.0] - 2026-12-27

### Added
- **Optional public homepage & browser demo (`PARE_PUBLIC_SITE=true`):** Signed-out visitors at `/` see an editorial Pare homepage with a live interactive chart preview, and can test the full app at `/demo` inside an isolated browser sandbox (`sessionStorage`) without touching your database. Off by default on self-hosted installs.
- **Redesigned logo & icon suite:** New Bound Folio mark shared across the header, auth screens, favicons, maskable Android icons, and full-bleed iOS Apple Touch icons.

### Changed
- **Import moved into Settings:** Simplified primary navigation to 4 tabs (`Ledger`, `Calendar`, `Forecast`, `Settings`). The local JSON and bank CSV/OFX importer now lives under **Settings → Import**, with `/import` redirecting there automatically.
- **Refined controls & dark-mode parity:** Standardized toolbar/form button heights (`32px` / `36px`), added keyboard `:focus-visible` and `:active` states, replaced stark status filter pills with a recessed segmented control, and improved contrast on destructive confirmation actions in dark mode.

### Fixed
- **Chart hover layout shift:** Fixed the 12-month cash outflow bar strip shifting the subscription list below on hover by keeping a fixed-height breakdown row and eliminating flicker between bar gaps.

## [0.1.0] - 2026-12-27

Initial open-source release.

### Added
- **Ledger & Forecasting:** Editorial paper-and-ink ledger (with charcoal dark mode), 12-month cash outflow bar strip with annual spike detection, monthly sinking-fund calculator, category breakdown, and `W` What-if pare savings simulator.
- **Automatic Price History:** Dated price snapshots logged automatically on every price edit with `%` hike deltas across the ledger and Forecast audit view.
- **Workspaces & Splits:** Personal and household workspaces with per-subscription split shares (`1/2`, `1/4`, etc.).
- **Quick Add & Icons:** `⌘K` / `N` natural-language quick add, 34-service local catalog with direct cancel URLs, and a privacy-safe disk-cached server favicon proxy (`/api/icon`).
- **Importers & Exports:** JSON subscription importer, in-browser CSV/OFX bank statement recurring-charge detector, CSV/JSON exports, tokenized `.ics` calendar feeds, and atomic live SQLite `VACUUM INTO` backups (`/api/v1/backup`).
- **Offline PWA & Mobile UI:** Installable PWA manifest, PNG icons, self-hosted variable fonts (zero third-party CDN requests), Service Worker caching, IndexedDB mirror + offline mutation outbox with `/api/v1/sync` reconciliation, iOS-friendly `16px` touch inputs, safe-area insets, fixed 5-tab mobile bottom bar, stacked phone ledger cards, and Apple-Calendar-style mobile day-dot calendar.
- **Alerts, API & MCP:** Daily deduplicated reminder scheduler supporting ntfy, Gotify, Pushover, Discord/Slack/Webhooks, and Email (SMTP & Resend); free ECB FX sync via Frankfurter; OpenAPI REST API; and a built-in Streamable HTTP MCP endpoint (`/api/mcp`).
- **Security & Self-Hosting:** Guided `/setup` wizard with automatic public sign-up lockdown, rate-limited auth, tracked SQLite migrations (`schema_migrations`), non-root `gosu` Docker entrypoint (`PUID`/`PGID`), and multi-arch `linux/amd64` + `linux/arm64` GHCR workflow.
