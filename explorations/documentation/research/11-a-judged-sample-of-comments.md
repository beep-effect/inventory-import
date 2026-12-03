---
type: Research
title: "A judged sample of comments: what Benjamin's three fears measure to"
description: "A fixed-stride sample of 250 line-comment runs and 150 JSDoc blocks from our own source at 79d29c24, plus all 20 directive comments, each read with the code under it and put in one of eight classes (why, restates, stands in for a name, excuses a fix, provenance, a decision, stale, hazard), with counts scaled to the population, quoted examples, the mixed cases, and what share beep-effect's comment grammar, a no-line-comment rule and today's rule with a provenance ban would remove, rewrite or keep."
from: explorations/documentation
---

# A judged sample of comments

Read on 2026-12-03 in the worktree `.claude/worktrees/documentation` at `79d29c24`, and beep-effect at `624c3a4e747`
(research 03 read it at `aaed3defc1a`; the comment grammar's line numbers it cites are unchanged; the checker found
beep-effect at `250cfc881b2`, the cited lines still unchanged). One reader judged every item. A checker re-ran the
sampler (the same counts, the same md5 for both samples) and re-judged 47 items blind (32 runs, every 8th from L1; 15
blocks, every 10th from J5): 39 agree (83%, 95% interval 70 to 91%). Six of the eight disagreements sit on the line
between 1 and 2, and on runs they cancel (two each way). Where the class rests on a judgement call, the call is said.

## Summary

- **Line comments are mostly reasons, not noise.** 157 of the 250 sampled runs (62.8%, 95% interval 57.0 to 68.2%)
  say why and the code could not say it. Scaled to the 2,367 runs in our source: about 1,490 (1,350 to 1,620).
- **The three fears, measured:**
  - Comments that **restate** the code or **stand in for a name or a structure** are 55 of 250 runs (22.0%), about
    520 runs.
  - Comments that **excuse** behaviour that should be fixed are 4 of 250 runs (1.6%, 0.7 to 3.9%), about 40.
  - **Stale or false** comments: 0 of 250 runs and 0 of 150 blocks in the sample. The true rate is under 1.4% of
    runs (34 or fewer) and under 2.5% of blocks. Research 04 found at least 7 verified stale references outside this sample, and 12 more paths that name moved
files (`04-this-repository-census.md:309-310`): the 19 the provenance decision cites.
- **Provenance is a mixed-case problem, not a class.** Only 1 run is provenance and nothing else. Another 8 runs and 8
  blocks carry a date, a name or a decision number beside a real reason. A regex finds all 17, with no false hit.
- **JSDoc's waste is boilerplate.** 62 of 150 blocks (41.3%) restate the code. 26 of those 62 are one-line
  summaries of a fixed shape (`` `X` on the wire. ``, "The decoded value of `X`."). The population has 2,341 blocks on
the same two declaration shapes (checker's recount; the 1,830 first given here did not reproduce).
- **None of the three candidate rules fits the sample.**
  - (a) beep-effect's grammar moves 76% of runs into decision files or deletes them.
  - (b) moves 65% of runs into JSDoc, away from the line they explain (138 of the 157 reasons sit inside a body).
  - (c) today's rule plus a provenance ban touches 3.6% of runs and 5.3% of blocks, and leaves the 24% that should go.
    Its ban and the `decision: <slug>` pointer are already answered (decisions/, 2026-12-03); the open question is
    what to add to it.

## How the sample was drawn

### The population

- **Files**: the same 1,500 files as research 04 (`04-this-repository-census.md:18-27`). Exact command:

  ```sh
  for m in packages/foundation/*/*/vendor.json; do d=$(dirname "$m"); jq -r '.files[].path' "$m" | sed "s|^|$d/|"; done | sort > hashed.txt
  git ls-files -- apps packages | grep -E '\.(ts|tsx|mts|cts|js|jsx|mjs|cjs)$' | grep -E '(^|/)src/' \
    | grep -vE '(^|/)generated/|\.gen\.|\.d\.ts$|/vendor/' | grep -vxFf hashed.txt | LC_ALL=C sort   # 1,500 lines
  ```

- **The kit's hashed files**: the 91 `files` entries of the four `vendor.json` manifests under `packages/foundation/`.
  This is the definition the laws use (`packages/tooling/tool/cli/src/commands/Laws/internal/kit.ts:1-9`). 61 of the
  91 fall in scope and are dropped.
- **@inventory/ui's vendored components**: identified by path, `packages/foundation/ui-system/ui/src/components/`
  and `.../hooks/`, the folders `docs/standards/idioms.md:78-79` names. Their comments are left out of the samples.
  Their 20 directives are read in full, because all 20 directives in scope are there.
- **Comments**: each file was parsed with the TypeScript 6.0 that ts-morph bundles
  (`node_modules/@ts-morph/common/dist/typescript.js`). Comments were collected from every node's leading and trailing
  ranges, as research 04 did.
  - Line comments: 4,129 in all, research 04's count. That is 4,109 that are not directives plus the 20 directives.
  - Outside the vendored ui, the line comments form **2,367 runs** holding 3,661 lines. A run is consecutive `//`
    lines in one file, each alone on its line; a trailing `//` after code is a run of its own (7 of them).
  - JSDoc: **13,479 blocks** outside the vendored ui (13,815 in all). Each was tagged by what it sits on: header
    1,389, export 8,221, member 1,208, local 2,661.

### The stride

- Both lists are sorted by file path (the order above), then by position in the file.
- Item `i` of `n` is element `floor(i × N / n)`, for `i` from 0 to `n − 1`.
  - Runs: `N = 2,367`, `n = 250`, so a stride of about 9.5.
  - JSDoc: `N = 13,479`, `n = 150`, so a stride of about 90.
- **The tool**: the throwaway parser that applies this lives in the session's scratchpad (`comments-sample.cjs`) and
  is not committed, under the commands-only rule.
  - Run as `node comments-sample.cjs <worktree> <out>`, it prints `{"files":1500,"lineComments":4109,
    "directives":20,"runs":2367,"runLines":3661,"jsdocs":13479,…}`.
  - It writes the two samples with 6 lines (runs) or 4 lines (blocks) of the code that follows each item.
  - md5 of the two sample files: `794038f6…` (runs) and `fe3d98da…` (blocks).
- **The sample's make-up**:
  - Runs: 250 runs holding 408 comment lines (checker's recount; 368 was first given). 211 of the 250 sit inside a block of code (indented).
  - JSDoc: 150 blocks, of which 103 are on exports, 13 on members, 25 on locals and 9 are headers.

### The classes

Each item got exactly one class: the one that decides what should happen to it. Where a second class also applies,
it is listed under "Mixed cases".

1. **Why.** It says why, and the code could not say it. Keep.
2. **Restates.** It says what the code plainly does. Delete.
3. **Stands in for a name or structure.** Rename or extract, then delete.
4. **Excuses** behaviour that should be fixed. Fix, then delete.
5. **Provenance only**: who, when, which goal, step or PR. Move it to the decision record or the commit.
6. **Records a decision** or a rejected alternative that belongs in a `decisions/` file, with a pointer left here.
7. **Stale or false** against today's code. The proof is given.
8. **A hazard** the next editor needs. Keep, perhaps in a marked form.

The line between 1 and 2 is the softest call: a comment that only names the case a branch handles ("No file held
for the import: no column to choose", `packages/catalog/domain/src/Draft/DraftReview.rules.ts:66`) went to 2. A
comment that names the case and why it is handled that way went to 1.

## The counts

95% Wilson intervals, narrowed by the finite-population correction and scaled to the population.

### Line-comment runs (n = 250 of 2,367)

| Class | Sample | Share | 95% interval | Population, about |
| --- | ---: | ---: | --- | ---: |
| 1 why | 157 | 62.8% | 57.0 to 68.2% | 1,486 (1,349 to 1,615) |
| 2 restates | 30 | 12.0% | 8.7 to 16.4% | 284 (206 to 387) |
| 3 stands in for a name or structure | 25 | 10.0% | 7.0 to 14.1% | 237 (167 to 334) |
| 4 excuses | 4 | 1.6% | 0.7 to 3.9% | 38 (16 to 93) |
| 5 provenance only | 1 | 0.4% | 0.1 to 2.1% | 9 (2 to 50) |
| 6 a decision | 6 | 2.4% | 1.2 to 5.0% | 57 (28 to 118) |
| 7 stale or false | 0 | 0.0% | 0.0 to 1.4% | 0 (0 to 34) |
| 8 hazard | 27 | 10.8% | 7.7 to 15.0% | 256 (182 to 355) |

By lines rather than runs, the 408 sampled lines split 242 / 30 / 37 / 5 / 1 / 15 / 0 / 78 (checker's recount from
`judged-runs.txt`; the first figures, 368 lines with 27 and 48 for classes 3 and 8, did not add up to the sample).
Reasons and hazards run longer than restatements.

### JSDoc blocks (n = 150 of 13,479)

| Class | Sample | Share | 95% interval | Population, about |
| --- | ---: | ---: | --- | ---: |
| 1 why | 82 | 54.7% | 46.7 to 62.4% | 7,369 (6,298 to 8,407) |
| 2 restates | 62 | 41.3% | 33.8 to 49.3% | 5,571 (4,557 to 6,644) |
| 3 stands in for a name | 2 | 1.3% | 0.4 to 4.7% | 180 (50 to 635) |
| 4 excuses | 0 | 0.0% | 0.0 to 2.5% | 0 (0 to 335) |
| 5 provenance only | 0 | 0.0% | 0.0 to 2.5% | 0 (0 to 335) |
| 6 a decision | 1 | 0.7% | 0.1 to 3.7% | 90 (16 to 494) |
| 7 stale or false | 0 | 0.0% | 0.0 to 2.5% | 0 (0 to 335) |
| 8 hazard | 3 | 2.0% | 0.7 to 5.7% | 270 (93 to 768) |

- **By what the block sits on**:
  - exports: 52 why, 47 restate, 1 decision, 3 hazard;
  - headers: 9 why;
  - locals: 14 why, 9 restate, 2 name;
  - members: 7 why, 6 restate.
- **Of the 62 restating blocks**:
  - 26 are fixed one-line shapes on `export declare namespace X { Encoded }` or `type X = typeof X.Type`.
  - 5 repeat the schema's own `description` annotation (research 05's duplicate).
  - 1 is a tag with no text (`packages/tooling/tool/cli/src/commands/EffectIdioms/EffectIdioms.schema.ts:169-171`,
    `@category models` alone).
- **Population checks of the mechanical part**:
  - 2,341 of the 13,479 blocks sit on `export declare namespace X` or `export type X = typeof X.Type` (17.4%; the
    sample's 26 of 150 is 17.3%). Of them, 1,485 read exactly "`X` on the wire.", "The decoded value of `X`." or "The
    encoded value of `X`, written out."; the rest are close variants ("`X` as it is written.", "The type of
    {@link X}."). The first figure here, 1,830 (13.6%), came from a shape list that was not recorded and did not
    reproduce.
  - 34 blocks have tags and no text.

### The 20 directives (all read)

- **Where**: all 20 are `oxlint-disable-next-line` comments in the vendored ui components. Our own source holds
  none.
- **Which rule**:
  - 19 silence `no-restricted-properties` above a `React.useContext` call, e.g.
    `packages/foundation/ui-system/ui/src/components/action-bar.tsx:108`.
  - 1 silences `typescript/no-unnecessary-type-assertion`
    (`packages/foundation/ui-system/ui/src/components/data-table/data-table-utils.ts:257`, above
    `String(value as string | number | boolean | bigint)`).
- **Reasons**:
  - 12 carry a reason after `--` (6 of them "the reason given in useSortableContext" or "the same context, as
    above"). Example: "the parts read what the bar was drawn with (file header)", `action-bar.tsx:108`.
  - 8 carry none (checker's recount; 11 and 9 were first given). Example: `packages/foundation/ui-system/ui/src/components/carousel.tsx:47`.
- **The type assertion is class 4.** The assertion exists only to satisfy `no-base-to-string`, and a predicate that
  narrows `value` would remove both the cast and the comment. The 19 context reads are how a compound component
  works. The comment does not excuse them; the exemption `silenced:check` gives the vendored folder does.

## Five examples a class

### 1. Says why, and the code could not say it

- "FetchHttpClient reads its fetch reference when the RPC executes, in the caller's fiber."
  `apps/inventory/src/server/Models.service.ts:212`
- "Better Auth takes the D1 binding itself. Its work after an answer (rate-limit updates, cleanup) is handed to
  `waitUntil`, so the answer does not wait for it and the Worker is not stopped before it is done."
  `apps/inventory/src/server/worker.main.ts:58`
- "Decided from the role stored now, not the one the handler read: asked for the role they have, nothing changed, so
  nothing is recorded." `packages/access/domain/src/People/PeopleStore.port.ts:288`
- "How long a piece waits for `ItemRows` to have written every row it sent: the library's 10 s is for one row."
  `packages/catalog/domain/src/Item/CreateItems.saga.ts:49`
- "A year written with two digits is never proposed: which century it means is the person's to say."
  `packages/catalog/domain/src/Review/internal/proposals.ts:303`

### 2. Restates what the code plainly does

- "Its own name when that is free, or when what holds it is the very same shape." over
  `if (plain !== name && (!R.has(schemas, plain) || sameShape(...)))`. `apps/inventory/src/api/v1/Document.rules.ts:172`
- "Nothing was written: the item is gone, already says what the edit says, or was changed by someone else." over
  three `EditOutcome` cases named `Missing`, `Same`, `Changed`. `packages/catalog/host/src/ItemStore.adapter.ts:807`
- "The take-back, recorded under its command's id and its change." over `ImportTakenBack: (taken) => …
  store.tookBack(BatchTookBack.make(...))`. `packages/catalog/domain/src/Draft/ImportBatches.projection.ts:211`
- "In the order of the file's lines, whichever rule found each." over `A.sort([...], byLine)`.
  `packages/tooling/tool/cli/src/commands/Laws/OntologyTerms.check.ts:718`
- JSDoc "`ClearChange` on the wire." over `export declare namespace ClearChange { export interface Encoded …`.
  `packages/catalog/contract/src/Assistant/values/ViewChange.value.ts:120`

### 3. Stands in for a name or structure

- "What the model is told. The catalog travels as JSON in the prompt; …" over `const system = A.join([...])`.
  Refactor: name it `systemPrompt`; the second sentence stays as a reason.
  `packages/catalog/domain/src/Assistant/Assistant.handler.ts:93`
- "In one predicate, ask whether the row names this import and its organization differs." over
  `return !Eq.equals([row.state.importId === life.id, row.state.organizationId !== organization], [true, true])`.
  Refactor: write `!(a && b)`, and the comment has nothing left to say. `packages/catalog/domain/src/Catalog.rules.ts:182`
- "In development the first test account is about to sign in: the placeholder, not a form that vanishes." over
  `probablySignedOut && !(import.meta.env.DEV && !signedOutHere())`. Refactor: extract a named predicate.
  `apps/inventory/src/web/components/app/SignedIn.component.tsx:201`
- "A file that gained a place shows them all, so the new one is found among them." This comment and the five lines
  under it appear in `Laws/ComponentNames.check.ts:244`, `PropsTypes.check.ts:232`, `Unions.check.ts:182` and,
  reworded, `PatternKeys.check.ts:356` (all under `packages/tooling/tool/cli/src/commands/`). Refactor: one shared
  helper.
  - In the population, 39 run texts repeat at 115 places. The most repeated, "The scan before parsing answers at its
    own edge: a place it stopped, or nothing." (`Laws/internal/orDieCode.ts:72`, `promiseCode.ts:252`), appears 11
    times.
- A section banner, `// ── schema plumbing ──…` (`packages/foundation/modeling/csv/src/Csv.ts:292`), and
  `// The gist projection and the vocabulary` between rules (`packages/foundation/modeling/vocabulary/src/Model.schema.ts:763`).
  Refactor: a module of its own. The population holds 68 runs that are, or open with, a banner.

### 4. Excuses behaviour that should be fixed

- "The standalone endpoint tests also exercise today's import store twin without a model host." It sits on the `else`
  of `if (O.isSome(stageUpload))` in the production upload handler. Fix: give those tests a model host or a test
  `stageUpload`, and drop the branch. `packages/catalog/domain/src/Import/Imports.handler.ts:1226`
- "papaparse reported a closing quote followed by text ("InvalidQuotes"); a quote inside an unquoted field it never
  reported, so that finding gets no Note yet." Fix: detect the stray quote ourselves, or record the gap as a decision.
  `packages/catalog/web/src/Reading/Csv.rules.ts:108`
- "The identifiers keep the subject they had in People.payload.ts: the annotations read "People/People"." The file
  is `AddPersonProblem.value.ts`, so the schema's identifier names another file's subject to keep an old
  annotation. Fix: give it its own subject, or record why identifiers must not move.
  `packages/access/contract/src/People/values/AddPersonProblem.value.ts:15`
  - 19 lines in our source say the same of their own file (`git grep -c "keeps the subject\|keep the subject"`).
- The same, for `SessionState.read.ts`. `packages/access/contract/src/Session/values/TestAccount.value.ts:15`
- Directive: `oxlint-disable-next-line typescript/no-unnecessary-type-assertion -- narrows unknown for
  no-base-to-string`. Fix: narrow with a predicate. `packages/foundation/ui-system/ui/src/components/data-table/data-table-utils.ts:257`

### 5. Provenance

The sample has one run that is provenance and nothing more. The other four examples are the provenance halves of
mixed cases, quoted for their form.

- "Locked from the press until the session answers for the organization chosen (Benjamin, 2026-12-01)." The first
  half restates `const locked = useAtomValue(switching)`; the parenthesis is all that is left.
  `apps/inventory/src/web/components/app/AppSidebar.component.tsx:163`
- "… (Benjamin, 2026-11-29, "NotSignedIn keeps its tag and gains a cause")." `packages/client/src/SayError.rules.ts:310`
- "… so no Reason cell is empty (Benjamin, 2026-12-01)." `packages/review/src/Draft/DraftWords.rules.ts:89`
- "This file is on the defaults law's `exemptions` for clean-ups only (Benjamin, 2026-11-23)."
  `packages/catalog/domain/src/Review/CellRules.rules.ts:1`
- "(decision 25: they come back at 00:00 UTC)". It names no log. Decision 25 is
  `explorations/alchemy-domain/DECISIONS.md:288` (the root `DECISIONS.md:137` holds only the later decision on the
  words, unnumbered), and a reader has to search for it. `packages/usage/contract/src/Allowance/ModelCall.payload.ts:12`

### 6. Records a decision that belongs in a decisions/ file

- "Another press's confirm stands in the model, … D1 writes only the press the model took (Benjamin, 2026-11-30)."
  `packages/catalog/domain/src/Import/Imports.handler.ts:1471`
- "Logged with both counts where it was sent; D1's take-back goes ahead (Benjamin, 2026-11-30)."
  `packages/catalog/domain/src/Import/Imports.handler.ts:1553`
- "Decision "releases and deploys": a release tag is what deploys production, so only an admin may make, move or
  delete one; …" `packages/infra/src/GitHub.stack.ts:351`
- "Production deploys after CI passed on a release branch whose head carries its tag (decisions "releases and
  deploys"). … So only main may deploy to this environment …" `packages/infra/src/GitHub.stack.ts:189`
- JSDoc: "Why a row is left out when another row with its SKU was kept: … (Benjamin, 2026-11-29: "Reason names the
  kept row")." `packages/catalog/domain/src/Review/Review.rules.ts:792`

### 7. Stale or false

None of the 400 sampled items was found false.

- **What was checked**: every file path a sampled comment names (8 runs and 8 blocks hold one; all resolve), and
  about 15 identifiers the comments name. Among them: `confirmPicture` (`Confirm/ConfirmDigest.rules.ts:109`),
  `maxStagedRows` (`Staged.read.ts:24`), `maxRowsNamed`, `leastFlexible`, `onceSignedInKnown`, `ImportCommands`'
  `confirm`, and `commit` in `Imports.handler.ts:1417`. All exist.
- **Out of sample, for the record** (research 04):
  - "step 9 of schema-and-unions moves those bodies here", in the future tense, for a step marked done
    (`packages/catalog/domain/src/values/ActStanding.value.ts:103`).
  - "the app's `src/server/Models.ts`" for a file now named `Models.service.ts`
    (`packages/infra/src/Inventory.stack.ts:297`, still there today).
  - A command over `test/server/Scale.http.test.ts`, which no tracked file matches
    (`packages/catalog/contract/src/Staging/Staged.read.ts:21`).
  - Five law headers that name `ledgers/<law>.json` files that do not exist (re-checked: `or-die`, `unions`, `waits`,
    `diagnostics`, `event-props` are absent)
    (`packages/tooling/tool/cli/src/commands/Laws/OrDie.check.ts:14` and four more).
- **Near misses**:
  - "decision 33" (`packages/ontology/src/Project.rules.ts:434`) and "decisions 26 to 31"
    (`packages/tooling/tool/cli/src/commands/Laws/Kinds.schema.ts:700`) resolve to
    `explorations/erp-ontology/DECISIONS.md:892` and `explorations/module-taxonomy/DECISIONS.md:140`.
  - Neither comment says which log. Both are true today and unfindable without a search.

### 8. A hazard the next editor needs

- "Both are always compared, so the answer takes as long whichever one was typed." (constant-time compare)
  `packages/access/domain/src/Session/StagePassword.rules.ts:53`
- "`Logger.layer` replaces the loggers, so the tracer's is listed: a line stays an event on its span."
  `apps/inventory/src/server/Telemetry.layer.ts:141`
- "A loop, not a recursion: a chain of 16,000 parents ran out of stack one frame a level."
  `packages/foundation/modeling/vocabulary/src/Rules.rules.ts:256`
- "A failed status is read from the provider's raw body: the client's own 429 codec drops `error.type`, so a spent
  quota ("insufficient_quota") would read as busy and be tried again three times."
  `packages/drivers/openrouter/src/OpenRouter.service.ts:107`
- "The key is not annotated: `annotateKey` on an `S.Opaque` class rebuilds it as its plain struct, losing the class."
  `packages/tooling/tool/cli/src/commands/Pr/Sources.schema.ts:97`
  - The same library trap is written again, in other words, at `packages/catalog/domain/src/Review/ReviewFold.rules.ts:81`.

## Mixed cases

The class given first is the one counted.

| Item | Classes | What decides it |
| --- | --- | --- |
| `AppSidebar.component.tsx:163` | 5 + 2 | Strip the provenance and what is left restates `locked` |
| `AddPersonProblem.value.ts:15`, `TestAccount.value.ts:15` | 4 + 6 | Either fix the identifier or write the rule "identifiers never move" as a decision |
| `Imports.handler.ts:1471`, `:1553`; `SayError.rules.ts:310`; `DraftWords.rules.ts:89`; `Review.rules.ts:792` | 6 + 5 | A real decision, cited by name and date rather than by a file |
| `Imports.handler.ts:1692` | 8 + "today's batch" | The hazard holds; "today's" will age |
| `importLists.ts:75` (`packages/catalog/host/src/internal/`) | 8 + 6 + 3 | A 31-line design note: D1's 100-bound-values limit (hazard), the lists-in-a-table design (decision), and a table of bind counts per statement that a test could hold instead. The counts were not checked |
| `ReviewDraft.atoms.ts:428`, `Upload.atoms.ts:621` (`packages/catalog/web/src/`) | 8 + history | "as a Promise's callback was" names the code before a port; the hazard (never inside the press) stands without it. 4 lines in our source say it |
| `GitHub.stack.ts:189` | 6 + 8 | A security rule that is a decision |
| `Inventory.stack.ts:236` (`packages/infra/src/`) | 8 + 5 + 6 | 12 lines: Durable Objects lost on replace (hazard), "host-03; Benjamin, 2026-11-26" (provenance), "Stay in packages/infra" (decision) |
| `Project.rules.ts:434`, `Kinds.schema.ts:700`, `Mutants.task.ts:1042` | 1 + 5 | A reason, with a bare decision number or a date as evidence |
| `importTakeBack.ts:221`, `draftPresses.ts:74` | 1 + 3 | A reason, but a magic 10 that wants a name, or a 7-line comment over code that wants smaller functions |
| JSDoc `Models.service.ts:596`, `HostedModel.schema.ts:1`, `SignUp.rules.ts:1`, `CellRules.rules.ts:1`, `StagePlan.rules.ts:1`, `ModelCall.payload.ts:12` | 1 + 5 | Good blocks that cite "host-18", an exploration path and round, "infra I4, I5, I8" or "decision 25" inline |
| JSDoc `ImportBatches.projection.ts:115` | 8 + 5 | "Version 1, the first; raise it when what a row holds changes" (hazard), "(decision 19)" |

Population check of the provenance part, with the regex `\b20\d\d-\d\d-\d\d\b|Benjamin|goals/|explorations/|\b[Ss]tep
\d+|\b[Dd]ecisions? \d+|#\d+|\breport \d+|\bhost-\d+|\binfra I\d`:

- Runs: 100 of 2,367 match (4.2%); the sample's 9 of 250 is 3.6%.
- JSDoc: 588 of 13,479 blocks match (4.4%); the sample's 8 of 150 is 5.3%.
  - By what the block sits on: headers 256 of 1,389, exports 247 of 8,221, locals 79 of 2,661, members 6 of 1,208.
- Every sampled hit was real provenance.
- The regex misses history phrases: "as a Promise's callback was", "as before", "today's".

## beep-effect's grammar, and this repository's rule

### beep-effect

- **The grammar**: `packages/tooling/policy-pack/lint-rules/src/rules/comment-grammar.ts`, 897 lines.
  - It sorts every comment into 15 kinds (`:53-69`) and bans four: `prose`, `jsdoc-local`, `law-disable` and
    `bad-suppression` (`:93`).
  - The kinds are tried in order (`:788-801`): shebang, directive, licence, `provenance`, generated header,
    `port-marker`, `decision-pointer`, then any other non-JSDoc comment is `prose`.
- **Allowed `//` forms**:
  - `provenance` is only `^(?:Ported from|Port of|Adapted from) \S` (`:653`); a date or a name is just prose.
  - `decision-pointer` is exactly `^decision: [a-z0-9][a-z0-9-]*$` (`:657`).
  - A suppression is a `directive` only as `oxlint-disable-next-line <rule> -- <reason>`; one without a reason is
    `bad-suppression` (`:662-673`).
- **JSDoc** is exempt on a module, an export, a member of one, or a block with a live tag (`@internal`, `@public`,
  `@expected-unused`, `@ignore`, `@deprecated`, an `import.meta.vitest` fence, `:660`). Any other block is `jsdoc-local`.
- **What the ban says**: "Rule: no comments. Why: nothing checks a comment, so it drifts or excuses the code under
  it. Fix: put it in a name, type, schema annotation, test title or assertion; record a decision under
  <package>/decisions/; fix a hack; then delete it" (`:890`).
- **The pointer's file**: it needs a `governs:` list of anchors (`file#declaration`); see the frontmatter at
  `packages/_internal/db-admin/decisions/2026-11-26-migration-proofs-run-in-process.md:1-12`. `beep decisions`
  checks each pointer and anchor (`packages/tooling/tool/cli/src/commands/Decisions/Decisions.command.ts:35`).

### This repository

- `docs/building.md:226-245`: "Comments are for the next person who has to change this" (`:228`).
- An export's block gives "the rule it protects or the decision it records, and why" (`:230-231`).
- "Explain *why*, and what was rejected" (`:242`).
- Nothing enforces any of it (research 04, the table at `04-this-repository-census.md:44-55`).
- The rule asks a comment to record a decision, which may be how the 17 provenance-bearing items in the sample came
  to be (not checked against their history).
- **Answered since** ([decision](../decisions/2026-12-03-a-comment-carries-no-provenance-but-one-checked-pointer.md)):
  a law refuses a date, a person's name, a goal, step or pull request number and a repository path in any comment or
  doc block, and a comment that rests on a decision uses `decision: <slug>`, whose file the law checks exists. The
  decision does not ask for beep's `governs:` field. Candidate (c) below is therefore the answered floor, and the
  pointer is settled; what stays open is what else the rule does.

## What each candidate rule would do to the sample

| Rule | Line-comment runs (250) | JSDoc blocks (150) | Directives (20) |
| --- | --- | --- | --- |
| **(a) beep's grammar as is** | **Removed 250 (100%)**: no sampled run is a pointer, a port marker or a "Ported from". Of them, 60 (24%; classes 2, 3, 4, 5) go cleanly by deletion or refactor. 190 (76%; classes 1, 6, 8) have no home but a `decisions/` file with a pointer, a test title, or deletion. | **Removed 25 (16.7%)**, the blocks on locals: 14 why, 9 restate, 2 name. **Kept 125** whatever they say, 53 restating ones among them, since the grammar does not read content on an export or a member. | **Removed 8** (no reason). Kept 12. |
| **(b) no `//` in src but directives and a marked hazard form; why moves to the nearest declaration's Details or Gotchas** | **Kept 27 (10.8%)** as marked hazards. **Rewritten 163 (65.2%)**: 157 reasons into JSDoc and 6 decisions into decision files. 144 of those 163 explain a line inside a function body, so the reason leaves its line for the enclosing declaration's block, which is often a local. **Removed 60 (24%)**. | Unchanged by the rule. Locals must stay allowed, or the moved text has nowhere to go. | Kept 20. |
| **(c) today's rule plus a ban on provenance** (dates, names, goal, step and PR numbers, repo paths) | **Rewritten 9 (3.6%)**: strip the parenthesis, keep the reason. **Kept 241**, the 59 of classes 2, 3 and 4 among them, which nothing catches. A ban on all repo paths also hits 6 runs that cite code, not history (e.g. `packages/catalog/host/src/internal/importFailed.ts:82` naming `Imports.handler.ts`). | **Rewritten 8 (5.3%)**. 6 of the 8 blocks that name a file name live code or an example's import, not history. | Unchanged. |

Read across the table:

- **(a) is built for a codebase whose comments are mostly noise.** Here 63% of runs are reasons and 11% are hazards.
  Under (a), each of those becomes a decision file with a `governs:` anchor, or is lost: about 1,800 runs at
  population scale against beep's 436 decision files (research 03).
- **(b) keeps the reasons but moves them away from the line they explain.** 1,981 of the 2,367 runs (83.7%) sit
  inside a block. A Details paragraph on `Imports.handler.ts`'s handler that explains line 1,471 is further from the
  code than the comment is now.
- **(c) answers only the first fear** (dates and paths go stale), and it fixes 4% of comments. The restating and
  name-shaped 22% of runs and 41% of JSDoc blocks stay.
- **A combination fits the sample better than any of the three.** A provenance ban (narrowed to dates, names, goal,
  step and decision numbers, `goals/` and `explorations/` paths) and a law against `//` on an export, plus three
  more parts:
  - A `// decision: <slug>` pointer for class 6, as beep has it.
  - A marked hazard form for class 8.
  - Generation of the 2,341 fixed-shape JSDoc summaries.
  - What it leaves to a model: the restatements, the stand-ins and the excuses.

## What a syntax-tree law can decide, and what needs a model

| Class | A law can decide | Needs a model | Evidence from the sample |
| --- | --- | --- | --- |
| Directives | With or without a reason, which rule, which folder | Whether the silenced rule should be fixed instead (D5) | 20 of 20 classified by syntax alone |
| 2 restates | Fixed-shape summaries (2,341 in the population), blocks with tags and no text (34), a summary equal to the schema's `description` (research 05: 1,079), banners (68) | Every other restatement | 32 of the 62 restating blocks carry a mechanical signal; of runs, only the 1 banner among the 30 |
| 3 stands in for a name | Identical comment text at several places (39 texts, 115 places): a signal of duplicated code | Which name or extraction, and whether it reads better | 13 of 25 sampled runs carry a signal: 6 duplicates, 7 banners |
| 4 excuses | Words such as "yet", "today's", "for now" as a signal only | Whether the reason is an excuse | 4 of 4 needed reading the branch under them |
| 5 provenance | The regex above, with no false hits in the sample | History phrases ("as before", "as a Promise's callback was") | 17 of 17 sampled provenance hits found |
| 6 decision | The pointer's form, and that its slug names a file with a `governs:` anchor (beep does this) | Whether a reason is a decision | 0 of 7 sampled decisions use a pointer; 5 cite a name and a date, 2 a decision title |
| 7 stale | A path that does not resolve, a backticked identifier the checker cannot find, "step N … moves" against a PLAN step marked done | Whether a sentence still matches the code | 0 found; research 04's 7 stale paths are of the decidable kind |
| 8 hazard | The marked form's syntax, once one exists | Whether a comment is a hazard | 27 of 27 needed reading |
| `//` on an export where JSDoc belongs | A `//` run leading an exported declaration | none | 3 of 250 (`memoryState.ts:108`, `GridWidths.rules.ts:52`, `InfraSetup.rules.ts:262`) |

Of the 400 sampled items, 63 carry a signal a law could read: 23 runs (8 banners, 6 duplicates, 9 provenance) and
40 blocks (26 fixed shapes, 5 copies of an annotation, 1 empty, 8 provenance). That is 16%. The other 337 need
a reader: a person, or a model lens in the documentation loop (research 07's pile 2).

## Findings

1. **63% of line-comment runs give a reason the code could not give** (157 of 250; about 1,490 of 2,367), and 11%
   warn of a hazard (27; about 256). Together they are 74% of runs.
2. **The "comments in place of better code" fear holds for 22% of runs**: 30 restate the code and 25 stand in for a
   name or a structure (about 520 runs). 39 comment texts repeat at 115 places, each a sign of copied code; the most
   repeated, 11 times.
3. **The "excuses" fear holds for 4 of 250 runs (1.6%, at most about 93)**, and for 1 of the 20 directives.
4. **Nothing in the 400 sampled items is false today.** At most 34 runs and 335 blocks in the population are,
   at 95%. The stale cases research 04 found are paths and step references, which a law can find.
5. **Provenance sits beside reasons, not instead of them.** Only 1 run is provenance alone. 100 runs and 588 JSDoc
   blocks carry it, 256 of the blocks in module headers. The regex has no false hit in the sample.
6. **Seven sampled comments record a decision inline**, five by name and date and two by a decision's title. None
   uses a pointer to a file. "decision 25" and "decision 33" name no log.
7. **41% of JSDoc blocks restate the code**, about 5,570 of 13,479. 2,341 are fixed-shape summaries on an
   `Encoded` namespace or a `typeof X.Type` alias, which a generator could write.
8. **Beep's grammar would remove every sampled run and 25 of 150 blocks.** It would keep 53 restating blocks,
   because it does not read content on exports.
9. **A no-line-comment rule moves 65% of runs into JSDoc**, 144 of them away from the line inside a body that they
   explain.
10. **Today's rule plus a provenance ban, now answered, rewrites 3.6% of runs and 5.3% of blocks**, and leaves the
    22% and 41% above. Its ban on all repository paths would also hit live code references: 6 of the 8 sampled runs
    and 6 of the 8 sampled blocks that name a file name live code, not history.

## Not read, not run

- **The classes**: one reader; a checker re-judged 47 of the 400 blind and agreed on 39 (83%). The 1-versus-2 line
  is where they differ (6 of 8 disagreements), so the class 1 and class 2 counts carry more than their sampling
  interval. The other 353 were not re-judged.
- **Claims not checked**:
  - The 31 lines of bind counts in `packages/catalog/host/src/internal/importLists.ts:75-105`.
  - The `@example` outputs in sampled JSDoc; nothing runs them (research 04).
  - Whether papaparse still never reports a quote inside an unquoted field (`Csv.rules.ts:108`).
- **Attachment tags**: "member" is any JSDoc whose node is not at the top level. beep's `jsdoc-member` is narrower
  (members of exported declarations), so (a)'s 25 removed blocks is a lower bound.
- **beep-effect, not read**:
  - beep's `Laws/CommentLaw.ts` and `CommentLaw.model.ts` scanner beyond grep.
  - The pending ledger under `standards/comment-law/pending`.
  - The `explorations/comment-law` packet.
- **Out of scope**:
  - Test files, configuration files and the vendored ui's own comments, beyond its 20 directives.
  - The 7 non-JSDoc `/* */` blocks.

## Questions for Benjamin

The provenance ban and the `decision: <slug>` pointer are answered
([decision](../decisions/2026-12-03-a-comment-carries-no-provenance-but-one-checked-pointer.md)); the first draft's
question on how a comment points at a decision is dropped, and its other questions are narrowed to what that decision
leaves open (checker's edit).

1. **Beyond the answered ban and pointer, what may a prose `//` comment be?**
   - (a) **(Recommended)** Prose `//` stays allowed under today's rule, with a marked hazard form for warnings and a
     model lens in the documentation loop that proposes the delete, the rename or the fix. 74% of sampled runs are
     reasons or hazards that belong beside their line (138 of the 157 reasons are inside a body); the 26% that
     should go need a reader anyway.
   - (b) beep-effect's grammar as is: no prose `//`, only pointers, directives and port markers. It turns about
     1,800 reasons and hazards into decision files or deletions.
   - (c) No `//` in src but directives and a marked hazard form; reasons move into the nearest declaration's
     **Details** or **Gotchas**. One shape, but 84% of runs explain a line inside a body, and the moved text often
     lands on a local, which needs local JSDoc allowed.
2. **The answered ban refuses a repository path in any comment. Does that include a path to live code?** 6 of the 8
   sampled runs and 6 of the 8 sampled blocks that name a file name live code (a handler, a test, an example's
   import), not history.
   - (a) **(Recommended)** Narrow it: refuse `goals/` and `explorations/` paths; a path to code is allowed and the
     law fails it when it does not resolve. A checked path cannot go stale silently, which is the decision's reason.
   - (b) Keep it whole: a code reference becomes a backticked identifier or, in JSDoc, an `@see {@link}` the docs
     checker resolves.
3. **What happens to the 2,341 fixed-shape JSDoc summaries** on an `Encoded` namespace or a `typeof X.Type` alias
   ("`X` on the wire", "The decoded value of `X`")?
   - (a) **(Recommended)** The docs tool generates them into the model, a law refuses them in source, and the
     export-JSDoc law exempts those two declaration shapes. They are 17% of all blocks and say nothing a generator
     cannot.
   - (b) Keep writing them by hand.
   - (c) Require a real sentence on each.
4. **Does a decision file a pointer names carry beep's `governs:` list of `file#declaration` anchors, checked both
   ways?** The answered decision checks only that the file exists.
   - (a) **(Recommended)** Yes, as beep does: a moved or renamed declaration then fails the check, and the loop can
     list the decisions that govern a changed file. Only the files a pointer names need the field.
   - (b) No: the file's existence is enough, as answered.
5. **What do the restatements, stand-ins and excuses get, since no law can decide them?**
   - (a) **(Recommended)** An advisory lens in the documentation loop that proposes the change as a pull request.
     337 of 400 sampled items need a reader, and the checker's blind re-judge agreed on 83%, too low for a blocking
     verdict.
   - (b) A blocking model check in CI.
   - (c) Review only, as today.
