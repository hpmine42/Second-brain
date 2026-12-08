# SECOND BRAIN delivery plan

## Repository audit (M0)

- Audited 2026-12-06: `main` at `25dcd55` has only `README.md` (`# Second-brain`). No application, workflows, or license exists to preserve. Default branch is `main`; development is on the Arena-provided feature branch.
- Node's published release schedule identifies Node 26 as active LTS. The local environment initially provides Node 22.22.3. Current release tags checked via GitHub: checkout v7, setup-node v7, upload-pages-artifact v5, deploy-pages v5, upload-artifact v7. npm registry versions checked before scaffolding. Dependencies and advisories must be checked again as implementation progresses.
- At M0 deployment was not authorized; the later request explicitly authorizes Pages deployment and merging when complete.

## Milestones

- [x] M0 — inspect repository, establish plan and initial architecture/decisions.
- [x] M1 — foundation: strict TypeScript, tooling, static sub-path build, guarded CI/deploy workflows.
- [ ] M2 — **in progress:** visual identity, accessible primitives, responsive shell and design review.
- [ ] M3 — **partially implemented:** versioned IndexedDB schema, repositories, migration and durability tests.
- [ ] M4 — **in progress:** reliable notes, rich editor, autosave, basic attachments, limited Markdown and trash.
- [ ] M5 — **partial:** favorites, pins, per-note tags and basic single-label collections with filters; broader bulk organization and collection hierarchy remain.
- [ ] M6 — **partial:** explicit note-to-note links, backlinks and a bounded graph; inline links, richer related notes and graph refinement remain.
- [ ] M7 — **partial:** search, capture, inbox filter and daily notes; a dashboard remains.
- [ ] M8 — **partially implemented early for safety:** history, backups, validated imports, recovery and conflict handling.
- [ ] M9 — PWA, safe updates, install UX, settings and accessibility.
- [ ] M10 — cross-browser E2E, performance/security/design review, documentation and PR.

A checked milestone means its requirements and verification are complete, not merely started. Features must not be advertised before they work.

## Current checkpoint

The static scaffold and gated workflows exist. M1 foundation builds and core browser checks pass at root and the repository sub-path. Do not deploy this early build or use it for irreplaceable notes.

## 2026-12-06 continuation

M2 now has an original mark, self-hosted serif/sans fonts, responsive introductory shell, and working system/light/dark appearance preference. Theme behavior has a component test. M2 remains open: application shell/navigation, style guide, icon sizes, contrast/axe and screenshot critiques are still outstanding. Standard browser downloads and apt repositories remain blocked locally; a separate Chromium workaround is documented in TESTING.md. M3 has not yet been completed.

## Current continuation checkpoint

M2–M4 are **not complete**. The workspace now has responsive navigation and a basic Tiptap editor with checklists and tables, create/edit/autosave, list, soft-delete, restore and confirmed permanent deletion, and settings for theme, spellcheck and browser storage status. The v2 schema adds settings/meta and a tested v1 upgrade. Basic revision checks and a save-a-copy path protect against stale writes, but full conflict handling and recovery are missing. A limited validated, non-destructive JSON backup/import is now available; see the newest checkpoint. Thirty-one tests pass in Vitest/jsdom/fake IndexedDB. Seven Playwright tests passed in all four CI projects at commit 9e32693, including WebKit emulation; WebKit cannot run locally. These tests cover the implemented slice, not the full requested suite. See TESTING.md. Next: confirm CI browser runs, complete M2 visual/accessibility review and M3 durability work, then finish M4 rich editing, safety, attachments, markdown, trash and browser verification before M5.

## Backup checkpoint

A versioned JSON backup now exports saved notes, bodies, versions and validated editor settings. Imports are validated before an atomic transaction and never overwrite existing notes: ID collisions become copies and active daily-date collisions become regular notes. A backup preview is shown before import. The current format is limited to 25 MB and schema v2; it has no attachments, replace mode, automatic reminders, database-schema migration or device theme restoration; format v1 imports are supported as described below. Last export indicates a download was started, not that a file was safely saved. This advances M8 but does not complete it.

## Search checkpoint

Local title/body search runs MiniSearch in a worker and indexes incrementally as note revisions change while the search screen is open. Indexing is progressive; results are capped at 100. Ctrl/Cmd+K opens search after flushing an active editor. Current limitations: no tags, collections, filters, recent searches, command palette or search highlighting; the metadata list is still scanned on changes. A synthetic 5,000-document index unit smoke exists, but there is no real-device latency or 5,000-note IndexedDB performance validation. M7 remains incomplete.

## Offline/PWA checkpoint

M9 has begun but is not complete. Production builds generate a subpath-scoped Workbox precache and local manifest/icons. After an initial successful online visit, desktop/mobile Chromium tests verified an offline reload, note creation, save and search, and verified an update reload after a just-edited note was flushed. The update is user initiated and other open tabs are not automatically reloaded; each tab must save and reload separately. Registration errors are visible. Installation is offered when the browser supports its install prompt, with Safari Home Screen guidance on iOS. This is not a promise that the browser retains its cache or data. New versions can retire old cached assets while other tabs are open, so bring each tab up to date promptly while online. First visit requires a connection; no offline deployment, real-device install, iOS storage/purge behavior, multi-tab unsaved-conflict during update, or offline upgrade from an old cached version has been comprehensively verified. GitHub Actions push run 47653100232 passed the browser matrix including WebKit emulation. M9 accessibility work remains open.

## Daily-note checkpoint

The All notes header now opens or creates today's local-calendar note, reusing the same active daily across tabs. The editor is flushed before switching. If today's earlier daily is in trash, opening Today creates a new active daily; the trashed one cannot be restored as a daily while its date is occupied. The user can explicitly recover it as a regular note without overwriting the new daily. A calendar grid and a dedicated inbox remain unimplemented; M7 is still open.

## History checkpoint

The editor now exposes saved snapshots, a plain-text preview and explicit restore confirmation. Before opening history the current draft is flushed; restoring checks the same revision seen on opening and atomically snapshots the previous saved note before replacement. Changes from another tab cause restore to be refused. Snapshots are periodic rather than a record of every keystroke; the normal edit path prunes older snapshots, while trash/restore snapshots can temporarily exceed the nominal 50. History is local to this browser, is deleted with permanent deletion, and is not a substitute for an external backup. M8 remains partial: recovery, complete import/restore and broader durability checks are still needed.

## Favorites checkpoint

Notes can be starred in the editor and filtered in All notes. Favorite metadata is stored with each note and survives trash/restore, reload, cross-tab updates and backup import/export. Favorite changes are transactional and independent of content revisions, so a concurrent content save preserves the flag. Backup format v2 stores the optional flag; v1 backups remain importable, while older app builds cannot read v2 exports. No database migration is required for this optional field. At that checkpoint, tags, collections, pins and bulk actions were not yet present; see the later pins checkpoint.

## Quick capture checkpoint

All notes offers a quick-capture dialog that creates a normal local note from a title and plain text. The current editor is flushed first; accidental outside dismissal is blocked when text exists, cancellation asks for confirmation, and storage failure leaves the capture available to copy or retry. At this earlier checkpoint an unsaved capture existed only in memory and could be lost on crashes or browser termination; the browser's unload warning is not guaranteed on mobile. At this earlier checkpoint there was no inbox; the later inbox checkpoint adds a local filter. Background capture and sharing extensions were absent; see the later recovery checkpoint for temporary per-tab drafts. M7 remains open.

## Markdown export checkpoint

The editor can download the current note (including its in-memory draft at the moment of clicking) as a Markdown file with a JSON-quoted YAML title. A production precache includes the lazy exporter so it can run after a prior successful offline installation. Markdown is for sharing, not backup: rendering varies, some formatting/structure or metadata can change, and it excludes history, favorites and settings. Verify the downloaded file. Unsupported document nodes and unsafe links are rejected instead of silently exported. Bulk export remained open; later checkpoints add limited Markdown import and attachments; M4 is incomplete.

## Daily-date picker checkpoint

The All notes view can open or create a daily note for a chosen valid local-calendar date, using the same unique date index and revision-safe editor flush as Today. The picker resets the favorites-only filter when it opens a note, validates the date, and retains the selection if storage fails. Trashed daily collisions continue to use the explicit regular-note recovery flow. A calendar grid, recurring templates and a dedicated inbox remain unimplemented; M7 remains incomplete.

## Navigation and autosave safety checkpoint

Async navigation now locks interaction before flushing the editor and keeps it locked until the new view or note is selected; trash and stale-draft copying use the same lock. This closes a possible loss window where a user could type after a flush but before an asynchronous switch. Failed operations unlock the workspace and leave the draft visible. Delayed IndexedDB and component regression tests were added; this improves M4 safety but does not prove durability under browser termination, crashes or all concurrent operations.

A later CI component failure exposed a second possible race: a delayed older live-query result could replace a freshly saved editor state. Remote content now advances revisions strictly, rejecting older or equal observations; deterministic controller coverage preserves the saved draft while still accepting newer revisions. This complements, rather than replaces, transaction conflict checks.

## Pinned notes checkpoint

Active notes can be pinned from the editor and sort before unpinned notes in All notes (including the favorites filter); within each group the existing last-updated order is retained. Pins are optional metadata, independent of the content revision and preserved through concurrent saves, trash/restore and JSON backup. The transactional toggle and live queries keep changes visible in other tabs. Backup format v3 preserves pins and favorites and still imports strict v1/v2 backups; earlier builds reject v3. Old tabs may fail to export a database containing pins until updated. This does not add custom ordering, collections, tags, bulk actions or pin filtering. M5 remains incomplete.

## Tags and Pages verification checkpoint

A note may have up to 20 local tags, each 1–40 characters. Tags are case-insensitive for duplicate checks and filtering, but retain their typed display case; whitespace is normalized and control characters rejected. Add/remove operations read the latest note in an IndexedDB transaction, so concurrent content and tag updates do not replace one another. Filtering is local to All notes and may be combined with favorites. Tags persist through trash/restore and backup v4; strict v1/v2/v3 imports remain supported. Tags are not global entities, cannot yet be renamed across notes, and are not part of text search, collections, Markdown exports or version snapshots. M5 remains incomplete.

The previous PR #1 was merged by the repository owner before the definition of done. The GitHub Pages API reports a GitHub Actions source, and main workflow run 47872406610 built and tested the repository path but its deploy job was skipped by the existing gate. Live serving has not been verified. CI now additionally builds at `/` and executes Chromium browser tests there; the standard subpath matrix remains. No deployment or settings change was performed by this agent.

## Markdown import checkpoint

A UTF-8 Markdown file up to 2 MB can be previewed and imported as a new regular note. The open editor is flushed first; a failed database write retains the preview, and neither the original file nor an existing note is overwritten. Common headings, marks, lists, tasks and simple tables are supported. HTML, images, relative/unsafe links and frontmatter other than the app's own title-only format are rejected; formatting can still change. Keep the original file. Markdown is not a lossless backup and attachments, arbitrary YAML, bulk import/export and broader interchange remain incomplete. M4 remains open.

## Inbox checkpoint

Quick capture now atomically creates a regular note marked for inbox processing. All notes has an inbox filter which can be combined with tags/favorites; the editor can mark any note processed or return it to the inbox without deleting it or changing its content revision. Metadata changes read the latest record transactionally, are observed across tabs and survive trash/restore and backup v5. v1–v4 imports remain supported. Existing captures from older builds stay ordinary notes and can be manually moved to the inbox. The filter is not a separate dashboard or share extension; see the later recovery checkpoint for temporary per-tab drafts. M7 remains incomplete.

## Note links and graph checkpoint

An editor can link an active note to another active note, remove outgoing links, navigate to targets and view backlinks from active notes. Links are explicit note metadata, not inline rich-text links, and do not affect content revisions; they are independently updated in a transaction. Deleted targets appear unavailable until restored and can be unlinked without deleting text. A simple graph draws at most the first 60 active notes and their visible edges, with a full-title accessible list; it is not a force-directed, searchable or complete large-library graph. Backup v6 preserves links, remaps target IDs when notes are imported as copies and keeps missing targets from attaching to unrelated local notes. Strict v1–v5 imports remain supported. Links are excluded from Markdown and content snapshots. M6 remains incomplete: inline links, related-note ranking and richer graph capabilities are not implemented.

## Attachment checkpoint

Notes can store up to 20 local attachments of 5 MB each. Metadata and bytes are separate IndexedDB v3 tables and created/deleted atomically; trash retains attachments, permanent note deletion removes them. Attachments download as files and are never rendered in the app; open only files you trust. Backup v7 includes every attachment as validated base64, remaps IDs for imported copies, rejects missing/damaged bytes and rolls back on failure. Legacy v1–v6 backups are accepted. The entire encoded JSON backup remains capped at 25 MB and fails explicitly if it cannot include all data; attachments are excluded from Markdown and snapshot history. Save, back up and update every tab before the database upgrade; older app versions cannot open the new IndexedDB schema or read v7 backups. Inline images, file previews, large/streaming backups and physical-device quota/eviction checks remain unimplemented. M3, M4 and M8 remain incomplete.

## Basic collection checkpoint

Each active note can have one normalized collection label (1–40 characters), select an existing label or remove it. The note list filters collections case-insensitively in combination with tags, favorites and inbox. Labels are stored transactionally on notes independently of content revisions, survive trash/restore and update across tabs. There is no separate collection entity: empty collections disappear, differing display case may coexist, and there is no hierarchy, bulk organization, global rename, collection snapshots, Markdown metadata or collection search. Backup v8 preserves labels and accepts v1–v7; older builds reject v8 and may fail to export newer metadata. M5 remains incomplete.

## Search metadata checkpoint

Local full-text search now indexes tags and collection labels as well as titles and note text. Tag and collection edits do not increment content revisions, so the search index tracks an explicit metadata signature; updates and removals in other tabs refresh results. Search remains capped at 100 results, does not filter by metadata, and does not provide a command palette, highlighting or measured real-device latency. M7 remains incomplete.

## Backup reminder checkpoint

When at least one saved or trashed note exists, the note list shows an in-app backup reminder if no download start was recorded or the last recorded start is at least seven days old. The reminder can be dismissed until the list view is reopened, and opening backup settings flushes the active editor. Other tabs' download-start changes are observed. The timestamp does not prove the download succeeded or include drafts in other tabs, and recent changes can make even a recent backup stale; verify files regularly. No background notifications, scheduling preference or automatic backups exist. M8 remains incomplete.

## Automated accessibility checkpoint

Playwright now runs axe-core WCAG 2.0/2.1 A and AA and 2.2 AA automated rules across the initial library, editor, destructive confirmation dialog, light/dark settings, dark editor, search and graph. The dialog test also uses keyboard Enter/Escape and checks focus returns to the trigger. Automated checks detect only a subset of barriers and do not replace keyboard, screen-reader, contrast, cognitive-accessibility or physical-device reviews; M2, M9 and M10 remain open.

## Related-note suggestions checkpoint

The Linked notes panel shows up to five active notes sharing tags or a collection, excluding the current note and existing links/backlinks. Suggestions are ranked by number of shared labels, then recent content update, and list the matching labels; selecting one flushes the open editor before navigation. They are derived locally and never create links or change notes. No semantic ranking, inline links, graph expansion or large-library performance guarantee is implemented; M6 remains incomplete.

## Global tag rename checkpoint

Settings can rename a tag across active and trashed notes after a confirmation showing the names and affected note count. The action snapshots the affected note IDs, checks them again in the write transaction, merges duplicate destination labels and preserves concurrent content revisions; failures roll back all notes. If membership changed, cancel and reopen the dialog to review the new selection. Tag metadata is not stored in content history, so verify a backup before bulk changes. Bulk deletion, independent tag entities and global collection management are not implemented; M5 remains incomplete.

## Global collection rename checkpoint

Settings can rename collection labels across active notes and trash after confirmation, including combining groups by naming an existing collection. The dialog captures the exact affected note IDs; an IndexedDB transaction checks that membership has not changed and atomically updates labels while preserving concurrent content saves. A mismatch or write failure leaves all labels unchanged; cancel and reopen to review the current membership. Collection metadata is not included in content history, so verify a backup before bulk operations. Collections are still per-note labels, not hierarchical entities, and cannot be empty; broader bulk organization remains. M5 is incomplete.

## Paged graph checkpoint

The graph can filter active-note titles and excerpts and page through all matching notes instead of permanently excluding notes after the first 60. Each diagram remains capped at 60 nodes for responsiveness and shows only edges within that page. The accessible directed list identifies active targets outside the page, allows opening them and indicates unavailable targets. It adjusts when live changes reduce the number of pages. It is not a force-directed, full-library diagram or a full-text graph search, and 5,000-note real-device performance remains unverified; M6 remains incomplete.

## Single-note recovery backup checkpoint

The editor can flush its current draft and download a v8 JSON backup of that saved note, metadata, snapshots and attachment bytes. It checks and imports through the existing strict backup format and the same 25 MB per-file limit. This offers a recovery option when the whole library is too large, without silently omitting attachments. It contains only the selected note and does not validate or include other notes; links to excluded targets remain unresolved and can fail to reconnect when separately imported notes are copied due to ID collisions. It is not a full-library backup and does not reset the full-backup reminder. Single notes larger than 25 MB still cannot be exported this way. M8 remains incomplete: there is no streaming or automatic multi-part full-library backup.

## Production content-security-policy checkpoint

Production HTML now includes a restrictive meta CSP: scripts and connections are limited to the same origin, the one inline theme bootstrap is allowed by a build-generated SHA-256 hash, and objects, embedded frames, external form actions and base URLs are blocked. Development retains Vite's normal injected scripts and socket. Inline styles are permitted for the current UI and same-origin scripts are allowed, so this is defense in depth rather than a sandbox; GitHub Pages sites on a shared origin can still access the same storage. Meta CSP cannot provide all HTTP-header controls (including frame-ancestors). Further security review and real-device verification remain open.

## Search indexing and synthetic performance checkpoint

Search reads note metadata and bodies in small transactional batches and sends batches to its worker instead of opening a separate transaction per note. Indexing completion is reported only after a final worker query reply, and unreadable notes or worker failures show an incomplete-search warning that is not cleared by typing. A 5,000-note browser smoke now exercises list rendering and a complete local search index; a sample local Chromium run took about 2.3 seconds to render the list and 8.4 seconds from search navigation to the completed 100-result query on the sandbox. These numbers are not device benchmarks or latency guarantees; the list remains unvirtualized and whole-library metadata is scanned. M7/M10 performance and physical-device work remain open.

## Capture recovery checkpoint

An unsaved quick capture is best-effort saved to per-tab session storage and can be recovered after reload. Unreadable stored data requires explicit discard, failures are surfaced, and clearing a draft after a successful note save can be retried without creating another note in the same dialog. Session storage is unencrypted, is not included in backups and can be cleared or lost when the tab/browser closes; a new tab opened with an opener may inherit a copy. IndexedDB note creation and session storage cleanup are not atomic: a crash or cleanup failure after save can leave a stale draft, and saving it again can create a duplicate. Check for the note before resaving. Physical-device lifecycle behavior remains unverified. This does not complete M7 or provide durable recovery.

## German interface and guided tour checkpoint

The interface now uses German, with a replayable, non-destructive nine-step guide launched from Settings. It navigates to the relevant views using the existing editor flush guard, can return to a step after manual navigation, and can be closed or restarted. Less frequent list actions are grouped under “Filter & mehr”; active filters remain indicated. German dates, labels, status and validation messages are presented without changing stored note data or backup formats. The tour is not a substitute for product completion, physical-device or assistive-technology testing; earlier storage and backup limitations still apply.
