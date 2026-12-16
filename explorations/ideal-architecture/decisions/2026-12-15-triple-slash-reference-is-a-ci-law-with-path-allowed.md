---
type: Decision
title: "typescript/triple-slash-reference is a CI law with path references allowed"
date: 2026-12-15
state: answered
chose: benjamin
asked: dialog
options:
  - "Error, path allowed"
  - "Error, path only in drivers"
  - "Error as written"
  - "Off in every lint"
recommended: "Error, path allowed"
answer: "Error, path allowed"
---

# typescript/triple-slash-reference is a CI law with path references allowed

## Question

The editor's lint flags `typescript/triple-slash-reference` on the six `/// <reference path>` lines in
`packages/drivers/wink` (for example `src/WinkVectorizer.service.ts:1`, `/// <reference path="../types/winkVendor.d.ts" />`).
The rule's default refuses every `path` reference, but CI does not refuse anything here: the rule is a warning, and
each package's `oxlint --quiet` hides warnings. How should the rule stand?

The references exist because `@beep/wink` exports its `.ts` sources. `@beep/nlp-mcp` imports `@beep/wink/WinkTools` and
compiles wink's sources under its own tsconfig, which includes only its `src`, so it would not see
`wink/types/winkVendor.d.ts` without them. No import can stand in: under `moduleDetection: "force"` a `.ts` file of
`declare module` blocks is a module, which makes each block an augmentation of an untyped library (an error). An import
of a `.d.ts` file either fails because the file is not a module, or names a file that does not exist when the code
runs. And no comment may turn the rule off for a line (`silenced:check`). beep-effect uses the same pattern in ten
places (cosmos, oxigraph, shacl, rdf-canonize, html, ui and others).

## Answer

I chose "Error, path allowed"; the agent recommended the same. The rule is an error in the root `.oxlintrc.json`,
`.oxlintrc.web.jsonc` and the four package configs that extend neither, set to
`{ "lib": "never", "path": "always", "types": "prefer-import" }`. CI refuses a `/// <reference lib>` and a
`/// <reference types>` for a module the file also imports. A `path` reference passes.

## Why

The rule's purpose holds for `lib` and `types`, where an import or a tsconfig setting does the same job more
visibly. It does not hold for `path` in a package that exports its sources, where the reference is the only way to give
every consumer the vendor typings. A wrong path is a type-check error, so allowing `path` hides nothing.

## Rejected

- **Error, path only in drivers**: a stricter law with an `overrides` entry for `packages/drivers/**`. An app or UI
  package that needs ambient typings for assets or CSS (as beep-effect's ui and desktop app do) would need an exception of
  its own later.
- **Error as written**: the wink references go, and every consumer of `@beep/wink` must add wink's `types/` folder to
  its own tsconfig `include`, or its build breaks.
- **Off in every lint**: a `/// <reference lib>` could slip in unnoticed.

## Reversing it

A new answered decision sets `path` to `never` (or turns the rule off), moves the vendor typings where each consumer
reads them, and supersedes this one.
