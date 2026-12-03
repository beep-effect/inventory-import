---
type: Research
title: "Lane 08: the chosen design proved on real files, a prototype of the law and three reviews"
description: "What nine agents found when the three-verb composer was used on real errors, services, schemas and blocks, the identity law was written as a pure function and run over every owned workspace with its autofix, and Identity.ts was attacked on its types, its run time and its reach."
from: explorations/identity
---

# Lane 08: the proof round

Run on branch `identity/exploration` on 2026-12-03, on the design at the root of
`scratchpad/experiments/identity/` as it stood after round three. Every lane wrote tests beside its claims; the
folders named here are in that experiment, and the review lanes' reproductions are in history at `f9724cf2`
(`review/types`, `review/runtime`, `review/reach`), removed once their fixes were folded into `Identity.ts`. The
census and the measurement were made at `7adebfed`, over 30 owned workspaces and 1,501 `src` files, the four
vendored kit packages and `packages/patches` left out.

## What held

- **Errors and services** (`rewrites/errors-and-services/`, 13 tests). Seven real files ported, four packages:
  `Storage.errors.ts`, the kernel's `Identity.middleware.ts`, `ImportStore.port.ts`, a `Context.Reference`,
  `D1.errors.ts` (a `cause`, a `message` getter, dual statics), the CLI's four bare errors and `App.service.ts`.
  Every field, static, getter and `ErrorReporter` override runs unchanged; each service still resolves through a
  Layer. The language service still refuses a wrong `Self` (TS377046) and a missing brand (TS377141) on a class
  named through `$I.id`.
- **Value schemas** (`rewrites/value-schemas/`). Eight real files: a `LiteralKit` with statics, tagged unions,
  brands, defaults, a transformation, a recursive schema, `S.Opaque` classes, an extended class. Each decodes and
  encodes what its original does and keeps the statics its callers use.
- **Blocks** (`rewrites/blocks/`, 13 tests). The `Group` aggregate with its two decisions, the verify template
  written with and without `$I.named`, and one block of each of the library's 18 kinds. `Prove.report` gives the
  same 9 rules, all proved, and `Prove.render` the same text byte for byte; the locks are identical; stream ids,
  Durable Object class names, service keys and decision names all come from the block's own literal and do not
  move. Sixteen kinds take a record and accept `$I.named`; `Relation` takes neither a name nor a record;
  `RequestContext` takes a key.
- **The law** (`law/`, 30 tests). A pure function over one file's syntax tree (oxc-parser), given the package's
  name and folder and the names already seen. No rule needs types. One run over the repository: about 0.3 s to
  parse, 3.8 to 5.1 s in all on a loaded machine.
- **Reach.** Every API the decisions put in scope takes a string, a record or is a schema, so no fourth verb is
  needed.

## The numbers

| | Count |
| --- | --- |
| Declarations the law covers (schema classes, exported schemas, errors, service keys) | 2,113 |
| of them named through today's composer | 1,259 |
| of them named with a hand-written literal | 379 |
| of them not named | 475 |
| Blocks that take a record (all bare `{ description }` today) | 106 |
| Files the autofix changes | 856 |
| Findings the law reports on the fixed code, for a person | 158 |
| of them a missing description | 91 |
| of them a name that differs from its declaration | 25 |
| of them a name given twice (34 names) | 41 |
| of them a hand-written check identifier | 1 |

In research 02's scope (`@inventory/*`) the census gives 1,149 = 313 / 375 / 461 against that report's
1,137 = 303 / 373 / 461; each difference is explained in `law/CENSUS.md`. The per-package table, which sizes each
sweep, is in `law-fix/MEASURE.md`: the CLI (162 files changed, 27 for a person) and catalog-domain (233 files, 42)
are the two large ones, and eleven packages leave nothing for a person.

**What the plan may not rely on** (`law-audit/AUDIT.md`, the sceptic's verdict):

- 2,528, the law's raw count of findings, is not a count of work: 203 are one import line each, 22 sit on a line
  already counted. The work is the 2,219 declarations.
- "158 left" is judged by the same law, and only kernel and catalog-domain were type-checked after the fix (both
  clean, catalog-domain after 15 pipe-chain diagnostics were fixed in the fixer). The other 28 are extrapolated.
- The two runners were throwaway files outside the repository. They reproduce every number, but a later session
  has neither: the census and the measurement become commands in the goal.
- 40 of 40 sampled findings were true. Of 61 declarations listed by hand in 25 files the law found 61. It does not
  see 7 exported schemas in five forms (`S.instanceOf`, `X.pipe(S.Array, ...)`, a `LiteralKit` static called twice,
  `.pick`, `withStatics`) or 14 schemas held in 11 exported objects.

## What changed in Identity.ts

Each was reproduced by a reviewer and is now held by a test in the experiment (the factory case under
`rewrites/blocks/`, where the domain library is imported; the rest at its root).

| Finding | Change |
| --- | --- |
| `annotate` on a class compiled, and returned a schema whose `fields`, `identifier` and `extend` were gone at run time though the type kept them | `annotate` refuses a class and an `S.Opaque` class by type, with the reason |
| A typo key (`desciption`, `exmaples`) was accepted: Effect's annotations have an index signature, and a record through `named` lost the domain library's own excess check | Both verbs check their record's keys against the ones Effect and the library name; a key a package adds is declared by augmentation where its maker lives (`term`, from `@beep/vocabulary`'s pointers) |
| An empty description, a union of two names, a `${string}` hole, a carriage return, a no-break space, `.`, `#`, `:` were accepted | [A name is one PascalCase literal](../decisions/2026-12-03-a-name-is-pascal-case-by-the-type.md); an empty description is refused |
| The list of Effect's own schema keys had seven entries that never applied and would go stale silently | The list is deleted: the copy of statics skips any key the rebuilt schema has |
| A pipeable `annotate` kept in a const inferred `S.Top` and forgot the schema's type | It now fits no schema |
| `Identity.Annotation`, an interface, fitted none of the makers a factory hands it to | A type alias |
| `nameOf` answered `""` for `""` and `probe` for a package name, and nothing called it | Removed |

Only a tagged union made with `S.toTaggedUnion` needs its statics carried (seven keys); Effect's rebuilt schema
already owns the rest for the other 20 kinds checked, and `LiteralKit` attaches its own again.

## What a person reading output will see

- An error's `.name` is its identifier, so `String(error)` and the first line of `Cause.pretty` read
  `@inventory/app/CommandFailed: ...` where the 52 of the 75 `@inventory/*` errors with no identifier today (the
  CLI's and the other `@beep/*` packages' not counted) read `CommandFailed: ...`. The
  refusal log's message ("Refused: CommandFailed") and the metric label use the short name and do not move; the
  `error.type` attribute does.
- A failed decode reads `Expected @inventory/catalog-contract/NewSuggestion` where it read `Expected
  NewSuggestion`. About 40 test lines assert the old text.
- OpenAPI: Effect writes `@inventory/kernel/Role` as the component `_inventory_kernel_Role`, and the app's
  shortening expression (`apps/inventory/src/api/v1/Document.rules.ts:168`) matches only `_beep_...`. It must take
  both forms while the sweep runs. `apps/inventory/test/server/Security.test.ts:309` asserts no key matches
  `^_beep_`. JSON Schema `$defs` keys hold the raw identifier and `$ref` escapes `/` as `~1`, which is valid.
- `HttpApi.AdditionalSchemas` refuses an identifier with `@` or `/`. The app does not use it.

## Rules the law gained

- A block's name is its own literal first argument (40 blocks are `class Event` or `class Command`); a
  `Domain.Decision` has none and takes its class's name.
- `$I.annotate` is the last naming step of a pipe. After it, these keep the name (measured in
  `law/afterAnnotate.test.ts` and `rewrites/value-schemas/traps.test.ts`): `S.brand`, a constructor or decoding
  default, `S.annotateKey`, `S.annotateEncoded`, `withStatics`, `S.toTaggedUnion`. These drop it: `.check()`,
  `S.check`, `S.Array`, `S.NullOr`, `S.optional`, `mapFields`. Of 1,250 pipes with a composer annotation today,
  none is followed by a check.
- A schema's wire side may carry its schema's name (`S.annotateEncoded($I.named("Instant", ...))`): one component
  in the document for both sides, as `packages/kernel/src/Text.schema.ts` says on purpose. Two cases today.
- Each verb in its place: `id` never as a tag; `named` never in a class's or an error's record nor through
  Effect's own `.annotate`; the `identifier` key refused whatever its value; `$I` used only as one of the three
  calls or as a factory's first argument, so no alias and no re-export.
- The composer's import is recognised by resolving its path. Matching the path's ending missed
  `./identity.ts` from a file of `src/internal/` and gave 94 false findings on converted code.
- A wrong `Self` on an `HttpApiMiddleware.Service` or an `RpcMiddleware.Service` is refused by nothing today, with
  any key. The law reads the class and can hold the first type argument to it.

## What went to Benjamin

Four questions, each answered as recommended, each its own file in [decisions](../decisions/):
[a repeated name ends with its declaration's name](../decisions/2026-12-03-a-repeated-name-ends-with-its-declarations-name.md),
[a check carries a plain record](../decisions/2026-12-03-a-check-carries-a-plain-record-and-no-name.md),
[a request context keeps its key](../decisions/2026-12-03-a-request-context-keeps-its-key.md) and
[a name is PascalCase by the type](../decisions/2026-12-03-a-name-is-pascal-case-by-the-type.md).

The law prototype in `law/` and the fixer in `law-fix/` were written before those answers. They hold a name equal
to its declaration, accept `$I.named` on a check and read a request context's key as a service key; the goal's law
is written to the answers.

## The review of the packet

Five reviewers then read the draft brief, the goal's SPEC and PLAN and the final `Identity.ts`, each under one
lens: the decisions, the facts, completeness, the file itself, and whether the plan can be built. What they found
that changed something:

- **The plan contradicted an answered decision**: it took coverage from each package's `identity.ts`, where the
  decision said a list in the law. Two more points had been written down as settled though they were the
  sceptic's open questions (a schema in an exported object; a wire side that repeats its schema's name).
- **Tests.** 33 test files import their package's old composer, on 136 lines, and tests in other packages assert a
  package's identifiers (`apps/inventory/test/server/RefusalLines.test.ts:74` reads the kernel's). The draft's
  sweeps converted `src` only.
- **The home of step 1.** A file added to a vendored package is left out by the formatter, oxlint and the
  Effect-imports, tags and defaults laws, and `@beep/schema` depends on `@beep/identity`, so a test there that
  imports `LiteralKit` is a cycle.
- **The file against the laws.** Read as owned code, `Identity.ts` was refused by five laws: one `as`, a function
  of two values with one form, an absence test, two aliases that were unions of string literals, and a missing
  blank line after its header. Its key check also refused keys Effect reads from a declaration
  (`toCodecArbitrary`, `toEquivalence`, `toFormatter`), which five real schemas carry, and `noTerm`, which the
  ontology's pointers spread into a record.
- **Numbers.** 8,206 "lines with no importer" counted the registry `packages.ts`, which 161 CLI files import: the
  figure is 3,934. `defect`'s seven importers make 16 patched files, not 13. Three acceptance commands could not
  show what they claimed (a search that matched Effect's `SchemaGetter.compose`, a diff over every `*.lock.json`,
  and `scratch:list`, which lists a graduated experiment too).
- **Words.** About twenty documents and skill references teach the old composer or a literal key and were not in
  the plan; ten workspaces lack the dependency, so each sweep would have edited `bun.lock`.

**What changed in `Identity.ts` after it** (368 lines; 159 run-time tests in the experiment, and the type tests
beside them). One agent made the changes and a second, told to doubt them, ran the laws' own readers on the result
and attacked the key check:

| Finding | Change |
| --- | --- |
| The key check refused `toCodecArbitrary`, `toEquivalence` and `toFormatter` | `annotate`'s record takes a declaration's keys, each checked against the schema's own type parameters: a wrong `Equivalence` is refused. The five real schemas that carry such keys compile in both forms |
| A hook whose parameters come from the schema (`toEquivalence: ([value]) => ...`) made every key look unknown | The check reads the keys written out, not `keyof`: the compiler types such a record in a second pass against the bound |
| That let through any record with an index signature, where a typo is unseen | Such a record is refused whole, with the reason, unless it is the bound itself |
| `noTerm` and `path` were not declared | Declared beside `term`, with the types the pointer's helpers return |
| A name of 1,200 characters stopped the compiler (TS2589) | A name is at most 100 characters, refused with the reason; the longest real name is 27 |
| A caller's own `identifier` was refused with no reason | The refusal says the composer writes it |
| One `as`; a two-value function with one form; an absence test; two unions of literals; a mapped type and a tuple default without `readonly`; no blank line after the header | `unsafeAssert` with its reason; `dual`; `Option`; the sets derived from one text; `readonly`; the line. The readers for dual, readonly, defaults, literal-aliases and module headers find nothing |

Left as it is: a codec key (`toCodecArbitrary`, `toCodecJson`) on a schema that is not a declaration is accepted
and read by nothing, as through Effect's own `annotate`; no real file does it. A union of names or a `${number}`
hole handed to `annotate` is refused, but the message does not carry the reason that `id` gives for the same
mistake. `bun run scratch:check` is red on this branch for another experiment's file
(`documentation-site/ReferencePage.component.ts`), not this one's.

Eight questions went to Benjamin, each answered as recommended, each its own file in [decisions](../decisions/):
[the law covers a package by its identity.ts](../decisions/2026-12-03-the-law-covers-a-package-by-its-identity-ts.md),
[the new package is built under a provisional name](../decisions/2026-12-03-the-new-package-is-built-under-a-provisional-name.md),
[annotate's one claim is an unsafeAssert](../decisions/2026-12-03-annotates-one-claim-is-an-unsafe-assert.md),
[tests use the package's composer](../decisions/2026-12-03-tests-use-the-packages-composer.md),
[a schema another file can reach is an export](../decisions/2026-12-03-a-schema-another-file-can-reach-is-an-export.md),
[a wire side may repeat its schema's name](../decisions/2026-12-03-a-wire-side-may-repeat-its-schemas-name.md),
[defect moves to utils](../decisions/2026-12-03-defect-moves-to-utils.md) and
[a sweep writes a missing description](../decisions/2026-12-03-a-sweep-writes-a-missing-description.md).

## Not checked

- The type-check and the tests of 28 of the 30 packages after the fix.
- Whether anything outside the repository reads the log's `error.type` or an OpenAPI component name.
- The cost of the refusal types under the editor's language service (measured with the command-line checker only:
  2,000 calls went from about 0.05 s to about 0.13 s).
- `oxfmt` in place on fixed files: about half of the files the fix changes need the formatter after it.
