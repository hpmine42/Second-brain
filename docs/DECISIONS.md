# Decisions

## 001 — static, local-first architecture

**Context:** Notes must remain private without a service or login, and deploy under a GitHub Pages sub-path.

**Decision:** Use browser IndexedDB through Dexie, static assets, and hash routing; no backend or analytics. Use a namespaced database and relative assets.

**Consequences:** There is no automatic sync, encryption at rest, or isolation from other applications on the same origin. Backups are essential.

## 002 — gated deployment

**Context:** Preparing deployment must not publish the application without approval.

**Decision:** A Pages deploy job may run only on manual dispatch or when the owner explicitly sets `ENABLE_PAGES_DEPLOY=true` on `main`. Never enable Pages or change repository settings as part of development.

**Consequences:** Build validation can run independently of publication. A live Pages deployment cannot be verified without owner approval.

## 003 — Node and action versions

**Context:** The project requests current LTS and supported official action versions.

**Decision:** Target Node 26 (active LTS in the published Node release schedule as of 2026-12-06), and the latest major versions of the official actions checked at this date. Pin actions by major version.

**Consequences:** Major tags receive upstream fixes but are not as immutable as commit SHAs. Development machines must install the version in `.nvmrc`.
