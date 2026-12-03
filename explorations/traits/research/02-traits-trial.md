---
type: Research
title: "The Traits trial: six crispen traits on 24 known files, twice"
description: "Traits 0.5.17 installed in a worktree under bun 1.4.4 and node 22, six approved traits from crispen's ladder checked twice against 24 file snapshots from this repository's history, every finding judged by reading the code, and the result held against the pass bar."
from: explorations/traits
---

# The Traits trial

Run on 2026-12-03 in the worktree `.claude/worktrees/traits-trial` (branch `traits/trial`, from `main` at
`3a319dfd`, never pushed). Nothing of it is merged but this report.

## Result against the pass bar

| The bar (`decisions/2026-12-03-pass-bar.md`) | Run 1 | Run 2 | |
| --- | --- | --- | --- |
| at least 75 % of the known violations flagged | 9 of 12 (75 %) | 9 of 12 (75 %) | met, at the line |
| no more than 25 % of its violation findings wrong | 9 of 32 (28 %) | 8 of 32 (25 %) | missed in run 1, met at the line in run 2 |
| a second run agreeing on at least 9 in 10 chunks | | 21 of 32 chunks (66 %) | missed |

**The bar is not met.** Two readings move the first two rows, and neither rescues the third:

- Two of the twelve "known violations" have a label the reviewer of the findings did not agree with: file 03 (judged
  not a breach) and file 18 (judged arguable). Both were flagged in both runs. Without them the first row is 7 of 10
  (70 %).
- Four findings in each run were judged arguable. Counted as wrong, the second row is 41 % and 38 %.
- Counted by assessment (a chunk against one trait) the runs agree on 181 of 192 (94 %). The bar says chunks.

## By trait

The six did not do alike. Findings are violation findings, judged true, false or arguable by reading the code.

| Trait (rung) | Known breaking files found, run 1 / run 2 | Findings, run 1: true / false / arguable | Run 2 |
| --- | --- | --- | --- |
| `one-union-per-question` (7) | 1 of 2 / 2 of 2 | 5 / 0 / 0 | 6 / 0 / 0 |
| `behaviour-sits-on-its-schema` (5) | 2 of 2 / 1 of 2 | 7 / 1 / 0 | 6 / 0 / 0 |
| `absence-is-an-option-in-the-schema` (3) | 2 of 2 / 2 of 2 | 2 / 0 / 0 | 3 / 1 / 0 |
| `defaults-live-in-the-schema` (4) | 2 of 2 / 2 of 2 | 3 / 2 / 1 | 3 / 2 / 1 |
| `schema-carries-the-invariant` (1) | 2 of 2 / 2 of 2 | 1 / 1 / 2 | 1 / 1 / 2 |
| `reuse-the-shipped-schema` (2) | 0 of 2 / 0 of 2 | 1 / 5 / 1 | 1 / 4 / 1 |

- **Rung 2 failed outright**, with the shipped-schema list in its body: it found neither known file and five of its
  seven findings were wrong. Its two known files both rebuild `S.OptionFromNullOr` or `S.OptionFromOptionalKey` by
  hand; it flagged instead hand-written patterns that have no shipped equal.
- **Rungs 3, 5 and 7 and, less so, 4** were right most of the time: together 17 true, 3 false and 1 arguable of 21
  findings in run 1 (14 % false), 18, 3 and 1 of 22 in run 2, and 7 of their 8 known files in each run.
- **Rung 5 is the one that flips.** Six of the eleven assessments that changed between the runs are
  `behaviour-sits-on-its-schema`, each with a probability between 0.37 and 0.60: the model's answer is the larger of
  two near-equal numbers. On those four traits alone the runs still agree on only 23 of 32 chunks.
- The tool's probability is a weak guide: findings at 0.60 and over were 9 true, 3 false, 2 arguable; those under 0.45
  were 4 true, 1 false.
- Of the twelve keeping files, one was flagged on its own trait, in one run (file 10: a static, and an alias of it
  exported beside the class).
- Twelve of the nineteen true findings in run 1 are on a trait the file was not chosen for. Several are in files as they
  stand on `main` (08, 13, 15 and 19 are snapshots at `0c7c7b82`): a free export beside its schema in
  `Counts.value.ts` and `EditText.value.ts`. They are real places crispen's rung 5 would move, found by the checker
  and by no law.

## What it cost

- **Money:** the key's usage for the day, week and month read $0.0208 after both runs and nothing else, so about
  **one cent a run**: 24 files, 3,404 lines, 32 chunks, 192 assessments in 50 requests. The key has a $100 limit.
- **Time:** 1.5 s and 1.6 s a run, measured around the tool call.
- **Appetite** (`decisions/2026-12-03-trial-appetite.md`): one session, two cents of ten dollars.

## What setup took

- `bun add -d traits@0.5.17 @effect/ai-openrouter@4.2.0` at the root added 23 packages. One copy of `effect` stays
  in `node_modules`; traits' peer range takes 4.2.0.
- `traits.ts` at the worktree root as the setup guide writes it, which imports from the `effect` barrel:
  `effect-imports.md` refuses that, so a `traits.ts` on `main` is written module by module.
- The server started under node 22.23.4 and listed `derive_trait` and `check_traits`. The key came from
  `op run` with `OPENROUTER_API_KEY` set to the `op://` reference; no `.env` was written.
- **The server runs `bun install` when it starts** ("[traits] Installing dependencies in ... using bun"), in the
  checkout it is started in. Not expected from the guide, and worth knowing before every agent session starts one.
- A trait whose `subject` or `purpose` has a colon needs the value quoted. Unquoted, the server logs
  `TraitParseError` and, by the guide, blocks reads until the file is repaired. Mine did; fixed by quoting.
- `check_traits` was called by a throwaway client speaking MCP over stdio, kept out of the repository. `derive_trait`
  was not tried: the six were written as files.

## The traits, as approved

Each also carries, at the start of `applicability`, "File types: TypeScript (.ts, .tsx). Never test files."

**`absence-is-an-option-in-the-schema`**

- Subject: A field that can be missing, null or undefined, and the code that reads it.
- Requirement: The schema decodes the absence to an `Option`, and the code reads it with `Option` functions. Code does not carry `| null` or `| undefined` on a decoded field or test it with `== null`, `??`, `?.` or a truthiness check.
- Applicability: Not the encoded side of a schema, and not the place a third-party value first enters and is converted.
- Purpose: Absence is handled once, at decode, and cannot be forgotten later.

**`behaviour-sits-on-its-schema`**

- Subject: A pure function whose one subject is a value of a schema defined in this repository: a decoder, a guard, a derived value.
- Requirement: It is a static on that schema's const or class (`Picture.largest(picture)`), not a free helper beside the business logic (`largestOf(picture)`), when it needs only what the schema's file already imports.
- Applicability: Not a function of two or more schema subjects, one that would add an import to the schema's file, or one that runs an effect or needs a service.
- Purpose: Behaviour is found where the data is defined, and the helper wall at the top of a module goes.

**`defaults-live-in-the-schema`**

- Subject: A constant default for a field of schema-described data.
- Requirement: The default is declared on the schema field (a decoding or constructor default), not applied by spreading a `*Defaults` object, by `?? constant`, or by a helper that fills in missing fields.
- Applicability: Not a default that depends on the request, the person or the time.
- Purpose: Every reader of the value gets the same default, and the schema shows it.

**`one-union-per-question`**

- Subject: Branching on the state of a value.
- Requirement: State that code branches on is one tagged union for each question, nested where the first answer decides the second, and walked with one exhaustive match for each union. It is not two booleans read together, a joined tag such as `"video-locked"`, or a chain of `a.kind === x && a.status === y`.
- Applicability: Not a single boolean with one reader. Not a union whose variants need different behaviour: an arm for each is correct.
- Purpose: No state the type allows and the program cannot mean, and a new case that fails to compile until it is handled.

**`reuse-the-shipped-schema`**

- Subject: A schema, check or codec written by hand for a common wire shape.
- Requirement: Where `effect/Schema` or this repository's own schema packages already ship a schema or combinator for the shape (a trimmed or non-empty string, an integer, a date, a URL, a duration, an option from nullish), it is used instead of a hand-written pattern, filter or transformation.
- Applicability: Only where the hand-written one means the same as the shipped one.
- Purpose: One meaning for each shape, and no private copy to keep right.

**`schema-carries-the-invariant`**

- Subject: Code that checks, after decoding, a rule about one schema's own fields.
- Requirement: A rule that is always true of a value is declared in its schema (a check, a brand, or a tagged union whose members declare only their own fields), not re-checked by an `if`, a guard function or a filter where the value is used.
- Applicability: Not a rule that needs data from outside the value (a stored record, the clock, another row). Not escaping, sanitising or injection guards at a trust boundary: those stay explicit.
- Purpose: A rule stated once in the schema holds everywhere the value goes, and business logic reads as intent.

`reuse-the-shipped-schema` also carried a body: the names `effect/Schema` ships in effect 4.2.0, from the generated
index's `wire-string`, `wire-number`, `wire-date`, `wire-bigint` and `checks-collections` slices (2,808 bytes).

## The files

Twenty-four whole files as git holds them at the commit named, copied to `trial-corpus/01.ts` to `24.ts` in a
shuffled order so a name says nothing of trait or label. Breaking: the file clearly breaks the trait. Keeping: the
trait's subject is there and the requirement is met; most are the same file after its fix.

| File | Chosen for | Label | Path | Commit | Lines |
| --- | --- | --- | --- | --- | --- |
| 01 | `defaults-live-in-the-schema` | breaking | `packages/review/src/ReviewDecision.schema.ts` | `1ed3e20c` | 252 |
| 02 | `one-union-per-question` | keeping | `packages/access/domain/src/Session/values/SignUpRule.value.ts` | `0c7c7b82` | 88 |
| 03 | `schema-carries-the-invariant` | breaking | `apps/inventory/src/server/Settings.config.ts` | `66e413f4` | 126 |
| 04 | `absence-is-an-option-in-the-schema` | keeping | `packages/catalog/web/src/internal/storedWaiting.ts` | `970b0104` | 282 |
| 05 | `behaviour-sits-on-its-schema` | breaking | `packages/catalog/contract/src/Item/values/StoredItem.value.ts` | `f9cc7787` | 64 |
| 06 | `reuse-the-shipped-schema` | keeping | `packages/foundation/modeling/schema/src/Wire.schema.ts` | `0c7c7b82` | 169 |
| 07 | `one-union-per-question` | breaking | `packages/tooling/tool/cli/src/commands/IdiomIndex/IdiomIndex.command.ts` | `0d4e9bbf` | 130 |
| 08 | `schema-carries-the-invariant` | keeping | `packages/review/src/Draft/values/Counts.value.ts` | `0c7c7b82` | 119 |
| 09 | `absence-is-an-option-in-the-schema` | breaking | `packages/catalog/model/src/Review/Mapping.rules.ts` | `c423dc51` | 146 |
| 10 | `behaviour-sits-on-its-schema` | keeping | `packages/catalog/contract/src/Staging/values/StagedCell.value.ts` | `d6cde039` | 48 |
| 11 | `defaults-live-in-the-schema` | keeping | `packages/catalog/contract/src/Staging/FileProblem.read.ts` | `1a28bf3e` | 251 |
| 12 | `reuse-the-shipped-schema` | breaking | `packages/kernel/src/Wire.schema.ts` | `354917c4` | 112 |
| 13 | `one-union-per-question` | keeping | `packages/review/src/Draft/values/RowPlace.value.ts` | `0c7c7b82` | 138 |
| 14 | `absence-is-an-option-in-the-schema` | breaking | `packages/catalog/web/src/internal/storedWaiting.ts` | `3238a079` | 234 |
| 15 | `reuse-the-shipped-schema` | keeping | `packages/review/src/Row/values/EditText.value.ts` | `0c7c7b82` | 93 |
| 16 | `one-union-per-question` | breaking | `packages/review/src/internal/draft/groups.ts` | `318f52a7` | 167 |
| 17 | `schema-carries-the-invariant` | keeping | `apps/inventory/src/server/Settings.config.ts` | `2f4405ae` | 139 |
| 18 | `defaults-live-in-the-schema` | breaking | `packages/catalog/contract/src/Staging/FileProblem.read.ts` | `8b75ace5` | 228 |
| 19 | `behaviour-sits-on-its-schema` | keeping | `packages/review/src/Draft/values/ReviewDecision.value.ts` | `0c7c7b82` | 75 |
| 20 | `reuse-the-shipped-schema` | breaking | `packages/foundation/modeling/schema/src/Wire.schema.ts` | `91eed130` | 117 |
| 21 | `absence-is-an-option-in-the-schema` | keeping | `packages/ui/src/ProposalSource.words.ts` | `50753c9a` | 82 |
| 22 | `behaviour-sits-on-its-schema` | breaking | `packages/catalog/contract/src/Staging/values/StagedCell.value.ts` | `f9cc7787` | 45 |
| 23 | `defaults-live-in-the-schema` | keeping | `packages/review/src/ReviewDecision.schema.ts` | `34beef4a` | 299 |
| 24 | `schema-carries-the-invariant` | breaking | `src/domain/Item.ts` | `840a3580` | 466 |

## How far to trust these numbers

- **Small.** Two breaking files a trait: one file is half a trait's count.
- **Who labelled.** A sub-agent chose and labelled 23 files from git history; the orchestrator added file 24 (466
  lines, over the limit the sub-agent was given) because only one clear breaking file was found for rung 1. A second
  sub-agent, shown no labels, judged all 38 findings by reading the code. The orchestrator read four of its verdicts
  against the code (03, 07, 08, 10) and agreed with three; on 03 it set the reviewer's "false" to "arguable", since
  the labeller and the reviewer disagreed. On file 18 the reviewer's "arguable" stands against the label. Benjamin judged none.
- **One model.** Only `~typesafe/jev-latest` was tried. The cache that makes a repeat free lasts five minutes inside
  one server; each run here was a new server.
- **Not tried:** `derive_trait` and its approval form, Codex, a check on a real change in a session, more than six
  traits at once, and files over 600 lines.
