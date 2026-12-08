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

## 004 — lint compatibility

**Context:** The current `eslint-plugin-jsx-a11y` peer range ends at ESLint 9; the latest ESLint 9 is marked unsupported upstream, while TypeScript ESLint currently supports TypeScript below 6.1.

**Decision:** Use ESLint 9 and TypeScript 6.0 until the accessibility plugin supports ESLint 10; do not force an unsupported peer dependency. Revisit promptly with dependency updates.

**Consequences:** The lint engine is not on a supported major and needs monitoring; the app's runtime is unaffected. npm audit reported no vulnerabilities at initial installation.

## 005 — early appearance preference

**Context:** Theme must be set before first paint, including before IndexedDB opens.

**Decision:** Store only the appearance preference in namespaced localStorage and apply it in a tiny synchronous bootstrap; actual application content will stay in IndexedDB.

**Consequences:** The setting is device/browser-local and must be handled separately by future backups. Storage failures fall back to the system theme.

## 006 — non-destructive backup import before replace mode

**Context:** The existing app could not be backed up at all, and a replace operation can discard writes made in another tab after a safety download. The schema currently has no attachment tables.

**Decision:** Implement a bounded, versioned JSON export of the tables that exist and a validated, transactional import that never overwrites notes. Imported ID collisions become copies; duplicate active dailies are converted to regular notes. Preserve current local settings and device identity. Report that a download was initiated, not that a file is safely stored.

**Consequences:** This is useful for manual transfer and recovery into an empty database but is not the specified newer-wins merge or destructive replace. Replace mode, safety snapshots coordinated with other tabs, older/newer schema migration, attachments, sharing and reminder policies remain unfinished. Do not imply a downloaded backup contains unsaved drafts from other windows.

## 007 — progressive local search

**Context:** Notes need a private, offline-compatible search, without copying the database into application state.

**Decision:** Build a disposable MiniSearch index in a dedicated worker only while Search is open. Observe note metadata with Dexie liveQuery, fetch bodies for changed revisions, and progressively send them to the worker. Cap displayed matches at 100.

**Consequences:** This currently scans metadata when notes change and rebuilds after reopening Search; it does not yet meet the 5,000-note indexed-query/performance target, nor does it cover tags, collections, filters or query highlighting. No note text is transmitted over the network.

## 008 — Offline shell and controlled updates (partial M9)

Use Vite PWA/Workbox production precaching scoped to the configured base path, including lazy chunks and local fonts/icons; no runtime third-party caches. Do not auto-reload on service-worker activation: another tab can activate a new worker while this tab has an unsaved draft. Each tab instead asks the user to save and reload, freezes interaction while flushing its editor, and refuses reload if that flush fails. Other old tabs may lose access to old lazy assets after cache cleanup and should update while online. This does not coordinate drafts between tabs beyond existing optimistic revisions and conflict UI. Node build-time `glob` is overridden to v15 because Workbox's glob v11 currently has moderate audit advisories; build and browser tests exercise the override, and it should be revisited when Workbox updates its own dependency.

## 009 — Favorites and backup format v2

Favorite is optional metadata on the existing note record (absent means false), so old IndexedDB records need no migration. Transactional toggles do not increment the content revision; content saves read and preserve the latest metadata in the same transaction. The live query remains the source of truth. Backup format v2 includes favorites, while strictly validated v1 exports remain readable. Older builds reject v2 rather than silently dropping the new field. This does not implement collections, tags, pins or bulk actions.

## 010 — Pinned note metadata and backup format v3

Pins are optional per-note metadata, defaulting to false. Toggles read and write the current record in an IndexedDB transaction without changing its content revision; content writes read the latest metadata inside their own transaction. This avoids unrelated conflicts and preserves pins through concurrent saves, trash and restore. Stable grouping keeps last-updated ordering within each pin group. Backup format v3 strictly validates and preserves pins, while v1/v2 imports remain supported; previous app versions reject v3 exports rather than silently discard pins and can fail to export a shared database containing pins. Users should update all tabs before backing up. No custom ordering or pin-only filter is implemented.

## 011 — Per-note tags and backup format v4

Tags are optional labels stored on each note, not mutable global entities. Transactional add/remove commands merge against current metadata, do not increment the document revision, and limit names to 40 characters and 20 labels per note. Matching is case-insensitive after trimming/collapsing whitespace; displayed case is retained. The list filter combines with favorites and does not change note content. This avoids a schema migration but does not provide global rename, collections or tag search. Backup v4 validates and preserves tags and accepts v1–v3; old builds reject v4, and may refuse exporting records containing new metadata until all tabs are updated. No metadata is silently discarded.

## 012 — Local inbox state and backup v5

Inbox is optional metadata on a normal note; capture creates the note and its inbox flag in one transaction. Explicit set operations read the current metadata and do not affect content revisions. Processing removes the inbox flag but never deletes the note. Backup v5 preserves the state, with strict v1–v4 imports supported; older builds reject v5 and may refuse to export newer fields. At this checkpoint no backend, inbox-only data store, share extension or crash-persistent capture draft was introduced; see the later capture recovery checkpoint.

## 013 — Explicit note links and backup v6

Outgoing note links are optional metadata with up to 100 unique target UUIDs, rather than inline document marks. Add/remove operations read the latest source and target transactionally and do not change the content revision. Backlinks are derived from active note metadata and the graph is capped to 60 visible nodes. A missing/trashed target is shown as unavailable; links are not silently deleted. Backup v6 preserves edges and remaps imported target IDs on collision. Absent targets are kept unresolved rather than connected to unrelated local records. Older backup formats remain readable; older builds reject v6 and may refuse exports containing links. This is not inline linking or graph search.

## 014 — Atomic local attachments and backup v7

Database schema v3 adds separate attachment metadata and byte tables. A file is limited to 5 MB, 20 files per note; read/write/delete operations verify ownership and use transactions. Download uses an octet-stream blob rather than rendering untrusted files. Trash retains files and permanent deletion removes both records. v7 backup includes strictly validated binary data; incomplete or oversized exports fail rather than dropping files, and imports are atomic and remap IDs. The existing 25 MB whole-backup limit means users may need to manage attachment sizes. Attachments are not in Markdown or historical snapshots. Older tabs cannot use schema v3; save and update all tabs and retain a verified backup before upgrading.

## 015 — Basic single-label collections and backup v8

A collection is an optional normalized label attached to a note, rather than an independent entity. This enables a small, durable filter without an additional migration or dangling references; empty collections cannot exist and hierarchy/global management are not implemented. Transactional updates preserve concurrent content edits. Backup v8 validates and preserves the label, while v1–v7 remain readable. Older builds cannot read v8 and can reject export of notes with newer metadata.

## 016 — In-app backup reminder

A seven-day reminder is calculated from the locally recorded download-start timestamp and all saved/trash notes, not a claim of a completed or current backup. A missing, invalid or future timestamp triggers a reminder. The user can dismiss it for the current view and the settings action uses guarded navigation, flushing the active editor. No timer runs while the app is closed and no notification, automatic export or cross-device coordination is implied.

## 017 — Confirmed atomic tag rename

Global tag rename scans active and trashed note labels and captures the exact affected note IDs on opening confirmation. The transaction checks that membership still matches the preview, then updates all affected records atomically and merges destination duplicates without changing content revisions. If the library changes before confirmation the user must cancel and reopen to review; storage failure rolls back. Tag labels are still per-note metadata rather than independent entities and are not in version history.

## 018 — Confirmed atomic collection rename

A collection rename is a transaction over existing per-note labels, including trash; it checks the exact member IDs captured when the confirmation opened. Renaming to an existing label combines the groups; it does not create a separate collection entity or alter note content revisions. Failure rolls back all writes. Snapshots do not contain collection metadata.

## 019 — Single-note backup as a bounded recovery aid

An editor-initiated export first freezes interaction and flushes its draft, then reads one note, body, versions and attachment bytes in a single IndexedDB transaction. It emits the existing strictly validated v8 format, subject to the same 25 MB cap and no silent attachment omission. This is not a full backup: excluded linked notes are absent and links may not reconnect across independent copy imports. The full-backup reminder is not reset by a single-note download. A per-note file is not a streaming/multipart full-library recovery solution.

## 020 — Production meta content security policy

Static GitHub Pages cannot set custom response headers, so the production Vite build injects a meta CSP before the theme script and derives its SHA-256 hash from the exact inline script. Same-origin scripts, styles, fonts, connections and workers remain available; styles permit inline declarations for the existing editor/UI, and data/blob images and blob workers are allowed. Objects, frames, external form actions and base URLs are blocked. Development builds intentionally omit the policy for Vite's injected development client. This does not isolate other sites on the same GitHub Pages origin, prevent all injection, or implement HTTP-only directives such as frame-ancestors.

## 021 — Batched search reads and worker completion barrier

Search reads metadata and bodies together in bounded 32-note IndexedDB transactions, sends batches to the worker and yields periodically. A final query reply confirms the worker processed earlier indexing messages before the UI claims preparation is finished. Missing records or worker failures surface an incomplete-search warning. The change does not virtualize the note list, bound the worker's entire message queue or promise performance on large documents or physical devices.

## Best-effort capture recovery

Quick capture writes its unsaved text synchronously to sessionStorage in the current browsing context; it is separate from IndexedDB and full backups, unencrypted, subject to quota and browser lifecycle, and not a cross-device recovery guarantee. An opener can cause browsers to clone session storage into a new tab. Unreadable data is not overwritten without confirmation, and storage read/write/cleanup failures are surfaced. The note is created atomically in IndexedDB before the temporary draft is removed; these stores cannot commit atomically together. If the app crashes after creation or removal fails, a stale draft can reappear and saving it again may create a duplicate. During the same open dialog a failed cleanup cannot trigger a second create; retry cleanup or open the saved note. Users should check for an existing note before resaving a recovered draft. This is not a substitute for backups.

## ESLint 10 compatibility

The upstream `eslint-plugin-jsx-a11y` 6.10.2 declares ESLint support only through version 9, so a standalone ESLint 10 update fails `npm ci`. The lint-only accessibility plugin is temporarily replaced with the MIT-licensed `@htmlacademy/eslint-plugin-jsx-a11y` 6.11.0 fork, which declares ESLint 10 support. The recommended JSX accessibility rules remain configured; a regression test checks that a missing image alt is detected. Re-evaluate the fork and migrate back to upstream when upstream explicitly supports ESLint 10. This changes build tooling, not the shipped runtime; automated checks still do not establish accessibility conformance.
