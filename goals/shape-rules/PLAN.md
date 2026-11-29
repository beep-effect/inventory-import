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
| 1 | Open questions answered and written in the decision log (all six, 2026-11-29) | Benjamin | done |
| 2 | Standards: R1 to R6 written with their checks; SF-9 amended; `docs/laws.md` names each law; round three of questions answered | agent | done |
| 3 | Laws, each with today's ledger and tests: `service-shape:check` (R1), `fn-return:check` (R2), `dual:check` widened (R3), `schema-types:check` (R4, R5), `opaque-structs:check` (R6), and the generated `Encoded` drift test | agent | todo |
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

None. Step 3 is next: the laws, each with today's ledger and tests. Step 4 needs Benjamin's `Answerer` edits from
the primary clone, or his word to redo them on the branch.

## Step 2, done (2026-11-29)

R1 to R3 are SV-1 to SV-3 in a new standard, `docs/standards/services-and-functions.md`; R4 to R6 amend SF-9 in
`docs/standards/schema-first.md`, whose other examples were brought in line with them (an example is copied).
`docs/laws.md`, "The shape laws", names the five laws and the drift test, each marked not yet built, `dual:check` as
built in its narrow form. Writing R4 and R5 found four gaps; Benjamin answered them as round three (private schemas,
`S.TaggedError`, a union's class cases, a case's `Encoded`), in the decision log and the SPEC.

Checked: every example in both standards compiled with `tsc` under the repository's profile, Effect diagnostics
included (the services they call stubbed), in a git-ignored scratch folder; a hand-written `Encoded` changed by one
field failed there through an `Equals` test, as the drift test will. The `rg` lines under each rule were run once over
`packages/` and `apps/` and find what they say. Not checked: that the laws, once built, read exactly what the `rg`
lines find. Left for later: the examples in `docs/patterns.md` and `docs/building.md` still show generators without
`Effect.fn.Return` (step 6 tells the agents; the sweep can bring the docs along).

## Benjamin's edits on main

The primary clone's working copy has uncommitted edits to `Answerer.port.ts` (the `AnswererShape` interface) and
`Answerer.adapter.ts` (`status` and `ask` named in the layer). Step 4 starts from them. Nothing in this packet's
branch touches them, and they stay in the primary clone until he says where they go.

## Choices made along the way

- The goal comes from `explorations/ideal-architecture`, as `defaults-at-boundaries` did: these are code rules for the
  packages that exploration designed. They need no brief of their own.
- R3 widens `dual:check` and its ledger (`packages/tooling/tool/cli/ledgers/dual.json`). It is not a second law,
  because one rule on duals is cheaper to read than two.
