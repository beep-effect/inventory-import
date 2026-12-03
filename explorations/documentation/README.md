---
type: Exploration
title: Documentation
description: What a doc comment and a code comment may hold here, how the standard is checked and kept, what is generated from schemas and the model's blocks, and how the result is published as an API reference.
status: graduated
stage: graduated
next: doc-standard is started when Benjamin says so; its first step places the thirteen categories on catalog-domain
---

# Documentation

Benjamin asked for a stricter documentation standard, modelled on how Effect writes its own JSDoc, an audit and a
migration of this repository to it, a loop that keeps the documentation true, and an API reference published as
Markdown and HTML with JSON-LD and an `llms.txt`. His fears are that comments go stale, excuse code that should be
fixed, and stand in for code that should read better. His words are in [CAPTURE.md](CAPTURE.md).

Each decision is one file in [decisions/](decisions/).

## Research

Each report was written by one reader and then checked against its sources by a second, who corrected it in place.

- [01 Effect's docgen](research/01-effect-docgen.md)
- [02 Effect's JSDoc conventions, measured](research/02-effect-jsdoc-conventions.md)
- [03 beep-effect's docgen and JSDoc practice](research/03-beep-effect-docgen.md)
- [04 This repository today](research/04-this-repository-census.md)
- [05 Annotations as documentation](research/05-annotations-as-documentation.md)
- [06 Effect UI and the reference site](research/06-effect-ui-and-the-reference-site.md)
- [07 The loop and the laws](research/07-the-loop-and-the-laws.md)
- [08 JSON-LD and llms.txt](research/08-json-ld-and-llms-txt.md)
- [09 A trial page on effect/ui](research/09-a-trial-page-on-effect-ui.md)
- [10 A category taxonomy](research/10-a-category-taxonomy.md)
- [11 A judged sample of comments](research/11-a-judged-sample-of-comments.md)
- [12 The category list on catalog-domain](research/12-the-list-on-catalog-domain.md)
- [13 ts-morph on this project](research/13-ts-morph-on-this-project.md), the probe of doc-standard, step 3

## What the research changed

- Effect no longer runs docgen on itself. Its standard is the skill `.agents/skills/jsdocs` and the checker
  `@effect/jsdocs`, which holds the layout, resolves every `@see {@link}` and writes a JSON model (01, 02).
- Effect forbids `@param`, `@returns`, `@typeParam` and `@example`, and documents a `dual` once, on the export; a
  codemod copies the block onto each overload at publish (02).
- Effect UI is Effect's own UI framework (`effect/ui`, in effect 4.2.0, marked unstable), not a React component kit;
  `effectcn` is its styled layer (06).
- Here, 1,079 schemas and blocks carry a JSDoc summary and an annotation description that say the same thing twice,
  and about 1,000 comment lines carry a date, a goal path, a step number or a name (04, 05).

The trial of report 09 is in `scratchpad/experiments/documentation-site/`. The plan is in [BRIEF.md](BRIEF.md).

## Trail

- 2026-12-03: opened. The capture, seven research reports, each checked by a second reader.
- 2026-12-03: he added an audit and a migration to the standard, and JSON-LD and `llms.txt` for the site. Four more
  reports. Twenty decisions answered over five rounds, each as recommended: the tool is a port of Effect's jsdocs
  checker; parameter tags, `@example`, `@since` and `@stability` are refused; a dual has a shared block and one on
  each overload; an annotation is the summary of a schema or block; a category is one of thirteen roles, with kind
  and form derived; a comment carries no provenance and no path, with one checked decision pointer and a marked
  hazard; the loop is a stale queue and a command per package; four goals in order; the site is a public, static
  app on `effect/ui` with an `llms.txt` per package and JSON-LD in schema.org terms. The brief written.
- 2026-12-03: he said the brief matches. Graduated to `doc-standard`, `doc-loop`, `doc-migration` and `doc-site`.
- 2026-12-03: `doc-standard` step 1. The list placed on catalog-domain by hand (report 12); the tests of
  `getters`, `converting` and `constructors` rewritten from it; no value added or split.

## Goals

List this packet’s goals and their status with `bun run beep docs links explorations/documentation`, or find their specifications with `rg -lUP '\A\x{FEFF}?---\h*\R(?:(?!^---\h*\r?$).*\n)*?^[\x22\x27]?from[\x22\x27]?\h*:\h*[\x22\x27]?explorations/documentation[\x22\x27]?\h*(?:#[^\r\n]*)?\r?$' goals/*/SPEC.md`.
