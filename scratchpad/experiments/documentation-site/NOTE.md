---
status: open
started: 2026-12-03
template: screen
libraries: 
---

# documentation-site

Can a prerendered API reference page on effect/ui live in this repository?

## What was tried

A hand-made model (`Reference.model.json`, shaped like Effect's jsdocs `JSDocApi` plus our `overloads`) for four
exports of `@inventory/catalog-contract`, one `Html.component` page with a sidebar, a table of contents, highlighted
code, a theme kept by an Elm update, JSON-LD in the head, a Markdown twin per page and `llms.txt`.

Build: `node_modules/.bin/vite build --config experiments/documentation-site/vite.config.ts` from `scratchpad/`
(output in `.state/dist`). Preview: `vite preview --config ... --port 5281`.

## What was found

It builds and prerenders four pages. `scratch:check` leaves one error: `missingPipeableSignature` on the exported
component; exporting it inside a record (`ComponentExport.probe.ts`) passes. Report:
`explorations/documentation/research/09-a-trial-page-on-effect-ui.md`.
