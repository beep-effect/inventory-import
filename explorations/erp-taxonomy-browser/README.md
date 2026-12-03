---
type: Exploration
title: ERP taxonomy browser
description: How people explore the ERP vocabulary through a tree and a graph of the selected class, using Effect UI.
status: graduated
stage: graduated
next: Build the locally verified reference app under the erp-taxonomy-browser goal.
---

# ERP taxonomy browser

Benjamin wants a reader to find a term, understand its definition and follow its connections without an ERP account. The app opens at the searchable tree. Details explain the selected term. A class graph opens on parents and children and lets the reader enable property connections.

- [Signed brief](BRIEF.md)
- [FOLIO views, source checkouts and the ERP data](research/01-folio-and-effect-ui.md)
- [Ontology exploration](../erp-ontology/README.md), which owns the vocabulary and its publication decisions

## Trail

- 2026-12-03 — Cloned ALEA’s ontology and API and located the tree, class graph, and Effect browser host.
- 2026-12-03 — Benjamin settled 13 choices covering access, data, tree and graph behavior, term links, languages and first-release scope.
- 2026-12-03 — [Benjamin confirmed the brief](decisions/2026-12-03-erp-browser-brief-matches.md). The exploration graduated. Hosting, Spanish and the permanent namespace have separate gates in the brief. No open question blocks the first goal.

## Goals

List this packet’s goals and their status with `bun run beep docs links explorations/erp-taxonomy-browser`, or find their specifications with `rg -lUP '\A\x{FEFF}?---\h*\R(?:(?!^---\h*\r?$).*\n)*?^[\x22\x27]?from[\x22\x27]?\h*:\h*[\x22\x27]?explorations/erp-taxonomy-browser[\x22\x27]?\h*(?:#[^\r\n]*)?\r?$' goals/*/SPEC.md`.
