---
type: Brief
title: Brief
description: "A one-file identity package with three verbs, one composer line in every owned workspace, and a law with an autofix that holds every schema, service key and model block to it, reached package by package."
---

# Brief

## Problem

Benjamin's words are in [CAPTURE.md](CAPTURE.md). Three things are wrong, each measured.

- **The package does not fit how it is used.** A package's composer is one line in `src/internal/identity.ts`, and
  that line reads `Id.make("inventory").$InventoryId.compose("access").$AccessId.compose("web").$WebId`. Callers
  use 8 of the composer's 22 members. 8,206 of the package's 11,942 source lines (terms, IRIs, a registry) have no
  importer here ([research 01](research/01-composer-usage.md)). An identifier has a hand-typed middle segment,
  `@beep/inventory/kernel/Storage/StorageUnavailable`, and 185 of the 420 segments do not name their file.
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
one that closes. Eleven of the sweeps are the fix and the formatter and nothing else, an hour or two each. The CLI
(162 files) and catalog-domain (233 files) are a day each. A sweep that runs past a day is reported and the rest
wait. The numbers behind each are in `scratchpad/experiments/identity/law-fix/MEASURE.md`; only two packages were
type-checked after the fix, so a sweep may find more than its row says.

## Sketch

**The package.** One file, about 300 lines with its comments, as it stands in
`scratchpad/experiments/identity/Identity.ts` with 157 tests around it:

```ts
// src/internal/identity.ts: the whole file's code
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
with its reason in the message: a package name that is not an npm name, a name that is not one PascalCase literal,
a missing or empty description, a key neither Effect nor the domain library knows, an `identifier` of the caller's
own, and `annotate` on a class. The composer adds no title and has no registry, IRI or authority.

**The law**, `identity:check`, reads `src` of every covered package with oxc-parser and needs no types:

1. `src/internal/identity.ts` is the one statement above, its literal equal to `package.json`'s name. Nothing else
   calls `Identity.make`, imports another package's composer, or uses `$I` other than as `$I.id(`, `$I.annotate(`,
   `$I.named(` or the first argument of a factory.
2. A name is a string literal in the verb's fixed place.
3. A name ends with the name of what it names, first letter capital, and is given once in the package. A block's
   name is its own literal; a `Domain.Decision`'s is its class.
4. Every schema class, every schema another file can reach (an `export const`, or a member of an exported object),
   every `Context.Service`, `Context.Reference` and middleware key, and every block that takes a record is named
   through the composer. A literal key, and an `identifier` key in any record, are refused. A
   `Domain.RequestContext` key is held to the literal it has today.
5. A class's or an error's record is a plain one with a `description` that is a string literal and not empty. A
   check's record is plain too, with no name.
6. `$I.annotate` is the last naming step of its pipe: only the steps measured to keep a name may follow it
   (`S.brand`, a default, `S.annotateKey`, `S.annotateEncoded`, `withStatics`, `S.toTaggedUnion`).
7. A middleware's `Service` has its own class as its first type argument, which the language service does not
   check.

`identity:fix` rewrites what needs no judgement: today's composer calls, hand-written identifiers, bare block
records, the import, and `identity.ts` itself. It never chooses a name and never writes a description. A finding
it leaves prints the line to write.

**The order.**

1. *The package.* `Identity.ts` and its tests move from the experiment into `@beep/identity` as an owned file
   beside the vendored ones (the vendor record already allows a package local files; it learns a local export),
   offered as `@beep/identity/Identity`. The standard `docs/standards/identity.md` is written. Nothing uses it yet.
2. *The law, the fix and the first package.* `identity:check`, `identity:fix` and a census command land in the
   repository's CLI, written to the decisions (the experiment's prototypes predate four of them). The tools that
   match today's method names by text learn the new ones. `create-package` writes the new `identity.ts`. The app's
   OpenAPI shortening takes both forms of component name. The kernel is converted, and is the first covered
   package: the law covers a package once its `identity.ts` is made with the new composer, so there is no shared
   list two sweeps both edit.
3. *The sweeps*, one package a pull request: settle the names given twice, run the fix, run the formatter, write
   the missing descriptions from each declaration's own doc comment, settle the names that differ, update the
   tests that assert an identifier. The eleven that need no person go first, then by size; the CLI gets its own
   `identity.ts` in place of the registry 163 of its files import.
4. *The close.* `@beep/identity` leaves the vendor sync: the old composer, the RDF half and the registry are
   deleted, `Curie` and `VocabShape` move to `@beep/vocabulary`, the vendored schema and utils are rewritten to
   the new API by 13 recorded source patches, the law reads every owned workspace and requires `identity.ts` in
   each, and the experiment is graduated.

## Rabbit holes

- **Names given twice** are settled before the fix runs in a package: the law reports them only once the names
  are written, and the fix would write a collision. Catalog-domain has 16.
- **The fix lays nothing out.** About half the files it changes need `bun run format` after it, and it had to
  learn to put its step into an existing `.pipe` to avoid a pipe-chain diagnostic.
- **Custom annotation keys are declared.** The composer checks a record's keys, so the `term` key the ontology
  pointers spread into 33 records is added to Effect's annotations by augmentation in `@beep/vocabulary`, beside
  the pointer's own type. An augmentation is global: a wrong type there breaks files far away.
- **A recursive schema** needs the data-first form and a declared type, or the compiler reports TS7022.
- **The vendored tests.** Schema and utils copy tests from upstream byte for byte. Any that assert an identifier
  need a recorded rewrite at the close, beside the 13 source patches.
- **Other sessions** add declarations to a package while the sweep runs. A covered package refuses them at once;
  an uncovered one is swept from `main` as it then is, never from an earlier run of the fix.
- **The app has two source trees under one name.** `apps/inventory/src` and `apps/inventory/cli/src` are both
  `@inventory/app`, so they share one composer in `apps/inventory/src/internal/identity.ts` (added to the three
  type-check projects' includes) and one set of names.
- **What the law's prototype did not see**: five forms of exported schema and schemas held in exported objects.
  The law is given a wider reader, and the census command's count is compared with a grep before each sweep.
- **Text that changes for a reader**: an error's `.name` and the log's `error.type` become the full identifier for
  the 52 errors with none today; a failed decode says `Expected @inventory/...`. Whether anything outside the
  repository reads either was not checked.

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
| The package | NET-NEW `packages/foundation/modeling/identity/src/Identity.ts` and its tests, from `scratchpad/experiments/identity/Identity.ts`, `scenarios.test.ts`, `types.test-d.ts` |
| A local file and export in a vendored package | `packages/tooling/tool/cli/src/commands/Vendor/VendorSubset.data.ts`, `VendorCheck.check.ts` (`local` exists for a test file today) |
| The law | NET-NEW `Laws/Identity.check.ts` and `Laws/internal/identityCode.ts`, on the pattern of `Laws/Waits.check.ts`, `internal/listed.ts`, `internal/blocksCode.ts` and `internal/shapesCode.ts`; the prototype is `scratchpad/experiments/identity/law/` |
| The fix and the census | NET-NEW commands on the CLI's `bin.main.ts`, on the pattern of `imports:fix`; the prototype is `scratchpad/experiments/identity/law-fix/` |
| Tools that match method names | `Laws/internal/shapesCode.ts`, `SchemaIdioms`' hint rules, `Laws/ShapeRules.check.ts`, `Laws/internal/ontologyTermsCode.ts`, `Laws/internal/internalsCode.ts`, and their tests ([research 05](research/05-enforcement-machinery.md) and [08](research/08-the-proof-round.md) list the lines) |
| The generator | `packages/tooling/tool/cli/src/commands/CreatePackage/CreatePackage.data.ts`, `CreatePackage.rules.ts` and their test |
| The OpenAPI names | `apps/inventory/src/api/v1/Document.rules.ts`, `apps/inventory/test/server/Security.test.ts` |
| The pointer's key | `packages/foundation/modeling/vocabulary/src/Pointer.ts`, `packages/kernel/src/Terms.rules.ts` |
| The sweeps | every owned workspace's `src`; the per-package table of `law-fix/MEASURE.md` |
| The close | `packages/foundation/modeling/identity/vendor.json`, `src/Id.ts`, `src/packages.ts` and the RDF modules; `VendorSubset.data.ts` (`sourcePatches`, test rewrites) |
| The words | NET-NEW `docs/standards/identity.md`; `docs/standards/schema-first.md`, `internals.md` (PS-14), `imports.md`, `new-packages.md`, `no-throw.md`; `docs/laws.md`; `docs/architecture.md` |

## Settled without a question

Each follows from a decision or a measurement, and is said here so the signature covers it.

- The composer is exported as `$I` in every package, and imported by relative path.
- Both forms of a two-value verb exist, as the dual law asks, and the identity law reads the name in either.
- A schema held in an exported object counts as reachable and is named (14 today, in 11 objects).
- The one schema class built inside a function (`packages/catalog/host/src/Answerer.adapter.ts`) is hoisted.
- A brand's own literal is left alone: a brand is a type tag.
- A schema's wire side may repeat its schema's name, the one exception to "once in a package" (2 today).
- All 106 blocks take `$I.named`, though only the 55 events and rejections pass the name on to a schema: one rule
  for every block.
- A missing description is written by the sweep from the declaration's doc comment and listed in its pull request.
- The log's `error.type` keeps Effect's `.name`, so it becomes the full identifier.
- The language service's `deterministicKeys` setting is left as it is: it reads literals, and none remain.
- `goals/public-surface` goes on as planned; this goal rewrites PS-14's sentence about `identity.ts`. Catalog-web's
  sweep waits on that goal's hold on catalog-web pull requests.
