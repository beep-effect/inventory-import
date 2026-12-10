---
type: History
title: "modeling-ports: where the port stands and the choices made along it"
description: The state of the modeling-ports branch and the rewrites and choices its lanes made, kept here because a branch changes only the plan's status cells and rows.
---

# Where the port stands

Step 5 of [the plan](../PLAN.md) and after. A branch may change only the status cells and add rows of the plan, so
what the lanes of `modeling-ports/port` found and chose is written here, newest last.

## State

The packet merged as #1373, so `modeling-ports/port` stacks on `main`; it was merged with `main` at `b5aa5a2ab`
(#1412) and at `4fb54c45a` on 2026-12-09. jsonc, jsonl, toml and glob are ported. yaml was ported owing
literal-case, one internals place, one unions place and its documentation laws (its section of
[the census](2026-12-05-census.md) lists them). The laws `main` widened since the jsonc lane (`tags` in every test,
`schema-operations`, `readonly`, `unchecked`) are met in the ported packages by rewriting. Hosted CI is their full
check: while the host is shared with a priority lane, only package-scoped checks run here.

## Choices made

- 2026-12-05: the laws that upstream does not have are met by rewriting, never by an exception: every named
  function of two or more values is a `dual`; every `() => Effect.gen` (test bodies included) is an
  `Effect.fnUntraced` with its `Effect.fn.Return`; a layer names each member with its shape's type and returns
  `X.of({...})`; a named struct is an `S.Opaque` class; a `_tag` is read through `.guards`, `.cases` or
  `assert.instanceOf`; a schema's failure message is the string its `S.makeFilter` returns; third-party spellings
  carry a `literal-case:` line. Each package's `test/support/fcRuns.ts` takes its run count with no default.
- 2026-12-05: of upstream's `Iri` tests only `test/Iri.test.ts` is ported; `IriBinding.test.ts` tests the old
  identity composer, which this repository replaces with each package's own `$I`.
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
  ([decision](../../../explorations/ideal-architecture/decisions/2026-12-09-ported-conformance-fixtures-skip-the-formatter.md)).
- 2026-12-09: from glob, two more rewrites. An engine that changes its lists in place (minimatch's matcher and
  extglob tree) keeps each list behind the functions of `internal/buffer.ts` and each counter in a `MutableRef`,
  with getters over them, rather than building a new array on each push. A type a public signature names moves out
  of `internal/` to its own export (`./GlobGuard`, `./Platform`), as semver's `ComparatorOperator` did.
- 2026-12-09: the plan's prose stays as `main` has it, since the docs check refuses a branch's prose in a plan; what
  lanes 6 and 7 wrote under its "Current blocker" and "Choices made" moved here.
- 2026-12-09: three of yaml's and toml's laws were Benjamin's, asked by dialog and answered as recommended.
  `YamlModificationError.path` tags every segment
  ([decision](../../../explorations/ideal-architecture/decisions/2026-12-09-yaml-modification-paths-tag-every-segment.md));
  yaml's option words take PascalCase
  ([decision](../../../explorations/ideal-architecture/decisions/2026-12-09-yaml-option-words-take-pascal-case.md));
  toml-test's `common-17` fixture has its Windows path respelled
  ([decision](../../../explorations/ideal-architecture/decisions/2026-12-09-toml-fixture-path-respelled.md)).
