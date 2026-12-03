---
type: Brief
title: Brief
description: "A one-file identity package with three verbs, one composer line in every package that declares something, and a law with an autofix that holds every schema, service key and model block to it, reached package by package."
---

# Brief

## Problem

Benjamin's words are in [CAPTURE.md](CAPTURE.md). Three things are wrong, each measured.

- **The package does not fit how it is used.** A package's composer is one line in `src/internal/identity.ts`, and
  that line reads `Id.make("inventory").$InventoryId.compose("access").$AccessId.compose("web").$WebId`. Callers
  use 8 of the composer's 22 members. 3,934 of the package's 11,942 source lines (`Term`, `Iri`, `PnLocal`,
  `IdentityRegistry`, `Fibered`) have no importer here, and of the registry `packages.ts`'s 4,272 lines 5 of 224
  exports are used ([research 01](research/01-composer-usage.md), [06](research/06-beep-effect-upstream.md)). An
  identifier has a hand-typed middle segment, `@beep/inventory/kernel/Storage/StorageUnavailable`, and 185 of the
  420 segments do not name their file.
- **It is not used consistently.** Of 2,113 schema classes, exported schemas, errors and service keys in owned
  `src`, 1,259 take their name from the composer, 379 from a hand-written literal and 475 from nothing. All 106
  model blocks that take a record are given a bare `{ description }`, as
  `packages/catalog/domain/src/Catalog.model.ts` is. Twelve of thirty owned workspaces have no `identity.ts`, the
  four catalog packages among them ([research 08](research/08-the-proof-round.md)).
- **Nothing holds it.** No check refuses a schema with no name, a literal key, or a name that says the wrong thing.
  The Effect language service reads literal keys only, and its patterns cannot express `<package>/<Name>`.

## Appetite

About thirty pull requests over roughly two weeks of agent lanes: two that build (the package; the law with its
fix and the first converted package), one for each of the remaining 27 workspaces with something to convert, and
one that closes. Eleven sweeps leave no name or description to settle; each still converts its tests and the
identifiers other tests assert, and is type-checked for the first time, so each is a few hours. The CLI (162
files) and catalog-domain (233 files) are a day each. A sweep that runs past a day, or finds more than its row
says, stops and writes what it found to the goal's history; the rest go on. The numbers behind each are in
`scratchpad/experiments/identity/law-fix/MEASURE.md`; only two packages were type-checked after the fix, and no
package's tests were run, so a sweep may find more than its row says.

## Sketch

**The package.** One file, as it stands in `scratchpad/experiments/identity/Identity.ts` with its own run-time and
type tests beside it and three folders of real files rewritten with it:

```ts
// src/internal/identity.ts: one import and this one statement
export const $I = Identity.make("@inventory/kernel")

// id: where Effect takes a string
class Count extends S.Class<Count, Brand>($I.id("Count"))(fields, { description }) {}
class Clock extends Context.Service<Clock, ClockShape>()($I.id("Clock")) {}

// annotate: a plain schema, last in its pipe; statics kept
const Role = LiteralKit(["admin", "viewer"]).pipe($I.annotate("Role", { description }))

// named: a model block's record, and a schema's wire side
class Counted extends Domain.Event("Counted", fields, $I.named("Counted", { description })) {}
```

An identifier is the package's npm name, a `/` and the name: `@inventory/kernel/Role`. The types refuse, each
with its reason in the message: a package name that is not an npm name, a name that is not one PascalCase literal
of at most 100 characters, a missing or empty description, a key neither Effect nor the domain library knows, an
`identifier` of the caller's own, and `annotate` on a class. The composer adds no title and has no registry, IRI
or authority. Its one compiler claim, that the statics it copied are on the schema it returns, is an
`unsafeAssert` with one approved ledger entry.

**The law** reads `src` of every covered package with oxc-parser and needs no types. Its eight rules are written
out in the goal's [SPEC](../../goals/identity/SPEC.md); in short:

1. *The file.* `src/internal/identity.ts` is one import and the one statement above, its literal equal to
   `package.json`'s name. Nothing else calls `Identity.make`, imports another package's composer, or uses `$I`
   other than as `$I.id(`, `$I.annotate(`, `$I.named(` or the first argument of a factory.
2. *The literal.* A name is a string literal in the verb's fixed place.
3. *What it says.* A name is its declaration's name, first letter capital; where another declaration of the
   package already has that name, it ends with it behind a prefix the writer chooses. A tag is its class's name. A
   block's name is its own literal; a `Domain.Decision`'s is its class.
4. *Once.* No two declarations of a package share a name, but a schema's wire side may repeat its schema's.
5. *Everything.* Every schema class (`Model.Class` among them), every schema another file can reach in whatever
   form it is exported, every `Context.Service`, `Context.Reference` and middleware key, and every block that
   takes a record is named through the composer. A literal key, and an `identifier` key in any record, are
   refused. A `Domain.RequestContext` key keeps the three-part literal it has today.
6. *Descriptions.* A class's or an error's record is a plain one with a `description` that is a string literal and
   not empty. A check's record is plain too, with no name.
7. *Places.* Each verb in its place, and `$I.annotate` the last naming step of its pipe: only the steps measured
   to keep a name may follow it (`S.brand`, a default, `S.annotateKey`, `S.annotateEncoded`, `withStatics`,
   `S.toTaggedUnion`).
8. *Self.* A middleware's `Service` has its own class as its first type argument, which the language service does
   not check.

The fix (`--write`) rewrites what needs no judgement: today's composer calls, hand-written identifiers, bare block
records, the import, and `identity.ts` itself, in `src` and, in its tests mode, in `test/`. It never chooses a name
and never writes a description. A finding it leaves prints the line to write.

**The order.**

1. *The package.* A new owned package made with `create-package` under the provisional name `@beep/identity-next`
   holds `Identity.ts` and its tests, read by every law from its first commit. The standard
   `docs/standards/identity.md` is written. Nothing uses the package yet.
2. *The law, the fix and the first package.* The check, the fix and a census land as commands of the repository's
   CLI, written to the decisions (the experiment's prototypes predate the last three rounds of them). Every owned workspace that
   lacks the dependency gains it in one lockfile change. The tools that match today's method names by text learn
   the new ones. `create-package` writes the new `identity.ts`. The app's OpenAPI shortening takes both forms of
   component name. The documents and skill references that teach the old composer or a literal key are rewritten.
   The kernel is converted, and is the first covered package: the law covers a package once its `identity.ts` is
   made with the new composer, so there is no shared list two sweeps both edit.
3. *The sweeps*, one package a pull request: run the fix over `src` and `test/`, run the formatter, settle the
   names given twice and the names that differ, write the missing descriptions, update every test in the
   repository that asserts one of the package's identifiers, type-check and run the package's tests. The eleven
   that leave nothing to settle go first, then the rest by the work left for a person; the CLI gets its own
   `identity.ts` in place of the registry 161 of its files import.
4. *The close.* The vendored `@beep/identity` is deleted from the repository and from the vendor sync, and the
   provisional package takes its name. `Curie` and `VocabShape` move to `@beep/vocabulary`; `defect` moves to
   `@beep/utils`. The vendored schema and utils are put on the new API by 16 recorded source patches. The law's
   rule about covered packages is deleted, so it reads every owned workspace and refuses one that declares
   something without an `identity.ts`. The experiment is graduated.

## Rabbit holes

- **Names given twice** are settled after the fix has written them: the law reports a repeat only once the names
  exist. Catalog-domain has 16; each takes a prefix on the written literal (`$I.id("ItemState")` for `class State`
  of `Item.state.ts`), and no class is renamed.
- **The fix lays nothing out.** About half the files it changes need `bun run format` after it, and it had to
  learn to put its step into an existing `.pipe` to avoid a pipe-chain diagnostic. A type error the fix causes is
  repaired in the fix, in its own pull request, never by hand in a sweep.
- **Tests use the composer too.** 33 test files import their package's old composer and 136 lines call it; the
  fix converts them as it converts `src`, though the law reads `src` only. Tests in other packages assert a swept
  package's identifiers (`apps/inventory/test/server/RefusalLines.test.ts` reads the kernel's), so a sweep
  searches the whole repository for its old root.
- **Custom annotation keys are declared.** The composer checks a record's keys, so the keys the ontology pointers
  spread into composer records (`term`, `path`, `noTerm`; 7 records today, 25 spreads in all) are added to Effect's
  annotations by augmentation in `@beep/vocabulary`, beside the pointer's own type. An augmentation is global: a
  wrong type there breaks files far away.
- **A schema with its own codec keys.** Five declared schemas carry `toCodecArbitrary` or `toEquivalence` beside a
  hand-written identifier today. They keep those keys and take the name through `$I.annotate`, whose record knows
  a declaration's keys.
- **A recursive schema** needs the data-first form and a declared type, or the compiler reports TS7022.
- **The lockfile.** Ten workspaces do not depend on the identity package today. Step 2 adds the dependency to all
  of them at once, so no sweep edits `bun.lock`.
- **The vendored tests.** Schema and utils copy tests from upstream byte for byte. Any that assert an identifier
  need a recorded rewrite at the close, beside the 16 source patches.
- **Other sessions** add declarations to a package while the sweep runs. A covered package refuses them at once;
  an uncovered one is swept from `main` as it then is, never from an earlier run of the fix.
- **Other goals move the same files.** `goals/ui-grammar` step 12 moves catalog-web's files into module folders,
  and `goals/public-surface` holds catalog-web pull requests until then; `goals/root-scripts` is rewriting the
  CLI's command files. Catalog-web's sweep and the CLI's wait for those steps.
- **The app has two source trees under one name.** `apps/inventory/src` and `apps/inventory/cli/src` are both
  `@inventory/app`, so they share one composer in `apps/inventory/src/internal/identity.ts` (added to the three
  type-check projects' includes) and one set of names. Whether the boundaries law lets `cli/src` import it was not
  checked.
- **What the law's prototype did not see**: seven exported schemas in five forms, and 14 schemas held in 11
  exported objects. The law is given a wider reader, and each sweep compares the census with a count made by a
  search before it starts.
- **Text that changes for a reader**: an error's `.name` and the log's `error.type` become the full identifier for
  the 52 of the 75 `@inventory/*` errors with no identifier today; a failed decode says `Expected @inventory/...`.
  The form package puts a decode's message on a field, so a test there holds that no form message carries an
  identifier. Whether anything outside the repository reads `error.type` was not checked.

## No-gos

- No term identity: no IRI, CURIE, authority or registry, here or in a new package.
- No makers (`$I.Class`): Effect's constructors stay at the call site.
- No change to a block's name literal, a stream id, a Durable Object name, a verify lock or the two `CurrentActor`
  keys.
- No name from the composer for a span, a metric, a `Config` key, an endpoint, a struct field, a brand, an atom or
  a Cloudflare resource. The standard lists them, so the law is not read as a list of what it skipped.
- No test, story or fixture read by the law.
- No ledger of findings and no named exceptions.
- Schema and utils stay vendored. Nothing is ported to beep-effect by this goal.

## Map

Goal `identity`. Its first vertical slice is steps 1 and 2 of the order: the package, the law with its fix, and
the kernel converted and held, with the OpenAPI document still clean. Later, when beep-effect takes the redesign:
all three kit packages are vendored again and the patches deleted.

| Part | Existing code or NET-NEW |
| --- | --- |
| The package | NET-NEW owned package `@beep/identity-next` from `bun run beep create-package`, holding `Identity.ts` and the tests of `scratchpad/experiments/identity/` that need only Effect (`scenarios.ts`, `scenarios.test.ts`, `types.test-d.ts`); the `LiteralKit` and block scenarios go to a package that already depends on `@beep/schema` and the domain library, since schema will depend on this package; `ledgers/unsafe-asserts.json` with its one entry |
| The law | NET-NEW `Laws/Identity.check.ts` and `Laws/internal/identityCode.ts`, on the pattern of `Laws/Waits.check.ts`, `internal/listed.ts`, `internal/blocksCode.ts` and `internal/shapesCode.ts`; the prototype is `scratchpad/experiments/identity/law/` |
| The fix and the census | NET-NEW on the same command, as `laws imports --write` is; the prototype is `scratchpad/experiments/identity/law-fix/` |
| Tools that match method names | `Laws/internal/shapesCode.ts:633-637`, `SchemaIdioms/SchemaIdiomHints.rules.ts:97`, `Laws/ShapeRules.check.ts:301` (a message that tells writers `$I.annoteSchema`), `Laws/internal/ontologyTermsCode.ts:356-364`, `Laws/internal/internalsCode.ts`, and their tests ([research 01](research/01-composer-usage.md), "Laws read the method names", and [05](research/05-enforcement-machinery.md)) |
| The generator | `packages/tooling/tool/cli/src/commands/CreatePackage/CreatePackage.data.ts` (the composer line and the first test it writes), `CreatePackage.rules.ts`, `CreatePackage.schema.ts` (the four-word limit on a name, which the old composer needed) and their four tests |
| The OpenAPI names | `apps/inventory/src/api/v1/Document.rules.ts`, `apps/inventory/test/server/Security.test.ts` |
| The pointer's keys | `packages/foundation/modeling/vocabulary/src/Pointer.ts`, `packages/kernel/src/Terms.rules.ts` |
| The sweeps | every owned workspace's `src` and `test`; the per-package table of `law-fix/MEASURE.md` |
| The close | `packages/foundation/modeling/identity` deleted whole; `VendorSubset.data.ts` (`packages`, `entries`, `tests`, `testRewrites`, `sourcePatches`, `allowedOutside`); `@beep/utils`'s `vendor.json` (a `local` `src/Defect.ts`) and `@beep/schema`'s and `@beep/utils`'s own `src/internal/identity.ts`; `Laws/Throw.check.ts` (`kitDefectFile`), `Throw.test.ts`, `Try.test.ts`; `.oxlintrc.assertions.jsonc`, `.fallowrc.jsonc`, config-sync |
| The words | NET-NEW `docs/standards/identity.md`; `docs/standards/schema-first.md`, `schema-first-development-prompt.md`, `internals.md`, `imports.md`, `effect-imports.md`, `new-packages.md`, `no-throw.md`, `shapes.md`, `engineering.md`; `docs/laws.md`, `docs/building.md`, `docs/patterns.md`, `docs/architecture.md`, `docs/qa/QA.md`, `README.md`; the references of the `schema-first-development`, `effect-first-development` and `crispen` skills under `.agents/skills/` (never a copied `SKILL.md`) |

## Settled without a question

Each follows from a decision or a measurement, and is said here so the signature covers it.

- The composer is exported as `$I` in every package, and imported by relative path.
- Both forms of a two-value verb exist, as the dual law asks, and the identity law reads the name in either.
- A workspace needs `src/internal/identity.ts` when its `src` declares a schema, a service or a block, as
  [the decision](decisions/2026-12-03-every-owned-workspace-has-identity-ts.md) says: test-throw, unsafe-assert
  and the identity package itself declare none and need none.
- A tagged error's or tagged class's tag is its class's name: none of the 119 differ today.
- A middleware's `Self` is held by the law (rule 8): the proof round found that nothing refuses a wrong one.
- The one schema class built inside a function (`packages/catalog/host/src/Answerer.adapter.ts`, over a generic
  codec) stays where it is: its struct takes `$I.annotate("AiAnswer", ...)` in place of the hand-written
  identifier, and the law reads a declaration at any depth.
- A declared schema that carries its own codec keys is named by `$I.annotate`, like every other plain schema.
- A brand's own literal is left alone: a brand is a type tag.
- All 106 blocks take `$I.named`, though only the 55 events and rejections pass the name on to a schema: one rule
  for every block.
- The log's `error.type` keeps Effect's `.name`, so it becomes the full identifier.
- The language service's `deterministicKeys` setting is left as it is: no literal key remains in `src`, and it
  still holds the literal keys of tests and scratch experiments.
- `goals/public-surface` goes on as planned; this goal rewrites its sentence about `identity.ts` in
  `docs/standards/internals.md`.
