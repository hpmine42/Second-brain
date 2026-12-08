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

Unit tests cover headings, formatting, links, checklists, simple tables, safely encoded titles and rejection of unsafe/unknown content. A desktop/mobile Chromium test checks offline download and the current title/body. Two initial assertions were corrected: table output pads columns, and the downloaded YAML title must be decoded as a JSON string rather than compared to an incorrectly escaped literal. This verifies the tested examples, not full Markdown round-trip fidelity or other applications' interpretation. GitHub Actions push run 47714700324 passed all four browser projects, including this offline download scenario. Real-device download handling remains unverified.

## Daily-date picker checkpoint

Component tests cover opening the same leap day repeatedly, invalid input and retained selection on a simulated storage failure. A desktop/mobile Chromium browser scenario covers a prior-note flush and opening the same date in a second tab. GitHub Actions push run 47714700324 passed all four browser projects. Real-device date picker behavior remains unverified.

## Navigation race investigation

GitHub Actions push run 47713685864 and PR run 47713690326 failed the Chromium favorites scenario: the expected favorite was absent after creating and naming a second note. The test could address the still-open previous editor immediately after clicking Create because creation is asynchronous. Logs/artifacts are inaccessible here, so this specific failure's exact state cannot be inspected; it exposed a real unsafe window regardless: typing between a completed flush and a view switch could leave unsaved changes behind. Navigation, trash, history preparation, favorite toggles and save-draft-as-copy now use an interaction lock for the operation; failure unlocks the editor. A component test delays creation and verifies the prior draft is saved and the workspace is inert, and another simulates failure. A Playwright test deliberately holds an IndexedDB write transaction from another tab and checks that the previous editor cannot be changed while the switch is pending. The favorites test waits for the new empty editor before naming it. Desktop/mobile Chromium passed the full 40-test run and 20 repeated parallel race/favorites executions locally. GitHub Actions push run 47714700324 passed the full matrix, including WebKit emulation, at commit 03e10ed. The separate earlier failed push run 47688167877 has inaccessible logs and cannot be conclusively attributed to this race.

A further PR run 47714703975 failed the new creation-failure component assertion: the editor showed the earlier title after the save, even though the write had completed. The failure is consistent with an older live-query observation arriving after the save and being accepted as a new remote revision; the inaccessible full log cannot establish its exact ordering. The controller now rejects observations at or below its current revision, and the UI does not treat those as conflicts. A deterministic controller regression verifies older/equal observations cannot replace a saved draft and that a newer revision is accepted; the failing component case also passed 30 local repeats. Local checks and all 40 desktop/mobile Chromium executions passed after the change. GitHub Actions push run 47715291855 and PR run 47715297241 passed the browser matrix on commit 5fc35f7.


## Pinned notes checkpoint

Repository tests cover pin sorting, concurrent save and pin changes, trash/restore, and failure on trashed notes. Backup tests verify pin and favorite round trips in v3, import of v1 and v2 as copies, strict rejection of v3-only fields in v2 and invalid pin values. A component test checks a failed pin operation retains the draft; desktop/mobile Chromium exercise pin ordering, reload and another tab unpinning. Locally, Node 26 lint/typecheck, 62 unit/component tests, root/subpath builds, and the full 42 desktop/mobile Chromium executions passed. The initial backup test failed as expected after changing the export format from v2 to v3; it was updated to check both legacy versions and the new format, not removed. GitHub Actions push run 47718992140 and PR run 47718997215 passed 84 browser executions across Chromium and WebKit emulation on commit 4bb36cf. Real-device behavior remains unverified. The Vite bundle-size warning persists.


## Tag and Pages checkpoint

Node 26 lint/typecheck, 66 unit/component tests and root/subpath builds passed. Tests cover concurrent tag additions, save and removal across connections, limits and malformed names, trash/restore, backup v4 round trip and strict legacy v1/v2/v3 imports, plus UI filtering and storage failure. Forty-four desktop/mobile Chromium executions passed locally on the subpath build, and all 22 desktop Chromium cases passed on a root build, including offline/update and tags. GitHub Actions push run 47875039869 and PR run 47875109745 passed the subpath Chromium/WebKit matrix and root Chromium suite at ba7f495; physical devices and real hosting remain unverified. CI is extended to build and test the root path after the existing subpath matrix.

An existing create/trash/restore component test failed with a stale revision: switching views could display an old active-note query result as the trash query while it was still loading. Results are now scoped to the originating view and a delayed-query regression checks that no stale Restore action appears; both the original and regression tests passed 15 repeats. An initial version of the regression asserted synchronously before async navigation completed; it now waits for the loading state and still asserts the stale action is absent.

GitHub Pages reports `build_type=workflow`; main run 47872406610 successfully built and tested its repository subpath and uploaded a Pages artifact, but its deploy job was skipped. This does not prove the site is live. An attempt to fetch the public Pages URL from this environment failed, so no live URL, installation or offline behavior is claimed. The agent did not enable Pages, change variables or trigger deployment. The previous PR #1 was merged by the repository owner while the product remained incomplete.


## Limited Markdown import checkpoint

Unit tests cover the exported JSON-quoted title, common formatting, task lists and tables, UTF-8 and size limits, HTML/image/unsafe-link rejection including inside custom task-list tokens, and unsupported frontmatter. The Tiptap task-list lexer uses custom nested tokens that `marked.walkTokens` does not traverse; an explicit bounded traversal checks those children before parsing. A component test simulates a failed write and verifies the preview and existing note remain, then retries. Node 26 lint/typecheck, 70 unit/component tests, root/subpath builds, 46 desktop/mobile Chromium subpath executions and 23 root Chromium executions passed locally. GitHub Actions push run 47927058978 passed the subpath Chromium/WebKit matrix and root Chromium suite on commit 94ffc00; formatting parity with other Markdown applications and real-device import remain unverified. The PR run for the previous checkpoint succeeded after spending unusually long installing Playwright dependencies; no check was bypassed.


## Inbox checkpoint

Repository tests cover atomic capture creation, concurrent content/inbox changes and trash/restore. Backup tests verify v5 and strict v1–v4 compatibility. Component tests verify filtering, processing without deletion and preserving a draft on storage failure. A 320-pixel browser scenario checks editor action bounds, capture, cross-tab processing and retention of the note. Node 26 lint/typecheck, 73 unit/component tests, root/subpath builds, 48 desktop/mobile Chromium subpath and 24 root Chromium executions passed. GitHub Actions push run 47928076052 and PR run 47928089838 passed the subpath Chromium/WebKit matrix and root Chromium suite at c27dba6. Physical-device behavior remains unverified. At that checkpoint unsaved capture text remained memory-only; the inbox status is saved only once a capture is created. See the later recovery checkpoint.


## Note links and bounded graph checkpoint

Repository tests exercise concurrent link/content edits, duplicate/self/unavailable targets and removal after trash. Backup tests cover strict v1–v5 imports, v6 round trip, target-ID collision remapping and missing targets that collide with local notes. Component and desktop/mobile Chromium tests cover outgoing links, backlinks, graph navigation, reload and saving the old editor before switching. Node 26 lint/typecheck, 76 unit/component tests, root/subpath builds, 50 subpath desktop/mobile Chromium and 25 root Chromium executions passed locally. GitHub Actions push run 47929418761 and PR run 47929429057 passed the subpath Chromium/WebKit matrix and root Chromium suite at 62f4fa9. Graph accessibility beyond the list fallback, real-device usability and large-library performance remain unverified. Links are separate metadata, not inline document links; the graph intentionally shows only 60 notes.


## Attachment checkpoint

Migration tests cover v1 and v2 to schema v3. Repository tests exercise binary round trip, filename/size rejection, transactional rollback on binary failure, trash/restore, permanent deletion and empty-trash cleanup. Backup tests verify v7 bytes, copy remapping, damaged/missing data rejection and transaction rollback; v1–v6 compatibility remains covered. A component test simulates storage failure. Browser tests attach, reload, download exact binary bytes, export/import a copy and confirm deletion. Node 26 lint/typecheck, 83 unit/component tests, root/subpath builds, 52 desktop/mobile Chromium subpath and 26 root Chromium executions passed locally. Push run 47931168848 passed the browser matrix; PR run 47931180076 failed on iPhone and iPad because the test reloaded immediately after the independently saved attachment, without waiting for the debounced note title save. The test now explicitly waits for the note save status before reload; the cause was established from CI check annotations. Physical-device file handling, quota/eviction and migration with unsaved old tabs remain unverified. The existing 25 MB total encoded backup limit may prevent backing up a library with large files; no attachments are silently omitted.


## Basic collections checkpoint

Repository tests cover transactional concurrent content edits, normalization, trash/restore and removal. Backup tests validate v8 collection data, v7 compatibility and malformed labels. Component and desktop/mobile Chromium browser tests cover assigning, filtering, cross-tab removal and reload. Node 26 lint/typecheck and unit/component checks passed; full subpath desktop/mobile Chromium suite passed 54 tests and root Chromium passed 27. The first root test attempt mistakenly used the default subpath with a root build and timed out; the corrected run set BASE_PATH=/ and passed. GitHub Actions push run 47933252856 and PR run 47933258720 passed the Chromium/WebKit matrix and root Chromium suite at 65153a6. Physical-device/accessibility review remains outstanding. Collections are single note labels, not hierarchical entities.


## Search metadata checkpoint

Search index tests cover adding and removing tag and collection terms. A browser test keeps search open in one tab while another adds and removes tags and a collection, confirming results appear and disappear without content revision changes. Node 26 lint, typecheck, 87 unit/component tests and root/subpath builds pass; all 56 subpath desktop/mobile Chromium and 28 root Chromium browser tests pass locally. CI/WebKit and real-device performance remain to be verified.


## Backup reminder checkpoint

Unit tests cover no notes, never, due, recent, invalid and future timestamps. Component tests verify live changes, dismissal and flushing a draft before opening backup settings; targeted desktop/mobile Chromium tests download a backup and check the saved title. An initial test exposed the component comparing a newly recorded timestamp against its earlier mount time; the live query now records its observation time. Reminder only runs while the note list is mounted, and a download start is not evidence of a saved or up-to-date backup. Node 26 lint, typecheck, 90 unit/component tests and root/subpath builds passed; 58 desktop/mobile Chromium subpath and 29 root Chromium executions passed locally. WebKit and physical-device checks remain outstanding.


## Automated accessibility checkpoint

The `e2e/accessibility.spec.ts` suite uses axe-core WCAG 2.0/2.1 A and AA plus 2.2 AA rule tags on library, editor, confirmation dialog, light/dark settings, dark editor, search and graph. It checks keyboard Enter/Escape and restoration of focus to the delete trigger. Targeted desktop/mobile Chromium scans passed for 2.0/2.1; the 2.2 run initially collided with another Playwright process sharing `test-results` and failed due to missing trace files rather than an accessibility assertion. Runs must not share an output directory concurrently. The corrected non-overlapping full subpath run passed 60 desktop/mobile Chromium tests including WCAG 2.2 AA, and root Chromium passed all 30 tests. Lint, typecheck, 90 unit/component tests, root/subpath builds and audit passed. Automated axe coverage is not WCAG conformance, nor a substitute for screen readers, comprehensive keyboard use or real devices. The new WebKit checks are pending CI.


## Related-note suggestions checkpoint

Unit tests cover shared metadata, case-insensitive matching, ranking, limits and excluding trash, self and already linked notes. A browser test confirms the suggestion appears, explains the match, opens after saving the source, and creates no backlink; Node 26 lint/typecheck, 92 unit/component tests, root/subpath builds, 62 desktop/mobile Chromium subpath and 31 root Chromium executions passed locally. GitHub Actions push run 48105186452 and PR run 48105203785 passed the Chromium/WebKit matrix and root Chromium at a7b6c86. Performance on large real libraries remains unverified.


## Global tag rename checkpoint

Repository tests cover active and trashed notes, case-only rename, destination collisions, exact membership conflict, concurrent content edits and rollback after a simulated write failure. A component test confirms storage failure leaves the dialog open and tags intact. A browser test checks confirmation/cancellation, duplicate merging and cross-tab live updates on desktop/mobile Chromium. Node 26 lint/typecheck, 95 unit/component tests, root/subpath builds, 64 desktop/mobile Chromium subpath and 32 root Chromium executions passed. Large-library performance, physical-device use and CI/WebKit remain to be verified.


## Global collection rename checkpoint

Repository tests cover active and trashed notes, destination merging, case-only rename, membership conflict, concurrent content edits and rollback on simulated write failure. A component test keeps the confirmation open and existing label intact after failure. Node 26 lint/typecheck, 98 unit/component tests, root/subpath builds, 66 desktop/mobile Chromium subpath and 33 root Chromium executions passed locally, including cancellation/confirmation and cross-tab updates. Large-library performance, physical devices and CI/WebKit remain to be verified.


## Paged graph checkpoint

A component regression covers moving off the last page when live deletion reduces the result count, unavailable targets, filtering and opening a note. Desktop/mobile Chromium tests seed 62 synthetic notes, page through them, filter and navigate an off-page target. Initial raw IndexedDB test setup bypassed Dexie live-query notifications and produced an empty view; reloading after seeding made the test read the intended database. Node 26 lint/typecheck, 99 unit/component tests, root/subpath builds, 68 desktop/mobile Chromium subpath and 34 root Chromium executions passed. Automated axe scans include the graph, but do not prove complete accessibility. CI/WebKit and real-device large-library performance remain unverified.


## Single-note recovery backup checkpoint

Repository tests cover scoped export of saved body, history, metadata and binary attachments; validation/import; missing bytes; independent size limits; and not marking a full backup as started. A component test simulates export failure and confirms the current draft is saved and remains visible. Browser tests download a note, verify exact content and bytes, import a copy and reopen its attachment. Node 26 lint/typecheck, 102 unit/component tests, root/subpath builds, 70 desktop/mobile Chromium subpath and 35 root Chromium executions passed. CI/WebKit, real-device download and storage limits remain unverified. The tests do not claim that separately imported links reconnect or that a multi-part full-library backup exists.


## Production CSP checkpoint

Playwright confirms that production HTML loads, an injected inline script is blocked and an external fetch is blocked; normal theme, offline shell, service-worker update and single-note backup scenarios passed in targeted desktop/mobile Chromium. `npm run dev` served the Vite refresh scripts without the production policy. Node 26 lint/typecheck, 102 unit/component tests, root/subpath builds, 72 desktop/mobile Chromium subpath and 36 root Chromium browser executions passed. WebKit CI remains to be verified. This policy allows same-origin scripts and inline styles, cannot provide frame-ancestors in a meta tag, and is not a replacement for a security review or same-origin isolation.


## Search indexing and synthetic performance checkpoint

Repository tests check ordered batched metadata/body reads and missing records. Component tests delay worker replies to verify that stale replies cannot report completion, and check that missing-body errors remain visible while typing. Browser tests retain edit/trash/cross-tab metadata coverage and seed 5,000 synthetic IndexedDB notes, render the list, await the completed worker query, and check the 100-result cap. One local desktop Chromium run measured approximately 2.3 seconds for the list and 8.4 seconds for search/index after navigation; earlier measurements are not a valid comparison because the old UI could report completion before the worker caught up. Timings vary by load and hardware, and no real device or real 5,000-note library was tested. Node 26 lint/typecheck, 105 unit/component tests, root/subpath builds, 74 desktop/mobile Chromium subpath and 37 root Chromium executions passed. WebKit/CI for this checkpoint remain pending.

## Capture recovery checkpoint

Component tests cover remount recovery, successful-save cleanup, quota/write failures, read failures, invalid data and cleanup failures without duplicate creation in the same dialog. Browser tests reload the same tab, check an independently opened tab, save, and check that the temporary draft was cleared. Node 26 lint/typecheck, 110 unit/component tests, root/subpath builds, 76 desktop/mobile Chromium subpath and 38 root Chromium executions passed; npm audit reported no vulnerabilities. Real mobile lifecycle and browser crash behavior are not verified, nor is cleanup atomic with note creation. CI WebKit results are tracked separately.

## German interface and tutorial checkpoint

Component tests cover replay and blocked navigation when an edited note cannot be saved. Browser tests exercise the guide, manual detours, closing it on search, no automatic note creation, responsive layouts at 320, 768 and 1024 CSS pixels, and automated axe scans. Desktop/mobile Chromium tests run locally using the documented standalone binary; iPhone and iPad WebKit emulation is checked in CI. Emulation and automated accessibility scans do not replace testing on physical phones/tablets or with assistive technology. Browser-supplied file-picker labels can use the browser language.
