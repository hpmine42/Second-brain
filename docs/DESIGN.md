# Design direction — in progress

A quiet personal library: warm paper, deep green ink, restrained botanical green accents, crisp rules and generous space rather than ornamental cards. Newsreader Variable supplies the reading/display voice; DM Sans Variable is used for interface text. Both are self-hosted through Fontsource and ship with local fallback stacks. The mark is an original open-book motif. Tokens live in `src/styles/global.css`; dark mode has its own rebalanced surfaces and honors the operating system or a locally saved preference. Layout currently adapts the introductory shell to phone and desktop widths. Focus rings and reduced-motion behavior are defined.

This is a foundation, not a completed design system: the editor, app navigation, style guide, icon sizes, visual review rounds, automated contrast/axe verification and actual screenshots remain to be done. The introductory page is temporary and explicitly describes the app's incomplete status.

## First local review

Chromium screenshots of synthetic content at 390px and 1440px were reviewed in light mode; dark mode was reviewed at 1440px. The initial phone toolbar wrapped its last action onto an awkward orphan row, so it was changed to a balanced four-column arrangement and rechecked. The desktop layout has a calm reading surface, but the toolbar is still basic and the page needs a real mobile keyboard treatment, a comprehensive component system, contrast and axe audits, and further critique. A Chromium viewport sweep on the note editor showed no page-level horizontal overflow at 320, 375, 390, 430, 768, 834, 1024, 1280, 1440 and 1920px. This is not a substitute for real-device testing or a complete review of all screens and themes.

## Workspace redesign

The workspace uses a restrained paper-and-ink palette, a compact sans-serif interface and serif writing surfaces. Navigation and note-list hierarchy are quieter; controls are grouped consistently rather than decorated with gradients or illustrations. The note title, formatting and writing area now come first. The “Notizdetails” link leads to organization, attachments and connections below the text; note export and backup are behind a clearly labelled disclosure with their existing safety information retained. The guide reflects the new location. Light and dark modes and phone, tablet and desktop layouts remain supported. Local Chromium screenshots were reviewed; browser emulation and automated checks are not a substitute for real devices or assistive-technology review.

## Workbench revision

The current interface moves away from the earlier editorial treatment: neutral surfaces, compact sans-serif typography, a restrained blue functional accent and straightforward empty-state copy. The note list, editor, settings and mobile navigation use the same utilitarian visual language. Light and dark layouts were reviewed in Chromium at phone, tablet and desktop widths; real devices and assistive technologies remain to be checked. The prior editorial sections above are historical design notes, not the current direction.
