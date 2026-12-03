---
type: Goal
title: "Identity"
description: "A one-file identity package with three verbs, one composer line in every owned workspace, and a law with an autofix that holds every schema class, reachable schema, service key and model block to it."
status: active
from: explorations/identity
---

# Identity

Every package names its declarations through one composer, `export const $I = Identity.make("<its npm name>")` in
`src/internal/identity.ts`, and a law holds that it does. The
[brief](../../explorations/identity/BRIEF.md) holds the sketch and the rabbit holes;
[research 08](../../explorations/identity/research/08-the-proof-round.md) holds what was measured on the design,
and the design itself is tested code in `scratchpad/experiments/identity/` until step 1 moves it. [PLAN.md](PLAN.md)
has the steps.

## Objective

1. `@beep/identity` is an owned package of one source file, `Identity.ts`: `make`, and a composer with
   `packageName`, `id`, `annotate` and `named`. The old composer, the RDF half and the registry are gone.
2. Every owned workspace has `src/internal/identity.ts`, one statement whose literal is its `package.json` name.
3. Every schema class, every schema another file can reach, every `Context.Service`, `Context.Reference` and
   middleware key, and every model block that takes a record takes its name from that composer. An identifier is
   `<package>/<Name>`.
4. `identity:check`, in `bun run check`, refuses anything else in `src`, and `identity:fix` writes what needs no
   judgement.
5. A new package starts with the composer line, written by `create-package`.

## Non-goals

- Term identity: an IRI, a CURIE, an authority, a registry.
- Makers that wrap Effect's constructors.
- A name from the composer for a span, a metric, a `Config` key, an endpoint, a struct field, a brand, an atom or a
  Cloudflare resource.
- Reading tests, stories or fixtures.
- Un-vendoring `@beep/schema` or `@beep/utils`, or porting the design to beep-effect.
- Any change a person sees on a screen.

## Constraints

- **Nothing stored or sent moves.** A block's name literal, a stream id, a Durable Object name, every verify lock
  and the two `CurrentActor` keys are byte for byte what they were. A test pins the two keys; the locks are
  compared across each sweep that touches a model.
- **Effect's constructors stay at the call site**, so the language service keeps checking `Self` and the brand.
- **The law is syntactic**: oxc-parser over one file, with the package's name and folder and the names already
  seen in the package. No types. It reads `src`, and a package is the nearest `package.json`, so
  `apps/inventory/src` and `apps/inventory/cli/src` are one.
- **No ledger and no named exception.** While the sweep runs the law covers a package once its `identity.ts` is
  made with the new composer; that rule is deleted at the close, when it reads every owned workspace.
- **The fix never chooses a name and never writes a description.** Names given twice in a package are settled
  before it runs there. The formatter runs after it.
- **A description a sweep writes** comes from the declaration's own doc comment and is listed in the pull
  request's body.
- **One package a sweep**, each from `main` as it then is. A sweep that touches a model package runs that
  package's proof and diffs its lock.
- **Anything run is a command** on the CLI that owns it (`docs/standards/commands-only.md`): the check, the fix
  and the census.
- The package is written to every law from its first line: no `throw`, no cast beyond the one the copy of statics
  needs and says, both forms of each two-value function.

## The rules the law holds

1. **The file.** `src/internal/identity.ts` is `export const $I = Identity.make("<literal>")`, the literal equal
   to `package.json`'s name. Nothing else calls `Identity.make`; no file imports another package's composer; `$I`
   appears only as `$I.id(`, `$I.annotate(`, `$I.named(` or the first argument of a factory, never aliased,
   destructured or re-exported. The composer's import is recognised by resolving its path.
2. **The literal.** A name is a string literal in the verb's fixed place, in either form of the verb.
3. **What it says.** A name ends with the name of the class or const it names, first letter capital. A tagged
   error's or tagged class's tag is its class's name. A block's name is its own literal first argument; a
   `Domain.Decision`'s is its class. A factory called with `$I` and a literal names the const it is bound to.
4. **Once.** No two declarations of a package share a name, except a schema's wire side
   (`S.annotateEncoded($I.named(...))`), which may repeat its schema's.
5. **Everything.** Each schema class (`S.Class`, `S.TaggedError`, `S.TaggedClass`, `S.Error`, `S.Opaque`,
   `.extend`), each schema reachable from another file (an `export const`, a member of an exported object, a
   namespace member, a default export), each `Context.Service`, `Context.Reference`, `HttpApiMiddleware.Service`
   and `RpcMiddleware.Service` key, and each `@alchemy.run/domain` block that takes a record is named through the
   composer. A string-literal key and an `identifier` key in any record are refused. `Domain.Relation` takes no
   name. A `Domain.RequestContext` key is the literal it has today.
6. **Descriptions.** A class's or an error's record is a plain record with a `description` that is a string
   literal and not empty. A check's record (`S.makeFilter`, `S.is*`) is plain and has no name.
7. **Places.** `$I.id` is an identifier argument, never a tag. `$I.named` is a block's last argument or the
   argument of `S.annotateEncoded`, never a class's or an error's record, a check's, or Effect's own `.annotate`.
   `$I.annotate` is the last naming step of its pipe: after it only `S.brand`, a constructor or decoding default,
   `S.annotateKey`, `S.annotateEncoded`, `withStatics` and `S.toTaggedUnion` may follow, and one schema has one.
8. **Self.** A middleware's `Service` has its own class as its first type argument.

Each finding prints the file, the line, the rule and the line to write instead.

## Acceptance

- [ ] `packages/foundation/modeling/identity` has no `vendor.json`, and its `src` holds `Identity.ts` (and an
      `index.ts` if the package shape asks for one) and nothing else: `ls` and `bun run beep vendor check`.
- [ ] The package's tests pass and hold every refusal with its reason: `bun run test` in the package; its type
      tests are read by the type-check.
- [ ] `git ls-files 'apps/**/internal/identity.ts' 'packages/**/src/internal/identity.ts'` names one file for each
      owned workspace, and each is the one statement.
- [ ] `bun run check` runs `identity:check` over every owned workspace with no rule about which packages are
      covered: the law's source has none.
- [ ] The census command prints, for every owned workspace, 0 declarations named by a literal, 0 not named, 0
      named through the old composer, and 0 blocks with a bare record.
- [ ] `rg 'annoteSchema|annoteError|annoteKey|\.annote\(|\.compose\(' apps packages -g '*.ts'` finds nothing
      outside the law's own fixtures.
- [ ] Each rule refuses: for rules 1 to 8, a fixture in the law's test, and one shown by hand (an unnamed
      exported schema added to `packages/kernel`, the sentence `bun run check` prints read back in the pull
      request).
- [ ] `bun run identity:fix` on a clean tree changes no file.
- [ ] `bun run beep create-package` writes the composer line and its test passes: the generator's own test.
- [ ] The two `CurrentActor` keys are what they were: a test in each of `packages/catalog/domain` and
      `packages/usage/domain` asserts the literal.
- [ ] `git diff <goal's first commit>..HEAD -- '**/*.lock.json'` shows no verify lock changed by a sweep.
- [ ] The app's OpenAPI document has no component whose name starts with `_`:
      `apps/inventory/test/server/Security.test.ts`.
- [ ] `bun run beep vendor check` passes with the source patches that put `@beep/schema` and `@beep/utils` on the
      new API, each with its reason.
- [ ] `docs/standards/identity.md` states the three verbs, the eight rules and the list of what the composer does
      not name; `docs/laws.md`, `schema-first.md`, `internals.md` (PS-14), `imports.md`, `new-packages.md` and
      `docs/architecture.md` agree with it: `bun run docs:check`.
- [ ] The experiment is graduated: `bun run scratch:list` no longer names `identity`.

## Decisions

All in [explorations/identity/decisions](../../explorations/identity/decisions/), 2026-12-03:

- [An identifier starts with the package's npm name](../../explorations/identity/decisions/2026-12-03-an-identifier-starts-with-the-packages-npm-name.md)
- [An identifier is the package and a name](../../explorations/identity/decisions/2026-12-03-an-identifier-is-the-package-and-a-name.md)
- [Every owned workspace has identity.ts](../../explorations/identity/decisions/2026-12-03-every-owned-workspace-has-identity-ts.md)
- [The RDF half is dropped](../../explorations/identity/decisions/2026-12-03-the-rdf-half-is-dropped.md)
- [The vendored schema and utils are patched in the sync](../../explorations/identity/decisions/2026-12-03-the-vendored-schema-and-utils-are-patched-in-the-sync.md)
- [Classes and exports take their name from the composer](../../explorations/identity/decisions/2026-12-03-classes-and-exports-take-their-name-from-the-composer.md)
- [The law covers a package from its sweep](../../explorations/identity/decisions/2026-12-03-the-law-covers-a-package-from-its-sweep.md)
- [A description is required by the type](../../explorations/identity/decisions/2026-12-03-a-description-is-required-by-the-type.md)
- [Three verbs on the composer](../../explorations/identity/decisions/2026-12-03-three-verbs-on-the-composer.md)
- [A class's or an error's record is plain, and the law holds its description](../../explorations/identity/decisions/2026-12-03-a-class-or-error-record-is-plain-and-the-law-holds-its-description.md),
  which amends the eighth
- [The law reads src only](../../explorations/identity/decisions/2026-12-03-the-law-reads-src-only.md)
- [The composer adds no title](../../explorations/identity/decisions/2026-12-03-the-composer-adds-no-title.md)
- [A repeated name ends with its declaration's name](../../explorations/identity/decisions/2026-12-03-a-repeated-name-ends-with-its-declarations-name.md)
- [A check carries a plain record and no name](../../explorations/identity/decisions/2026-12-03-a-check-carries-a-plain-record-and-no-name.md),
  which amends the ninth
- [A request context keeps its key](../../explorations/identity/decisions/2026-12-03-a-request-context-keeps-its-key.md)
- [A name is PascalCase by the type](../../explorations/identity/decisions/2026-12-03-a-name-is-pascal-case-by-the-type.md)
