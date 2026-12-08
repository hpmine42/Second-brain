# SECOND BRAIN

> **Early development — not usable as a personal knowledge base.** This branch contains an early working note editor, not the finished product. Backup and recovery are limited; do not use it for irreplaceable information or deploy it. See [the living plan](docs/PLAN.md).

The intended product is a local-first personal knowledge base. No account or backend is planned. The early workspace can create, edit and autosave simple rich-text notes, move them to trash and restore them, and change theme and spellcheck settings. Core flows have component tests and browser tests including WebKit emulation in CI; real devices have not been verified. A limited JSON backup/import is available under Settings. Local search covers titles, note text, tags and collection labels with prefix and typo matching; Today opens or creates a note for the local calendar date, and Choose date opens another day. Notes can be tagged and filtered by tag; Settings can rename a tag across active and trashed notes after confirmation. Notes can also be pinned to the top of the list, starred and filtered as favorites, and connected to other notes with backlinks and a paged, filterable graph, and quick capture creates an inbox note from text. The inbox filter shows notes awaiting processing; marking one processed does not delete it. Unsaved captures have best-effort, per-tab session storage recovery on reload; it is unencrypted, excluded from backups and may disappear when the tab or browser closes. A crash or cleanup failure after saving can leave a stale draft that may be saved again, so check for an existing note before retrying. The editor offers a limited snapshot history with confirmed, revision-checked restore; it does not record every edit. A first online visit can prepare the app for offline use, and supported browsers can offer installation. Many requested features are **not implemented**.

## Development

Install Node 26 (see `.nvmrc`), then:

```sh
npm ci
npm run dev
npm run check
npm run build:subpath
npx playwright install --with-deps chromium webkit
npm run test:e2e
```

The E2E configuration expects a build at `/Second-brain/`; use `BASE_PATH` for another path in both the build and test commands. The browser tests cover only a small core slice and are not the full requested E2E suite. `docs/TESTING.md` explains what has and has not been tested.

## Privacy and storage

The app stores data in a uniquely named IndexedDB database in the browser, not in this repository. Data is **not encrypted at rest**, will not sync across devices or browsers, and can be cleared or evicted by the browser. On iOS, use Safari’s Share > Add to Home Screen if available; real-device installation and storage retention remain unverified. Regular backups are essential; download a JSON backup in Settings and verify that the file was saved. Import validates the file and adds notes without overwriting existing ones: matching IDs become copies, and colliding daily notes become regular notes. Existing settings and the current theme are not replaced. Replace-all and encrypted backup are not implemented. The note list shows an in-app reminder when a library has no recorded backup download or its last download started at least seven days ago. This is not a notification or proof that a file was saved; it does not track changes since export. Individual notes can be exported as Markdown for sharing. A limited UTF-8 Markdown import creates a new note after preview; HTML, images, relative or unsafe links, and most frontmatter are rejected. Formatting may change; keep the original file and use JSON backups for recovery. Backups have a 25 MB limit; current exports use format v8 (including attachments and note metadata), and v1–v7 backups are accepted. Older builds cannot import v8 exports; older tabs may also be unable to export notes with newer metadata, so update all tabs before backing up. Search covers note titles, text, tags and collection labels on this device. Related-note suggestions use shared tags or collections and never create links automatically. A note can belong to one collection label; filter the note list by collection. Settings can rename collections after confirmation, including notes in trash. Empty collections are not retained and there is no hierarchy. Attachments are stored locally, up to 5 MB per file and 20 per note; they are downloaded rather than rendered and are excluded from Markdown and note history. The whole JSON backup is limited to 25 MB including encoded attachments; if it exceeds that limit, export fails rather than silently omitting files. The editor can also export one saved note, its metadata, versions and attachments as a JSON backup, subject to the same 25 MB limit per file. Other notes are excluded, and links between separately imported copies may not reconnect; this is not equivalent to a full-library backup. Single-note downloads do not reset the full-backup reminder. Save and update every tab before the database upgrade to schema v3. A public static site does not automatically publish local notes, but all GitHub Pages sites on the same `USERNAME.github.io` origin share storage: another site on that origin could potentially read it. Use a dedicated account or custom domain for stronger isolation. There is no telemetry in the current app.

## GitHub Pages (do not deploy this incomplete build)

The workflow has a deployment gate. GitHub reports that this repository is configured to use GitHub Actions for Pages; a build on main succeeded but its deploy job was skipped by the gate. A live site has not been verified. Once the product is complete and publication is approved:

1. In **Settings > Pages > Build and deployment**, choose **GitHub Actions** as the source.
2. Merge the reviewed follow-up PR into `main` (the earlier PR was already merged while the product was incomplete).
3. Run **Actions > Deploy to GitHub Pages > Run workflow**, or set repository variable `ENABLE_PAGES_DEPLOY` to `true` under **Settings > Secrets and variables > Actions > Variables** for automatic deployments on pushes to `main`.
4. Check the Actions run, the `github-pages` deployment environment, and the Pages URL for status.
5. For a custom domain, set repository variable `BASE_PATH` to `/` and configure the domain through GitHub Pages. A repository named `<user>.github.io` uses `/` automatically.

Troubleshooting: a blank page or missing assets may indicate an incorrect base path; a 404 may mean Pages is not set to GitHub Actions. A skipped deployment means the gate variable is not set and the run was not manually dispatched. Environment protection errors may require adjusting branch restrictions on `github-pages`; permission errors require checking workflow permissions. Stale content may require accepting a future service-worker update prompt or a hard refresh. Pages for private repositories may be unavailable on some plans. A user-controlled update prompt saves the active editor before reloading. Update each open tab separately, preferably online; old tabs may no longer find old cached assets after an update. A live deployment has not been tested.

## Status and contributing

Node, npm, Vite, React, strict TypeScript, Dexie and test tooling are present. The work is incomplete; see `docs/PLAN.md`, `docs/ARCHITECTURE.md`, and `docs/DECISIONS.md`. No license has been selected yet.

## Offline limitations

A successful first visit online and service-worker installation are required before offline use. Browser storage and cached app files may be evicted or cleared, so keep verified backups elsewhere. Installation and offline behavior vary by browser; private browsing and iOS storage policies may differ. The app does not synchronize devices. An update activated in one tab does not reload other tabs automatically; save and reload each one.

## Anleitung

Die Oberfläche ist auf Deutsch. Unter **Einstellungen → Anleitung starten** führt eine kurze Tour durch die wichtigsten Bereiche; sie kann jederzeit beendet und erneut gestartet werden. **Filter & mehr** enthält Sammlungs- und Tagfilter, Markdown-Import und Datumsauswahl. Die Tour erstellt keine Beispielnotizen. Browser-eigene Dateidialoge können eine andere Sprache verwenden.
