---
type: Plan
title: "modeling-ports, plan"
description: The steps of the modeling-ports goal, their status, the current blocker and the choices made along the way.
---

# Plan

[SPEC](SPEC.md) holds the objective and acceptance. Status is one of `todo`, `doing`, `done`, `dropped`.

Two pull requests, as Benjamin asked: step 1 is the first (branch `modeling-ports/packet`); steps 2 to 8 are the
second (branch `modeling-ports/port`), each step one or more commits on it, and the branch never broken between
commits. Upstream is beep-effect at `aeeca4c8146`.

| # | Step | Status |
| --- | --- | --- |
| 1 | The packet: SPEC, PLAN and the four decisions; its pull request merged | done |
| 2 | Census: every source and test file of the nineteen with its ported path and role suffix, the kit modules to vendor, the test-helper rewrites, as `history/<date>-census.md` | done |
| 3 | The kit: the new `@beep/schema`, `@beep/utils` and `@beep/types` entries in `VendorSubset.data.ts`, `bun run beep vendor sync` with identity patches, `vendor check` green | done |
| 4 | The shells: `bun run beep create-package <name> --family foundation --kind modeling` for the nineteen | done |
| 5 | Leaves: semver, github-commands, github-references, jsonc, jsonl, toml, yaml, glob, with their tests | doing |
| 6 | The reached files of spdx, text, package-json, managed-section and markdown, with their tests | todo |
| 7 | Dependents: npm-spec, tsconfig, lockfiles, sbom, rdf (with its own IRI and registry modules), github-reporting, with their tests | todo |
| 8 | Every law green in hosted CI with no new exception; the porting pull request merged through the gate | todo |
| 9 | Close: SPEC `status: done`, the Acceptance boxes, the closing note, in a pull request of Markdown only | todo |

## Order

A package is ported after every package it imports: semver before npm-spec; jsonc and yaml before tsconfig and
lockfiles; npm-spec and semver before lockfiles; spdx and package-json before sbom; iri before jsonc, text and rdf;
spdx and text before rdf; managed-section and markdown before github-reporting. Step 2 confirms the order from the
imports.

## Steps that are Benjamin's

Any law the port cannot meet without an exception (step 8), and any upstream module whose port needs a decision the
packet's decisions do not cover, are asked with the ask tool, and the step waits on the answer.

## Current blocker

None.

The packet merged as #1373, so `modeling-ports/port` stacks on `main`; it was merged with `main` at `b5aa5a2ab`
(#1412) on 2026-12-09. jsonc, jsonl, toml and glob are ported, yaml is ported but owes literal-case, one internals place, one unions place and its documentation laws (its census note lists them), and the branch was merged with `main` at `4fb54c45a` on 2026-12-09; the laws `main` widened since the jsonc lane (`tags` in every
test, `schema-operations`, `readonly`, `unchecked`) are met in them by rewriting. Hosted CI is their full check:
while the host is shared with a priority lane, only package-scoped checks run here.

## Choices made

- 2026-12-05: `IRI` cannot live in rdf, since jsonc and text import it and rdf imports text. Benjamin chose a new
  `@beep/iri` package ([decision](../../explorations/ideal-architecture/decisions/2026-12-05-iri-gets-its-own-small-package.md)).
- 2026-12-05: the port stays one pull request; each lane makes one package pass every law before the next, across
  as many sessions as it takes ([decision](../../explorations/ideal-architecture/decisions/2026-12-05-the-modeling-port-stays-one-pull-request.md)).
- 2026-12-05: the laws that upstream does not have are met by rewriting, never by an exception: every named
  function of two or more values is a `dual`; every `() => Effect.gen` (test bodies included) is an
  `Effect.fnUntraced` with its `Effect.fn.Return`; a layer names each member with its shape's type and returns
  `X.of({...})`; a named struct is an `S.Opaque` class; a `_tag` is read through `.guards`, `.cases` or
  `assert.instanceOf`; a schema's failure message is the string its `S.makeFilter` returns; third-party spellings
  carry a `literal-case:` line. Each package's `test/support/fcRuns.ts` takes its run count with no default.
- 2026-12-05: of upstream's `Iri` tests only `test/Iri.test.ts` is ported; `IriBinding.test.ts` tests the old
  identity composer, which this repository replaces with each package's own `$I`.
- 2026-12-05: a ported file that reads text a character at a time is exempted from the defaults law by name, as the
  csv and xlsx readers are; every other place, tests included, is rewritten ([decision](../../explorations/ideal-architecture/decisions/2026-12-05-modeling-port-readers-take-the-csv-defaults-exemption.md)).
- 2026-12-05: the ported folders join the locale laws' English-only list, so semver's count-chosen messages stay
  ([decision](../../explorations/ideal-architecture/decisions/2026-12-05-modeling-libraries-stay-english.md)).
- 2026-12-05: the defaults law's places outside the readers are rewritten one way each: a nullable value is read with
  `O.fromNullOr` or `O.fromUndefinedOr` and `O.match`, two cases and no fallback; a test reads a `Result` with
  `Result.match` (or `assertFailure`), a record's entry with `R.get`, and the first item with `A.head`; a test that
  needs a word in capitals takes it from a table in its `test/support/` instead of folding case. Exempted readers so
  far: semver's `internal/grammar.ts`, github-references' `ClosingList.ts` and `IssueReferences.ts`, iri's
  `Iri.schema.ts` (a code-point scanner) and jsonc's `internal/scanner.ts` (Fallback only).
- 2026-12-06: from jsonc, two more rewrites. A `dual` chosen by a predicate whose body is an `Effect.fn` calls a
  module-level `Effect.fn` from a plain arrow, since the doc model counts an `Effect.fn`'s rest parameter as one and
  then reads both overloads as data-first. A test that shows a native `Map` or `Set` is refused shows it with
  `HashMap` or `HashSet`, which the collections law allows.
- 2026-12-09: from the laws `main` added, three more rewrites. A named schema owns each codec, guard and equivalence
  its callers use (`static readonly decodeResult = S.decodeResult(this)`, or `withStatics` on a schema value), and
  arbitrary JSON is `UnknownValue.FromJson` from `@beep/schema/Wire`. A value that must change is a `MutableRef` or
  sits behind a function, never a mutable property. No node is built with `disableChecks`: jsonc's `makeNodeUnsafe`
  keeps its name and its upstream test and builds with its checks on.
- 2026-12-09: the format check refuses upstream's conformance fixtures (toml's 897 toml-test files, yaml's 9,220
  yaml-test-suite files), many invalid on purpose. The orchestrator, under Benjamin's delegation, chose one
  `.oxfmtrc.json` `ignorePatterns` entry for each ported package's own `test/fixtures/**`, never a broader glob
  ([decision](../../explorations/ideal-architecture/decisions/2026-12-09-ported-conformance-fixtures-skip-the-formatter.md)).
- 2026-12-09: from glob, two more rewrites. An engine that changes its lists in place (minimatch's matcher and
  extglob tree) keeps each list behind the functions of `internal/buffer.ts` and each counter in a `MutableRef`,
  with getters over them, rather than building a new array on each push. A type a public signature names moves out
  of `internal/` to its own export (`./GlobGuard`, `./Platform`), as semver's `ComparatorOperator` did.
