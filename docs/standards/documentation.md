---
type: Standard
title: Documentation
description: How a doc block, an example, a link, a dual's overloads, a schema's lead, a category and a comment are written (DOC-1 to DOC-20), each rule ending with the law that holds it or who judges it until its law is built.
tags: [engineering, documentation]
status: draft
reach: offered to beep-effect
---

A doc block, a comment and a `@category` each have one written rule here. A reader who opens any export finds the
same layout, every example in it runs, every link in it resolves, and no comment holds a fact that goes stale on its
own: a date, a name, a path or a step of some piece of work. What a syntax tree can decide is held by a law in
`bun run check`; what needs a reader is read by the documentation loop, which proposes a change and blocks nothing.

The layout is Effect's, ported with its checker. The [documentation skill](../agents.md) teaches it with worked
examples from `packages/catalog/domain`.

**Most of the checks are not built yet.** Each rule ends with one closing line. `Check:` names the command that
holds it today. `Judged:` names who reads it instead: the reviewer, until the law the prose above it names is built
by its step of [goals/doc-standard](../../goals/doc-standard/PLAN.md); and, where no law can decide it, the
documentation loop ([goals/doc-loop](../../goals/doc-loop/SPEC.md)), which reads it and proposes a fix as a pull
request. Every law here leaves out the vendored kit's hashed files: they stay as their upstream writes them.

## The words

- **A doc block** is a `/** … */` comment on a declaration. **A module header** is the doc block that opens a file
  ([idioms.md](idioms.md), ID-2).
- **An export** is a declaration a module exports. **A record** is what the documentation model writes for one: an
  export, or a schema value and its twin together.
- **A twin** is the type or namespace exported under the same name as a schema value
  (`export type X = typeof X.Type`, `export declare namespace X { export type Encoded = … }`).
- **A dual** is a function made with `dual` from `effect/Function`: one export with two call signatures, its
  **overloads**, one data-first (`plural(n, "row", "rows")`) and one data-last (`plural("row", "rows")(n)`).
- **A fence** is a block of code inside a doc block, opened with three backticks and a language.
- **A line comment** is a `//` comment.

## Doc blocks

### DOC-1. Every export has a doc block, except a twin

Every export of a package has a doc block. A schema and its twin are one record: the doc block sits on the schema
value, and the twin has none, so the shape has one heading in the reference. Every module opens with a module header
([idioms.md](idioms.md), ID-2): a lead on what the module is for and the one thing a reader must not break, then
`@packageDocumentation`.

The module header is held today by `module-headers:check`. The block on every export, with the twin exempt, is
planned (step 6).

Judged: the reviewer (`.claude/agents/reviewer.md`), until its check is built

### DOC-2. A block is a lead, three optional sections, examples, then tags

In this order:

1. **The lead**: one paragraph that says what the export is for, in the business's words. It never restates the type.
2. **When to use**: the case to reach for it, different from the lead.
3. **Details**: how it behaves, and what each parameter means.
4. **Gotchas**: a concrete trap or failure mode.
5. **Examples**, each a titled heading with one fence under it (DOC-6).
6. **Tags** (DOC-4).

Each section is written as a bold line on its own (`**Details**`), appears at most once, and is left out when it
would say nothing. The order and the once-only rule are planned (step 6). Whether the lead restates the type, and
whether a section says anything, the loop reads.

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

Judged: the reviewer (`.claude/agents/reviewer.md`), and the documentation loop once it runs

### DOC-3. What a parameter means goes in Details

A parameter's name and type are already in the signature. What it means, its unit, its range or the rule it obeys
goes in **Details**, as prose. `@param`, `@returns` and `@typeParam` are refused (DOC-4).

The refusal is planned (step 6). Whether the prose says what the signature does not, the loop reads.

Judged: the reviewer (`.claude/agents/reviewer.md`), and the documentation loop once it runs

### DOC-4. Four tags are allowed

The tags a declaration's block may carry are `@see`, `@deprecated`, `@default` and `@category`. A module header
carries `@packageDocumentation`. Every other tag is refused, among them `@example` (DOC-6), `@param`,
`@returns`, `@typeParam` (DOC-3), `@since` and `@stability` (DOC-5), `@author` and `@internal`.

The tags come in any order: the law checks that each is one of the four, never their order ([decision](../../explorations/documentation/decisions/2026-12-03-the-allowed-tags-have-no-fixed-order.md)).

The law is planned (step 6), and the fixer that removes the refused tags (step 10).

Judged: the reviewer (`.claude/agents/reviewer.md`), until its check is built

### DOC-5. No version tags until a package is versioned

`@since` and `@stability` are refused while no package is published or versioned: a tag with one possible value says
nothing. The day a package is published, a command stamps both from the release, and this rule changes for it.

The law is planned with DOC-4 (step 6); the fixer of step 10 removes the tags already written.

Judged: the reviewer (`.claude/agents/reviewer.md`), until its check is built

## Examples and links

### DOC-6. An example is a titled fence

An example is a heading line, the word Example and a title, then one fence. The title says what the example shows,
in a few words ("Counting one row"). The `@example` tag is refused. An example earns its place by showing what the signature does
not: a behaviour, a composition, an inference. A one-line call that teaches nothing is left out.

The heading is spelled `**Example** (Title)`: the word Example in bold, the title in parentheses after it. Effect's
checker reads this spelling and the repository's 80 headings already use it; the law accepts it alone, and a fixer
moves `**Example (Title)**` ([decision](../../explorations/documentation/decisions/2026-12-03-an-example-heading-is-example-then-the-title.md)).

The layout and the refusal of `@example` are planned (step 6). Whether an example teaches, the loop reads.

Judged: the reviewer (`.claude/agents/reviewer.md`), and the documentation loop once it runs

### DOC-7. Every `ts` fence is type-checked and run

A fence opened as `ts` is type-checked and run in the test tier, as a test. A line `// =>` after an expression
states its value, and the run compares the two; a wrong value fails `bun run test`. An example imports what it uses
the way code does: each module whole, from its own path ([effect-imports.md](effect-imports.md)), and the package's
own exports by their published path. The runner is planned (step 9). Already built: an example's imports are held
by `imports:check`, and an example may hold no `try` or `throw` statement (`try:check`, `throw:check`), since an
example is copied.

````ts
/**
 * **Example** (Counting one row)
 *
 * ```ts
 * import { plural } from "@inventory/catalog-domain/Words.rules"
 *
 * plural(1, "row", "rows")
 * // => "1 row"
 * ```
 */
````

Judged: the reviewer (`.claude/agents/reviewer.md`), until its check is built

### DOC-8. A fence that needs a service is `ts check`

A fence whose code needs a service a test cannot give it (D1, a signed-in session, a model, the hosted catalog) is
opened as `ts check`. It is type-checked and not run, so its types cannot go stale. A service that has an in-memory
twin, or a value a test provides (an actor), can be given: its fence provides it and runs. Every other `ts` fence
runs. A ledger counts the `ts check` fences, so they stay visible and few. The law is planned with the runner
(step 9).

Judged: the reviewer (`.claude/agents/reviewer.md`), until its check is built

### DOC-9. A link is `@see {@link X} for <purpose>`, and X resolves

A link to other code is a `@see` tag: `@see {@link X} for <purpose>`, where X is an export the checker can resolve
and the purpose says why a reader would follow it. A rename that breaks the link fails the check, which is planned
(step 6).

Judged: the reviewer (`.claude/agents/reviewer.md`), until its check is built

## Duals

### DOC-10. A dual has a shared block and a short block on each overload

The export holds the lead, **When to use**, **Details** and **Gotchas**, once. Each overload holds a short block of
its own: one line naming its form, data-first or data-last, and one example in that form. Nothing is said twice, and
hover on a call shows the form being called. The law is planned (step 6).

```ts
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
```

Judged: the reviewer (`.claude/agents/reviewer.md`), until its check is built

## Schemas and blocks

### DOC-11. A schema's or a block's lead is its annotation

For a schema, and for a block of the domain kit (an event, a command, a rejection, an aggregate and the rest), the
annotation's `description` is the only summary written by hand. A fixer writes it as the lead of the doc block, so
hover still shows it, and a law refuses a lead that has drifted from it. The comparison reads each run of whitespace, including line breaks, as one space. Every other character must match, including a final period. The doc block keeps **When to use**,
**Details**, **Gotchas** and the examples. Every exported schema has `.annotate({ description })`, and an API field a
person can leave out, or whose name is unclear, has `annotateKey`. Functions, types and services have a doc block
only. Use `bun run beep docs fix leads` to preview the edits. That the annotation is there on a schema of the API: the OpenAPI
document has a description on each schema.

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
  { description: "The draft rows are still saving changes this confirm needs" }
) {}
```

Check: `bun run beep laws doc-annotation-leads`

## Categories

### DOC-12. Every export has one category, from a closed list of thirteen

`@category` names the export's role in its module, and nothing else. What kind of module it is (`.rules.ts`,
`.port.ts`) and what form its declaration takes (a class, a function, a dual) are facets the documentation model
derives, so no category repeats a file's ending. Every export carries exactly one category, a twin none.

| Value | What it is | Decision test |
| --- | --- | --- |
| `models` | A shape of data: a schema (class or value), a type, a union, a block class of the domain kit | Is it a shape a caller holds or decodes? |
| `errors` | A failure: a `TaggedError` class, a `Domain.Rejection` | Can it be in an Effect's error channel? |
| `services` | A `Context.Service`, `Context.Reference`, `Domain.RequestContext` or `RpcMiddleware.Service` class, and a `…Shape` interface | Is it declared as one of these? Every other block class of the domain kit (an aggregate, a saga, a query, a view) is `models`. |
| `layers` | A `Layer` value | Is its initializer `Layer.*`? |
| `properties` | A statement a proof checks over every state or step: `Rule`, `Invariant`, `Sometimes` | Is it typed as one? |
| `programs` | An Effect that does a job: a terminal command, a task's step, a use case, a handler group | Does running it do work with services? |
| `constants` | A fixed value or table: a setting, data, a metric instrument, a sentence | Does it take no input? A fixed case of a model is `constructors` (below). |
| `constructors` | Makes a value of a model | Does it make a value of a model from loose parts (field values, options, a function per field) or from nothing, not from a value of a model it reads? A fixed value is a constructor when it is a case of a model: made with the model's `make`, or the model's empty or initial state. A setting typed by a model (a mode literal, an options object) stays `constants`. Its name and the file that declares its result do not count. |
| `getters` | Reads a part of its input, or works one out | Does it answer something read or worked out of its input, in memory: a part as it is held, a count, a plan, a page, one in-memory model made into another? It is not a getter when it answers a `boolean` (`predicates`), the type it was handed (`combinators`), an Effect that needs a service (`programs`), or text it writes (`converting`, `formatting`). |
| `predicates` | Answers whether | Does it return `boolean` or `x is T`, or is it a check written as an Effect that goes on with the value it checked and fails with a refusal where a predicate would answer false? |
| `combinators` | Gives the next value of the same model | Does the same model go in and come out (`evolve`, `decide`, an update), or does it take an Effect and give it back wrapped, with another success or error type? |
| `converting` | Between a value and a form code reads back | Does it write text, bytes, JSON, or a stored or wire form that code reads back or compares, or read such a form into a value: a parse, a decode, an encode, a canonical spelling, a pattern, a digest, an id or key spelled from parts (`itemKeyOf`)? A function that returns a schema is `converting`; a schema itself is `models`. |
| `formatting` | Text written for a person | Is its output text a person reads: a sentence, a shown cell, a CSV the person opens? |

The line between `getters` and `converting` is on the output: text a getter answers is text it found held in its
input; text written, spelled or chosen from the input for code to read back is `converting`. What the function takes
does not decide it.

The law checks the closed list. Whether a written value passes its test, the loop reads.

Check: `bun run beep laws doc-categories`

### DOC-13. Where the declaration decides the category, the category is generated

`models`, `errors`, `services`, `layers` and `properties` are decided by the declaration's form or type, `programs`
for a `Command.make`, and `constants` for a `Metric.*`. A fixer writes these, and the law refuses a written value
that disagrees. The rest are written by hand on functions. A property typed as a plain `(state) => boolean` is given
the type the kit's invariants and relations take, so its category can be generated; until then its tag is written by
hand. An undocumented value takes the first documented twin’s block. The fixer removes a twin’s block when its words already appear together in the retained block, ignoring category lines and treating each run of whitespace as one space. It leaves a block with additional words untouched and counts it in the package’s twin-words ledger for the documentation loop to read. Use `bun run beep docs fix categories` to preview the edits.

Check: `bun run beep laws doc-categories`

## Comments

### DOC-14. A comment carries no provenance

No comment and no doc block holds a date, a person's name, a goal, a step, or a pull request number. The reason
stays in the comment; who decided and when live in the decision file and in git. A `TODO` says what is left and why,
and names no one.

The one exception is the decision pointer (DOC-16). Its slug is a decision file's name, and a decision file's name
starts with its date (`decision: 2026-12-01-a-confirm-refused-for-a-changed-item-names-what-it-knows`). The date
inside the slug of a `decision:` pointer is part of the name, and this rule does not refuse it. A date anywhere else
in the same comment is still refused.

A module header today ends a sentence with "… sends the command through `CatalogServerApi` (Benjamin,
2026-11-29)". Under this rule the parenthesis goes. If a reader needs the route to the decision, the sentence ends
with its pointer instead (DOC-16); if the reason fits in a sentence, the comment says the reason.

Check: `bun run beep laws provenance`

### DOC-15. A comment names code, never a path

A comment names code with its identifier in backticks (`` `CatalogServerApi` ``), or, in a doc block, links it with
`@see {@link X}` (DOC-9), which the checker resolves. A repository path (`src/…`, `goals/…`, `explorations/…`, a
file name) is refused: a folder moves, and a path that still resolves after its file changed meaning goes unnoticed.

Check: `bun run beep laws comment-paths`

### DOC-16. A decision is named in one form: `decision: <slug>`

A comment that rests on a decision names it as `decision: <slug>`, where `<slug>` is the name of a file in a
`decisions/` folder, without its `.md`. The law checks the file exists. A frozen `DECISIONS.md` cannot be named: its
entries are not files. No other way of naming a decision in a comment is allowed ("decision of …", "his answer of
…").

Every decision file's name is unique across the repository, so a slug names one file. The law's check of that
uniqueness is still to be added; the two names that are shared today (`2026-11-29-packet-home`, `2026-12-03-the-brief-matches`) are
renamed by the step that adds that check ([decision](../../explorations/documentation/decisions/2026-12-03-decision-file-names-are-unique-across-the-repository.md)).

Check: `bun run beep laws decision-pointers`

### DOC-17. A decision that code names lists what it governs

A decision file that a `decision:` pointer names carries a `governs:` list in its frontmatter: each entry a file and
a declaration in it. The law checks both ways: each entry resolves, and each pointer in code is listed by the
decision it names. A renamed or removed declaration fails the check. Only decisions a pointer names carry the list.

Check: `bun run beep laws decision-pointers`

### DOC-18. A hazard is `// hazard:` in a body, and **Gotchas** on a declaration

A warning inside a function body is a line comment that starts `// hazard:`. A warning about a declaration is the
**Gotchas** section of its doc block, so it reaches the reference. The loop never proposes deleting either.

```ts
// hazard: a SKU on thousands of rows would name them all; only the first `maxRowsNamed` are named.
const first = A.join(
  A.map(A.take(rivals, maxRowsNamed), (rival) => named(rival.place)),
  ", "
)
```

Check: `bun run beep laws hazards`

### DOC-19. A prose line comment says why

A `//` comment stays allowed inside code, for a reason the code cannot give: why this way, what was rejected, what
must hold. A comment that restates the code, or stands in for a better name, is a fix for the name. No commented-out
code.

The loop reads it, and proposes the delete, the rename or the fix. No law judges prose.

Judged: the reviewer (`.claude/agents/reviewer.md`), and the documentation loop once it runs

### DOC-20. A component's block says what the person does with it

A React component's lead is one line on what the person does with it. A prop is documented only when its name is not
enough.

Judged: the reviewer (`.claude/agents/reviewer.md`), and the documentation loop once it runs

## What this page does not cover

The generated reference, its pages and its agent files are [goals/doc-site](../../goals/doc-site/SPEC.md). How the
loop runs is [goals/doc-loop](../../goals/doc-loop/SPEC.md). Moving today's code to this standard, package by
package, is [goals/doc-migration](../../goals/doc-migration/SPEC.md): its ledgers start at what each law finds
today and only fall. The reasons behind each rule are the files of
[the documentation exploration's decisions](../../explorations/documentation/decisions/).
