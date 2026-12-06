# Testing status

Use Node 26. `npm run check` runs lint, typecheck, Vitest and a root production build. `npm run build:subpath && npm run test:e2e` runs Playwright against the repository path. The Playwright config has desktop Chromium, Pixel Chromium, iPhone WebKit and iPad WebKit projects. If a compatible system Chromium is available, set `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` to its absolute path for the Chromium projects only.

## What is verified locally

Vitest tests use fake IndexedDB and jsdom, not real browsers. They cover note transactions, stale revisions, daily get-or-create across connections, trash and daily restore collisions, snapshot restore and rollback; URL protocol allowlisting; v1-to-v2 migration, validated settings and stable device identity; serialized autosave, debounce, max wait and retry; theme selection; and component-level title/body editing, reopen, trash and restore. jsdom geometry methods are stubbed for ProseMirror: this does not verify layout, selection or mobile keyboard behavior.

## Browser tests and blockers

Seven Playwright tests per project cover create/edit/reload/trash/restore, theme and overflow, no external requests, permanent-deletion confirmation, clean multi-tab updates preserving a stale draft as a copy; and checklist/table editing and reload. Desktop and mobile Chromium tests passed locally on the sub-path build with a separately supplied Chromium 158 binary. The tests are not the full requested suite; attachments, full backup/replace, graph, comprehensive PWA/update cases, accessibility and many more cases remain to be written. All seven tests passed on GitHub Actions across all four configured projects (including iPhone/iPad WebKit emulation) at commit 9e32693. WebKit cannot run locally; real devices were not tested.

The standard Playwright download failed because its CDN is inaccessible. No system browser is installed. `apt-get update` could not reach Debian, and `playwright install-deps chromium` failed because packages could not be located. `PLAYWRIGHT_DOWNLOAD_HOST=https://github.com` failed certificate verification and that host is not a compatible Playwright mirror. As a local workaround, Chromium was obtained from `@sparticuz/chromium` through npm, NSS libraries from `chrome-aws-lambda`, and NSPR compiled from Mozilla's upstream source; those files are outside the repository and not product dependencies. Tests were run with `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` and `LD_LIBRARY_PATH`. This is a Chromium 158 binary, not Playwright's bundled Chromium 159, and does not provide WebKit. The standard CI install remains unchanged.

Earlier GitHub CI runs failed because the sub-path build was served by a preview server using the root base, producing 404s for JS assets. The Playwright web server now receives the same `BASE_PATH` as the tests. The fixed workflow passed on GitHub Actions at commits 7bed268 and 9e32693; subsequent changes require their own run. No Pages deployment was performed.

Local Chromium screenshots with synthetic data were reviewed; a viewport sweep of the editor had no page-level overflow at the ten requested widths. No real-device checks, axe scans, real-device offline/update verification or performance measurements have been completed. Browser pagehide durability and untrusted import handling are not verified. Workflow YAML was parsed with `js-yaml` previously; actionlint could not be downloaded from its release-asset host.

The create/edit/reload/trash/restore Chromium smoke test also passed on a root (`BASE_PATH=/`) build. `npm audit` reported zero vulnerabilities after the table/checklist dependencies were installed.

Backup unit tests cover current-schema export/import round trip, preserving existing notes as copies on ID conflicts, daily collisions, malformed/newer-schema/unsafe-link inputs and transaction rollback on a simulated write failure. A Playwright test for download, preview, copy import and corrupt-file rejection passed locally in desktop and mobile Chromium; WebKit awaits CI. Replace-mode tests do not exist because replace mode is intentionally not implemented.

Search tests cover prefix/fuzzy title and body matches, update/remove behavior and a bounded synthetic 5,000-document index smoke. A Playwright test covers search after edits and trash on desktop and mobile Chromium; The search commit passed all four GitHub Actions projects. This does not measure a real 5,000-note IndexedDB dataset or mobile-device latency.

## Offline/PWA checkpoint

With the subpath build, desktop and mobile Chromium passed offline reload, create/edit/search after initial online precache, and a test-server-driven service-worker update: the edited note survives the user-approved reload and another open tab is not forced to reload. Unit tests check flush ordering, blocked updates and install-prompt behavior. Root Chromium also passed the offline and update browser tests. GitHub Actions push run 47653100232 passed all four Chromium/WebKit projects for this checkpoint; neither iOS nor Android physical installation, eviction/purge, upgrade with unsaved drafts in several tabs, nor a real deployment have been verified. `npm audit` reports zero vulnerabilities with the documented Workbox glob override.

## Daily notes and history

Daily-note creation has repository concurrency tests and a component test; the browser scenario checks repeat opening and prior-note saving. History has component tests for preview, confirmation, restoring the prior state and refusing a change from another tab, plus repository revision-conflict tests. Playwright scenarios verify confirm/restore, re-restoring the previous saved state and refusing an intervening edit from another tab. Both scenarios passed on desktop/mobile Chromium on a subpath build using the separately supplied binary. Daily CI run 47663580773 failed in Playwright because the test read the previous editor title before the async switch finished; the assertion now waits for the daily title. GitHub Actions push run 47664081914 passed the corrected daily and history scenarios across all four browser projects, including WebKit emulation.

Daily date-collision recovery is covered by repository/component tests and desktop/mobile Chromium browser tests: the older trashed daily is restored as a regular note without replacing the active daily. Real-device verification remains outstanding.

## Favorites checkpoint

Repository tests cover concurrent favorite and content updates and trash/restore. Backup tests check v2 round-trip, v1 compatibility, and rejection of an incompatible v1 file carrying v2-only fields. Component and desktop/mobile Chromium browser tests exercise starring, filtering, reload and cross-tab changes. GitHub Actions push run 47687812854 passed all four browser projects including WebKit emulation; physical devices and comprehensive accessibility review remain unverified.

## Quick capture checkpoint

Component tests exercise confirmation before discard, multiline persistence, and retaining text after a simulated storage failure. The Playwright scenario verifies the same save/cancel flow and prior-note preservation in desktop/mobile Chromium. Browser termination, pagehide behavior, physical mobile devices and a dedicated inbox are not verified or implemented. GitHub Actions pull-request run 47688174461 passed across all browser projects, but the companion push run 47688167877 failed in Playwright; its logs and artifact download are blocked locally, so the cause remains under investigation. The GitHub reporter is enabled to expose future failures as annotations.

## Markdown export checkpoint

Unit tests cover headings, formatting, links, checklists, simple tables, safely encoded titles and rejection of unsafe/unknown content. A desktop/mobile Chromium test checks offline download and the current title/body. Two initial assertions were corrected: table output pads columns, and the downloaded YAML title must be decoded as a JSON string rather than compared to an incorrectly escaped literal. This verifies the tested examples, not full Markdown round-trip fidelity or other applications' interpretation. CI and real-device download handling remain to be checked.
