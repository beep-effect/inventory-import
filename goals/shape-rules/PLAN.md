---
type: Plan
title: Shape rules, plan
description: The order of the shape-rules work, from the standards and the laws to a sweep by package, each step's owner and where it stands.
from: explorations/ideal-architecture
---

# Plan

[SPEC](SPEC.md) holds the rules, the objective and the acceptance. Status is one of `todo`, `doing`, `done`.
Progress is each law's ledger shrinking. A package is done when no ledger names it.

Branch `docs/shape-rules-goal`, from `main` at `214b9477`, holds this packet. Each later step has its own branch.

## Order

| # | Step | Owner | Status |
| --- | --- | --- | --- |
| 0 | This packet | agent | done |
| 1 | Open questions 1 to 5 in SPEC answered and written in the decision log | Benjamin | todo |
| 2 | Standards: R1 to R6 written with their checks; SF-9 amended; `docs/laws.md` names each law | agent | todo |
| 3 | Laws, each with today's ledger and tests: `service-shape:check` (R1), `fn-return:check` (R2), `dual:check` widened (R3), `schema-types:check` (R4, R5), `opaque-structs:check` (R6), and the `Encoded` drift test if question 1 says so | agent | todo |
| 4 | Worked example by hand: `Answerer` first, from Benjamin's edits on main, then the rest of `packages/catalog/host` and `packages/catalog/model` | agent | todo |
| 5 | Lanes, a package each: catalog contract and web; access; usage; drivers; kernel; foundation outside the hashed kit; ontology; review; client; infra; patches; `apps/model`; `apps/inventory`; tooling last, since it holds the laws | volume pool, then agent | todo |
| 6 | Agents and hooks: `backend.md`, `effect-code-writer`, `domain` told the rules; the edit hook names a new break | agent | todo |
| 7 | Close: ledgers empty and deleted, `bun run check:full`, the messy sample seen on screen, the closing note | agent | todo |
| — | Merging each pull request | Benjamin | — |

Step 3 goes before any sweep, so a count cannot rise while the sweep runs. In step 5, R4 and R5's `typeof X.Type` to
`X` rewrite is a script a package. R6 goes before R4 and R5 in each package, since a struct that becomes a class
drops its `export type X` line; the type-check finds its `X.make` call sites. R1, R2 and R3 are hand work, because a return type and a dual's two signatures
are written, not derived.

## Current blocker

Step 1: open questions 1 to 5 in SPEC. Steps 2 and 3 can be drafted before the answers, but a law's reading of a case
the answers decide is not built until then.

## Benjamin's edits on main

The primary clone's working copy has uncommitted edits to `Answerer.port.ts` (the `AnswererShape` interface) and
`Answerer.adapter.ts` (`status` and `ask` named in the layer). Step 4 starts from them. Nothing in this packet's
branch touches them, and they stay in the primary clone until he says where they go.

## Choices made along the way

- The goal comes from `explorations/ideal-architecture`, as `defaults-at-boundaries` did: these are code rules for the
  packages that exploration designed. They need no brief of their own.
- R3 widens `dual:check` and its ledger (`packages/tooling/tool/cli/ledgers/dual.json`). It is not a second law,
  because one rule on duals is cheaper to read than two.
