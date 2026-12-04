---
type: Plan
title: Schema and unions, plan
description: The order of the schema-and-unions work, from the standards and the unions law to the shared schemas and one lane a package, each step's owner and where it stands.
---

# Plan

[SPEC](SPEC.md) has the lenses, the counts, the objective and the acceptance. [LANE.md](LANE.md) is the brief one
lane works from. Progress shows two ways: the `unions:check` ledger falls, and the census files lose their `open`
lines.

This packet is on branch `goals/schema-and-unions`, cut from `main` at `739d05b0`. Each later step has its own
branch from fresh `main` and its own pull request.

## Order

| # | Step | Owner | Status |
| --- | --- | --- | --- |
| 0 | This packet: the census, the idiom sheet, the lane brief | agent | done |
| 1 | Eight questions answered and written in the decision log (2026-11-30) | Benjamin | done |
| 2 | Standards: SF-6 gains the split of decision 2 and names its law. `docs/building.md` says a named literal domain is a `LiteralKit`. `docs/laws.md` and `docs/commands.md` name `unions:check`. The split and the `LiteralKit` sentence landed alone (see "Step 2 in two parts"); the law's name came with step 3 | agent | done |
| 3 | The law `unions:check` with today's ledger and its test. It waits for reference-grade's step 5 (decision 7). Same pull request as the half of step 2 that names the law. Branch `schema-unions/step-3-law`: 229 places in 88 files (see "What the law reads") | agent | done |
| 4 | Worked example by hand: `packages/review` (56 places, clusters C13 and its share of C12), then seen on screen. 48 lines moved, 8 kept with their reasons (see "Step 4: what the worked example found"); branch `schema-unions/step-4-review`, seen on screen | agent | done |
| 5 | Shared schemas, each in its owner package with its tests, in the order of "Shared schemas first" below. All seven orders landed (6 in parts, see "Order 6 in parts"; 1 as `emptyAsNone` once `Wire.schema.ts` moved into `@beep/schema`) | agent | done [history](history/2026-12-01-step-5.md) |
| 6 | Lanes, one package each, in the order of "Lanes" below. Every lane is done: a #503, b #499, c #549, d #505, e #492, f #554 and #555, g #520, h #579 and #584, i #507, j #604, k #588 and #596, l #511, m #548. The last unions ledgers went with #692 and #693 (2026-12-02) | lanes | done |
| 7 | The CLI's lane, last: its internal schemas first (C01 to C09), then its 430 places in parts. Parts 1 to 18 merged (13 to 18: #677, #679, #680, #683, #686, #689); its ledger went with #692 | lanes | done [history](history/2026-12-01-step-7-cli.md) |
| 8 | Agents and hook: `backend.md`, `frontend.md` and `domain.md` name the rules. The edit hook names a new break | agent | done [history](history/2026-12-01-step-8.md) |
| 9 | The lock-held bodies, one list with each body before and after, for one approval (decision 6). The list is drawn up and merged (#654). Benjamin chose A, C and D now, B once `LevelState` is written, E to G in a later round, and H as it is ([decision](decisions/2026-12-02-step-9-lock-families-a-c-d.md)). A and D are in the lock (#697); C was kept out, because the prover does not read `SealedBelow`'s pattern check. `LevelState` is written (#698); B was tried on it and kept out, because it fails its proofs (census line 161), and stays out ([decision](decisions/2026-12-03-family-b-kept-out.md)). E to G are kept lines for the close ([decision](decisions/2026-12-03-close-with-e-g-kept.md)) | Benjamin | done [list](history/2026-12-01-step-9-lock-held-bodies.md) |
| 10 | The kit's 20 places go on package-quality-loop's list for beep-effect. An issue or a pull request there is on Benjamin's word | agent | done [list](../package-quality-loop/beep-effect.md) |
| 11 | Close: move the last nine catalog-domain census rows after UI Grammar step 12, show Benjamin the retained rows, run `bun run check:full` and the walk, and record the result | agent | doing [retained census review](history/2026-12-03-step-11-retained-review.md) |

Benjamin's throughout, and not steps: a change that a person would see, a new exception in the law, a stored shape
that cannot keep its encoded side, and the merge of each pull request.

Step 3 comes before every lane, so no count can rise while the lanes run. Step 4 comes before step 5 because the
review region is where the first lane will learn what the brief got wrong. The brief is corrected after it.

## What the law reads (step 3)

`unions:check` is a `listedLaw` over `oxc-parser`'s tree, as the shape-rules laws are. It has a ledger in
`packages/tooling/tool/cli/ledgers/`. It leaves out the vendored components and hooks and the hashed kit, as the
other laws do. It reads the CLI itself.

| It refuses | What to write |
| --- | --- |
| A `switch` statement | The union's `.match`, or a `LiteralKit`'s `.match` |
| `x.kind === "a"` and `!==`, for `kind`, `type`, `status`, `state`, `mode`, `variant`, `step` and `outcome`, where the literal is a member of a union or a `LiteralKit` | `.match`, `.matchOrElse`, `.guards.a(x)` or `.isAnyOf(["a", "b"])(x)` |
| An `S.Union([...])` with a struct or class member and no `S.toTaggedUnion` | Close it with `S.toTaggedUnion(tag)` |

`tags:check` already refuses a `_tag` told by hand, with no ledger. `unions:check` does not read `_tag` again.

How the law knows a compared word belongs to a union, decided in step 3 by the counts on `main` at `e11164a9`
(2026-12-01):

| Form | Places | Why |
| --- | ---: | --- |
| Any word | 1,089 | 891 in the CLI: oxc's `node.type === "Identifier"`, a node typed as a record of unknowns, not a union |
| A word a schema of the same package declares | 179 | Misses a web package's words declared in its contract (`patch.kind === "edit"` in catalog-web) |
| A word a schema of any file the law reads declares | 229 | Built. The sample's one wrong place was the DOM's `document.fonts.status` |

The declared words are each string of `LiteralKit([...])` and `S.Literals([...])`, and the string of `S.Literal`,
`S.tag` and `S.TaggedStruct`'s tag. The law also leaves out the vendored ui components and hooks (`uiPackages.ts`),
as this plan says. The 229 places by form: 202 compares, 17 `switch` statements, 10 unions left open. By package:
review 66, the CLI 67, catalog-web 41, xlsx 19, catalog-domain 18, catalog-contract 8, ui 4, catalog-host 3, and one
each in csv, observability and infra. Once step 4 (#492) had merged, the ledger held 164 places in 75 files: review's
66 were gone, and main had added one open union to the CLI (`Laws/Defaults.check.ts`, a tuple or a struct, which
no tag tells apart).

A hidden sum (U2) and a sentinel (U7) cannot be read by a parser. The census holds them.

## Shared schemas first (step 5)

Each lands in its owner package before the lanes that use it. Tiers are the workspace's dependency order.

| Order | Cluster | What lands | Owner package | Before the lanes of |
| --- | --- | --- | --- | --- |
| 1 | C22 | An `Option` from `""` beside `nullAsNone` in `Wire.schema.ts`: `emptyAsNone`, after the file moved into `@beep/schema` (#640) | `@beep/schema` (local file) | access-web, client, the app, the CLI |
| 2 | C26 | `XlsxValue.match`, the OOXML attribute codecs, `CellReference` | `@beep/xlsx` | catalog-domain, catalog-web |
| 3 | C13 | `FixGroup`, `CellMark`, `RowView` (step 4 does this one) | `@inventory/review` | catalog-web |
| 4 | C12, C19, C21, C16 | The five outcomes as one `LiteralKit`. `RowId` as `S.TemplateLiteralParser`. The `Field` registry. Each command's refusals closed | `@inventory/catalog-contract` | catalog-domain, catalog-host, catalog-web, client, the app |
| 5 | C11, C30, C19 | `InForce` or `Undone`, `Below`, `PlanHistory`. The stored column keeps 0 through a getter. `ItemInstanceId` and `WriteMark` as `S.TemplateLiteralParser` ([decision](../../explorations/ideal-architecture/decisions/2026-12-01-item-instance-and-write-mark-parsers-go-in-catalog-domain.md)) | `@inventory/catalog-domain` | catalog-host, catalog-web |
| 6 | C17, C18 | A stored-row codec for each table. `S.fromJsonString` on each JSON column | `@inventory/catalog-host` | catalog-web, the app |
| 7 | C25 | `HttpStatusKind` | `@inventory/client` | catalog-web, the app |

The CLI's own clusters (C01 to C09, C29: `ToolAnswer`, `RepoPath`, `OxcNode`, `LawRead`, `Manifest`,
`ModuleSpecifier`, `DependencySpec`, `OneLine`) land inside step 7. The CLI blocks no other package.

Order 2 landed with lane b (branch `schema-unions/lane-b-xlsx`). `XlsxValue` was already a tagged union, and its
callers now use `.matchOrElse` and `.guards`. The cell reference is three codecs in `XlsxAddress.schema.ts`:
`XlsxColumnFromLetters`, `XlsxAddressFromReference` and `XlsxRangeFromReference`. `columnFromLetters`,
`XlsxAddress.parse` and `XlsxRange.parse` now decode through them. The OOXML attribute codecs are not written:
`isTrue`, the `.rels` reader and `unescaped` are readers that the defaults law exempts (decision 3), so their census
lines are `kept`.

Order 7 landed in branch `schema-unions/step-5-http-status-kind`. Lane f had told the statuses apart with
`TooManyStatus`, `ServerStatus` and `StatusMayPass` and a nested ternary. `HttpStatusKind` (`tooMany`, `serverFailed`,
`other`) is now the `LiteralKit` in `SayError.schema.ts`. `httpStatusKind` reads a status into it once, and
`statusMayPass` and the words of an answered request read it with `.match`. No sentence changed, and no other package
tells an HTTP status apart today: catalog-web and the app read `statusMayPass` and `sayError` through the client.

Order 6 in parts. It began once #601 and lane j (#604) were in, which left it about 68 census lines: 21 in
catalog-host, 41 in catalog-domain and 6 in catalog-web.

- **Part 6a** (branch `schema-unions/step-5-order-6-host`) moves four catalog-host lines (7, 21, 23 and 38):
  - `StockingColumns` reads the two stocking columns as one `Stocking`.
  - `StoredItemFromRow` reads an item row as the item it holds. The item store's three readers take it as their
    result. Line 37 stays kept until the import's two readers in `importReads.ts` follow, after quality-shortlist
    part 29 (#612) is in.
  - `ActivityLine` writes an `Activity` as the activity table holds it, so `lineOf` is no longer called at the five
    writers.
  - The totals row decodes straight into the facets' summary.
  - `ChangeWire` takes its fields from `BatchChange`.
- **Part 6b** (branch `schema-unions/step-5-order-6-host-b`, built on 6a) moves five catalog-host lines (6, 22, 27,
  33 and 34):
  - `ItemRowFromCreated` and `ReplacedCopyFromRow` read the held items' two tables.
  - `SuggestionColumns` reads and writes a suggestion through its table's columns. The read selects only the rows
    that say a whole suggestion, the rows the save's guard counts.
  - `ChangeInsert.ofPlanned` makes each change with its checks and carries the row's status.
  - `BatchRow` decodes each confirm's history event.
  - `TakeBackPreviewRead.fromState` builds the preview in both twins.

  It keeps three lines with their reasons (1, 13 and 31). Lines 12 and 32 wait for #612, as line 37 does.
- **Part 6c** takes the lines that change a catalog-domain shape, in five stacked parts, each its own branch on the
  one before:
  - Part 1 (`schema-unions/order-6c-part-codec`): `optionalPart` and `splitPartOf` read a stored part, 0 for none,
    in both twins and the host (catalog-domain 27, 32, 72, 149, 152).
  - Part 2 (`schema-unions/order-6c-stored-result`): `StoredResult` is the union of its three cases, and the result
    row's columns are selected as it names them (catalog-domain 30, catalog-host 11).
  - Part 3 (`schema-unions/order-6c-draft-compared`): `DraftWrite.kind` says which input a write is (catalog-host 5,
    catalog-domain 40). Line 2, `DraftCompared`'s blank file, is kept with its reason.
  - Part 4 (`schema-unions/order-6c-batch-plan`): `BatchWritten.plan` is a confirm's or a story's (catalog-host 8).
  - Part 5 (`schema-unions/order-6c-draft-json`): `Draft` decodes its head, moves and take-backs; `choicesJson` stays
    the guards' text (catalog-host 24, catalog-domain 158).

  The catalog-web lines that name order 6 wait on other codecs (the stored decision, items, facets) or are pure files
  `schemaSync` holds: none waits on these five.
- **Part 6d** (branch `schema-unions/order-6d-keys`) takes the composite keys the memory twins composed:
  - The draft, batch and item twins keep each write's mark as its place (`InputPlace`, `WritePlace`), compared by
    stream and number as the D1 marker row is keyed, so no `stream:seq` text is made (catalog-domain 23, 69).
  - `withFields` spreads `ItemFields` without its SKU over the stored item (catalog-domain 156).
  - `itemKeyOf` (71) is kept: the aggregate's `keyOf` needs the text at once, and `ItemInstanceId` reads it back.
- **Part 6e** (#633) gives the version a create stamps on an item one schema: `CreateVersion` reads
  `confirm/row/part` into a `CreatedRow`, and `CreateItems` and `TakeBackItems` encode it instead of joining text
  (catalog-domain 67, 75).
- **Part 6f** (#635) makes the memory twin's paired options one each: an item's `updated` (who and when) and a
  confirm's `takeBack` (who, when and the three counts) (catalog-domain 153, 154).
- **Part 6g** (#636) tells a draft's activity lines apart by `kind` (`upload`, `import`, `match`) with
  `DraftActivityLine`, a tagged union on a `LiteralKit` (catalog-domain 22).
- **Part 6h** (#638) makes a draft's confirm stamp one option: `confirmed` is a `DraftStamp` (who and when) read
  with `S.fromJsonString` from one column the host builds (catalog-domain 47, 157). Lines 62 and 63 stay kept: the
  draft's status does not govern the stamp, and `takenBackFrom` is a revision, not a sentinel.
- **Part 6i** (the closing pull request) makes the upload twin's `Upload`, `MemUpload`, `Draft` and `MemDraft` with
  their checks on (catalog-domain 159), and gives every line order 6 kept its reason:
  - The model lock holds the `DraftFact` event fields the draft readers decode at use (catalog-domain 15, 18, 19)
    and `ImportConfirmed.plan` (77); step 9 is Benjamin's.
  - The model prover reads the plan history only as text with `Str` predicates, and cannot read `Schema.is` of a
    pattern: a decoded history makes its proofs "short lists only" (catalog-domain 52 to 58).
  - The host's draft store compares the decision as JSON text in SQL, so the twin compares the same text (150).
  - Storage ports and their twins stay as the host stores them (37, 42, 74, 148, 155). Two premises were wrong:
    `decidedByName` is none for a person's change too (36), and a batch's counts and take-back are independent (42).
  - catalog-web's eight (2, 16, 18, 19, 25, 28, 91, 114) run in pure, synchronous code where `schemaSync` refuses
    a sync codec, keep a shape stored in the browser, or are written once with no second reader.
- **The last part** (branch `schema-unions/step-5-order-6-host-last`, built on 6b, after #612) moves lines 12, 32, 36
  and 37:
  - `Acting.ofMember` names who acts.
  - `StoredDecisions.fromRows` pivots the saved decisions in both twins.
  - `OneValue` bounds what an upload writes in one column.
  - The import's two item readers take `StoredItemFromRow`.
- **Part 29's files.** Line 36 (`importUploads.ts`), and everything in `importReads.ts` and `pieces.ts`, wait for
  quality-shortlist part 29 (#612), which shares those files. Line 36 goes in the last part.

C10, C15, C27 and C28 are not one schema. Each is the same idiom used on a union that exists: the lane of the
package does it.

Order 4 landed in branch `schema-unions/step-5-contract`, with three decisions of 2026-12-01: the review's five
outcomes move to the contract, the item instance and write mark parsers go in catalog-domain with order 5, and the
Field registry holds each field's label, word and whether it is required.

- `ReviewOutcome` (`Import/values/ReviewOutcome.value.ts`) is the review's five (ready, decision, cannot, out,
  already). catalog-domain's `RowOutcome` is that kit, imported, with the same words and identifier. #584's
  `OutcomeWord` can follow as its spelling in a pull request of its own.
- `RowIdParts` and `RowPositionFromRowId` in `values/RowPosition.value.ts` (one id to an `.id.ts` file): two `S.TemplateLiteralParser`s, `row-` and the row's
  number, then `.` and the part. They read exactly the texts `rowIdPattern` passes, into a `RowPosition` (`RowNumber`,
  `Option` of `RowPart`), and write it back as the same text. `rowId` stays a pure maker (`schemaSync`, LANE.md).
  catalog-domain's census line 51 (`placeInFile`) and line 34 read through it in their lanes.
- `FieldInfo` and `fieldInfo` (`Field.match`) in `values/Field.value.ts`. `fieldLabels`, `fieldWords` and
  `requiredFields` are derived from it, with the same words and order, so no caller changed.
- Each command's refusals are one union closed with `S.toTaggedUnion("_tag")`: `UploadRejection`, `MatchRejection`,
  `SuggestRejection`, `DecideRejection`, `CommitRejection`, `TakeBackRejection`, `ReopenRejection` and
  `RemoveRejection` in `Import/Import.rejection.ts`, and `EditRejection` beside the item refusals. Each endpoint
  declares `error: X.members`, so every refusal keeps its status: the error schemas and statuses of all 20 endpoints
  read the same as on `main`. catalog-web's `reviewActOutcome.ts` and catalog-domain's `refusedConfirm` read them in
  lanes k and h.

Order 5 landed in branch `schema-unions/step-5-domain` (#603). Each schema reads the stored shape it replaces and
writes the same text back, so no stored column and no lock-held body changed.

- `ActStandingFromUndoneAt` (`values/ActStanding.value.ts`) reads a group act's `undoneAt` as `InForce` (0) or
  `Undone` with its change. `inForce` and the `undoneAt` field are lock-held, so census lines 43 and 61 wait for step 9.
- `BelowStateFromText` (`values/Below.value.ts`) reads a row's `below` as `NothingBelow`, `CutBelow` or `SealedBelow`.
  `CUT` and `below` are read by the lock's bodies and the prover, so lines 16 and 160 wait for step 9.
- `PlanHistoryFromStored` and `PlanIdsFromText` (`Import/values/ConfirmPlanHistory.value.ts`) read the two plan texts
  as `RecordedPlans` (accepted and fenced as sets of `PlanId`) or `UnrecordedPlans`. `PlanId` refuses the boundary.
  The import state keeps its two texts until lane j reads the host's import row through the codec (lines 52 to 58).
- `ItemInstanceId` (`Item/values/ItemInstance.value.ts`) and `WriteMark` (`Item/values/WritePlace.value.ts`) are
  `S.TemplateLiteralParser`s: an organization and a SKU, a stream and a sequence. `HeldItems.memory.ts` reads the
  organization through `ItemInstanceId` (line 68 moved), and the take-back saga's `skuOf` its SKU (line 73, moved once
  #601 was in). The makers (lines 69 and 71) stay for order 6.

## Lanes (step 6)

Bottom-up by tier. A lane clears its package's `unions` ledger, and its `disableChecks` ledger where it has one
(decision 7). It sets each of its census lines to `moved` or `kept`.

| Lane | Package | Places | Open | Meets |
| --- | --- | ---: | ---: | --- |
| a | `@beep/csv`, `@beep/vocabulary`, `@beep/observability` | 20 | 0 | Done in branch `schema-unions/lane-a-foundation`: 12 moved, 8 kept |
| b | `@beep/xlsx` | 40 | 0 | Order 2 above is its first commit. Done in branch `schema-unions/lane-b-xlsx`: 14 moved, 26 kept |
| c | `@inventory/ui` house files, `@inventory/form` | 15 | 0 | Done in branch `schema-unions/lane-c-ui-form`: 10 moved (line 8 by ui-grammar step 8) and 5 kept, three for ui-grammar steps 10 to 12 (`ListColumn`'s screens, the sticky table's review-region callers). The kit's `unions` ledger is empty |
| d | better-auth, openrouter | 8 | 0 | Done in branch `schema-unions/lane-d-drivers`: 5 moved, 3 kept |
| e | `@inventory/review` | 56 | 0 | Done: step 4 moved 48 and kept 8, and step 3's pull request read `WorkList.tsx`'s two `mode` compares through `ListMode` |
| f | catalog-contract, client | 35 | 0 | ui-grammar's `@beep/browser` split. Done: 14 moved and 21 kept (2 of them before the lane), most for lanes h, j and k, which move the contract's callers ([decision](../../explorations/ideal-architecture/decisions/2026-12-01-lane-f-keeps-the-contract-callers-for-their-lanes.md)). First part #554, then the client's `SayError.rules.ts` after #545 in branch `schema-unions/lane-f-say-error` ([decision](../../explorations/ideal-architecture/decisions/2026-12-01-lane-f-ships-say-error-after-545.md)) |
| g | access-domain, access-host, access-web | 18 | 0 | Done: lane g moved 13 and kept 5, three of them for lanes that own the other side (client's member key, better-auth's resolved address and its refusal). alchemy-domain-uptake's people blocks meet the reshaped `MembershipLink` row |
| h | catalog-domain | 164 | 0 | alchemy-domain-uptake's moves. The lock-held bodies. Done: the lane moved 26 and kept 102, and the unions ledger is empty and gone. Part 1 (Answer, Assistant, `Catalog.memory`, Reading, Review, Row, Staging, Suggestion, `values/`; #579): 11 moved, 39 kept. 16 of the kept wait for step 9's one round: 15 are rule bodies `Catalog.lock.json` holds, or the fields and the `seal` those bodies read, and one is the reply's 0 that goes with them. 10 wait for their readers in catalog-web (lane k), 1 for catalog-host (lane j), and 12 keep their place with a reason in the census. Part 2 (Confirm, Draft, Group, Import, Item, `internal/`; branch `schema-unions/lane-h-import`): 15 moved, 63 kept. 9 of the kept wait for step 9 (lock-held bodies and the fields they read), 7 for the contract's key parsers (shared schemas order 4), and 43 for catalog-host (lane j): the stored rows' codecs and keys (order 6), the confirm plan's history (order 5), the in-memory twins of the host's stores, and the makers the host still calls. 3 wait on a replace case beside the five outcomes, which are Benjamin's, and 1 on `schemaSync` |
| i | ontology | 18 | 0 | Done in branch `schema-unions/lane-i-ontology`: 12 moved, 6 kept. It adds `Direction`, `LiftRoute` and `LiftRouteFromPath` to `@beep/vocabulary`'s `Pointer.ts` (lane a did not touch that file) |
| j | catalog-host | 38 | 0 | alchemy-domain-uptake's write side. PR #604: 7 moved, 31 kept. Moved: the filter operand's and operator's own guards and one `matchOrElse` for a number filter, `WordMatch.match`, the sort kinds as a `Data.taggedEnum`, `ItemsAsRead.guards.skipped` and `DraftStatus.is.*`; the unions ledger is gone. Of the kept, 27 wait for the shared schemas (order 4, #591 open: the outcomes kit and the `Field` registry; order 5; order 6: the host's own stored-row and JSON-column codecs), 2 are storage-port shapes whose union comes with the order-6 codecs (reference-grade step 6, #601, gave those ports only a storage refusal), and 2 are a stored event's field and a guard bind that go with the order-6 codecs. The lane also removed catalog-domain's `Confirmed`, `Decided` and `TookBack` makers (domain census 59, 60 and 66, moved), and restated the 41 domain lines and 1 catalog-web line that said "lane j" with the order or the step that owns them |
| k | catalog-web | 124 | 0 | ui-grammar. alchemy-domain-uptake. Part 1 (the package's top-level files; branch `schema-unions/lane-k-web`): 18 moved, 34 kept. Of the kept, 10 wait for the shared schemas (order 4: `RowId`'s parser and the refusals closed in the contract; order 6: the stored codecs) and 1 for catalog-host's facet query (lane j). 19 go with their other side: this browser's storage keys, the draft's confirm phase, the import and Items addresses, and `openedOf`'s reads; `SavedProgress` in `@inventory/review`; the contract's `ColumnCatalog`; and the stored conversation. 4 keep their place with a reason in the census. Part 2 (`internal/`; branch `schema-unions/lane-k-internal`, built on part 1): 8 moved, 45 kept, and the reasons of four part-1 lines that pointed at part 2 restated. Of the kept, 10 wait for the shared schemas (orders 4, 5 and 6), 2 are codecs `schemaSync` refuses in a pure loop, 20 go with the draft machine ui-grammar step 12 renames or with this browser's stored `Waiting`, its keys and its addresses, 8 with a union in catalog-domain or the contract, 1 would make two files import each other, and 4 are not union sites. The unions ledger keeps 2: the stored conversation and the upload's saved step |
| l | `apps/model`, infra | 15 | 0 | Done in branch `schema-unions/lane-l-model-infra`: 9 moved, 6 kept. infra's `unions` ledger line is off |
| m | `apps/inventory` | 54 | 0 | Done in branch `schema-unions/lane-m-inventory`: 34 moved (13 of them already on `main` when the lane began) and 20 kept, two for lane f (the client's member key), one for lane c (the theme's schema) and one for ui-grammar step 13 (the preload's page paths) |
| n | the CLI (step 7) | 430 | 0 | It holds the laws: it goes last, in parts of about 60 places. Part 5 (C04, the paths; #634): 32 moved, 2 kept ([history](history/2026-12-01-step-7-cli-part-5.md)). Part 6 (the rest of C04; #644): 8 moved, 8 kept ([history](history/2026-12-01-step-7-cli-part-6.md)). Part 7 (C10, the unions, and 419; #645): 47 moved, 1 kept, C10's ten struct-to-union lines left for a part of their own ([history](history/2026-12-01-step-7-cli-part-7.md)). Part 8 (the unclustered lines; #646): 44 moved, 12 kept, 309 (tagsCode's `Held`) left for a part of its own ([history](history/2026-12-01-step-7-cli-part-8.md)). Part 9 (C09, text read by hand; #652): 25 moved, 20 kept, with a shared `jsoncOf` and a new `Turbo.schema.ts` ([history](history/2026-12-01-step-7-cli-part-9.md)). Part 9b (C06, decoded once; #658): 12 moved, 16 kept, with `PatchKey` and `TagVersion` codecs ([history](history/2026-12-01-step-7-cli-c06.md)). Part 9c (C02, flags and readers; #661): 21 moved, 1 kept, with the ledger's `Standing` and the readers' `LawRead` as unions ([history](history/2026-12-01-step-7-cli-c02.md)). Part 9d (C05, specifiers; #662): 18 moved, 3 kept, through the one `ModuleSpecifier` schema, with `BoundName`, `ModuleShape` and `TableProblem` ([history](history/2026-12-01-step-7-cli-c05.md)). Part 9e (C07, versions and specs; #664): 14 moved, 1 kept, with the registry's address, a dependency's spec and a release's subject read once into unions ([history](history/2026-12-01-step-7-cli-c07.md)). Part 9f (C08, modes; #668): 7 moved, 1 kept, each mode matched once through its LiteralKit or read once into a union, `mutants`' selection flags into `MutantSelection` ([history](history/2026-12-01-step-7-cli-c08.md)). Part 10 (C10, hidden sums; #670): 8 moved, 2 kept as a law's own rule tables (the boundaries table and the kinds registry), with the registry's answer, check affects' verdict, the previews' account and a UI file's exports as unions ([history](history/2026-12-01-step-7-cli-part-10.md)). Part 11 (line 309; #672): 1 moved, the tags law's `Held` as a `Data.taggedEnum` ([history](history/2026-12-01-step-7-cli-part-11.md)); Part 12 (the boundaries law's words; #674): 3 kept lines moved (165, 166, 167), the law's `WorkspaceKind` typed and an unknown family or layer refused, every real package's verdict unchanged ([decision](decisions/2026-12-01-part-12-types-the-boundaries-words.md), [history](history/2026-12-01-step-7-cli-part-12.md)). Part 13 (the in-memory unions of C03, C15, C16, C22, C25 and C27; #677): 11 moved, none kept ([history](history/2026-12-01-step-7-cli-part-13.md)). Part 14 (the exit codes of C25 read into tagged enums; #679): 5 moved, none kept ([history](history/2026-12-01-step-7-cli-part-14.md)). Part 15 (C29's whitespace collapse, one rule; #680): 6 moved, none kept; `collapsedLine` in `Text.schema.ts` is the one home of the rule, and `CollapsedLine` decodes with it ([history](history/2026-12-01-step-7-cli-part-15.md)). Part 16 (C17's second copies and C19's values parsed back from strings; #683): 7 moved, none kept; op.env is read and written by one `EnvFile` codec ([history](history/2026-12-01-step-7-cli-part-16.md)). Part 17 (settings that may be absent, C22 and C23; #686): 6 moved, 1 kept (146, infra setup's checks of the reference files: [decision](decisions/2026-12-02-part-17-keeps-files-stop.md)) ([history](history/2026-12-01-step-7-cli-part-17.md)). Part 18 (the provenance footer's word `unknown`, C22; branch `schema-unions/step-7-cli-part-18`): 3 moved, none kept; `KnownPlace` and `KnownSlug` read `unknown` as none and write the same text ([decision](decisions/2026-12-02-part-18-footer-words-codec.md), [history](history/2026-12-01-step-7-cli-part-18.md)). The open count is the census's after part 18 |

Before a lane starts, its owner fetches `main` and reads the plans of the goals in its "Meets" cell. A file another
goal has open in a pull request is left for that goal to finish first.

A lane of more than about 60 places is cut into parts by folder, one pull request a part. catalog-domain,
catalog-web and the CLI are.

## What the census left unchecked

- No test file was read, and no root script or config outside a package.
- `packages/kernel/src/Wire.schema.ts` is inside lens T, and the census found nothing in it. Nobody read it again.
- Which places sit in a rule body that a model lock holds is not counted. Lane h counts them.
- Which of the 128 stored-or-wire places can keep the encoded side is not checked. Each lane checks its own, with
  the round-trip test.
- For each hidden sum in the browser, whether it is memory only is not decided. The lane decides by decision 2.
- The clusters were assigned by rules over the findings' words. A sample of 50 showed a few wrong. The counts are
  within about a tenth.
- The site counts are the readers' estimates.
- 336 places have low confidence. A lane may close one as `kept` with the reason "not a rule on data".

## Step 2 in two parts

Step 2 was written on 2026-12-01, before step 3 could start. Its two halves differ:

- SF-6's split (decision 2) and the `LiteralKit` sentence of `docs/building.md` (decision 8) are true of the code
  today and name no command. They landed on their own, in branch `schema-unions/step-2-standards`.
- SF-6's check line, `docs/laws.md` and `docs/commands.md` name `unions:check` and `bun run beep laws unions`. Neither
  exists until step 3, and a document that names a command nobody can run says what was not checked. They went in
  step 3's pull request, as the order above says.

## Step 4: what the worked example found

Written on 2026-12-01 in branch `schema-unions/step-4-review`. All 56 lines of `census/review.md` are closed:
48 `moved`, 8 `kept` with their reasons. Benjamin chose to turn the region's input into unions in this step
(`explorations/ideal-architecture/decisions/2026-12-01-the-review-regions-input-unions-go-in-step-4.md`).

What moved:

- The region's input: `ReviewRow.standing` (`open`, `problem`, `leftOut`, `stored`), `Problem.answer` (`fix`, `pick`,
  `type`, `none`), an applied mark's `how` (`typed`, `accepted`, `ruled`; `MarkAuthor` is gone) and
  `FixGroup.heading` (`value`, `labelled`, `mixed`). Each is a `LiteralKit(...).toTaggedUnion("kind")` with unnamed
  members, so the opaque-structs exception of `ReviewRegion.schema.ts` fell from 12 places to 11.
- `RowView` is a union by status, each member with only its own fields.
- In memory only, as `Data.TaggedEnum` (decision 2): `RowAnswer` (worked out once by `answerOf`, read by the table
  row, the phone's card and the actions column's width), `Outcome`, and, because they hold functions, the props
  `LoadState` (`load`), `RegionMode` (`mode`) and `WhyActions`.
- The comparisons by hand of a status, a filter, a layout or a column size read the kits' own `.is`, `.match` and
  the unions' `.guards`.

What the brief did not say, for the lanes after this one (LANE.md is corrected from this list):

- `S.decodeSync` and `S.encodeSync` are refused by the type-check (`schemaSync`). A codec proposed for a pure
  function that needs its value at once (lines 1, 21, 22, 44) cannot be called there. Such a line is `kept` with that
  reason, as `SkuKey.rules.ts` was (Benjamin, 2026-11-23).
- `defaults:check` counts a `getOrElse`, an `onNone` that returns `""` or `[]`, and `O.getOrNull` in a file with no
  ledger. A union read in a component keeps its `Option` and matches it where it is used.
- A `LiteralKit` has `.is` and `.match` but no `.isAnyOf` and no `.guards`. A union made with `toTaggedUnion` has both.
- A new file under a UI package's `internal/` is refused by `block-files:check`: an in-memory union goes in its
  module's file (`RowAnswer` is in `ReviewDraft.rules.ts`).
- A `LiteralKit` exported from a screen file breaks `fast-refresh:check`: `Layout` and `ListMode` moved to
  `internal/schema/vocabulary.ts`.
- `GridWidths.actionsFit` sizes a row with a weak guess by its proposal's buttons, while the row draws a box to type
  in. The worked example keeps that width (the `Guess` case) so no column moves. Whether the column should shrink to
  the box is a question for whoever next changes that column.

Seen on screen on 2026-12-01 (`bun run dev`, site on 1341, model on 1342, a throwaway port change not committed),
signed in as Dana Whitfield:

- "Use items_messy.csv": "200 rows read · 20 values fixed for you", Needs a decision 24, Cannot import 21, Ready
  155, "Import 155, skip 45", as on `main`.
- A group heading ("awp-1853 (1) · jlk-2867 (1) becomes each row its own value") and its Why ("Rule · Medium.");
  "Accept for the 2 ticked" took the SKU group away and "Undo: 2 fixes accepted" appeared.
- "Other category" on row 130, typed `consumables`: the row moved to Cannot import (22) with "Changed by Dana
  Whitfield", "was Component now consumables" and the reason 'Category "consumables" is not one of the 5
  categories.'; Undo put it back (24 and 21).
- An auto-fixed date's Why ("Rule · High.", "Undo this fix"): undone, the row came to Needs a decision (25) and the
  line read "19 values fixed for you". A month-or-day guess's Why offered both readings and "Reject this proposal";
  "Use 2024-06-04 (day first)" made the row Ready.
- At 700 px the queue's cards: a group card ("Accept for 2", "Review 2 one by one"), a row card for each answer
  kind ("Type another SKU", "Set first received", "Use 35.82" with "Reject this proposal", two choices). Typed
  `JLK-2868` on row 195: the clash cleared for both rows, "Import 157, skip 43".
- The confirm dialog: "43 items won't be imported (Needs a decision 22, Cannot import 21). Your file is not changed.
  Each row becomes a new item. A SKU already there is skipped; if its values differ, you choose to keep or replace
  it." with 2 typed or chosen, 16 fixed by a rule, 139 unchanged (157). "Keep reviewing"; nothing was imported.
- The gallery: `?state=loading` (skeleton rows, no Import), `?state=error` ("The review could not be prepared",
  "Try again"), and `?state=parent` (the region inside a job: no Import of its own; "Pick a unit" offered "m, as 13
  of 13 lines with this SKU say (suggested)", not preselected; picked, the parent read "17 jobs ready").

## Current state

Steps 0 through 10 are done. Since #692 and #693 no package has a `ledgers/unions.json`. The step 9 lock
dispositions are recorded in the status table above.

Benjamin's [18-row decision](decisions/2026-12-03-move-the-18-first.md) still has nine catalog-domain rows to move
after [UI Grammar step 12](../ui-grammar/PLAN.md). The [retained census review](history/2026-12-03-step-11-retained-review.md)
lists those nine and accounts for the other 402 kept rows.

The [Chromium rehearsal](history/2026-12-03-step-11-rehearsal.md) at `16d187f51` accounted for all 200 sample rows,
read back 155 stored items, took back all 155, reimported them and classified all 155 as already there on the next
upload. [PR #991](https://github.com/beep-effect/inventory-import/pull/991) records the separate 311-task full check
on its exact head `f222cf806`. The close still needs a full check and a fresh database walk after the remaining
migration, followed by the final retained review and closing note.

The shared-schema test acceptance also needs a coverage pass. The existing `emptyAsNone` and XLSX reference
tests check decoding and encoding. Add any missing `TestSchema` generation coverage before checking off that item.

## What was checked for this packet

- The census ran at `739d05b0`: 169 agents, every part read and then refuted. No part was lost.
- Each example in [IDIOMS.md](IDIOMS.md) passed the type-check under `tsconfig.base.json`. The ones that run were
  run.
- The counts in SPEC.md come from a throwaway program over the census, run from the scratchpad and not committed.
- Not checked: any finding against the code a second time by the author of this packet. Nothing on screen, since
  no code changed.
