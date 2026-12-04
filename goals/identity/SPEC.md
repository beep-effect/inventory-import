---
type: Goal
title: "Identity"
description: "A one-file identity package with three verbs, one composer line in every package that declares something, and a law with an autofix that holds every schema class, reachable schema, service key and model block to it."
status: active
from: explorations/identity
---

# Identity

Every package names its declarations through one composer, `export const $I = Identity.make("<its npm name>")` in
`src/internal/identity.ts`, and a law holds that it does. The
[brief](../../explorations/identity/BRIEF.md) holds the sketch and the rabbit holes;
[research 08](../../explorations/identity/research/08-the-proof-round.md) holds what was measured on the design,
and the owned implementation is in [Identity.ts](../../packages/foundation/modeling/identity/src/Identity.ts).
[PLAN.md](PLAN.md) has the steps.

## Objective

1. `@beep/identity` is an owned package of one source file, `Identity.ts`: `make`, and a composer with
   `packageName`, `id`, `annotate` and `named`. The old composer, the RDF half and the registry are gone. Until
   the close the package is built and used under the provisional name `@beep/identity-next`.
2. Every owned workspace whose `src` declares a schema, a service or a block has `src/internal/identity.ts`: one
   import and one statement, whose literal is the workspace's `package.json` name.
3. Every schema class, every schema another file can reach, every `Context.Service`, `Context.Reference` and
   middleware key, and every model block that takes a record takes its name from that composer. An identifier is
   `<package>/<Name>`.
4. The identity law, in `bun run check`, refuses anything else in `src`, and its fix writes what needs no
   judgement.
5. A new package starts with the composer line, written by `create-package`.

## Non-goals

- Term identity: an IRI, a CURIE, an authority, a registry.
- Makers that wrap Effect's constructors.
- A name from the composer for a span, a metric, a `Config` key, an endpoint, a struct field, a brand, an atom or a
  Cloudflare resource.
- A law that reads tests, stories or fixtures. (The fix converts a test's calls of the old composer; the law
  requires nothing of a test.)
- Un-vendoring `@beep/schema` or `@beep/utils`, or porting the design to beep-effect.
- Any change a person sees on a screen.

## Constraints

- **Nothing stored or sent moves.** A block's name literal, a stream id, a Durable Object name, every verify lock
  and the two `CurrentActor` keys are byte for byte what they were. A test pins the two keys; a sweep that touches
  a model package diffs that package's lock against `main`.
- **Effect's constructors stay at the call site**, so the language service keeps checking `Self` and the brand.
- **The law is syntactic**: oxc-parser over one file, with the package's name and folder and the names already
  seen in the package. No types. It reads `src`, and a package is the nearest `package.json`, so
  `apps/inventory/src` and `apps/inventory/cli/src` are one.
- **No ledger and no named exception.** While the sweep runs the law covers a package once its `identity.ts` is
  made with the new composer; that rule is deleted at the close, when it reads every owned workspace.
- **The fix never chooses a name and never writes a description.** The formatter runs after it. A type error the
  fix causes is repaired in the fix, in its own pull request.
- **A description a sweep writes** is the first sentence of the declaration's doc comment, or, where there is
  none, one sentence from its fields and callers; the pull request's body lists both kinds, the second under its
  own heading.
- **One package a sweep**, each from `main` as it then is. A sweep converts the package's tests with the fix's
  tests mode, updates every test in the repository that asserts one of its identifiers, type-checks and runs the
  package's tests.
- **A sweep does not edit `PLAN.md`** (the plan law lets a branch with code change only status cells, and two
  sweeps would conflict on neighbouring rows): it adds `history/<date>-<package>.md`, and the plan's owner sets
  the cells in a pull request of Markdown only.
- **Anything run is a command** on the repository's CLI (`docs/standards/commands-only.md`):
  `bun run beep laws identity` is the check, with `--write` for the fix (as `laws imports --write` is), `--tests`
  for the fix's tests mode and `--census` for the count. The check is a task of the tooling package's
  `turbo.json`, as the other laws are. A root script is added only if `goals/root-scripts`'s list allows it.
- **The package is written to every law from its first line**: no `throw`, both forms of each function of two
  values, and no `as`. Its one compiler claim is `unsafeAssert` with one entry in its `ledgers/unsafe-asserts.json`,
  which [Benjamin approved](../../explorations/identity/decisions/2026-12-03-annotates-one-claim-is-an-unsafe-assert.md).

## The rules the law holds

1. **The file.** `src/internal/identity.ts` is one import of the identity package and
   `export const $I = Identity.make("<literal>")`, the literal equal to `package.json`'s name. Nothing else calls
   `Identity.make`; no file imports another package's composer; `$I` appears only as `$I.id(`, `$I.annotate(`,
   `$I.named(` or the first argument of a factory, never aliased, destructured or re-exported. The composer's
   import is recognised by resolving its path. A workspace whose `src` declares anything rule 5 names, and has no
   such file, is refused.
2. **The literal.** A name is a string literal in the verb's fixed place, in either form of the verb.
3. **What it says.** A name is the name of the class or const it names, first letter capital. Where another
   declaration of the package already has that name, it ends with it behind a prefix the writer chooses
   (`$I.id("ItemState")` for `class State`). A tagged error's or tagged class's tag is its class's name, written
   as a literal. A block's name is its own literal first argument; a `Domain.Decision`'s is its class. A factory
   called with `$I` and a literal names the const it is bound to.
4. **Once.** No two declarations of a package share a name, except a schema's wire side
   (`S.annotateEncoded($I.named(...))`), which may repeat the name of the schema it sits on.
5. **Everything.** Each schema class (`S.Class`, `S.TaggedError`, `S.TaggedClass`, `S.Error`, `S.Opaque`,
   `Model.Class`, `.extend`) at any depth, each schema reachable from another file (an `export const`, a member of
   an exported object, a namespace member, a default export), each `Context.Service`, `Context.Reference`,
   `HttpApiMiddleware.Service` and `RpcMiddleware.Service` key, and each `@alchemy.run/domain` block that takes a
   record is named through the composer. A string-literal key and an `identifier` key in any record are refused.
   `Domain.Relation` takes no name. A `Domain.RequestContext` key is a string literal of three parts,
   `<package.json name>/<Segment>/<ClassName>`, as the two are today: the composer does not write it.
6. **Descriptions.** A class's or an error's record is a plain record with a `description` that is a string
   literal and not empty. A check's record (`S.makeFilter`, `S.is*`) is plain and has no name.
7. **Places.** `$I.id` is an identifier argument, never a tag. `$I.named` is a block's last argument or the
   argument of `S.annotateEncoded`, never a class's or an error's record, a check's, or Effect's own `.annotate`.
   `$I.annotate` is the last naming step of its pipe: after it only `S.brand`, a constructor or decoding default,
   `S.annotateKey`, `S.annotateEncoded`, `withStatics` and `S.toTaggedUnion` may follow, and one schema has one.
8. **Self.** A middleware's `Service` has its own class as its first type argument.

Each finding prints the file, the line, the rule and the line to write instead.

## Acceptance

- [ ] `packages/foundation/modeling/identity` is an owned package named `@beep/identity` with no `vendor.json`.
      Its `src` holds `Identity.ts` (and an `index.ts` if the package shape asks for one) and nothing else, its
      `package.json` exports that module only, and no workspace is named `@beep/identity-next`: `ls`,
      `bun run beep vendor check`, `rg '@beep/identity-next' apps packages docs`.
- [ ] The package's tests pass and hold every refusal with its reason: `bun run test` in the package; its type
      tests are read by the type-check.
- [ ] `bun run check` passes with the package read as owned code by every law, and its
      `ledgers/unsafe-asserts.json` holds one entry.
- [ ] `bun run check` runs the identity law over every owned workspace with no rule about which packages are
      covered: the law's source has none.
- [ ] `bun run beep laws identity --census` prints, for every owned workspace, 0 declarations named by a literal,
      0 not named, 0 named through the old composer, 0 blocks with a bare record, and 0 workspaces that declare
      something without `src/internal/identity.ts`.
- [ ] No application or package declaration uses the former composer or its retired subpath imports.
      The census counts an old call and the fixer converts it in their tests. The pull request accounts
      for matches in the migration tool and its fixtures, as
      [Benjamin decided](../../explorations/identity/decisions/2026-12-03-keep-the-identity-fixers-migration-support.md).
- [ ] Each rule refuses: for rules 1 to 8, a fixture in the law's test, and one shown by hand (an unnamed
      exported schema added to `packages/kernel`, the sentence `bun run check` prints read back in the pull
      request).
- [ ] `bun run beep laws identity --write` on a clean tree changes no file.
- [ ] `bun run beep create-package` writes the composer line and a first test that passes: the generator's own
      test.
- [ ] The two `CurrentActor` keys are what they were: a test in each of `packages/catalog/domain` and
      `packages/usage/domain` asserts the literal.
- [ ] No sweep changed a verify lock: each sweep of `packages/catalog/domain` and `packages/usage/domain` shows in
      its pull request that `git diff origin/main...HEAD -- <the package's lock file>` printed nothing.
- [ ] The app's OpenAPI document has no component whose name starts with `_`:
      `apps/inventory/test/server/Security.test.ts`.
- [ ] No form message carries an identifier: a test in `packages/foundation/ui-system/form` decodes a value of
      the wrong type through a named schema and reads the field's message.
- [ ] `bun run beep vendor check` passes with the source patches that put `@beep/schema` and `@beep/utils` on the
      new API and on `@beep/utils/Defect`, each with its reason.
- [ ] `docs/standards/identity.md` states the three verbs, the eight rules and the list of what the composer does
      not name, and no document or skill reference under `docs/`, `README.md` or `.agents/skills/` shows the old
      composer or a literal key as the way to name a thing: `bun run beep docs check`, and a search of
      `docs/`, `README.md` and the locally maintained skill references for the retired package and method names.
- [ ] The scratchpad experiment is removed, as Benjamin asked: `scratchpad/experiments/identity/` does not exist,
      and `bun run beep scratch list` lists `identity` as graduated, not as open.

## Benjamin's

- Merging steps 1, 2 and 30: each hands back its pull request's address and waits for him. The sweeps merge
  through the gate when green at the pushed head (`bun run beep pr merge <n> --wait --head <sha>`), as
  [he decided](../../explorations/identity/decisions/2026-12-03-sweeps-merge-through-the-gate.md).
- Benjamin released the catalog-web sweep for the [final identity pull request](../../explorations/identity/decisions/2026-12-03-complete-catalog-web-in-the-final-identity-pr.md).
- Anything a sweep finds that no decision covers goes to him by dialog, and its answer is a decision file in the
  exploration's `decisions/`.

## Decisions

All in [explorations/identity/decisions](../../explorations/identity/decisions/), 2026-12-03:

- [An identifier starts with the package's npm name](../../explorations/identity/decisions/2026-12-03-an-identifier-starts-with-the-packages-npm-name.md)
- [An identifier is the package and a name](../../explorations/identity/decisions/2026-12-03-an-identifier-is-the-package-and-a-name.md)
- [Every owned workspace has identity.ts](../../explorations/identity/decisions/2026-12-03-every-owned-workspace-has-identity-ts.md)
- [The RDF half is dropped](../../explorations/identity/decisions/2026-12-03-the-rdf-half-is-dropped.md)
- [The vendored schema and utils are patched in the sync](../../explorations/identity/decisions/2026-12-03-the-vendored-schema-and-utils-are-patched-in-the-sync.md)
- [Classes and exports take their name from the composer](../../explorations/identity/decisions/2026-12-03-classes-and-exports-take-their-name-from-the-composer.md)
- [The law covers a package from its sweep](../../explorations/identity/decisions/2026-12-03-the-law-covers-a-package-from-its-sweep.md),
  amended by
  [the law covers a package by its identity.ts](../../explorations/identity/decisions/2026-12-03-the-law-covers-a-package-by-its-identity-ts.md)
- [A description is required by the type](../../explorations/identity/decisions/2026-12-03-a-description-is-required-by-the-type.md),
  amended by
  [a class's or an error's record is plain, and the law holds its description](../../explorations/identity/decisions/2026-12-03-a-class-or-error-record-is-plain-and-the-law-holds-its-description.md)
- [Three verbs on the composer](../../explorations/identity/decisions/2026-12-03-three-verbs-on-the-composer.md),
  amended by
  [a check carries a plain record and no name](../../explorations/identity/decisions/2026-12-03-a-check-carries-a-plain-record-and-no-name.md)
- [The law reads src only](../../explorations/identity/decisions/2026-12-03-the-law-reads-src-only.md)
- [The composer adds no title](../../explorations/identity/decisions/2026-12-03-the-composer-adds-no-title.md)
- [A repeated name ends with its declaration's name](../../explorations/identity/decisions/2026-12-03-a-repeated-name-ends-with-its-declarations-name.md)
- [A request context keeps its key](../../explorations/identity/decisions/2026-12-03-a-request-context-keeps-its-key.md)
- [A name is PascalCase by the type](../../explorations/identity/decisions/2026-12-03-a-name-is-pascal-case-by-the-type.md)
- [The new package is built under a provisional name](../../explorations/identity/decisions/2026-12-03-the-new-package-is-built-under-a-provisional-name.md)
- [annotate's one claim is an unsafeAssert](../../explorations/identity/decisions/2026-12-03-annotates-one-claim-is-an-unsafe-assert.md)
- [Tests use the package's composer](../../explorations/identity/decisions/2026-12-03-tests-use-the-packages-composer.md)
- [A schema another file can reach is an export](../../explorations/identity/decisions/2026-12-03-a-schema-another-file-can-reach-is-an-export.md)
- [A wire side may repeat its schema's name](../../explorations/identity/decisions/2026-12-03-a-wire-side-may-repeat-its-schemas-name.md)
- [defect moves to utils](../../explorations/identity/decisions/2026-12-03-defect-moves-to-utils.md)
- [A sweep writes a missing description](../../explorations/identity/decisions/2026-12-03-a-sweep-writes-a-missing-description.md)
- [The sweeps merge through the gate](../../explorations/identity/decisions/2026-12-03-sweeps-merge-through-the-gate.md)
- [The brief matches](../../explorations/identity/decisions/2026-12-03-the-identity-brief-matches.md)
