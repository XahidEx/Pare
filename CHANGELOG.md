# Changelog

All notable changes to Pare are documented in this file.

## [0.1.0] - 2026-12-27

Initial open-source release.

### Added
- **Ledger & Forecasting:** Editorial paper-and-ink ledger (with charcoal dark mode), 12-month cash outflow bar strip with annual spike detection, monthly sinking-fund calculator, category breakdown, and `W` What-if pare savings simulator.
- **Automatic Price History:** Dated price snapshots logged automatically on every price edit with `%` hike deltas across the ledger and Forecast audit view.
- **Workspaces & Splits:** Personal and household workspaces with per-subscription split shares (`1/2`, `1/4`, etc.).
- **Quick Add & Icons:** `⌘K` / `N` natural-language quick add, 34-service local catalog with direct cancel URLs, and a privacy-safe disk-cached server favicon proxy (`/api/icon`).
- **Importers & Exports:** Lossless SubTrackr and Pare JSON migration importer, 100% in-browser CSV/OFX bank statement recurring-charge detector, CSV/JSON exports, tokenized `.ics` calendar feeds, and atomic live SQLite `VACUUM INTO` backups (`/api/v1/backup`).
- **Offline PWA & Mobile UI:** Installable PWA manifest, PNG icons, self-hosted variable fonts (zero third-party CDN requests), Service Worker caching, IndexedDB mirror + offline mutation outbox with `/api/v1/sync` reconciliation, iOS-friendly `16px` touch inputs, safe-area insets, fixed 5-tab mobile bottom bar, stacked phone ledger cards, and Apple-Calendar-style mobile day-dot calendar.
- **Alerts, API & MCP:** Daily deduplicated reminder scheduler supporting ntfy, Gotify, Pushover, Discord/Slack/Webhooks, and Email (SMTP & Resend); free ECB FX sync via Frankfurter; OpenAPI REST API; and a built-in Streamable HTTP MCP endpoint (`/api/mcp`).
- **Security & Self-Hosting:** Guided `/setup` wizard with automatic public sign-up lockdown, rate-limited auth, tracked SQLite migrations (`schema_migrations`), non-root `gosu` Docker entrypoint (`PUID`/`PGID`), and multi-arch `linux/amd64` + `linux/arm64` GHCR workflow.
