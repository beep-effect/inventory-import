---
name: documentation
description: Write or change a doc block, an example or a comment in this repository's TypeScript to its documentation standard - the block's layout (lead, When to use, Details, Gotchas, titled examples, four tags), a dual's shared and per-overload blocks, a schema's lead taken from its annotation, the thirteen categories and their tests, `ts`, `ts check` and `ts broken` fences, and comments with no date, name, path or step. Use when writing or reviewing JSDoc, @category tags, code examples in comments, or line comments.
---

# Documentation

The rules are `docs/standards/documentation.md` (DOC-1 to DOC-20), each with the check that holds it; where this
page and that one disagree, that one wins. This page shows each form once, on real exports of
`packages/catalog/domain`, as each reads under the standard.

Most of the laws are not built yet. Write to the standard anyway: what you write now is what the laws will hold, and
nothing you write should need the migration to fix it. Never edit the vendored kit's hashed files to match.

## 1. The layout of a doc block

In this order, each section a bold line of its own, at most once, and left out when it would say nothing:

1. **The lead**: one paragraph on what the export is for, in the business's words. Never the type again.
2. `**When to use**`: the case to reach for it.
3. `**Details**`: how it behaves; what each parameter means goes here, never in `@param`.
4. `**Gotchas**`: a concrete trap.
5. `**Example** (Title)`, each over one `ts` fence (section 4), in exactly that spelling (DOC-6); the law
   refuses `**Example (Title)**`.
6. Tags: `@see`, `@deprecated`, `@default`, `@category`. In any order (DOC-4). No other tag on a
   declaration: no `@example`, `@param`, `@returns`, `@typeParam`, `@since`, `@stability`, `@author` or
   `@internal`.

`itemKeyOf`, in `Item/ItemText.schema.ts`, today carries `@since 0.0.0`. Under the standard:

```ts
/**
 * The id of the instance that is one organization's item under one SKU key: the two, with a `/` between.
 *
 * **Details**
 *
 * "One item per SKU" holds because the SKU's key is the instance: two commands that name the same organization and
 * the same key reach the same item, and are decided one after the other.
 *
 * @category converting
 */
export const itemKeyOf = (item: { readonly organizationId: string; readonly sku: string }): string =>
  `${item.organizationId}/${item.sku}`
```

Read each block for the next question a reader will ask. Link a concept inline with `{@link X}`
where you explain it. For a useful next step, add a separate `@see {@link X} for <purpose>` before
`@category`. Check that X resolves to the intended export. Leave a standalone block alone when no
link helps. Never add an import just to make a link work.

For a schema value or class, look for its exported namespace `Encoded` alias or interface.
Give each declaration its own way back to the other (DOC-9). On the schema write

```ts
 * @see {@link SeedAccount.Encoded} for the fields to supply when seeding an account
```

On the encoded input write

```ts
 * @see {@link SeedAccount} for the schema that derives the email lookup key
```

Use the qualified member name. Check the leading target in each tag, even when a label looks
right. Inline links and examples do not satisfy this pair. Avoid duplicate tags or extra blocks
on folded twins. Choose links to other helpers individually.

Use `bun run check:changed` for local feedback. Follow up deferred evidence with
`bun run beep laws doc-links --list`. CI rejects broken links and any newly missing direction
relative to the merge base, even if you repaired another pair.

## 2. A dual: one shared block, a short block on each overload

The export holds the lead and the sections once. Each overload holds one line naming its form, data-first or
data-last, and one example in that form. `plural`, in `Words.rules.ts`, today has two `@example` tags on the export.
Under the standard:

````ts
/**
 * A count with its noun, singular for one and plural for every other number, nought included.
 *
 * @category formatting
 */
export const plural: {
  /**
   * Data-last: the nouns first, for a pipe.
   *
   * **Example** (Naming a count in a pipe)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import { plural } from "@inventory/catalog-domain/Words.rules"
   *
   * pipe(0, plural("row", "rows"))
   * // => "0 rows"
   * ```
   */
  (one: string, many: string): (n: number) => string
  /**
   * Data-first: the count and both nouns.
   *
   * **Example** (Naming one row)
   *
   * ```ts
   * import { plural } from "@inventory/catalog-domain/Words.rules"
   *
   * plural(1, "row", "rows")
   * // => "1 row"
   * ```
   */
  (n: number, one: string, many: string): string
} = dual(3, (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`)
````

## 3. A schema or a block: the annotation is the lead, the twin has no block

The annotation's `description` is the one summary written by hand. A fixer copies it as the doc block's lead (do it
by hand until the fixer exists), and a law will refuse a lead that drifts. Anything more goes in **Details**. The
type and namespace twins get no block and no category.

`CatalogModelPurpose`, in `Answer/values/CatalogModelPurpose.value.ts`, today has a lead that says the same as its
description in other words. Under the standard:

```ts
/**
 * What a model call of the catalog is for: a table view, or suggestions for an import
 *
 * @category models
 */
export const CatalogModelPurpose = LiteralKit(["view", "suggest"]).pipe($I.annotate("CatalogModelPurpose", {
  description: "What a model call of the catalog is for: a table view, or suggestions for an import"
}))
export type CatalogModelPurpose = typeof CatalogModelPurpose.Type
export declare namespace CatalogModelPurpose {
  export type Encoded = "view" | "suggest"
}
```

A block of the domain kit works the same way. `ConfirmStillSaving` (`Confirm/ConfirmStillSaving.rejection.ts`):

```ts
/**
 * The draft rows are still saving changes this confirm needs
 *
 * **Details**
 *
 * The press is answered as still saving. There is no confirm to send.
 *
 * @category errors
 */
export class ConfirmStillSaving extends Domain.Rejection(
  "ConfirmStillSaving",
  {},
  $I.named("ConfirmStillSaving", { description: "The draft rows are still saving changes this confirm needs" })
) {}
```

## 4. Examples and their fence marks

An example is `**Example** (Title)` over one fence. A `ts` fence is type-checked and run as a test; a `// =>` line
after an expression is its expected value. Its imports follow `docs/standards/effect-imports.md`, and the package's
public code comes by its published path (`@inventory/catalog-domain/Words.rules`). For an unpublished
helper, import it relative to the source file, as IM-4 requires for package tests. It holds no `try` or `throw`. Keep an
example only when it shows what the signature does not; a one-line call that teaches nothing is left out.

The test tier runs the generated `ts` examples. The migration took the `ts broken` mark (a failing fence the runner
skipped) to zero, so `bun run beep laws unrun-examples` refuses it: fix a failing example instead of marking it. The
same law holds each file's `ts check` fences to their ledger, which only falls.

A fence whose code needs a service a test cannot give (D1, a signed-in session, a model) opens as `ts check`: it is
type-checked, not run, and counted. `StageUpload` (`Import/StageUpload.port.ts`) is the hosted catalog's staging
command: it has no in-memory twin, and only the hosted catalog can answer it.

````ts
/**
 * The site's client of the catalog staging command.
 *
 * **Example** (Staging a validated upload)
 *
 * ```ts check
 * import * as Effect from "effect/Effect"
 *
 * import type { StagedTable } from "@inventory/catalog-contract/Staging/Staged.read"
 * import { StageUpload } from "@inventory/catalog-domain/Import/StageUpload.port"
 * import type { Upload } from "@inventory/catalog-domain/Import/values/Upload.value"
 * import type { Member } from "@inventory/kernel/Member"
 *
 * declare const upload: Upload
 * declare const table: StagedTable
 * declare const actor: Member
 *
 * const staged = Effect.gen(function* () {
 *   const catalog = yield* StageUpload
 *   yield* catalog.stage({ upload, table, actor })
 * })
 * ```
 *
 * @category services
 */
````

Use `ts check` only when the service cannot be given. A service with an in-memory twin (`ModelAllowance.memory(n)`,
a store's `.memory.ts` layer) can be given, and so can an actor (`Effect.provideService(CurrentActor, actor)`): its
example provides them and runs as `ts`. A pure function's example always runs.

## 5. The category: one of thirteen, by its test

`@category` names the export's role. The module's kind and the declaration's form are derived, so never repeat the
file's ending (no `rules`, `schemas`, `ports`). Where the declaration decides, the value is generated; write it the
same way until the fixer exists.

| Value | Generated or written | The test, in short |
| --- | --- | --- |
| `models` | generated | a shape a caller holds or decodes; every block class of the domain kit not under `services` |
| `errors` | generated | a `TaggedError` or a `Domain.Rejection` |
| `services` | generated | `Context.Service`, `Context.Reference`, `Domain.RequestContext`, `RpcMiddleware.Service`, a `…Shape` interface |
| `layers` | generated | its initializer is `Layer.*` |
| `properties` | generated | typed as `Rule`, `Invariant` or `Sometimes` |
| `programs` | generated for `Command.make`, written otherwise | running it does work with services |
| `constants` | generated for `Metric.*`, written otherwise | no input: a setting, data, a sentence |
| `constructors` | written | makes a value of a model from loose parts or from nothing; a fixed case of a model (made with its `make`, or its empty state) |
| `getters` | written | answers something read or worked out of its input, in memory, that is not a boolean, the same type, an Effect with a service, or written text |
| `predicates` | written | returns `boolean` or `x is T`, or is an Effect that goes on with what it checked or fails with a refusal |
| `combinators` | written | the same model in and out, or an Effect taken and given back wrapped |
| `converting` | written | writes or reads a form code reads back: a parse, a decode, an encode, a key spelled from parts |
| `formatting` | written | text written for a person to read |

The full tests are in DOC-12. Cases placed on catalog-domain, with the reason:

| Export | Category | Why |
| --- | --- | --- |
| `itemKeyOf` | `converting` | spells a key from parts, for code to compare |
| `plural` | `formatting` | writes a sentence's words for a person |
| `sameColumn` | `predicates` | answers `boolean` |
| `memoryUsedUpWords` | `constants` | a fixed sentence, no input |
| `ModelAllowanceShape`, `ModelAllowance` | `services` | a `…Shape` interface and a `Context.Service` |
| `handlersOf` | `constructors` | makes the handlers' record from loose parts |
| `openSeenImport` | `predicates` | a check written as an Effect that fails with a refusal |

## 6. Comments

- **No provenance.** No date, person's name, goal, step or pull request number in any comment or doc block. Keep the
  reason; drop who and when. The one date allowed is the one inside the slug of a `decision:` pointer (below), since
  it is part of the file's name. `CatalogMember.api.ts` says "… sends the command through `CatalogServerApi` (Benjamin,
  2026-11-29)"; the parenthesis goes.
- **No path.** Name code in backticks, or link it with `{@link X}` inline or in a purposeful `@see`. `OutcomeWord.value.ts` says "a spelling of
  the review's own `ReviewOutcome` (goals/schema-and-unions, step 5, after order 4)"; it becomes "a spelling of the
  review's own `ReviewOutcome`".
- **A decision is `decision: <slug>`**, the file name of a decision in a `decisions/` folder, without `.md`; never a
  path, never an entry of a frozen `DECISIONS.md`. That decision then lists the declaration in its `governs:`
  frontmatter. Every decision file's name is unique across the repository, so the slug names one file
  (DOC-16). `ConfirmChanged.rules.ts` names its decision by a path today; under the standard its sentence ends:

  ```ts
   * The sentence never says an item changed that the server does not know changed: the one item the confirm compares
   * with is named as changed; with more, the items it would replace are named for a look.
   * decision: 2026-12-01-a-confirm-refused-for-a-changed-item-names-what-it-knows
  ```

- **A hazard** in a body is `// hazard:`; on a declaration it is the **Gotchas** section. From `Review/Review.rules.ts`:

  ```ts
  // hazard: a SKU on thousands of rows would name them all; only the first `maxRowsNamed` are named.
  const first = A.join(
    A.map(A.take(rivals, maxRowsNamed), (rival) => named(rival.place)),
    ", "
  )
  ```

- **Prose `//` says why**: a reason the code cannot give. A comment that restates the line, or stands in for a better
  name, is a rename instead. No commented-out code; a `TODO` says what is left and why, and names no one.

## Before you hand back

- Read the doc blocks and comments you wrote against sections 1 to 6.
- Run `bun run check:changed`: the built laws among them (`module-headers:check`, `imports:check`, `try:check`,
  `throw:check`) read your examples and headers today.
- Say in your hand-back which rules no built law checked for you.
