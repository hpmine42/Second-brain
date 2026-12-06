# SECOND BRAIN delivery plan

## Repository audit (M0)

- Audited 2026-12-06: `main` at `25dcd55` has only `README.md` (`# Second-brain`). No application, workflows, or license exists to preserve. Default branch is `main`; development is on the Arena-provided feature branch.
- Node's published release schedule identifies Node 26 as active LTS. The local environment initially provides Node 22.22.3. Current release tags checked via GitHub: checkout v7, setup-node v7, upload-pages-artifact v5, deploy-pages v5, upload-artifact v7. npm registry versions checked before scaffolding. Dependencies and advisories must be checked again as implementation progresses.
- No deployment, repository settings changes, or Pages enablement are authorized.

## Milestones

- [x] M0 — inspect repository, establish plan and initial architecture/decisions.
- [ ] M1 — foundation: strict TypeScript, tooling, static sub-path build, guarded CI/deploy workflows.
- [ ] M2 — visual identity, accessible primitives, responsive shell and design review.
- [ ] M3 — versioned IndexedDB schema, repositories, migration and durability tests.
- [ ] M4 — reliable notes, rich editor, autosave, attachments, markdown and trash.
- [ ] M5 — collections, tags, pins, favorites and bulk organization.
- [ ] M6 — internal links, backlinks, related notes and graph.
- [ ] M7 — search, capture, daily notes and dashboard.
- [ ] M8 — history, backups, validated imports, recovery and conflict handling.
- [ ] M9 — PWA, safe updates, install UX, settings and accessibility.
- [ ] M10 — cross-browser E2E, performance/security/design review, documentation and PR.

A checked milestone means its requirements and verification are complete, not merely started. Features must not be advertised before they work.
