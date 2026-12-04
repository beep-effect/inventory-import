---
type: Goal
title: Schema and unions
description: "Every hand-written check, clean-up and conversion becomes a schema built with effect/Schema, SchemaGetter and SchemaTransformation, and every finite set of cases becomes a tagged union read with its own match, held by a law and a census closed line by line."
status: done
from: explorations/ideal-architecture
---

# Schema and unions

Benjamin asked for this goal on 2026-11-30, in two parts:

1. "Identify every process, function or method in the repo in which checks, normalization or transformations occur
   and design an idiomatic schema using effect/SchemaGetter, effect/Schema & effect/SchemaTransformation & migrate
   the code to use that pattern."
2. "Identify everything that can be modelled as a discriminated union using Data.TaggedEnum or S.TaggedUnion /
   S.Union([...]).toTaggedUnion that isn't and refactor the code to use that pattern to make code more idiomatic,
   maintainable & flat using .match, .guards, .anyOf, .make, .matchOrElse etc."

A goal he asks for by name needs no brief
([ideal-architecture DECISIONS.md](../../explorations/ideal-architecture/DECISIONS.md), "goals without a brief").
[PLAN.md](PLAN.md) has the steps. [LANE.md](LANE.md) says what one lane does. [IDIOMS.md](IDIOMS.md) has the names
Effect 4.1.7 gives, each with an example that compiled here.

The rules are not new. SF-3, SF-6 and SF-8 of [schema-first.md](../../docs/standards/schema-first.md) state them.
This goal makes the code meet them, and gives SF-6 a law.

## The two lenses

**T. A check, a clean-up or a conversion that a schema can own.** The schema says it once, where the data comes in.
The code after that line trusts the type.

```ts
export const Sku = S.String.pipe(
  S.decodeTo(S.Trimmed, SchemaTransformation.trim()),
  S.decodeTo(S.String, { decode: SchemaGetter.toUpperCase(), encode: SchemaGetter.passthrough() })
)
```

**U. A finite set of cases.** The cases are a tagged union. The code branches with the union's own `.match`,
`.matchOrElse`, `.guards` and `.isAnyOf`, and builds a case with its `.make`.

```ts
export const DelimiterChoice = DelimiterChoiceKind.mapMembers(() => Tuple.make(Detect, Fixed)).pipe(
  S.toTaggedUnion("kind")
)
export const describeChoice = DelimiterChoice.match({
  detect: () => "detected",
  fixed: ({ delimiter }) => `fixed ${delimiter}`
})
```

The census sorted each place into a family:

| Family | What it is |
| --- | --- |
| T1 | A trim, a change of case or a whitespace clean-up done by hand. |
| T2 | Text parsed by a regex, `Number(` or `parseInt` into a number, a date, a flag or a member of a set. |
| T3 | A hand predicate or an if-chain that decides whether a value is acceptable. |
| T4 | A hand mapping from one record shape to another, or a hand encode and decode pair. |
| T5 | Another conversion at a boundary. |
| U1 | A literal flag (kind, status, mode, step) branched by `===`, a `switch` or a lookup record. |
| U2 | A hidden sum: one struct whose optional fields mean something in one case only. |
| U3 | A hand TypeScript union of object types with no schema behind it. |
| U4 | An `S.Union` of structs not closed by `S.toTaggedUnion`. |
| U5 | A union that exists and is branched by hand. |
| U6 | Hand-written makers or guards for a union's members. |
| U7 | A sum hidden in a string or a sentinel value (0, -1, `""`). |

## What is there today

Counted at `739d05b0` on 2026-11-30. 83 readers each read one part of the 1,342 source files under `apps/` and
`packages/` completely. Tests were not read. A second agent tried to refute each finding at its lines, and searched
the same files with `rg` for what the reader missed. The readers found 1,527 places. The second agents dropped 396
and added 29. That leaves 1,160 places, and the census estimates 2,220 sites in them.

| Family | T1 | T2 | T3 | T4 | T5 | U1 | U2 | U3 | U4 | U5 | U6 | U7 | All |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Places | 79 | 177 | 173 | 177 | 42 | 140 | 182 | 16 | 8 | 81 | 19 | 66 | 1,160 |

By owner: 1,035 places are in code this repository owns. 105 are in the vendored data-grid and data-table files. 20
are in the kit files copied from beep-effect ([census/beep-effect.md](census/beep-effect.md)).

The 1,035 places in our code, one file a package:

| Package | T | U | Places | Stored or wire shape | Person sees it | Kept | Census |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| `apps/inventory` | 32 | 22 | 54 | 6 | 0 | 0 | [app-inventory](census/app-inventory.md) |
| `apps/model` | 3 | 0 | 3 | 1 | 0 | 0 | [app-model](census/app-model.md) |
| `packages/access/domain` | 1 | 3 | 4 | 1 | 0 | 0 | [access-domain](census/access-domain.md) |
| `packages/access/host` | 4 | 1 | 5 | 1 | 0 | 0 | [access-host](census/access-host.md) |
| `packages/access/web` | 3 | 6 | 9 | 3 | 0 | 0 | [access-web](census/access-web.md) |
| `packages/catalog/contract` | 8 | 14 | 22 | 3 | 2 | 2 | [catalog-contract](census/catalog-contract.md) |
| `packages/catalog/domain` | 84 | 80 | 164 | 56 | 38 | 36 | [catalog-domain](census/catalog-domain.md) |
| `packages/catalog/host` | 23 | 15 | 38 | 5 | 1 | 0 | [catalog-host](census/catalog-host.md) |
| `packages/catalog/web` | 61 | 63 | 124 | 20 | 12 | 19 | [catalog-web](census/catalog-web.md) |
| `packages/client` | 5 | 8 | 13 | 2 | 0 | 0 | [client](census/client.md) |
| `packages/drivers/better-auth` | 4 | 1 | 5 | 1 | 0 | 0 | [drivers-better-auth](census/drivers-better-auth.md) |
| `packages/drivers/openrouter` | 1 | 2 | 3 | 1 | 0 | 0 | [drivers-openrouter](census/drivers-openrouter.md) |
| `packages/foundation/modeling/csv` | 0 | 6 | 6 | 0 | 0 | 0 | [foundation-modeling-csv](census/foundation-modeling-csv.md) |
| `packages/foundation/modeling/vocabulary` | 4 | 5 | 9 | 1 | 0 | 0 | [foundation-modeling-vocabulary](census/foundation-modeling-vocabulary.md) |
| `packages/foundation/modeling/xlsx` | 27 | 13 | 40 | 0 | 0 | 19 | [foundation-modeling-xlsx](census/foundation-modeling-xlsx.md) |
| `packages/foundation/primitive/observability` | 3 | 2 | 5 | 0 | 0 | 0 | [foundation-primitive-observability](census/foundation-primitive-observability.md) |
| `packages/foundation/ui-system/form` | 3 | 0 | 3 | 0 | 0 | 0 | [foundation-ui-system-form](census/foundation-ui-system-form.md) |
| `packages/foundation/ui-system/ui` (house files) | 5 | 7 | 12 | 1 | 2 | 0 | [foundation-ui-system-ui](census/foundation-ui-system-ui.md) |
| `packages/infra` | 4 | 8 | 12 | 0 | 0 | 0 | [infra](census/infra.md) |
| `packages/ontology` | 9 | 9 | 18 | 4 | 0 | 0 | [ontology](census/ontology.md) |
| `packages/review` | 12 | 44 | 56 | 4 | 23 | 0 | [review](census/review.md) |
| `packages/tooling/tool/cli` | 273 | 157 | 430 | 18 | 0 | 0 | [tooling-tool-cli](census/tooling-tool-cli.md) |
| **All** | 569 | 466 | 1,035 | 128 | 78 | 76 | |

Ten packages have no place: kernel, patches, d1, access-contract, usage-contract, usage-domain, `@beep/schema`,
`@beep/types`, test-throw and unsafe-assert.

A census line has one of three states. `open` is how 959 lines start. `kept` is how 76 start: each is a
transformation place in a file the defaults law exempts, or a clean-up the person is shown (decision 3). A lane sets
a line to `moved` when the code meets the form, or to `kept` with its reason.

The census is one reading by agents, not a law's count. 336 places have low confidence. A lane reads each place
again before it changes it.

## The shared schemas

30 shapes recur. 25 of them are each settled by one schema or one union, and those cover 727 of the 1,160 places.
A shared schema lands before the lanes that use it ([PLAN.md](PLAN.md), "Shared schemas first"). The largest:

| Cluster | Places | The one schema or union | Owner |
| --- | ---: | --- | --- |
| C01 | 69 | `ToolAnswer` codecs for a process answer: a list split on lines or NUL, and one trimmed line. | the CLI |
| C17 | 59 | A stored-row schema for each table, with `S.decodeTo` into the domain value. Read and write use one codec. | catalog-host |
| C04 | 47 | `RepoPath`: a path decoded into its folder, stem, ending and whether it is a test. | the CLI |
| C26 | 46 | `XlsxValue.match`, codecs for OOXML attributes, and one `CellReference` parser. | `@beep/xlsx` |
| C09 | 45 | `Frontmatter`, `JsoncText` and `MarkdownTableRow` codecs. | the CLI |
| C11 | 42 | `InForce` or `Undone`, and `Option` of a change, in place of 0, -1 and `"cut"`. The stored side keeps 0. | catalog-domain |
| C12 | 38 | The five outcomes as one `LiteralKit`, read with `.match`. | catalog-contract, review |
| C23 | 37 | `Config.schema` for each setting, and one `ImportAddress` schema for the import route. | the app, catalog-web |
| C13 | 32 | `FixGroup`, `CellMark` and `RowView` as unions. | review |
| C16 | 30 | Each command's refusals closed once with `S.toTaggedUnion("_tag")`. | catalog-contract |

The other clusters, and the 173 places in none, are in the census files' Cluster column.

## Objective

- SF-3, SF-6 and SF-8 say what Benjamin decided, each with its check. SF-6 has the split between a schema union and
  a `Data.TaggedEnum`.
- `unions:check` is part of `bun run check`. Its ledger only falls, and it is empty and deleted at the close.
- Every census line is `moved` or `kept` with a reason. No line is `open`.
- Each shared schema exists once, in the package that owns it, with its tests.
- The agents that write code here and the edit hook name the rules and the law.
- Nothing a person sees changes, and nothing stored or sent changes.

## Non-goals

- No change to what a person sees. A lane that would change it stops and asks Benjamin.
- No change to a D1 column, a stored value or an API payload, and no migration (decision 5).
- The cell readers and the word comparers that the defaults law exempts keep their hand code (decision 3).
- The vendored ui components and hooks stay as they are (decision 1). So does `vendor/`.
- The kit files copied from beep-effect are not edited here. Their 20 places are offered to beep-effect.
- No lock file changes inside a lane (decision 6).
- Tests are not swept. A test changes only where its subject changed.
- No second law for the transformation side (decision 4).
- Not the `disableChecks` law. That is step 5 of [reference-grade](../reference-grade/SPEC.md).

## Constraints

- Design order is fixed: the schema, then the service contract, then the code. A lane writes the schema and its
  test before it changes a caller.
- Every Effect name is read from 4.1.7's source before it is used. [IDIOMS.md](IDIOMS.md) lists what exists and
  what does not: there is no `transformOrFail`, no `S.filter` and no `SchemaTransformation.split`.
- A union's members go through `Tuple.make`. A plain array compiles, and `.match` then stops being exhaustive.
- The encoded side of a changed schema is the same as before. A round-trip test proves it on the values stored
  today.
- A decode that now refuses a value the code let through before is listed in the hand-back. One that changes what a
  person sees goes to Benjamin first.
- A lane never clears the law by another route. `Match.value` over a tag, a lookup record and a renamed helper are
  the same hand branch.
- The law lands with today's ledger before any lane starts. Each lane then starts from a `main` that has the law.
- reference-grade's `disableChecks` law lands before `unions:check` (decision 7). One lane clears both ledgers for
  its package.
- A lane works in `.claude/worktrees/<lane>` on a branch from fresh `main`. Each lane is one pull request.
- A lane runs `bun run check:changed` before each commit. CI is the gate for the full check.
- Hand work across many files is not a sweep in the sense of [sweeps.md](../../docs/standards/sweeps.md). A lane
  opens as any pull request does.
- A new exception in `unions:check` is Benjamin's decision. It is named in the law's source with its reason.
- Model routing follows `~/.claude/CLAUDE.md`. The owner of a branch pushes it and opens its pull request.

## Acceptance

- [x] **The standards say it.** `docs/standards/schema-first.md` has SF-6's split and names `unions:check` as its
      check. `docs/building.md` says a named literal domain is a `LiteralKit`. `docs/laws.md` and
      `docs/commands.md` name the law: `bun run beep docs check`.
- [x] **The laws refuse each case.** `packages/tooling/tool/cli/test/Unions.test.ts` covers hand comparisons against
      declared discriminator values and unclosed unions of structs. It accepts closed tagged unions and scalar
      unions. `packages/tooling/tool/cli/test/Switch.test.ts` covers the separate `switch:check` law (#1004).
- [x] **The ledger is empty and deleted.** `bun run beep laws places unions` prints 0 places, and no
      `ledgers/unions.json` exists.
- [x] **No census line is open.** `rg -cP '^\| \d+ \|.*\| open \|(?:[^|\\]|\\.)*\|\s*$' goals/schema-and-unions/census`
      prints nothing. This checks the state cell immediately before the reason.
- [x] **Each kept line has its reason**, and Benjamin has seen the list of kept lines.
- [x] **Each shared schema has its tests.** Each has a `TestSchema` test with `verifyGeneration`, and decoding and
      encoding cases. A codec that is not lossy has the round trip.
- [x] **Nothing stored changed.** `git diff main -- '**/migrations/**'` is empty. Each changed stored schema has a
      test that encodes to the bytes stored today.
- [x] **The locks are settled.** `git diff main -- '**/*.lock.json'` is empty, or Benjamin approved it in the one
      round of step 9.
- [x] **The kit's places are offered.** Each line of [census/beep-effect.md](census/beep-effect.md) is in
      [package-quality-loop's list for beep-effect](../package-quality-loop/beep-effect.md).
- [x] **The agents and the hook know.** `.claude/agents/backend.md`, `frontend.md` and `domain.md` name the rules.
      `bun run beep hook shapes` names a new break of `unions:check` as a file is written.
- [x] **The full check passes.** The hosted full-tier workflow passed on `a79ca0c68` and
      [Benjamin accepted that evidence](decisions/2026-12-04-accept-hosted-full-tier-evidence.md)
      for `bun run check:full`. See the [run results](history/2026-12-03-step-11-close.md#full-check).
- [x] **The walk.** In the headless browser, on a fresh database: the messy sample from Upload to Confirm, the
      result's counts against the stored items, a take-back, and the same file a second time. The five outcomes add
      up to the rows in the file. What was typed and read is in PLAN.md.
- [x] PLAN.md links step 11 to the work, verification, and limits in the [closure evidence](history/2026-12-03-step-11-close.md).

## Decisions

Benjamin's answers of 2026-11-30, by dialog. Each is the option the agent recommended.

1. [Schema and unions covers our code and the CLI](../../explorations/ideal-architecture/decisions/2026-11-30-schema-and-unions-covers-our-code-and-the-cli.md)
2. [A union is a schema union unless it lives only in memory](../../explorations/ideal-architecture/decisions/2026-11-30-a-union-is-a-schema-union-unless-it-lives-only-in-memory.md)
3. [Cell readers stay, and person-facing unions go in](../../explorations/ideal-architecture/decisions/2026-11-30-cell-readers-stay-and-person-facing-unions-go-in.md)
4. [unions:check holds SF-6, and the census closes the rest](../../explorations/ideal-architecture/decisions/2026-11-30-unions-check-holds-sf-6-and-the-census-closes-the-rest.md)
5. [Schema and unions leaves the encoded side as it is](../../explorations/ideal-architecture/decisions/2026-11-30-schema-and-unions-leaves-the-encoded-side-as-it-is.md)
6. [Lock-held rule bodies wait for one round at the close](../../explorations/ideal-architecture/decisions/2026-11-30-lock-held-rule-bodies-wait-for-one-round-at-the-close.md)
7. [The disableChecks law lands before unions:check](../../explorations/ideal-architecture/decisions/2026-11-30-the-disablechecks-law-lands-before-unions-check.md)
8. [A named literal domain is a LiteralKit](../../explorations/ideal-architecture/decisions/2026-11-30-a-named-literal-domain-is-a-literalkit.md)

Earlier decisions this goal follows, all in
[ideal-architecture DECISIONS.md](../../explorations/ideal-architecture/DECISIONS.md): no `switch` (2026-11-20), a
cell's clean-up is a proposal (2026-11-23), `LiteralKit` for literal domains (2026-11-18), and the review's `Action`
as a `Data.taggedEnum` (2026-11-19).
