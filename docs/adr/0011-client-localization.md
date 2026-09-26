# ADR 0011 — Client localization and Maia Platform footer

Date: 2026-09-26

## Decision

Keep the browser client framework-free and implement English, Portuguese and
Spanish with a local ES-module message catalog. A valid explicit preference in
`maiaMeetLanguage` wins over the browser language list; unsupported preferences
fall back to the next supported browser language, then English. No translation
service or runtime dependency is added. No signaling or SFU protocol changes
are required.

Bind known static interface text once before user content is rendered. Dynamic
UI text uses explicit bindings with named parameters. Language changes update
those text/attribute bindings without rebuilding video elements, changing room
state, requesting devices or reconnecting WebRTC. Weak references ensure bindings
do not retain removed notifications, participants or chat elements.

Names, identifiers, device labels and chat content are parameters or literal
text, never translation keys. Text is assigned through `textContent`, preserving
markup-like strings as text. Chat timestamps use the selected locale. Known
server errors and common browser errors have translations; unknown diagnostics
retain their details under a localized prefix.

The header selector is available in all views. The footer follows the Maia Reel
colors, typography and external Maia Platform link, occupying a separate row
beneath the workspace. On narrow screens the secondary footer sentence is
hidden while the link remains available.

## Verification

Unit tests cover locale precedence, catalog consistency, interpolation safety
and known error coverage. The existing real WebRTC browser journey also checks
language detection/persistence, inaccessible storage, live language changes,
recording/screen-share labels, media element and track identity, input/chat
preservation, responsive footer placement and safe text rendering.
