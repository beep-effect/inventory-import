import { describe, expect, it } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as BigDecimal from "effect/BigDecimal"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import * as Fiber from "effect/Fiber"
import * as Filter from "effect/Filter"
import { dual, identity } from "effect/Function"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as R from "effect/Record"
import type { SchemaError } from "effect/Schema"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as Atom from "effect/reactivity/Atom"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"

import type { Mock } from "vitest"
import { vi } from "vitest"

import { readerTags } from "@beep/locale/LocaleTag"

import { DraftBusy, DraftMoved } from "@inventory/catalog-contract/Import/Import.rejection"
import { PressPicture } from "@inventory/catalog-contract/Import/Press.payload"
import { reviewFailures } from "@inventory/catalog-contract/Import/ReviewFailure.catalog"
import {
  englishReason,
  englishReviewFormatters,
  englishWords
} from "@inventory/catalog-contract/Import/RowReason.catalog"
import { stampFor } from "@inventory/catalog-contract/Import/values/CatalogStamp.value"
import { ReviewFailure } from "@inventory/catalog-contract/Import/values/ReviewFailure.value"
import { RowDecision } from "@inventory/catalog-contract/Import/values/RowDecision.value"
import { RowReason } from "@inventory/catalog-contract/Import/values/RowReason.value"
import type { SavedDecisions } from "@inventory/catalog-contract/Import/values/SavedDecisions.value"
import type { ItemFields } from "@inventory/catalog-contract/Item/values/ItemFields.value"
import { StagedTable } from "@inventory/catalog-contract/Staging/Staged.read"
import { StagedCell } from "@inventory/catalog-contract/Staging/values/StagedCell.value"
import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { RowId } from "@inventory/catalog-contract/values/RowId.id"
import type { Review } from "@inventory/catalog-domain/Review/Review.rules"
import {
  Problem as ImportProblem,
  firstDecisions,
  itemsOfRow,
  noHistory,
  review
} from "@inventory/catalog-domain/Review/Review.rules"
import { costText, countText, totalText } from "@inventory/catalog-domain/Review/ValueText.rules"
import { importViewOf } from "@inventory/catalog-web/Import/ImportView.atoms"
import { leftToDecide } from "@inventory/catalog-web/Import/ImportWords.rules"
import { importReviewOf } from "@inventory/catalog-web/Import/Imports.atoms"
import { dimensionsCellText, vendorsCellText, vendorsText } from "@inventory/catalog-web/Items/ItemText.rules"
import { saveNotImported } from "@inventory/catalog-web/Result/ResultStep.atoms"
import { vendorsDraft } from "@inventory/catalog-web/Review/CellDrafts.rules"
import {
  readerRegionProblem,
  reasonShown,
  regionColumns,
  regionKinds,
  toRegionDecisions,
  toRegionRows
} from "@inventory/catalog-web/Review/ImportReview.rules"
import { liveReviewDecisionsOf, liveReviewPressOf } from "@inventory/catalog-web/Review/LiveReview.atoms"
import { reviewDeliveryOf, saveReviewCsvOf } from "@inventory/catalog-web/Review/ReviewDownload.atoms"
import { readerLanguage, readerWording } from "@inventory/client/Reader.atoms"
import { settle } from "@inventory/client/TestWorld"
import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
import { Member } from "@inventory/kernel/Member"
import { act, labelOf } from "@inventory/review/Draft/Act.rules"
import { Primary, confirmLine, heldLine, primary } from "@inventory/review/Draft/Confirm.rules"
import { count } from "@inventory/review/Draft/Counts.rules"
import { restored } from "@inventory/review/Draft/DraftStart.rules"
import { kindsOf, reasonOf } from "@inventory/review/Draft/DraftWords.rules"
import { visible } from "@inventory/review/Draft/Groups.rules"
import { heldCsv } from "@inventory/review/Draft/HeldCsv.rules"
import { decisionsLeft } from "@inventory/review/Draft/Lines.rules"
import { fixableBy, viewRows } from "@inventory/review/Draft/Standing.rules"
import { Act } from "@inventory/review/Draft/values/Act.value"
import { ReviewDecision } from "@inventory/review/Draft/values/ReviewDecision.value"
import { ReviewState } from "@inventory/review/Draft/values/ReviewState.value"
import { RowView } from "@inventory/review/Draft/values/RowView.value"
import { saveHeldRows } from "@inventory/review/Region/HeldDownload.browser"
import { defaultReviewWords } from "@inventory/review/Region/ReviewWords.data"
import { Problem } from "@inventory/review/Region/values/Problem.value"
import { ProblemKind } from "@inventory/review/Region/values/ProblemKind.value"
import { ReviewColumn } from "@inventory/review/Region/values/ReviewColumn.value"
import { ReviewRow } from "@inventory/review/Region/values/ReviewRow.value"
import { ReviewWords } from "@inventory/review/Region/values/ReviewWords.value"
import { sourceLead, sourceWordsFor } from "@inventory/ui/ProposalSource.rules"
import { saveCsv } from "@inventory/ui/SaveFile.browser"
import { toast } from "@inventory/ui/components/toast"

import { ReviewScreen, reviewScreen } from "../../src/Review/ReviewScreen.catalog.ts"
// What the review says must be true and must be enough to act on. Each test is a sentence that was wrong on a screen
// built from this starter: a rule's suggestion called "a guess by the model", a row with no fix that said nothing
// about why, rows nothing here can fix counted as decisions, an enabled import button that could do nothing, money
// shown as "31.4", and the same status word kept in two places. A table wider than the screen is the review package's
// own layout check.
import { importNo, registryOnTestClock, registryStart, viewAt } from "../support/catalog.ts"
import { sample } from "../support/files.ts"
import { modelWorld } from "../support/modelWorld.ts"
import { stage } from "../support/stage.ts"
import { installTabStorage } from "../support/tabStorage.ts"

vi.mock("@inventory/ui/SaveFile.browser", () => ({ saveCsv: vi.fn() }))

it("words a boolean choice in the preview language and keeps the accepted file values on the buttons", () => {
  const registry = AtomRegistry.make()
  registry.set(readerLanguage, readerTags.preview)
  const words = registry.get(readerWording)
  const issue = ImportProblem.make({
    kind: "Boolean",
    tone: "Decision",
    field: O.some("isActive"),
    reason: RowReason.cases.InvalidBoolean.make({ field: "isActive", cell: "maybe" }),
    ask: O.some("Choose true or false"),
    choices: ["true", "false"]
  })
  const problem = readerRegionProblem({ problem: issue, words, withoutRivals: false, groups: {}, stored: [] })
  expect(O.toArray(problem.ask)).toEqual([expect.stringMatching(/^\[/)])
  expect(problem.answer).toMatchObject({
    kind: "Pick",
    column: "isActive",
    choices: [
      { label: "true", value: "true" },
      { label: "false", value: "false" }
    ]
  })
})

it("attributes the review summary's fixes to automatic rules in Spanish", () => {
  const registry = AtomRegistry.make()
  registry.set(readerLanguage, readerTags.spanish)
  const words = registry.get(readerWording)
  expect(words.say(ReviewScreen.cases.Fixed.make({ count: 20 }), reviewScreen)).toBe(
    "20 valores corregidos automáticamente"
  )
  registry.dispose()
})

type SampleRows = {
  readonly current: Review
  readonly decisions: SavedDecisions
  readonly rows: ReadonlyArray<ReviewRow>
}

// As the screen opens a file: the draft a new import starts with (the rules' own fixes held back as proposals).
const sampleRows: {
  (storedItems: ReadonlyArray<ItemFields>): (name: string) => Effect.Effect<SampleRows>
  (name: string, storedItems: ReadonlyArray<ItemFields>): Effect.Effect<SampleRows>
} = dual(2, (name: string, storedItems: ReadonlyArray<ItemFields>): Effect.Effect<SampleRows> =>
  Effect.map(stage(sample(name)), (table) => {
    const decisions = firstDecisions({ table, choices: [], mode: "Propose", itemsOf: itemsOfRow })
    const current = review({
      formatters: englishReviewFormatters,
      ...noHistory,
      table,
      choices: [],
      decisions,
      storedItems
    })
    return { current, decisions, rows: toRegionRows(current, decisions) }
  })
)

describe("who is behind a suggestion", () => {
  it("names the model only when the caller says a model made it", () => {
    expect(sourceWordsFor(O.some("Model")).tip).toContain("model")
    for (const source of ["Rule", "Person", undefined] as const) {
      const words = sourceWordsFor(O.fromUndefinedOr(source))
      expect(`${words.tag} ${words.hidden} ${words.tip}`).not.toMatch(/model/i)
    }
    expect(sourceLead({ by: O.some("Rule"), confidence: O.some("Low") })).toBe("Rule, low confidence")
    expect(sourceLead({ by: O.none(), confidence: O.some("Low") })).toBe("Suggestion, low confidence")
  })

  it.effect("calls the sample's low-confidence date reading a rule's, never a model's", () =>
    Effect.map(sampleRows("items_messy.csv", []), ({ rows }) => {
      const fixes = A.flatMap(rows, (row) => [
        ...row.applied,
        ...ReviewRow.problemOf(row).pipe(
          O.flatMap((problem) => Problem.fixOf(problem)),
          O.toArray
        )
      ])
      const questions = A.filter(fixes, (fix) => O.contains(fix.confidence, "Low"))
      expect(questions.length).toBeGreaterThan(0)
      for (const fix of fixes) expect(fix.by).toEqual(O.some("Rule"))
      for (const fix of questions) expect(sourceLead({ by: fix.by, confidence: fix.confidence })).not.toMatch(/model/i)
    })
  )
})

describe("a second load after a confirm that took accepted proposals", () => {
  it.effect(
    "counts every stored item as Already there, and the views, the footer and the confirm step say the same numbers",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const table = yield* stage(sample("items_messy.csv"))
      // The first import: six rows are ready only because their proposal was accepted.
      const accepted = R.map(
        {
          "row-55": { accepted: ["unitCost"] },
          "row-85": { accepted: ["quantityOnHand"] },
          "row-135": { accepted: ["category"] },
          "row-172": { accepted: ["category"] },
          "row-186": { accepted: ["quantityOnHand"] },
          "row-191": { accepted: ["unitCost"] }
        },
        RowDecision.fromFlags
      )
      const first = review({
        formatters: englishReviewFormatters,
        ...noHistory,
        table,
        choices: [],
        decisions: accepted,
        storedItems: []
      })
      const stored = A.filterMap(
        first.rows,
        Filter.fromPredicateOption((each) => each.item)
      )
      expect([first.counts.ready, stored.length]).toEqual([161, 161])
      // The same file again, nothing decided: each of the six is offered its proposal no more, its item is stored.
      const current = review({
        formatters: englishReviewFormatters,
        ...noHistory,
        table,
        choices: [],
        decisions: {},
        storedItems: stored
      })
      expect([current.counts.already, current.counts.decision, current.counts.cannot, current.counts.ready]).toEqual([
        161, 18, 21, 0
      ])
      const statusOf = (rowNumber: number) =>
        A.map(
          A.filter(current.rows, (each) => each.rowNumber === rowNumber),
          (each) => each.status
        )
      expect(A.flatMap([55, 85, 135, 172, 186, 191], statusOf)).toEqual(A.replicate("Already", 6))
      // A SKU that does not read yet as written keeps its row waiting, stored or not.
      expect(A.flatMap([148, 195], statusOf)).toEqual(["Needs", "Needs"])
      const counts = count(
        viewRows({
          columns,
          recheck: O.none(),
          fixable: fixableBy([]),
          rejects: false,
          rows: toRegionRows(current, {}),
          state: ReviewState.empty
        })
      )
      expect([counts.stored, counts.needs, counts.cannot, counts.ready, counts.out, counts.total]).toEqual([
        161, 18, 21, 0, 0, 200
      ])
      const words = ReviewWords.make({ stored: "Already there" })
      expect(heldLine(counts, words)).toBe(
        "200 won't be imported: Needs a decision 18, Cannot import 21, Already there 161"
      )
      expect(confirmLine({ reader: englishWords, counts, noun: ["item", "items"], words })).toBe(
        "200 items won't be imported (Needs a decision 18, Cannot import 21, Already there 161). Your file is not changed."
      )
    })
  )
})

describe("an open import's card on the Upload step", () => {
  it("names the rows that wait for a decision and the rows that cannot be imported apart, as the review counts them", () => {
    expect(leftToDecide({ decision: 24, cannot: 21, rows: 200 })).toBe(
      "24 of 200 rows need a decision, 21 cannot be imported"
    )
    expect(leftToDecide({ decision: 1, cannot: 0, rows: 25 })).toBe("1 of 25 rows needs a decision")
    expect(leftToDecide({ decision: 0, cannot: 21, rows: 200 })).toBe("21 of 200 rows cannot be imported")
    expect(leftToDecide({ decision: 0, cannot: 0, rows: 200 })).toBe("Nothing left to decide")
  })
})

describe("every row says why", () => {
  it.effect("gives each row of the sample that is not ready a sentence, the row with no fix included", () =>
    Effect.map(sampleRows("items_messy.csv", []), ({ current, decisions, rows }) => {
      const views = viewRows({
        columns,
        recheck: O.none(),
        fixable: fixableBy([]),
        rejects: false,
        rows,
        state: restored(toRegionDecisions(decisions))
      })
      const kinds = kindsOf(regionKinds)
      const open = A.filter(views, (view) => view.status === "Needs")
      expect(open.length).toBe(current.counts.needs)
      // A row with an empty SKU has no fix, only a refusal: it still says why, in the domain's own sentence.
      const noFix = A.filter(open, (view) =>
        RowView.openProblem(view).pipe(
          O.flatMap((problem) => Problem.fixOf(problem)),
          O.isNone
        )
      )
      expect(noFix.length).toBeGreaterThan(0)
      for (const view of open) {
        const expectedSome1 = A.findFirst(current.rows, (row) => row.id === view.row.id)
        assertTrue(O.isSome(expectedSome1), "expected A.findFirst(current.rows, (row) => row.id === view.row.id)")
        const domain = expectedSome1.value
        // The first problem's sentence, and how many more the row has behind it.
        const expectedSome2 = domain.reason
        assertTrue(O.isSome(expectedSome2), "expected domain.reason")
        expect(reasonOf({ words: defaultReviewWords, view, kinds })).toBe(
          reasonShown(englishReason(expectedSome2.value), domain.reasons.length)
        )
      }
    })
  )
})

// A kind nothing on the screen can settle: the item the row names is not in the system yet.
const kinds: ReadonlyArray<ProblemKind> = [
  ProblemKind.make({ id: "unit", label: "Unit", tone: "Decision", fixable: true }),
  ProblemKind.make({ id: "unknown", label: "Not in system", tone: "Blocker", fixable: false })
]
const columns: ReadonlyArray<ReviewColumn> = [ReviewColumn.make({ display: identity, id: "name", label: "Name" })]
const row: {
  (extra: Partial<Parameters<typeof ReviewRow.make>[0]>): (line: number) => ReviewRow
  (line: number, extra: Partial<Parameters<typeof ReviewRow.make>[0]>): ReviewRow
} = dual(2, (line: number, extra: Partial<Parameters<typeof ReviewRow.make>[0]>): ReviewRow =>
  ReviewRow.make({
    id: `row-${line}`,
    line,
    cells: { name: `Item ${line}` },
    ...extra
  })
)
const unknownItem = (line: number) =>
  row(line, {
    standing: ReviewRow.standingOf(
      O.some(Problem.make({ kind: "unknown", reason: O.some(`Item ${line} is not in the system yet.`) }))
    )
  })

describe("rows that cannot be fixed here", () => {
  const rows = [
    row(2, {}),
    unknownItem(3),
    unknownItem(4),
    row(5, {
      standing: ReviewRow.standingOf(O.some(Problem.make({ kind: "unit", answer: { kind: "Type", column: "name" } })))
    })
  ]
  const fixable = fixableBy(kinds)
  const views = viewRows({ columns, recheck: O.none(), rejects: false, rows, state: ReviewState.empty, fixable })

  it("are counted apart from the decisions, with their reason, and never offer an answer", () => {
    const counts = count(views)
    expect([counts.ready, counts.needs, counts.cannot, counts.out]).toEqual([1, 1, 2, 0])
    expect(counts.needs + counts.cannot + counts.ready + counts.out + counts.stored).toBe(counts.total)
    expect(decisionsLeft(views, [])).toBe(1)
    expect(A.map(visible({ kind: O.none(), views, filter: "Cannot" }), (view) => view.row.line)).toEqual([3, 4])
    expect(A.map(visible({ kind: O.none(), views, filter: "Needs" }), (view) => view.row.line)).toEqual([5])
    const cannot = A.findFirst(views, (view) => view.row.line === 3)
    expect(O.map(cannot, (view) => reasonOf({ words: defaultReviewWords, view, kinds: kindsOf(kinds) }))).toEqual(
      O.some("Item 3 is not in the system yet.")
    )
    expect(
      labelOf(
        act({
          columns,
          recheck: O.none(),
          rejects: false,
          rows,
          state: ReviewState.empty,
          action: { type: "LeaveOut" as const, rowIds: ["row-3"] },
          fixable
        })
      )
    ).toBe("")
    expect(heldLine(counts, defaultReviewWords)).toBe("3 won't be imported: Needs a decision 1, Cannot import 2")
  })

  it("do not hold the import back", () => {
    expect(
      primary({
        reader: englishWords,
        closing: O.none(),
        words: defaultReviewWords,
        columns,
        counts: count(views),
        noun: ["item", "items"]
      })
    ).toEqual(Primary.Import({ label: "Import 1 item" }))
  })
})

describe("a button that could do nothing is never offered", () => {
  const noun = ["item", "items"] as const

  it("is idle while decisions are open and nothing is ready", () => {
    const counts = count(
      viewRows({
        columns,
        recheck: O.none(),
        fixable: fixableBy([]),
        rejects: false,
        rows: [
          row(2, {
            standing: ReviewRow.standingOf(
              O.some(Problem.make({ kind: "unit", answer: { kind: "Type", column: "name" } }))
            )
          })
        ],
        state: ReviewState.empty
      })
    )
    expect(
      primary({ reader: englishWords, closing: O.none(), words: defaultReviewWords, columns, counts, noun })
    ).toEqual(Primary.Idle({ label: "No items ready yet" }))
  })

  it("gives way to words when only rows nothing here can fix are left", () => {
    const counts = count(
      viewRows({
        columns,
        recheck: O.none(),
        rejects: false,
        rows: [unknownItem(2)],
        state: ReviewState.empty,
        fixable: fixableBy(kinds)
      })
    )
    expect(
      primary({ reader: englishWords, closing: O.none(), words: defaultReviewWords, columns, counts, noun })
    ).toEqual(Primary.Done({ label: defaultReviewWords.nothingToImport }))
  })

  it.effect(
    "ends a second load of the same file on 'Nothing new' once every row is already there",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      // Every item of the clean sample is stored, as after a first import of every row.
      const first = yield* sampleRows("items_clean.csv", [])
      const items = A.filterMap(
        first.current.rows,
        Filter.fromPredicateOption((each) => each.item)
      )
      expect(items.length).toBe(25)
      const { rows } = yield* sampleRows("items_clean.csv", items)
      const counts = count(
        viewRows({ columns, recheck: O.none(), fixable: fixableBy([]), rejects: false, rows, state: ReviewState.empty })
      )
      expect(counts.stored).toBe(25)
      expect(
        primary({ reader: englishWords, closing: O.none(), words: defaultReviewWords, columns, counts, noun })
      ).toEqual(Primary.Done({ label: "Nothing new: this file is already in" }))
    })
  )
})

/** The rows a review leaves out, by id. */
const leftOutIn = (decisions: SavedDecisions): ReadonlyArray<string> =>
  A.sort(R.keys(R.filter(decisions, ({ place }) => place.kind === "LeftOut")), Order.String)

/** The file a download saves for the rows left out, a line each. */
const csvOf = (rows: ReadonlyArray<string>): string =>
  A.join(["Row,Reason", ...A.map(rows, (id) => `${id},Left out`)], "\n")

/**
 * Dana's page with the review of a three-row import at change 9, each decision the model has making the next change.
 * A decision of Dana's runs `decide` before the model has it. `save` presses the download as the region does, with a
 * view of the import read at change 3: it waits, takes the rows on screen, runs `writing` and delivers their CSV.
 * `sent` is told the change and revision each download named, and one that names an earlier change is refused as the
 * server refuses it. `heldAt` gives the rows the model had left out at a change.
 */
const reviewHeld = Effect.fnUntraced(function* (input: {
  readonly id: ImportId
  readonly decide: Effect.Effect<void>
}): Effect.fn.Return<
  {
    readonly sent: Mock<(change: number, revision: number) => void>
    /** Told each time the page asks for the review. */
    readonly read: Mock<() => void>
    readonly save: (writing: Effect.Effect<void>) => Effect.Effect<void>
    readonly leaveOut: (rowId: string) => void
    /** Lee leaves a row out from a page of their own; this page is not told. */
    readonly leeLeavesOut: (rowId: string) => Effect.Effect<void>
    /** This page reads the review again. */
    readonly readAgain: Effect.Effect<void>
    /** Done once this page has the review it last asked for. */
    readonly answered: Effect.Effect<void>
    readonly heldAt: (change: number) => ReadonlyArray<string>
  },
  never,
  Scope.Scope
> {
  const { id, decide } = input
  const owner = Member.make({
    id: MemberId.make("mem_dana"),
    name: "Dana Whitfield",
    role: "editor",
    organizationId: OrganizationId.make("org_prairie"),
    organizationName: "Prairie"
  })
  const lee = Member.make({
    id: MemberId.make("mem_lee"),
    name: "Lee Park",
    role: "editor",
    organizationId: OrganizationId.make("org_prairie"),
    organizationName: "Prairie"
  })
  const table = StagedTable.make({
    fileName: "items.csv",
    kind: "Csv",
    sheet: O.none(),
    headerRowNumber: 1,
    columns: [{ index: 0, letter: "A", label: "SKU" }],
    rows: A.map(["BOLT", "NUT", "WASHER"], (text, index) => ({
      rowNumber: index + 2,
      cells: [StagedCell.make({ text, shown: O.none() })]
    })),
    notes: []
  })
  const model = yield* modelWorld({ importId: id, table, owner, members: [owner, lee] })
  const member = yield* model.memberAs(owner)
  const colleague = yield* model.memberAs(lee)
  // The rows the model has left out, in the order it had them.
  const landed: Array<string> = []
  const changeNow = () => 9 + landed.length
  const lands = (rowId: string) =>
    Effect.andThen(
      model.drain,
      Effect.sync(() => landed.push(rowId))
    )
  const read = vi.fn<() => void>()
  const ImportReview: typeof member.ImportReview = (...args: Parameters<typeof member.ImportReview>) =>
    Effect.sync(read).pipe(
      Effect.andThen(member.ImportReview(...args)),
      Effect.map((review) =>
        Struct.assign(review, { press: PressPicture.make({ seen: changeNow(), shown: "the review's digest" }) })
      )
    )
  const DecideRow: typeof member.DecideRow = (...args: Parameters<typeof member.DecideRow>) =>
    decide.pipe(
      Effect.andThen(member.DecideRow(...args)),
      Effect.tap(() => lands(args[0].row))
    )
  const sent = vi.fn<(change: number, revision: number) => void>()
  const registry = yield* registryOnTestClock({
    ...registryStart,
    signedIn: O.some(Atom.make(O.some(owner)).pipe(Atom.keepAlive)),
    model: O.some({ ...member, ImportReview, DecideRow }),
    endpoints: {
      imports: {
        recordReviewDownload: Effect.fnUntraced(function* ({ payload }): Effect.fn.Return<void, DraftMoved> {
          sent(payload.change, payload.revision)
          const change = changeNow()
          if (payload.change !== change)
            return yield* DraftMoved.make({
              detail: ReviewFailure.cases.MovedReviewDownload.make({}),
              change,
              revision: payload.revision
            })
        })
      }
    }
  })
  registry.mount(importReviewOf(id))
  const answered = AtomRegistry.getResult(registry, importReviewOf(id), { suspendOnWaiting: true }).pipe(
    Effect.orDie,
    Effect.asVoid
  )
  yield* answered
  const delivery = reviewDeliveryOf({
    registry,
    view: viewAt({ id, change: 3, revision: 7 }),
    stamp: stampFor(readerTags.english)
  })
  const save = Effect.fnUntraced(function* (writing: Effect.Effect<void>): Effect.fn.Return<void> {
    yield* delivery.ready
    const rows = O.match(registry.get(liveReviewDecisionsOf(id)), { onNone: A.empty<string>, onSome: leftOutIn })
    const deliver = delivery.take()
    yield* writing
    yield* deliver({ fileName: "not-imported.csv", csv: csvOf(rows), rows: rows.length })
  })
  const leaveOut = (rowId: string) =>
    registry.set(
      liveReviewPressOf(id),
      Act.cases.Row.make({
        type: "Row",
        step: `leave-out-${rowId}`,
        row: rowId,
        label: `Leave out ${rowId}`,
        decision: ReviewDecision.make({ place: { kind: "LeftOut", wasKept: false } })
      })
    )
  const leeLeavesOut = Effect.fnUntraced(function* (rowId: string): Effect.fn.Return<void> {
    yield* colleague
      .DecideRow({
        importId: id,
        row: RowId.make(rowId),
        step: `lee-leaves-out-${rowId}`,
        opening: 0,
        sawGroup: 0,
        covered: false,
        asItReads: false,
        saw: 0,
        sawUndone: 0,
        flags: '{"out":true}',
        madeOn: 0,
        label: `Leave out ${rowId}`,
        redoes: O.none(),
        notice: ""
      })
      .pipe(Effect.orDie)
    yield* lands(rowId)
  })
  const readAgain = Effect.andThen(
    Effect.sync(() => registry.refresh(importReviewOf(id))),
    answered
  )
  const heldAt = (change: number) => A.sort(A.take(landed, change - 9), Order.String)
  return { sent, read, save, leaveOut, leeLeavesOut, readAgain, answered, heldAt }
})

describe("status words", () => {
  it("are set once by the caller and said everywhere they show", () => {
    const words = ReviewWords.make({ out: "Skipped", stored: "In stock already", needs: "Waiting on you" })
    const rows = [
      row(2, {
        standing: ReviewRow.standingOf(O.some(Problem.make({ kind: "unit", answer: { kind: "Type", column: "name" } })))
      }),
      row(3, {}),
      row(4, { standing: { kind: "Stored" } })
    ]
    const left = act({
      columns,
      recheck: O.none(),
      fixable: fixableBy([]),
      rejects: false,
      rows,
      state: ReviewState.empty,
      action: { type: "LeaveOut" as const, rowIds: ["row-3"] }
    }).state
    const views = viewRows({ columns, recheck: O.none(), fixable: fixableBy([]), rejects: false, rows, state: left })
    const csv = heldCsv({ views, columns, problemKinds: kinds, words })
    expect(csv).toContain("3,Skipped,Item 3")
    expect(csv).toContain("4,In stock already,Item 4")
    expect(csv).not.toContain(defaultReviewWords.out)
    expect(heldLine(count(views), words)).toBe("3 won't be imported: Waiting on you 1, Skipped 1, In stock already 1")
  })

  it.effect(
    "records the exact CSV from an unsaved Review choice before saving it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, SchemaError, Scope.Scope> {
      const rows = [row(2, {}), row(3, {})]
      const state = act({
        columns,
        recheck: O.none(),
        fixable: fixableBy([]),
        rejects: false,
        rows,
        state: ReviewState.empty,
        action: { type: "LeaveOut", rowIds: ["row-3"] }
      }).state
      const views = viewRows({ columns, recheck: O.none(), fixable: fixableBy([]), rejects: false, rows, state })
      const held = {
        views,
        columns,
        problemKinds: kinds,
        words: ReviewWords.make({ out: "Excluida" }),
        headings: ["Fila", "Motivo"] as const
      }
      const view = viewAt({ revision: 7 })
      const recorded = yield* Deferred.make<void>()
      const release = yield* Deferred.make<void>()
      const receipt = vi.fn()
      const registry = yield* registryOnTestClock({
        ...registryStart,
        endpoints: {
          imports: {
            recordReviewDownload: Effect.fnUntraced(function* ({ params, payload }): Effect.fn.Return<void> {
              receipt(params.id, payload)
              yield* Deferred.succeed(recorded, undefined)
              yield* Deferred.await(release)
            })
          }
        }
      })
      const fileName = "not-imported.csv"
      registry.set(readerLanguage, readerTags.spanish)
      const csv = heldCsv({ ...held, reader: registry.get(readerWording) })
      const hash = yield* Effect.promise(() => crypto.subtle.digest("SHA-256", new TextEncoder().encode(csv)))
      const csvHash = yield* S.encodeEffect(S.Uint8ArrayFromHex)(new Uint8Array(hash))
      const saved = yield* Effect.forkChild(
        saveHeldRows({
          fileName,
          held,
          reader: registry.get(readerWording),
          writer: Effect.succeed({ heldCsv }),
          deliver: (file) =>
            Effect.sync(() =>
              registry.set(saveReviewCsvOf(view.id), {
                view,
                change: view.change,
                file,
                stamp: stampFor(readerTags.spanish)
              })
            ).pipe(
              Effect.andThen(AtomRegistry.getResult(registry, saveReviewCsvOf(view.id), { suspendOnWaiting: true }))
            )
        }),
        { startImmediately: true }
      )
      yield* Deferred.await(recorded)
      expect(receipt).toHaveBeenCalledExactlyOnceWith(
        view.id,
        expect.objectContaining(
          Struct.assign(
            Struct.assign(
              {
                change: view.change,
                revision: view.revision
              },
              stampFor(readerTags.spanish)
            ),
            {
              csvHash,
              rows: 1
            }
          )
        )
      )
      expect(saveCsv).not.toHaveBeenCalled()
      yield* Deferred.succeed(release, undefined)
      yield* Fiber.join(saved)
      expect(csv).toContain("Fila,Motivo,Name")
      expect(csv).toContain("3,Ha omitido esta fila.,Item 3")
      expect(csv).not.toContain("Item 2")
      expect(saveCsv).toHaveBeenCalledExactlyOnceWith(fileName, csv)
    })
  )

  it.effect(
    "saves both files where another import's review is downloaded while the first is still being recorded",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      vi.mocked(saveCsv).mockClear()
      const slow = viewAt({ id: importNo(96), change: 3, revision: 7 })
      const quick = viewAt({ id: importNo(97), change: 5, revision: 2 })
      const recorded = yield* Deferred.make<void>()
      const release = yield* Deferred.make<void>()
      const registry = yield* registryOnTestClock({
        ...registryStart,
        endpoints: {
          imports: {
            recordReviewDownload: Effect.fnUntraced(function* ({ params }): Effect.fn.Return<void> {
              if (params.id !== slow.id) return
              yield* Deferred.succeed(recorded, undefined)
              yield* Deferred.await(release)
            })
          }
        }
      })
      const stamp = stampFor(readerTags.english)
      const deliverSlow = reviewDeliveryOf({ registry, view: slow, stamp }).take()
      const deliverQuick = reviewDeliveryOf({ registry, view: quick, stamp }).take()
      const saving = yield* Effect.forkChild(
        deliverSlow({ fileName: "slow-not-imported.csv", csv: csvOf(["row-2"]), rows: 1 }),
        { startImmediately: true }
      )
      yield* Deferred.await(recorded)
      yield* deliverQuick({ fileName: "quick-not-imported.csv", csv: csvOf(["row-3"]), rows: 1 })
      expect(saveCsv).toHaveBeenCalledExactlyOnceWith("quick-not-imported.csv", csvOf(["row-3"]))
      yield* Deferred.succeed(release, undefined)
      yield* Fiber.join(saving)
      expect(saveCsv).toHaveBeenCalledTimes(2)
      expect(saveCsv).toHaveBeenLastCalledWith("slow-not-imported.csv", csvOf(["row-2"]))
    })
  )

  it.effect(
    "describes a stale Review download in Spanish and keeps its CSV unsaved",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const notify = vi.spyOn(toast, "error").mockImplementation(() => "test-toast")
      vi.mocked(saveCsv).mockClear()
      const registry = yield* registryOnTestClock({
        ...registryStart,
        endpoints: {
          imports: {
            recordReviewDownload: () =>
              Effect.fail(
                DraftMoved.make({ detail: ReviewFailure.cases.MovedReviewDownload.make({}), change: 8, revision: 8 })
              )
          }
        }
      })
      registry.set(readerLanguage, readerTags.spanish)
      const view = viewAt({ revision: 7 })
      registry.set(saveReviewCsvOf(view.id), {
        view,
        change: 7,
        file: { fileName: "not-imported.csv", csv: "Fila,Motivo\n3,Excluida", rows: 1 },
        stamp: stampFor(readerTags.spanish)
      })
      yield* AtomRegistry.getResult(registry, saveReviewCsvOf(view.id), { suspendOnWaiting: true })
      expect(saveCsv).not.toHaveBeenCalled()
      expect(notify).toHaveBeenCalledExactlyOnceWith(
        "Eso no funcionó.",
        expect.objectContaining({
          description: "El archivo no se guardó. Abra la revisión actual y vuelva a descargar sus filas."
        })
      )
      notify.mockRestore()
    })
  )

  it.effect(
    "names the change of the review the screen holds, not of an import's view read before it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      vi.mocked(saveCsv).mockClear()
      const { sent, save } = yield* reviewHeld({ id: importNo(91), decide: Effect.void })
      yield* save(Effect.void)
      expect(sent).toHaveBeenCalledExactlyOnceWith(9, 7)
      expect(saveCsv).toHaveBeenCalledExactlyOnceWith("not-imported.csv", csvOf([]))
    })
  )

  it.effect(
    "waits for the decisions on their way, one pressed meanwhile too, and names the change of the rows it saves",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      vi.mocked(saveCsv).mockClear()
      yield* installTabStorage()
      const asked = yield* Deferred.make<void>()
      const answer = yield* Deferred.make<void>()
      const { heldAt, leaveOut, save, sent } = yield* reviewHeld({
        id: importNo(92),
        decide: Deferred.succeed(asked, undefined).pipe(Effect.andThen(Deferred.await(answer)))
      })
      leaveOut("row-2")
      yield* Deferred.await(asked)
      const saving = yield* Effect.forkChild(save(Effect.void), { startImmediately: true })
      leaveOut("row-3")
      yield* settle
      expect(sent).not.toHaveBeenCalled()
      yield* Deferred.succeed(answer, undefined)
      yield* Fiber.join(saving)
      expect(sent).toHaveBeenCalledExactlyOnceWith(11, 7)
      expect(heldAt(11)).toEqual(["row-2", "row-3"])
      expect(saveCsv).toHaveBeenCalledExactlyOnceWith("not-imported.csv", csvOf(heldAt(11)))
    })
  )

  it.effect(
    "saves a colleague's decision that came during the wait under the change that holds it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      vi.mocked(saveCsv).mockClear()
      yield* installTabStorage()
      const asked = yield* Deferred.make<void>()
      const answer = yield* Deferred.make<void>()
      const { heldAt, leaveOut, leeLeavesOut, readAgain, save, sent } = yield* reviewHeld({
        id: importNo(93),
        decide: Deferred.succeed(asked, undefined).pipe(Effect.andThen(Deferred.await(answer)))
      })
      leaveOut("row-2")
      yield* Deferred.await(asked)
      const saving = yield* Effect.forkChild(save(Effect.void), { startImmediately: true })
      yield* leeLeavesOut("row-4")
      yield* readAgain
      expect(sent).not.toHaveBeenCalled()
      yield* Deferred.succeed(answer, undefined)
      yield* Fiber.join(saving)
      expect(sent).toHaveBeenCalledExactlyOnceWith(11, 7)
      expect(heldAt(11)).toEqual(["row-2", "row-4"])
      expect(saveCsv).toHaveBeenCalledExactlyOnceWith("not-imported.csv", csvOf(heldAt(11)))
    })
  )

  it.effect(
    "never names a colleague's change that came once the rows were taken",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const notify = vi.spyOn(toast, "error").mockImplementation(() => "test-toast")
      vi.mocked(saveCsv).mockClear()
      const { leeLeavesOut, readAgain, save, sent } = yield* reviewHeld({ id: importNo(94), decide: Effect.void })
      yield* save(Effect.andThen(leeLeavesOut("row-4"), readAgain))
      expect(sent).toHaveBeenCalledExactlyOnceWith(9, 7)
      expect(saveCsv).not.toHaveBeenCalled()
      notify.mockRestore()
    })
  )

  it.effect(
    "reads the review again once it was refused for a newer change, so the next press saves what is there now",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const notify = vi.spyOn(toast, "error").mockImplementation(() => "test-toast")
      vi.mocked(saveCsv).mockClear()
      const { answered, heldAt, leeLeavesOut, read, save, sent } = yield* reviewHeld({
        id: importNo(95),
        decide: Effect.void
      })
      yield* leeLeavesOut("row-3")
      expect(read).toHaveBeenCalledOnce()
      yield* save(Effect.void)
      yield* answered
      expect(sent).toHaveBeenCalledExactlyOnceWith(9, 7)
      expect(saveCsv).not.toHaveBeenCalled()
      expect(read).toHaveBeenCalledTimes(2)
      yield* save(Effect.void)
      expect(sent).toHaveBeenLastCalledWith(10, 7)
      expect(heldAt(10)).toEqual(["row-3"])
      expect(saveCsv).toHaveBeenCalledExactlyOnceWith("not-imported.csv", csvOf(heldAt(10)))
      notify.mockRestore()
    })
  )

  it.effect(
    "asks for the not-imported file at the change and revision of the result on screen, and saves what comes back",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      vi.mocked(saveCsv).mockClear()
      const asked = vi.fn<(change: number, revision: number) => void>()
      const csv = "Row,Reason\n3,Left out"
      const registry = yield* registryOnTestClock({
        ...registryStart,
        endpoints: {
          imports: {
            download: ({ payload }) =>
              Effect.sync(() => {
                asked(payload.change, payload.revision)
                return csv
              })
          }
        }
      })
      registry.set(saveNotImported, viewAt({ change: 3, revision: 7 }))
      yield* AtomRegistry.getResult(registry, saveNotImported, { suspendOnWaiting: true })
      expect(asked).toHaveBeenCalledExactlyOnceWith(3, 7)
      expect(saveCsv).toHaveBeenCalledExactlyOnceWith("not-imported-items.csv", csv)
    })
  )

  it.effect(
    "reads the import again when the result has moved since the screen read it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const notify = vi.spyOn(toast, "error").mockImplementation(() => "test-toast")
      const view = viewAt({ revision: 7 })
      const read = vi.fn(() => view)
      const moved = DraftMoved.make({ detail: ReviewFailure.cases.MovedDownload.make({}), change: 1, revision: 7 })
      const registry = yield* registryOnTestClock({
        ...registryStart,
        endpoints: { imports: { get: () => Effect.sync(read), download: () => Effect.fail(moved) } }
      })
      registry.mount(importViewOf(view.id))
      yield* AtomRegistry.getResult(registry, importViewOf(view.id), { suspendOnWaiting: true }).pipe(Effect.orDie)
      expect(read).toHaveBeenCalledOnce()
      registry.set(saveNotImported, view)
      yield* AtomRegistry.getResult(registry, saveNotImported, { suspendOnWaiting: true })
      yield* settle
      expect(read).toHaveBeenCalledTimes(2)
      notify.mockRestore()
    })
  )

  it.effect(
    "says in the reader's language to try again when the items are still being written, and saves no file",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const notify = vi.spyOn(toast, "error").mockImplementation(() => "test-toast")
      vi.mocked(saveCsv).mockClear()
      const stillWriting = ReviewFailure.cases.StillWritingDownload.make({ fileName: "items.csv" })
      const registry = yield* registryOnTestClock({
        ...registryStart,
        endpoints: {
          imports: { download: () => Effect.fail(DraftBusy.make({ detail: stillWriting })) }
        }
      })
      registry.set(readerLanguage, readerTags.spanish)
      registry.set(saveNotImported, viewAt({ revision: 7 }))
      yield* AtomRegistry.getResult(registry, saveNotImported, { suspendOnWaiting: true })
      expect(saveCsv).not.toHaveBeenCalled()
      const retry = registry.get(readerWording).say(stillWriting, reviewFailures)
      expect(notify).toHaveBeenCalledExactlyOnceWith(
        "Eso no funcionó.",
        expect.objectContaining({ description: `El archivo no se guardó. ${retry}` })
      )
      notify.mockRestore()
    })
  )

  it("keep the current words as defaults, each said once", () => {
    const values = R.values(defaultReviewWords)
    expect(A.dedupe(values)).toHaveLength(values.length)
    expect(ReviewWords.make({})).toEqual(defaultReviewWords)
  })
})

describe("a cost, the dimensions and the vendors in the review", () => {
  it("read as the Items page shows them, and a value that does not read stays as the file has it", () => {
    expect(costText("31.4")).toBe("$31.40")
    expect(costText("1095")).toBe("$1,095.00")
    expect(costText("0.0125")).toBe("$0.0125")
    expect(costText("12.34567")).toBe("12.34567")
    expect(costText("TBD")).toBe("TBD")
    expect(costText("")).toBe("")
    expect(dimensionsCellText('{"length":78.8,"width":56.9,"height":2.6,"unit":"cm"}')).toBe("78.8 × 56.9 × 2.6 cm")
    expect(dimensionsCellText('{"length":78.8,"width":56.9}')).toBe('{"length":78.8,"width":56.9}')
    expect(
      vendorsCellText(
        '[{"vendor_name":"Acme Industrial","unit_cost":3.35},{"vendor_name":"Summit Polymers","is_preferred":true}]'
      )
    ).toBe("2 · Summit Polymers preferred")
    expect(vendorsCellText('[{"vendor_name":"Acme')).toBe('[{"vendor_name":"Acme')
    // A cell cut off after a vendor's name says so, with the name, instead of showing the file's JSON.
    expect(vendorsCellText('[{"vendor_name":"Keystone Components","vendor_sku":"KE-61504')).toBe(
      "Cut off · Keystone Components"
    )
  })

  it("opens the vendors form with what a cut-off cell holds, whole vendors and the one cut short", () => {
    // Rows 80 and 157 of the messy sample.
    expect(vendorsDraft('[{"vendor_name":"Keystone Components","vendor_sku":"KE-61504')).toEqual([
      { name: "Keystone Components", sku: "KE-61504", cost: "", lead: "", preferred: false }
    ])
    expect(
      vendorsDraft(
        '[{"vendor_name":"Acme Industrial","unit_cost":3.5,"is_preferred":true},{"vendor_name":"Copperline Supply","vendor_sku":"CO-33160","unit_cost":14.19,"is_preferred":false'
      )
    ).toEqual([
      { name: "Acme Industrial", sku: "", cost: "3.5", lead: "", preferred: true },
      { name: "Copperline Supply", sku: "CO-33160", cost: "14.19", lead: "", preferred: false }
    ])
  })

  it.effect("is how the sample's cost column shows, with no second currency sign in its header", () =>
    stage(sample("items_messy.csv")).pipe(
      Effect.map((table) => ({
        table,
        current: review({
          formatters: englishReviewFormatters,
          ...noHistory,
          table,
          choices: [],
          decisions: {},
          storedItems: []
        })
      })),
      Effect.map(({ table, current }) => {
        const found = A.findFirst(
          regionColumns(current.mapping, current.unusedColumns, table),
          (column) => column.id === "unitCost"
        )
        assertTrue(O.isSome(found), "expected the unit cost column")
        const cost = found.value
        expect(cost.unit).toEqual(O.none())
        expect(cost.display("31.4")).toBe("$31.40")
      })
    )
  )

  it.effect("stand the name first, the description last, and every other field between in the screens' order", () =>
    Effect.map(stage(sample("items_messy.csv")), (table) => {
      const current = review({
        formatters: englishReviewFormatters,
        ...noHistory,
        table,
        choices: [],
        decisions: {},
        storedItems: []
      })
      expect(A.map(regionColumns(current.mapping, current.unusedColumns, table), (column) => column.id)).toEqual([
        "name",
        "sku",
        "category",
        "uom",
        "unitCost",
        "quantityOnHand",
        "reorderPoint",
        "isActive",
        "lotTracked",
        "tags",
        "firstReceivedOn",
        "discontinuedOn",
        "dimensions",
        "vendors",
        "description",
        "storedItem"
      ])
    })
  )
})

// A total, a count and the vendors, as the review and the Items table write them: the stock value a person compares
// with their source before Confirm is rounded half up from the file's digits, and a count that is not a whole number
// stays as the file has it.
/** A plain amount as a file can hold it: up to twelve whole digits and up to six decimals. */
const Amount = S.String.check(S.isPattern(/^\d{1,12}(\.\d{1,6})?$/))

/** The amount rounded half up to the cent through BigDecimal, written as `totalText` writes it. */
const roundedByBigDecimal = (amount: BigDecimal.BigDecimal): string => {
  const cents = BigDecimal.scale(BigDecimal.round(amount, { scale: 2, mode: "half-from-zero" }), 2).value
  return `$${countText(String(cents / 100n))}.${Str.padStart(2, "0")(`${cents % 100n}`)}`
}

describe("a stock value in the review", () => {
  it("is rounded half up to the cent from the file's digits, with thousands separators", () => {
    expect(totalText("40259038.2675")).toBe("$40,259,038.27")
    expect(totalText("0.005")).toBe("$0.01")
    expect(totalText("0.004")).toBe("$0.00")
    expect(totalText("0.995")).toBe("$1.00")
    expect(totalText("12")).toBe("$12.00")
    expect(totalText("007.5")).toBe("$7.50")
  })

  it("stays as the file has it where it is no plain amount", () => {
    expect(totalText("TBD")).toBe("TBD")
  })

  it.prop("is the amount rounded half up to the cent, whatever its digits", { amount: Amount }, ({ amount }) => {
    const parsed = BigDecimal.fromString(amount)
    assertTrue(O.isSome(parsed), `BigDecimal reads ${amount}`)
    expect(totalText(amount)).toBe(roundedByBigDecimal(parsed.value))
  })
})

describe("a count in the review", () => {
  it("is a whole number with thousands separators, without leading zeros or spaces", () => {
    expect(countText("3911")).toBe("3,911")
    expect(countText("0042")).toBe("42")
    expect(countText(" 7 ")).toBe("7")
  })

  it("stays as the file has it where it is not a whole number, so a fraction of an Each shows", () => {
    expect(countText("12.5")).toBe("12.5")
  })
})

describe("an item's vendors on the Items table", () => {
  it("say how many there are and which are preferred", () => {
    expect(vendorsText([{ name: "Acme Industrial", preferred: false }])).toBe("1 · none preferred")
    expect(
      vendorsText([
        { name: "Ridgeline Metals", preferred: true },
        { name: "Acme Industrial", preferred: true }
      ])
    ).toBe("2 · Ridgeline Metals and Acme Industrial preferred")
    expect(
      vendorsText([
        { name: "A", preferred: true },
        { name: "B", preferred: true },
        { name: "C", preferred: true }
      ])
    ).toBe("3 · A, B and C preferred")
  })
})
