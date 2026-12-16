---
type: Goal
title: "doc-site"
description: A public, prerendered API reference on effect/ui built from the documentation model, with a Markdown twin for each module, an llms.txt for each package and JSON-LD in schema.org terms.
status: done
from: explorations/documentation
---

# `doc-site`

Graduated from [the documentation exploration](../../explorations/documentation/README.md) on 2026-12-03. The plan is its
[brief](../../explorations/documentation/BRIEF.md); the research is its eleven reports.

## Objective

`apps/docs` builds, from the model alone, a page for every public module of every package: static HTML with no
client script, a `.md` twin, an `llms.txt` per package under a root one, and a JSON-LD graph in each page's head.

## Non-goals

Search, versioned docs, a code ontology or ontology IRI on a page, and `llms-full.txt`.

## Constraints

- `effect/ui` only, each module imported from its own path; `docs/ui.md` gains the exception for this app.
- Colour comes from the theme's tokens; the layout works at phone width.
- The JSON-LD is a pure function of the model, with the context inlined.
- Waits on `doc-standard`; it is worth building once one package is migrated.

## Acceptance

- [x] `bun run check` passes with `apps/docs` in the workspace, each exception it needed recorded as a decision.
- [x] The build writes a page and a `.md` twin for every module in the model, a root `llms.txt` and one for each
      package.
- [x] A test loads every page's JSON-LD as a graph and finds no blank node.
- [x] A module page was seen in the headless browser in light and dark and at 390 px wide, and with JavaScript off;
      the pull request says what was read.
- [x] The stack serves the site in staging on a merge to `main`. Follow the [standing deploy decision](https://github.com/beep-effect/inventory-import/blob/09580b61bf5a0ae521cc4c04bceb5c838d0411cc/explorations/agent-autonomy/decisions/2026-12-04-agents-deploy-and-configure-all-but-production.md) for staging and keep production release approval.

[Hosted checks and live staging receipt](history/2026-12-16-workers-dev.md)

## Decisions

All in [the exploration's `decisions/`](../../explorations/documentation/decisions/); `bun run beep decisions list explorations/documentation`
prints them. The ones this goal builds on:

- [the site is its own app on effect/ui](../../explorations/documentation/decisions/2026-12-03-the-site-is-its-own-app-on-effect-ui.md)
- [the reference is static HTML](../../explorations/documentation/decisions/2026-12-03-the-reference-is-static-html.md)
- [the reference is public](../../explorations/documentation/decisions/2026-12-03-the-reference-is-public.md)
- [llms.txt per package and JSON-LD in schema.org](../../explorations/documentation/decisions/2026-12-03-llms-txt-per-package-and-json-ld-in-schema-org.md)
