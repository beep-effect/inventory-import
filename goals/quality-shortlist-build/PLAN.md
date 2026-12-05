---
type: Plan
title: "Build the quality loop's shortlist, plan"
description: Each of Benjamin's 27 shortlist answers as parts, one pull request a package, each with the running goal it waits for and the check that shows it failing without the change and, where a person sees it, on screen; the parts built now first, then the parts that wait, then the list for beep-effect.
---

# Plan

[SPEC](SPEC.md) has the objective, the constraints and the acceptance. Each part is one pull request from `main`. A
status is `todo`, `doing`, `done` or `dropped`, with at most one link. **Answer** is the number of the decision in the
SPEC's [Decisions](SPEC.md#decisions). The findings of a part are the lines that its question in the
[shortlist](../package-quality-loop/shortlist.md) "settles" in that package. Each finding's text and the proposed
change are in [held.md](../package-quality-loop/held.md), under the package's heading. They are not copied here.

**Check** has two parts. The first part is the test or the command that fails on `main` without the change. The second
part is what a person sees on screen, or "no screen" when a person never sees the finding.

## Now: the parts no running goal touches

Benjamin chose this order on 2026-12-01 (by dialog, relayed by the orchestrator).

| # | Part | Answer | Package | Waits for | Check | Status |
| --- | --- | --- | --- | --- | --- | --- |
| 0 | This packet | all | `goals/` | nothing | `bun run beep docs check` | done [#480](https://github.com/kriegcloud/inventory-import/pull/480) |
| 1 | The four laws, one commit each: (a) a test that narrows a `Result`, `Exit` or `Option` by hand (`assertTrue(Result.isSuccess(x))`) or with `expect(...).toBe(true)`, one law; (b) `O.match` with an identity `onSome`; (c) a type alias that is a union of string literals; (d) an arrow test body that returns `Effect.gen`. Each has a ledger at today's count, one part a package | 26 | `@beep/repo-cli`, a ledger part in each package that has places | nothing | Each law's test builds a tree with each spelling. The law refuses each spelling and prints the fix, and it passes the fixed spelling. `bun run beep laws <law>` passes on `main` with the ledger, and it refuses one place added. No screen | done [#482](https://github.com/kriegcloud/inventory-import/pull/482) |
| 2 | `PROPERTY_RUNS` joins the cache keys of `test:slow` and `test:live`, and `slowLimits` provides `propertyRuns` (`vitest.shared.ts:58`) | 24 | the root (`turbo.json`, `vitest.shared.ts`) | nothing | `turbo run test:slow --dry=json` gives one hash for `PROPERTY_RUNS=short` and `full` on `main`, and two hashes after the change. No screen | done [#483](https://github.com/kriegcloud/inventory-import/pull/483) |
| 3 | The xlsx reader's 19 findings. A value that cannot be read faithfully becomes an unreadable cell with its reason. `maxCellChars` measures decoded text. A selected alias sheet is refused as malformed | 15 | `@beep/xlsx` | nothing now. schema-and-unions lane b meets it later | One test a finding reads a built workbook that has the case. On `main`, it gives a wrong value, a date, or a failed read. After the change, it gives an unreadable cell with its reason. Seen on screen: a workbook with a blank shared-string index, uploaded. Review names the cell and its reason, and the other rows import | done [#493](https://github.com/kriegcloud/inventory-import/pull/493) |
| 4 | The csv reader's 7 findings, as part 3 says | 15 | `@beep/csv` | nothing now. schema-and-unions lane a meets it later | One test a finding, as in part 3. Seen on screen: a .csv with the case, uploaded. Review names the cell and its reason | done [#485](https://github.com/kriegcloud/inventory-import/pull/485) |

The reader parts were checked first: neither package has a `vendor.json`, so both are this repository's own code, not
copies from beep-effect.

## Later: ask before each part

No running goal moves these packages today. Their parts are not in Benjamin's first order. The orchestrator asks him
before each part starts.

| # | Part | Answer | Package | Waits for | Check | Status |
| --- | --- | --- | --- | --- | --- | --- |
| 5 | Three diagnostic schemas refuse findings the reader never emits (`CsvDiagnostic.schema.ts:104`, `:126`, `:189`) | 20 | `@beep/csv` | Benjamin's word | A property test decodes `MixedTerminators` with two equal endings, a `RaggedRecord` of width 0, a `TooManyBytes` under its cap and a `DuplicateHeader` with an empty name. Each decodes on `main` and is refused after. No screen | done [#541](https://github.com/kriegcloud/inventory-import/pull/541) |
| 6 | `SeveralMarks` keys in their one order (`Pointer.ts:488`) | 20 | `@beep/vocabulary` | Benjamin's word | A decode of keys out of order passes on `main` and is refused after. No screen | done [#543](https://github.com/kriegcloud/inventory-import/pull/543) |
| 7 | A namespace IRI with a host that does not parse is refused at start (`Model.schema.ts:764`) | 22 | `@beep/vocabulary` | Benjamin's word | A test decodes such an IRI: it passes on `main` and fails after, naming the setting. No screen | done [#544](https://github.com/kriegcloud/inventory-import/pull/544) |
| 8 | The gate cannot crash or run out of stack, and the `ConceptScheme` description is corrected (`Rules.rules.ts:215`, `:249`, `:835`, `Model.schema.ts:733`) | 24 | `@beep/vocabulary` | Benjamin's word | A test for each held case. No screen | done [#547](https://github.com/kriegcloud/inventory-import/pull/547) |
| 9 | The quota 429 is a refusal and is said at once, tested on the production transport. AI off wins over a missing key. A malformed reply gets the bad-answer sentence. An exact primary match wins (`OpenRouter.test.ts:836`, `OpenRouter.schema.ts:186`, `plan.ts:178`, `:183`, `OpenRouter.service.ts:109`) | 12 | `@beep/openrouter` | Benjamin's word. schema-and-unions lane d meets it | On `main`, the quota test on the fetch transport waits for three retries; after the change, it fails at once. Seen on screen: with AI off and no key, the assistant says AI is off. Words before and after quoted | done [history](history/2026-12-01-built-tonight.md#part-9-beepopenrouter-answer-12) |
| 10 | A blank key decodes to AI off. An infinite timeout is refused, and the refusal names the variable (`OpenRouter.config.ts:50`, `:89`) | 22 | `@beep/openrouter` | Benjamin's word | A config test for each case. Seen on screen: the app started with `OPENROUTER_API_KEY=""` shows AI off, not a start-up failure | done [history](history/2026-12-01-built-tonight.md#part-10-beepopenrouter-answer-22) |
| 11 | Better Auth's refusals map by code to app sentences, and a missing chunk offers Reload (`BetterAuthClient.service.ts:34`, `:110`). Built here: the driver's half, Better Auth's message described as the provider's text. The words and the chunk's Reload joined part 37 (decision of 2026-12-01, access/web not free) | 9 | `@beep/better-auth` | the orchestrator's word, given 2026-12-01 | No screen: nothing a person reads changed | done [#504](https://github.com/kriegcloud/inventory-import/pull/504) |
| 12 | An abandoned organization switch does not complete (`BetterAuthClient.service.ts:75`) | 6 | `@beep/better-auth` | Benjamin's word, and part 28 | A test interrupts the switch: on `main` the request completes. Seen with part 28 | done [#585](https://github.com/kriegcloud/inventory-import/pull/585) |
| 13 | `PublicUrl` refuses an empty query or fragment, and the refusal names the variable (`BetterAuth.config.ts:24`) | 22 | `@beep/better-auth` | the orchestrator's word, given 2026-12-01 | A config test with `https://app.example?`. No screen | done [#504](https://github.com/kriegcloud/inventory-import/pull/504) |
| 14 | A broken auth setup fails start-up (`BetterAuth.service.ts:174`) | 24 | `@beep/better-auth` | the orchestrator's word, given 2026-12-01 | A test with a failing adapter: on `main` the layer builds. No screen | done [#504](https://github.com/kriegcloud/inventory-import/pull/504) |
| 15 | A D1 batch with fewer answers than statements fails. `D1Instant` requires canonical text after a one-off audit (`D1.service.ts:122`, `D1Instant.schema.ts:36`) | 24 | `@beep/d1` | Benjamin's word | A test with a short batch, and the audit's count written in the pull request. No screen | done [history](history/2026-12-01-built-tonight.md#part-15-beepd1-answer-24) |
| 16 | Each setting is decoded at the boundary, and a refusal names the variable: a port of 65536, a cache API with no scheme, a blank account id, one CI reader, one `PREVIEW_ACCESS` reader (`Stage.schema.ts:547`, `GitHub.stack.ts:149`, `:175`, `:285`, `Inventory.stack.ts:195`) | 22 | `@beep/infra` | Benjamin's word. It meets reference-grade step 3 in `GitHub.stack.ts` | A config test for each value. No screen | done [#556](https://github.com/kriegcloud/inventory-import/pull/556) |
| 17 | Fixable deploy refusals print as named config errors, and only `NotFound` counts as an absent file (`OpReferences.stack.ts:99`, `:122`, `Deployment.config.ts:65`, `InfraStage.service.ts:103`) | 23 | `@beep/infra` | Benjamin's word | A test for each refusal: on `main` it is a defect. No screen | done [#535](https://github.com/kriegcloud/inventory-import/pull/535) |
| 18 | The confirm-plan sweep retries transient D1 failures as a tagged step error, and keeps real defects visible. Served requests use the configured logger (`ConfirmPlanSweep.host.ts:61`, `:63`, `Telemetry.layer.ts:115`) | 23 | `@inventory/model-app` | Benjamin's word. schema-and-unions lane l meets it | A test with a failing D1 for each case. No screen | done [history](history/2026-12-01-built-tonight.md#part-18-inventorymodel-app-answer-23) |
| 19 | The repository CLI's 24 findings, one pull request each, and the three `PrNumber` rows are one change (22 pull requests) | 25 | `@beep/repo-cli` | Benjamin's word | A test for each finding, as its held row proposes. No screen | done [part 19](history/2026-12-01-repo-cli.md) |
| 20 | The ontology gate's 15 findings, one pull request each. Gate 9's machine failures landed in [#537](https://github.com/beep-effect/inventory-import/pull/537). The remaining 14 landed in #557 through [#570](https://github.com/beep-effect/inventory-import/pull/570) | 25 | `@inventory/ontology` | Benjamin's word. schema-and-unions lane i meets it | A test for each finding, including a stopped reasoner that fails the expected-inconsistent check. No screen | done |
| 21 | One `PropertyRuns` type and its `ProvidedContext`, exported from `vitest.shared.ts`. catalog-domain's test support imports them (`vitest.shared.ts:35`) | 24 | the root and catalog-domain's `test/support.ts` | Benjamin's word | The type-check fails on `main` when the two declarations differ. No screen | done [#598](https://github.com/kriegcloud/inventory-import/pull/598) |
| 22 | The API document's six access findings: descriptions restored, caps set (`SessionState.read.ts:60`, `:111`, `Membership.value.ts:29`, `AddPersonProblem.value.ts:49`, `People.payload.ts:29`, `:47`, `:64`) | 17 | `@inventory/access-contract` | the orchestrator's word, given 2026-12-01 | A test reads the published OpenAPI document. On `main`, each field has no description; after the change, it has one. No screen | done [#506](https://github.com/kriegcloud/inventory-import/pull/506) |

## After their package's move

The parts in this list wait for a running goal to move their package. Before a part starts, the orchestrator asks
Benjamin.

| # | Part | Answer | Package | Waits for | Check | Status |
| --- | --- | --- | --- | --- | --- | --- |
| 23 | Confirm refuses and shows the refreshed review, naming each changed item. The plan's revisions go into the commit's atomic guard (`Imports.handler.ts:975`) | 1 | `@inventory/catalog-domain` | alchemy-domain-uptake (Confirm) | A slow test edits an item between the preview and Confirm. On `main`, Replace overwrites it. Seen on screen: two tabs, an edit on Items, then Confirm. The review names the item | done [history](history/2026-12-01-built-tonight.md#part-23-inventorycatalog-domain-inventorycatalog-web-and-the-app-answer-1) |
| 24 | A lead time over the cap is Cannot import, and the reason names the column, the value and the cap (`CellReading.rules.ts:307`) | 2 | `@inventory/catalog-domain` | alchemy-domain-uptake (the catalog model). schema-and-unions lane h | A review test with a lead time over the cap: Ready on `main`. Seen on screen: the row in Cannot import, and in the left-out download with its reason | done [#649](https://github.com/kriegcloud/inventory-import/pull/649) |
| 25 | Confirm's digest and the draft projection, as their held rows propose (`ConfirmDigest.rules.ts:150`, `DraftRows.projection.ts:315`) | 24 | `@inventory/catalog-domain` | alchemy-domain-uptake | A test for each finding. No screen | done [#656](https://github.com/kriegcloud/inventory-import/pull/656) |
| 26 | `SpreadsheetTable` cannot be kind csv with an xlsx format (`SpreadsheetTable.value.ts:36`). The search refusal names its column (`TableView.test.ts:179`) | 19, 9 | `@inventory/catalog-domain` | alchemy-domain-uptake. schema-and-unions lane h | A decode test, and the test's sentence with no "undefined". No screen | done [history](history/2026-12-01-built-tonight.md#part-26-inventorycatalog-domain-answers-19-and-9) |
| 27 | The import's stored records: new writes checked, stored ones read leniently, one bad suggestion dropped (7 findings) | 7 | `@inventory/catalog-contract` | schema-and-unions step 5 (order 4) and lane f | A test for each record: the write is refused, and the stored row still reads. Seen on screen: a stored suggestion broken by hand is left out (row 7 reads "Type the name for row 7") while the other still shows ("Use Copper Plate 1/4in for row 83"), and the import confirms | done [#632](https://github.com/kriegcloud/inventory-import/pull/632) |
| 28 | Counts are natural numbers that add up, refused in responses (6 findings). An item's name trimmed, one preferred vendor, tags lower case and once each, on writes (3 findings). `AiUnavailable`'s description says a bad answer may be retried. Impossible states in the assistant's columns tightened (4 findings). The API document's catalog findings (7 findings) | 10, 11, 12, 19, 17 | `@inventory/catalog-contract` | schema-and-unions step 5 (order 4) and lane f | One pull request per answer, with a test for each finding. Seen on screen: an item saved with " Bolt " and the tags "Fragile, Fragile" reads "Bolt" and "fragile" on Items | done [history](history/2026-12-01-catalog-contract.md) |
| 29 | Uploads larger than D1's byte limit say a sentence, not a 500 (`importUploads.ts:198`, `:230`) | 16 | `@inventory/catalog-host` | alchemy-domain-uptake (the host). schema-and-unions lane j | A host test with a large piece: 500 on `main`. Seen on screen: the sentence after such an upload | done [#612](https://github.com/kriegcloud/inventory-import/pull/612) |
| 30 | People: a role change racing a removal is refused, a duplicate request logs once, invited emails normalised (`PeopleStore.adapter.ts:119`, `:131`, `PeopleStore.port.ts:220`, `SignUpRule.value.ts:38`) | 16 | `@inventory/access-host`, `@inventory/access-domain` | alchemy-domain-uptake (the people blocks). schema-and-unions lane g | A test for each race. Seen on screen: an invite to an email in upper case, then sign-up with it | done [history](history/2026-12-01-built-tonight.md#part-30-inventoryaccess-host-and-inventoryaccess-domain-answer-16) |
| 31 | The test twins order as D1 does. Sign-in logs no raw header text (7 access-domain findings, 3 access-host findings) | 24 | `@inventory/access-domain`, `@inventory/access-host` | alchemy-domain-uptake (the people blocks). schema-and-unions lane g | The twin's order compared with D1's for each list. No screen | done [history](history/2026-12-01-built-tonight.md#part-31-inventoryaccess-domain-and-inventoryaccess-host-answer-24) |
| 32 | An agent refused for its role is told "Do this yourself to continue." (`Actor.context.ts:55`). The `Wire` wrapper keeps its descriptions (`Wire.schema.ts:62-72`) | 9, 17 | `@inventory/kernel` | the move of `Wire` to `@beep/schema` (decision of 2026-12-01) | A test of the sentence, and the OpenAPI field's description. No screen | done [history](history/2026-12-01-kernel-and-schema.md) |
| 33 | Long values refused in the form. History keeps the newest 200 steps. Empty rivals and choices refused, and a blank reason falls back. The review screen's 9 fixes. Impossible states tightened (5 findings). A missing chunk offers Reload (`ReviewRegion.atoms.ts:623`) | 3, 4, 8, 14, 19, 9 | `@inventory/review` | ui-grammar step 10. schema-and-unions step 4 | One pull request per answer, a test for each finding. Seen on screen: a value of 32,768 characters is refused, edit 201 still saves, a private window resumes without a crash | done [history](history/2026-12-01-built-tonight.md#part-33-inventoryreview-answers-3-4-8-14-19-and-9) |
| 34 | The form's 11 save fixes | 5 | `@inventory/form` | ui-grammar step 8. schema-and-unions lane c | A test for each finding. Seen on screen: a failed Save on the item editor shows the sayError sentence | done [#671](https://github.com/kriegcloud/inventory-import/pull/671) |
| 35 | The screen kit's 17 fixes. The upload, the grid's clipboard and the row toasts say app words (3 findings) | 13, 9 | `@inventory/ui` | ui-grammar step 8. schema-and-unions lane c | One pull request per answer. Seen on screen: a filter typed and then Back on Items, and a failed upload's sentence | done [history](history/2026-12-01-built-tonight.md#part-35-inventoryui-answers-9-and-13) |
| 36 | A pending edit stays with its organization (`Optimistic.atoms.ts:59`, `Model.atoms.ts:468`). The 13 client findings of answer 16 | 6, 16 | `@inventory/client` | ui-grammar step 9. schema-and-unions lane f | One pull request per answer. Seen on screen: an edit, then a switch of organization before it lands | done [history](history/2026-12-01-built-tonight.md#part-36-inventoryclient-answers-6-and-16) |
| 37 | The picker and writes lock until the session answers. A failed "sign in as" lands signed out (`Session.atoms.ts:436`, `:688`, `:728`). Sign-in words (`authWords.ts:19`, `SignIn.screen.tsx:76`, `Session.atoms.ts:64`). Answer 16's two findings (`SignIn.screen.tsx:314`, `Session.atoms.ts:328`). From part 11: Better Auth's refusals said by code in app sentences (`authWords.ts`, `SignIn.form.ts:202`, `Session.atoms.ts:695`), and the client chunk that fails to load (`BetterAuthClient.service.ts:110`) typed and said as a newer version with Reload. From part 34, the form's finding 10 (`Form.runtime.ts`, the shared `submit`): each mounted form gets its own submit and press atoms (`submitOf(form)`) and its own waiting flag, so `Atom.Reset` lets go of that form's attempt only, with the two-form test (two forms of one definition saved at once, the first refused and the second accepted, each ending with its own result and neither interrupted: [history](history/2026-12-01-two-forms-of-one-definition-test.md); decision "the shared form submit stays one run at a time") | 6, 9, 16 | `@inventory/access-web` | ui-grammar step 11. schema-and-unions lane g | One pull request per answer. Seen on screen: two quick organization picks, and a failed "sign in as". Words quoted before and after | done [history](history/2026-12-03-row-37-answer-6.md) |
| 38 | `ResultStep.screen.tsx:173` offers Reload. Upload, reader and Match fixes of answer 16 (5 findings). The conversation's stored entries tightened, read leniently (`Conversation.state.ts:51`, `protocol.ts:82`) | 9, 16, 19 | `@inventory/catalog-web` | ui-grammar step 12. alchemy-domain-uptake. schema-and-unions lane k | One pull request per answer. Seen on screen: an upload refused for good says its sentence once, with no retry | done [history](history/2026-12-04-row-38-close.md) |
| 39 | The import page placeholder shows the page's own step (`Workspace.component.tsx:116`) | 16 | `@inventory/app` (web) | ui-grammar step 13 | Seen on screen: a reload on Review shows the Review placeholder | done [reload proof](history/2026-12-03-review-reload.md) |
| 40 | `AiStatus` and `AiCheck` change shape together (`Api.contract.ts:61`, `:117`) | 18 | `@inventory/app` (API) | version 2 of the API document, which no goal opens yet | Nothing is built now | todo |
| 41 | The vocabulary's coherence rules stay in the gate | 21 | `@beep/vocabulary` | nothing | Nothing changes, as the answer says | done |
| 43 | Apply the [standing merge decision](https://github.com/beep-effect/inventory-import/blob/09580b61bf5a0ae521cc4c04bceb5c838d0411cc/explorations/agent-autonomy/decisions/2026-12-04-agents-merge-through-the-gate-when-green.md) and [the start rule in the spec](SPEC.md#constraints) to already-decided parts. | standing authority | each part owner | the part’s existing package dependencies | Part 40 still waits for API document v2. The upstream split stays in its own repository. | done |
| 42 | Keep or replace shows each changed field as Items holds it beside the file's value: the row's question names every field in #660's line shape; Keep and Replace each name their side, at most three fields, then "and N more" ([decision](decisions/2026-12-01-keep-or-replace-shows-the-stored-values.md)) | the orchestrator, under Benjamin's delegation | `@inventory/catalog-domain`, `@inventory/catalog-web` | nothing | Seen on screen: a fresh import of the changed sample, with one field and with four or more, and the dialog at about 390 px | done [history](history/2026-12-01-built-tonight.md#part-42-inventorycatalog-domain-and-inventorycatalog-web-keep-or-replace) |

## For beep-effect

The answer (27) is four pull requests in beep-effect, one a package. In each, the findings that break a stated rule
come first. Each comes back here with `bun run beep vendor sync`. They are not opened from this goal. The list is
Benjamin's to open, or to give to an agent in beep-effect.

| Pull request in beep-effect | Findings | Break a stated rule | Where they are |
| --- | ---: | ---: | --- |
| `@beep/types` | 10 | 2 | [beep-effect.md](../package-quality-loop/beep-effect.md), `@beep/types` |
| `@beep/identity` | 39 | 29 | [beep-effect.md](../package-quality-loop/beep-effect.md), `@beep/identity` |
| `@beep/utils` | 51 | 31 | [beep-effect.md](../package-quality-loop/beep-effect.md), `@beep/utils` |
| `@beep/schema` | 37 | 23 | [beep-effect.md](../package-quality-loop/beep-effect.md), `@beep/schema` |

## Choices made along the way

- 2026-12-01: The packet was first based on pull request 477's branch. Pull request 477 merged before the packet's
  first commit, so the packet is based on `main` at `029ba859`.
- 2026-12-01: The four laws are one pull request with one commit each, because Benjamin's order names them as one
  item.
- 2026-12-01: As built, the four laws went in as one commit, not four, in pull request 482. A second commit
  folded part (b) into the defaults law: an `O.match` whose `onSome` gives its value back is counted there as a
  fallback, and `option-identity` reads only where the defaults law does not. Benjamin chose this by dialog; it is
  recorded in `explorations/ideal-architecture/decisions/2026-12-01-an-option-match-identity-is-a-fallback.md`.
- 2026-12-01: Of part 3's findings, the format of more than 30 decimals was already handled on `main`: a test there
  keeps it not shown, and keeps wider zero-padded formats shown. Pull request 493 leaves `XlsxCell.shown` as it was.
- 2026-12-01: Part 3's reader opens a workbook whose main part has another name, and `catalog/web`'s `read.ts`
  refused such a zip as damaged before calling the reader. Benjamin delegated the choice to the orchestrator for the
  night, which chose to change it now in its own pull request ([#501](https://github.com/kriegcloud/inventory-import/pull/501)): an Office-looking zip goes to the reader,
  and a plain zip is still refused as a zip archive
  (`decisions/2026-12-01-a-workbook-whose-main-part-is-renamed-is-read.md`).
- 2026-12-01: Main went red on `defaults:check` and `literal-aliases:check` once part 1 merged: #487 had split six
  files that part 1's new baseline named while part 1 was in CI. The defaults baseline now carries a split from the
  files main names, as the ledgers do (#494, "Mends main: The root laws"); the orchestrator chose that over fixing
  the 16 places in ui-grammar's files or undoing the fold. The fold also turned "Slow tests and the data grid" red:
  create-package's empty shell held a stand-in `perKey` with an `O.match` whose `onSome` gives its value back, and
  no baseline line for it. #494 rewrites the stand-in with `O.isSome`, and the law is unchanged.
- 2026-12-01: Part 19 takes one finding at a time, only where no open pull request touches its files (the
  orchestrator, under Benjamin's delegation). Its pull requests, the finding already fixed on `main` and what waits on
  what are in [history/2026-12-01-repo-cli.md](history/2026-12-01-repo-cli.md).

- 2026-12-01: Part 27's check said Match would offer both of two columns at the same index. Benjamin's answer refuses
  such an upload instead ("Check new, read old leniently",
  `decisions/2026-12-01-stored-import-records-new-writes-checked-old-read-leniently.md`), and the answer outranks the
  row's wording (the orchestrator). The check now reads what #632's walk showed: one bad stored suggestion left out,
  the others shown. A malformed stored suggestion cannot come from a real import, so it was seen on a row edited by
  hand.
- 2026-12-01: Part 28 is five pull requests, one an answer; a status holds one link, so they are listed in
  [history/2026-12-01-catalog-contract.md](history/2026-12-01-catalog-contract.md).

## Current blocker

- 38 (`@inventory/catalog-web`) waits for ui-grammar step 12 and the catalog-web work named in the row.
- 39 (the app's web folder) waits for ui-grammar step 13.
- 40: version 2 of the API document, which no goal opens.

The morning list: the one-off audit of the stored `D1Instant` texts in the preview and production databases (part 15).
It needs the Cloudflare account.
