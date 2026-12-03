---
type: Decision
title: "the reference is prerendered HTML with no client script; search is one small island"
date: 2026-12-03
state: answered
---

Raised by research [09](../research/09-a-trial-page-on-effect-ui.md): the trial page built and prerendered on
`effect/ui`; its only client behaviour was a theme button, at 294 kB of script (105 kB gzip). He was asked by
dialog, with the recommended option first, and chose it.

- Question: does the published reference ship a client script?
- Answer: "Static HTML, search as a small island (Recommended)". Pages are prerendered documents with no script;
  light and dark follow the system setting in CSS. Search, when it is built, is one small separate script.
- Rationale: fast, readable with JavaScript off, and less exposed to `effect/ui` changing. Rejected: "Hydrate
  every page"; "Decide in the doc-site goal".
- Reverse: add the client entry the trial used.
