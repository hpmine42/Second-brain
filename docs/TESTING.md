# Testing status

Use Node 26. `npm run check` runs lint, typecheck, Vitest and a root production build. `npm run build:subpath && npm run test:e2e` runs Playwright against the repository path. The Playwright config has desktop Chromium, Pixel Chromium, iPhone WebKit and iPad WebKit projects. If a compatible system Chromium is available, set `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` to its absolute path for the Chromium projects only.

## What is verified locally

Vitest tests use fake IndexedDB and jsdom, not real browsers. They cover note transactions, stale revisions, daily get-or-create across connections, trash and daily restore collisions, snapshot restore and rollback; v1-to-v2 migration, validated settings and stable device identity; serialized autosave, debounce, max wait and retry; theme selection; and component-level title/body editing, reopen, trash and restore. jsdom geometry methods are stubbed for ProseMirror: this does not verify layout, selection or mobile keyboard behavior.

## Browser tests and blockers

Four Playwright tests are written for the current core slice: create/edit/reload/trash/restore; persistent theme and overflow; no external requests; and permanent-deletion confirmation. **They have not been executed successfully locally.** They are not the full requested suite; E2E for attachments, backups, PWA/offline, graph, search, multi-tab conflict, accessibility and other future features remains to be written. The previous shell-only test failed in GitHub CI after the shell changed; the current tests have not yet been confirmed there.

No system Chromium, Chrome, Firefox or cached Playwright browser is installed. The normal Playwright browser download failed because the CDN is inaccessible. An npm-distributed Chromium binary previously failed to launch for lack of NSS libraries. `apt-get update` could not reach Debian repositories; `playwright install-deps chromium` failed because apt could not locate the required packages. `PLAYWRIGHT_DOWNLOAD_HOST=https://github.com` failed certificate verification and that host is not a compatible Playwright browser mirror. The optional executable path in the config makes a genuine system installation usable when one is available; it is not a bypass or replacement for browser verification.

No screenshots, real-device checks, axe scans, offline/update verification or performance measurements have been completed. Real browser multi-tab safety, pagehide durability and untrusted import handling are not verified. Workflow YAML was parsed with `js-yaml` previously; actionlint could not be downloaded from its release-asset host. No Pages deployment was performed.
