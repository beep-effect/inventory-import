import { describe, expect, it } from "@effect/vitest"
import { assertDefined, assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Struct from "effect/Struct"

import * as English from "@beep/locale/English"

import {
  englishReason,
  englishReviewFormatters,
  englishWords
} from "@inventory/catalog-contract/Import/RowReason.catalog"
import { changeToStored } from "@inventory/catalog-contract/Import/values/Change.value"
import { RowDecision } from "@inventory/catalog-contract/Import/values/RowDecision.value"
import type { SavedDecisions } from "@inventory/catalog-contract/Import/values/SavedDecisions.value"
import { ItemFields } from "@inventory/catalog-contract/Item/values/ItemFields.value"
import { active } from "@inventory/catalog-contract/Item/values/Stocking.value"
import type { StagedTable } from "@inventory/catalog-contract/Staging/Staged.read"
import type { Review } from "@inventory/catalog-domain/Review/Review.rules"
import {
  firstDecisions,
  itemsOfRow,
  noHistory,
  recheckRow,
  review
} from "@inventory/catalog-domain/Review/Review.rules"
import { storedChoice } from "@inventory/catalog-web/Review/ImportReview.data"
import type { WordedReview } from "@inventory/catalog-web/Review/ImportReview.rules"
import {
  openAfterRecheck,
  readerRegionRows,
  regionKinds,
  regionRivalGroups,
  toRegionDecisions,
  toRegionProblem,
  toRegionRows,
  toServerDecisions
} from "@inventory/catalog-web/Review/ImportReview.rules"
import type { Outcome } from "@inventory/review/Draft/Act.rules"
import { act, changedOf, labelOf } from "@inventory/review/Draft/Act.rules"
import { result } from "@inventory/review/Draft/Confirm.rules"
import { count } from "@inventory/review/Draft/Counts.rules"
import { restored, saved } from "@inventory/review/Draft/DraftStart.rules"
import { columnFor, kindsOf, putBackSentence } from "@inventory/review/Draft/DraftWords.rules"
import { waitingGroups } from "@inventory/review/Draft/Groups.rules"
import { fixableBy } from "@inventory/review/Draft/Standing.rules"
import { viewRows } from "@inventory/review/Draft/Standing.rules"
import { Action } from "@inventory/review/Draft/values/Action.value"
import type { ReviewState } from "@inventory/review/Draft/values/ReviewState.value"
import { RowView } from "@inventory/review/Draft/values/RowView.value"
import { defaultReviewWords } from "@inventory/review/Region/ReviewWords.data"
import { Problem } from "@inventory/review/Region/values/Problem.value"
import type { ReviewColumn } from "@inventory/review/Region/values/ReviewColumn.value"
import { ReviewRow } from "@inventory/review/Region/values/ReviewRow.value"

import { cost } from "../support/cost.ts"
// The server applies the person's decisions with `review`; the screen applies them with the review
// region's own logic. These must agree, or the button would say "Import 9 items" and
// the server would write a different number. This test drives the region's logic the way the screen does, through
// the same adapter, and compares the two after every step.
import { sample } from "../support/files.ts"
import { stage } from "../support/stage.ts"

/** These rule-only cases declare no drawing columns; the same domain is reused between decisions. */
const reviewColumns: ReadonlyArray<ReviewColumn> = []

type Screen = {
  readonly derive: () => {
    readonly current: Review
    readonly rows: ReadonlyArray<ReviewRow>
    readonly views: ReadonlyArray<RowView>
  }
  readonly decisions: SavedDecisions
  press(action: Action): Outcome
  agree(): { readonly current: Review; readonly views: ReadonlyArray<RowView> }
}

/** One screen: the decisions the server would be sent, and the region's own state, kept in step. */
// A stored change's words for who proposed it and who decided, in the region's words.
const regionWord = { Rule: "Rule", Model: "Model", Person: "Person" } as const
const domainStatus = { Needs: "Needs", Cannot: "Needs", Ready: "Ready", Out: "Out", Stored: "Already" } as const

const screen: {
  (mode: "Propose" | "Apply", storedItems: ReadonlyArray<ItemFields>): (table: StagedTable) => Screen
  (table: StagedTable, mode: "Propose" | "Apply", storedItems: ReadonlyArray<ItemFields>): Screen
} = dual(3, (table: StagedTable, mode: "Propose" | "Apply", storedItems: ReadonlyArray<ItemFields>): Screen => {
  const input = { ...noHistory, table, choices: [], storedItems }
  const check = recheckRow({ ...input, formatters: englishReviewFormatters })
  const recheck = (asked: { readonly row: ReviewRow; readonly cells: R.ReadonlyRecord<string, string> }) => {
    const checked = O.map(check({ id: asked.row.id, values: asked.cells }), ({ problem, rivalGroups }) =>
      toRegionProblem(problem, { withoutRivals: false, groups: regionRivalGroups(rivalGroups), stored: [] })
    )
    return openAfterRecheck({ checked, row: asked.row, cells: asked.cells })
  }
  // As the review step holds them: the server's shape, and the region's state restored from the region's shape.
  let decisions: SavedDecisions = firstDecisions({ table, choices: [], mode, itemsOf: itemsOfRow })
  let state: ReviewState = restored(toRegionDecisions(decisions))
  const derive = () => {
    const current = review({ formatters: englishReviewFormatters, ...input, decisions })
    const rows = toRegionRows(current, decisions)
    return {
      current,
      rows,
      views: viewRows({
        columns: reviewColumns,
        fixable: fixableBy([]),
        rejects: false,
        rows,
        state,
        recheck: O.some(recheck)
      })
    }
  }
  return {
    derive,
    get decisions() {
      return decisions
    },
    /** One action of the person's, then what the screen does next: keep the decisions and derive the rows again. */
    press(action: Action) {
      const { rows } = derive()
      const outcome = act({
        columns: reviewColumns,
        fixable: fixableBy([]),
        rejects: false,
        rows,
        state,
        action,
        recheck: O.some(recheck)
      })
      state = outcome.state
      decisions = toServerDecisions(saved(state))
      return outcome
    },
    /** Every row stands the same in the region and in the domain. */
    agree() {
      const { current, views } = derive()
      // The region's words for a row's status, in the domain's words: a row that is already there is `Stored` to it.
      const region = A.map(views, (view) => [view.row.line, domainStatus[view.status]])
      const domain = A.map(current.rows, (row) => [row.rowNumber, row.status])
      expect(region).toEqual(domain)
      return { current, views }
    }
  }
})

describe("the screen and the server apply decisions the same way", () => {
  for (const mode of ["Propose", "Apply"] as const) {
    it.effect(
      `on the messy sample, with rule fixes set to ${mode}`,
      Effect.fnUntraced(function* (): Effect.fn.Return<void> {
        const table = yield* stage(sample("items_messy.csv"))
        const s = screen(table, mode, [])
        const opened = s.agree()
        expect(opened.current.counts.rows).toBe(200)

        // Take every group that is not a question, as the person would with "Use BX for the 2 ticked", until
        // none is left. Each accept can uncover the next problem of the same rows.
        const acceptGroups = (rounds: number): void => {
          if (rounds === 0) return
          const groups = A.filter(
            waitingGroups({ kind: O.none(), views: s.derive().views }),
            (candidate) => !O.contains(candidate.confidence, "Low")
          )
          A.match(groups, {
            onEmpty: () => {},
            onNonEmpty: (groups) => {
              const group = A.headNonEmpty(groups)
              s.press({ type: "AcceptGroup" as const, groupId: group.id, except: [] })
              s.agree()
              acceptGroups(rounds - 1)
            }
          })
        }
        acceptGroups(60)
        // What is left are the rows only a person can settle. One of each answer the screen offers, on real rows.
        const left = A.filter(s.derive().views, (view) => view.status === "Needs")
        expect(left.length).toBeGreaterThan(0)
        const typed = A.findFirst(left, (view) =>
          O.exists(
            RowView.openProblem(view),
            (problem) => O.contains(Problem.columnOf(problem), "sku") && O.isNone(problem.rivals)
          )
        )
        O.match(typed, {
          onNone: () => {},
          onSome: (typed) => {
            s.press({ type: "Edit" as const, rowId: typed.row.id, column: "sku", value: "ZZZ-9999" })
            s.agree()
          }
        })
        const picked = A.findFirst(
          s.derive().views,
          (view) =>
            view.status === "Needs" &&
            O.exists(
              RowView.openProblem(view),
              (problem) => O.isSome(Problem.choicesOf(problem)) && O.isSome(Problem.columnOf(problem))
            )
        )
        picked.pipe(
          O.flatMap((picked) =>
            O.all({
              rowId: O.some(picked.row.id),
              choice: RowView.openProblem(picked).pipe(
                O.flatMap((problem) => Problem.choicesOf(problem)),
                O.flatMap(A.head)
              ),
              column: O.flatMap(RowView.openProblem(picked), (problem) => Problem.columnOf(problem))
            })
          ),
          O.map(({ rowId, choice, column }) => {
            s.press({ type: "Edit" as const, rowId, column, value: choice.value })
            s.agree()
          })
        )
        const rivals = A.findFirst(
          s.derive().views,
          (view) =>
            view.status === "Needs" && O.exists(RowView.openProblem(view), (problem) => O.isSome(problem.rivals))
        )
        O.match(rivals, {
          onNone: () => {},
          onSome: (rivals) => {
            const before = s.decisions
            const kept = s.press({ type: "Keep" as const, rowId: rivals.row.id })
            const after = s.agree()
            // The keep is the kept row's decision alone: no rival's decision changed, and the rule leaves them out.
            expect(changedOf(kept)).toEqual([rivals.row.id])
            expect(R.remove(s.decisions, rivals.row.id)).toEqual(R.remove(before, rivals.row.id))
            const leftOut = A.filter(after.current.rows, (row) => O.contains(row.leftOutFor, rivals.row.id))
            expect(leftOut.length).toBeGreaterThan(0)
            // The toast counts the rows the screen then shows left out for the kept row.
            expect(labelOf(kept)).toBe(
              `Row kept, ${leftOut.length} ${leftOut.length === 1 ? "other row" : "other rows"} left out`
            )
            // Each says the review's own sentence, which names the kept row, on the screen as on the server.
            for (const row of leftOut) {
              expect(row.reason).toMatchObject(O.some({ kept: { rowNumber: rivals.row.line, label: O.none() } }))
              expect(
                O.flatMap(
                  A.findFirst(after.views, (view) => view.row.id === row.id),
                  (view) => RowView.leftOutReasonOf(view)
                )
              ).toEqual(O.map(row.reason, englishReason))
            }
            // Each still offers the kept row side by side and another SKU, in the words the kept row's own
            // question had ("Type another SKU"), and holds no question of its own.
            for (const row of leftOut) {
              const view = A.findFirst(after.views, (view) => view.row.id === row.id)
              expect(O.map(view, (view) => [view.status, RowView.openProblem(view)])).toEqual(O.some(["Out", O.none()]))
              const offer = O.flatMap(view, (view) => RowView.rivalOf(view))
              expect(
                O.map(offer, (offer) => [offer.kind, Problem.rivalsOf(offer, row.id), Problem.columnOf(offer)])
              ).toEqual(O.some(["Clash", [rivals.row.id], O.some("sku")]))
              expect(O.flatMap(offer, (offer) => offer.ask)).toEqual(
                O.flatMap(RowView.openProblem(rivals), (problem) => problem.ask)
              )
            }
            // Another SKU typed on one of them makes it its own row again, here and on the server; the kept row
            // stays kept and nothing is dropped. Undo leaves it out again.
            O.map(A.head(leftOut), (row) => {
              const typed = s.press({ type: "Edit" as const, rowId: row.id, column: "sku", value: "PARITY-NEW-1" })
              expect(changedOf(typed)).toEqual([row.id])
              const own = s.agree()
              const standing = (id: string) =>
                O.map(
                  A.findFirst(own.views, (view) => view.row.id === id),
                  (view) => [view.status === "Out", RowView.leftOutReasonOf(view), RowView.rivalOf(view)]
                )
              // Its own row: whatever else it still asks, it is no longer left out, and the kept row is not either.
              expect(standing(row.id)).toEqual(O.some([false, O.none(), O.none()]))
              expect(standing(rivals.row.id)).toEqual(O.some([false, O.none(), O.none()]))
              expect(
                A.map(
                  A.filter(own.current.rows, (other) => other.id === rivals.row.id),
                  (other) => [other.status, other.kept]
                )
              ).toEqual([["Ready", true]])
              expect(own.current.rows.length).toBe(after.current.rows.length)
              s.press({ type: "Undo" as const })
              const back = s.agree()
              expect(
                O.map(
                  A.findFirst(back.views, (view) => view.row.id === row.id),
                  (view) => view.status
                )
              ).toEqual(O.some("Out"))
            })
            // Two keeps of one SKU are a clash on both rows: neither is ready, here or on the server.
            RowView.openProblem(rivals).pipe(
              O.flatMap(Problem.firstRivalOf(rivals.row.id)),
              O.map((rival) => {
                // The rival holds no decision, so the screen offers it no keep: the second keep is another person's.
                const both = R.set(s.decisions, rival, RowDecision.fromFlags({ kept: true }))
                const clash = review({
                  formatters: englishReviewFormatters,
                  ...noHistory,
                  table,
                  choices: [],
                  storedItems: [],
                  decisions: both
                })
                expect(
                  A.map(
                    A.filter(clash.rows, (row) => row.id === rival || row.id === rivals.row.id),
                    (row) => row.status
                  )
                ).toEqual(["Needs", "Needs"])
                expect(
                  A.map(
                    A.filter(
                      viewRows({
                        columns: reviewColumns,
                        fixable: fixableBy([]),
                        rejects: false,
                        rows: toRegionRows(clash, both),
                        state: restored(toRegionDecisions(both)),
                        recheck: O.none()
                      }),
                      (view) => view.row.id === rival || view.row.id === rivals.row.id
                    ),
                    (view) => view.status
                  )
                ).toEqual(["Needs", "Needs"])
              })
            )
          }
        })
        const out = A.findFirst(s.derive().views, (view) => view.status === "Needs")
        O.match(out, {
          onNone: () => {},
          onSome: (out) => {
            s.press({ type: "LeaveOut" as const, rowIds: [out.row.id] })
            s.agree()
            s.press({ type: "Undo" as const })
            s.agree()
            s.press({ type: "Redo" as const })
          }
        })
        const { current, views } = s.agree()
        const { counts } = current
        expect(counts.ready + counts.needs + counts.out + counts.already).toBe(counts.rows)
        expect(counts.decision + counts.cannot).toBe(counts.needs)
        // The tabs say the domain's numbers: Needs a decision and Cannot import, counted by the region.
        const tabs = count(views)
        expect([tabs.needs, tabs.cannot, tabs.ready]).toEqual([counts.decision, counts.cannot, counts.ready])

        // What the screen would hand over is what the server would write: the same rows, values and provenance.
        const handed = result({ words: defaultReviewWords, views, problemKinds: regionKinds })
        const ready = A.filter(current.rows, (row) => row.status === "Ready")
        expect(A.map(handed.ready, (row) => row.line)).toEqual(A.map(ready, (row) => row.rowNumber))
        expect(A.map(handed.ready, (row) => row.cells)).toEqual(A.map(ready, (row) => row.values))
        type Line = {
          readonly column: string
          readonly from: string
          readonly to: string
          readonly source: string
          readonly decidedBy: string
          readonly how: string
        }
        const byColumn = (list: ReadonlyArray<Line>) =>
          A.sort(
            list,
            Order.mapInput(Order.String, (line: Line) => line.column)
          )
        expect(
          A.map(handed.ready, (row) =>
            byColumn(
              A.map(row.changes, (change) => ({
                column: change.column,
                from: change.from,
                to: change.to,
                source: change.source,
                decidedBy: change.decidedBy,
                how: change.how
              }))
            )
          )
        ).toEqual(
          A.map(ready, (row) =>
            byColumn(
              // The screen renders the recorded action code together with its original provenance.
              A.map(A.map(row.changes, changeToStored), (change) => ({
                column: change.field,
                from: change.from,
                to: change.to,
                source: regionWord[change.source],
                decidedBy: regionWord[change.decidedBy],
                how: change.how
              }))
            )
          )
        )
        expect(
          A.map(
            A.filter(handed.ready, (row) => row.kept),
            (row) => row.line
          )
        ).toEqual(
          A.map(
            A.filter(ready, (row) => row.kept),
            (row) => row.rowNumber
          )
        )
        const held = A.filter(current.rows, (row) => row.status !== "Ready")
        expect(A.map(handed.held, (row) => [row.line, row.decidedBy])).toEqual(
          A.map(held, (row) => [row.rowNumber, row.status === "Out" ? "Person" : "Nobody"])
        )
      })
    )
  }
})

const heading = "sku,name,category,uom,unit_cost"

describe("a row put back while its rival is kept, on the import's own rows", () => {
  it.effect(
    "stays out here and on the server, and the message says so and names the kept row",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const table = yield* stage(
        new File([`${heading}\nABC-0001,One,packaging,EA,1.00\nABC-0001,Two,packaging,EA,2.00\n`], "items.csv")
      )
      const s = screen(table, "Propose", [])
      const [first, second] = A.map(s.derive().rows, ({ id }) => id)
      assertDefined(first)
      assertDefined(second)
      s.press({ type: "Keep" as const, rowId: first })
      s.press({ type: "LeaveOut" as const, rowIds: [first] })
      s.press({ type: "LeaveOut" as const, rowIds: [second] })
      const told = (rowId: string) => {
        s.press({ type: "PutBack" as const, rowId })
        const said = putBackSentence(English.words)
        return A.map(
          A.filter(s.agree().views, ({ row }) => row.id === rowId),
          (view) => [view.status, said({ view, kinds: kindsOf(regionKinds), words: defaultReviewWords })]
        )
      }
      expect(told(first)).toEqual([["Ready", "Row put back"]])
      expect(told(second)).toEqual([
        [
          "Out",
          "Row 3 stays out. SKU ABC-0001 is also on row 2 with different values. Row 2 was kept, so this row is left out."
        ]
      ])
    })
  )
})

describe("a row discontinued yet active, on the screen", () => {
  it.effect(
    "offers both answers, and either one makes the row ready on the screen and on the server alike",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const table = yield* stage(sample("items_messy.csv"))
      for (const answer of ["Not active", "No discontinued date"]) {
        const s = screen(table, "Apply", [])
        const proposed = O.flatMap(
          A.findFirst(s.derive().views, (candidate) => candidate.row.id === "row-45"),
          (view) => O.flatMap(RowView.openProblem(view), (problem) => Problem.fixOf(problem))
        )
        expect(O.map(proposed, (fix) => fix.why.labels)).toEqual(O.some(["Not active", "No discontinued date"]))
        expect(O.map(proposed, (fix) => fix.why.alternatives)).toEqual(O.some([""]))
        assertTrue(O.isSome(proposed), "expected row 45 to carry a proposal")
        const fix = proposed.value
        const value = answer === "Not active" ? fix.to : ""
        s.press(
          value === fix.to
            ? { type: "Accept" as const, rowIds: ["row-45"] }
            : { type: "Edit" as const, rowId: "row-45", column: columnFor(fix, value), value }
        )
        const { current, views } = s.agree()
        const row = A.filter(current.rows, (candidate) => candidate.id === "row-45")[0]
        assertDefined(row)
        expect(row.status, answer).toBe("Ready")
        expect(A.filter(views, (candidate) => candidate.row.id === "row-45")[0]?.status, answer).toBe("Ready")
        expect(
          O.fromUndefinedOr(row).pipe(
            O.flatMap((found) => found.item),
            O.map((item) => item.stocking)
          ),
          answer
        ).toEqual(
          O.some(
            answer === "Not active"
              ? { kind: "Discontinued", on: DateTime.makeUnsafe("2025-06-30") }
              : { kind: "Active" }
          )
        )
        // Undone, the row asks again on both sides.
        s.press({ type: "Undo" as const })
        expect(A.filter(s.agree().current.rows, (candidate) => candidate.id === "row-45")[0]?.outcome).toBe("Decision")
      }
    })
  )
})

/** The item the import finds stored, whose unit cost differs from the row's. */
const storedItem = ItemFields.make({
  sku: "ABC-0001",
  name: "One",
  description: O.none(),
  category: "Packaging",
  uom: "EA",
  unitCost: cost("1"),
  quantityOnHand: 0,
  reorderPoint: O.none(),
  stocking: active,
  lotTracked: false,
  tags: [],
  firstReceivedOn: O.none(),
  dimensions: O.none(),
  vendors: []
})

describe("what the review screen is handed for a pick, for spaces and for a stored item", () => {
  it.effect(
    "a category no rule reads is a pick among the five, none suggested",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const table = yield* stage(
        new File([`${heading}\nABC-0001,One,Misc,EA,1.00\nABC-0002,Two,packaging,EA,1.00\n`], "items.csv")
      )
      const decisions = firstDecisions({ table, choices: [], mode: "Propose", itemsOf: itemsOfRow })
      const current = review({
        formatters: englishReviewFormatters,
        ...noHistory,
        table,
        choices: [],
        decisions,
        storedItems: []
      })
      const rows = toRegionRows(current, decisions)
      const picks = A.filter(rows, (row) =>
        O.exists(ReviewRow.problemOf(row), (problem) => O.contains(Problem.columnOf(problem), "category"))
      )
      expect(picks.length).toBe(1)
      for (const row of picks) {
        expect(O.flatMap(ReviewRow.problemOf(row), (problem) => Problem.fixOf(problem))).toEqual(O.none())
        expect(
          O.map(
            O.flatMap(ReviewRow.problemOf(row), (problem) => Problem.choicesOf(problem)),
            (choices) => A.map(choices, (choice) => choice.value)
          )
        ).toEqual(O.some(["RawMaterials", "Components", "FinishedGoods", "Packaging", "Supplies"]))
        expect(
          O.exists(
            O.flatMap(ReviewRow.problemOf(row), (problem) => Problem.choicesOf(problem)),
            (choices) => A.some(choices, (choice) => choice.suggested)
          )
        ).toBe(false)
      }
    })
  )

  it.effect(
    "spaces round a SKU are one group per column, named by the fix, each row keeping its own value",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const table = yield* stage(
        new File([`${heading}\n ABC-0001,One,packaging,EA,1.00\nABC-0002 ,Two,packaging,EA,1.00\n`], "items.csv")
      )
      const s = screen(table, "Propose", [])
      const groups = A.filter(
        waitingGroups({ kind: O.none(), views: s.derive().views }),
        (group) => group.kind === "Spaces"
      )
      expect(A.map(groups, (group) => [group.id, group.heading, group.rowIds.length > 1])).toEqual([
        ["sku:trim", { kind: "Labelled", label: "the value without its spaces" }, true]
      ])
      const group = groups[0]
      assertDefined(group)
      s.press({ type: "AcceptGroup" as const, groupId: group.id, except: [] })
      const { current } = s.agree()
      const trimmed = A.filter(current.rows, (row) => A.contains(group.rowIds, row.id))
      const expectedSkus = yield* Effect.forEach(trimmed, (row) => S.decodeEffect(S.Trim)(row.file.sku), {
        concurrency: 1
      })
      expect(A.map(trimmed, (row) => row.values.sku)).toEqual(expectedSkus)
      expect(A.dedupe(A.map(trimmed, (row) => row.values.sku)).length).toBe(trimmed.length)
    })
  )

  it.effect(
    "a stored item that differs waits for keep or replace, and either answer reaches the server",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const table = yield* stage(new File([`${heading}\nABC-0001,One,packaging,EA,2.00\n`], "items.csv"))
      for (const answer of ["Keep", "Replace"] as const) {
        const s = screen(table, "Apply", [storedItem])
        const opened = s.agree()
        const view = opened.views[0]
        assertDefined(view)
        expect(view.status).toBe("Needs")
        expect(O.flatMap(RowView.openProblem(view), (problem) => Problem.columnOf(problem))).toEqual(
          O.some(storedChoice)
        )
        // The button says what the choice is, not the SKU column the problem sits on.
        expect(O.flatMap(RowView.openProblem(view), (problem) => problem.ask)).toEqual(O.some("Keep or replace"))
        expect(
          O.map(
            O.flatMap(RowView.openProblem(view), (problem) => Problem.choicesOf(problem)),
            (choices) => A.map(choices, (choice) => choice.value)
          )
        ).toEqual(O.some(["Keep", "Replace"]))
        s.press({ type: "Edit" as const, rowId: "row-2", column: storedChoice, value: answer })
        // As the server stores it: the one flag, and nothing else said about the row.
        const sent = s.decisions["row-2"]
        expect(sent).toEqual(RowDecision.fromFlags({ stored: answer }))
        const { current } = s.agree()
        expect(current.rows[0]?.status).toBe(answer === "Keep" ? "Already" : "Ready")
        expect(current.rows[0]?.update).toBe(answer === "Replace")
        s.press({ type: "Undo" as const })
        expect(s.agree().current.rows[0]?.status).toBe("Needs")
      }
    })
  )

  // Breaks when the recheck of a typed value forgets the stored item, and the row says Ready.
  it.effect.each(["Keep", "Replace"] as const)(
    "a value typed on a row leaves its stored item waiting until the answer is %s",
    Effect.fnUntraced(function* (answer): Effect.fn.Return<void> {
      const table = yield* stage(new File([`${heading}\nABC-0001,One,packaging,EA,2.00\n`], "items.csv"))
      const s = screen(table, "Apply", [storedItem])
      s.press({ type: "Edit" as const, rowId: "row-2", column: "quantityOnHand", value: "7" })
      const typed = s.agree().views[0]
      assertDefined(typed)
      expect(typed.status).toBe("Needs")
      expect(O.flatMap(RowView.openProblem(typed), (problem) => Problem.columnOf(problem))).toEqual(
        O.some(storedChoice)
      )
      s.press({ type: "Edit" as const, rowId: "row-2", column: storedChoice, value: answer })
      const settled = { Keep: "Already", Replace: "Ready" } as const
      expect(A.map(s.agree().current.rows, (row) => row.status)).toEqual([settled[answer]])
    })
  )
})

describe("the rows kept from the review worded before", () => {
  const wordedOver =
    (table: StagedTable) =>
    (decisions: SavedDecisions, before: O.Option<WordedReview>): WordedReview => {
      const parts = {
        current: review({
          ...noHistory,
          formatters: englishReviewFormatters,
          table,
          choices: [],
          decisions,
          storedItems: []
        }),
        decisions,
        words: englishWords
      }
      return { ...parts, rows: readerRegionRows({ ...parts, before }) }
    }

  it.effect(
    "read the same as all of them worded again, for a row of each kind of problem and each way to decide it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const whole = yield* stage(sample("items_messy.csv"))
      const kindOf = (row: ReviewRow) =>
        O.match(ReviewRow.problemOf(row), { onNone: () => "none", onSome: ({ kind }) => kind })
      const shares = (row: ReviewRow) => O.exists(ReviewRow.problemOf(row), ({ rivals }) => O.isSome(rivals))
      // One row of each kind of problem, two where rows share a SKU, so that the many reviews below stay short.
      const someOfEachKind = A.flatMap(R.values(A.groupBy(wordedOver(whole)({}, O.none()).rows, kindOf)), (rows) =>
        A.take(rows, A.some(rows, shares) ? 2 : 1)
      )
      const table: StagedTable = Struct.assign(whole, {
        rows: A.filter(whole.rows, ({ rowNumber }) => A.some(someOfEachKind, ({ id }) => id === `row-${rowNumber}`))
      })
      const worded = wordedOver(table)
      const opened = worded(firstDecisions({ table, choices: [], mode: "Apply", itemsOf: itemsOfRow }), O.none())
      expect(A.some(opened.rows, shares)).toBe(true)
      const typedSkuOf = (row: ReviewRow) => ({ edits: R.filter(row.cells, (_, column) => column === "sku") })
      const acceptable = A.dedupe(
        A.flatMap(opened.current.rows, ({ proposals }) => A.map(proposals, ({ field }) => field))
      )
      const ways = [
        () => ({ out: true }),
        () => ({ kept: true }),
        () => ({ accepted: acceptable }),
        // Its own SKU typed again: a row that shares it is read differently though its own review stays the same.
        typedSkuOf,
        () => O.match(A.head(opened.rows), { onNone: () => ({ edits: {} }), onSome: typedSkuOf }),
        () => ({})
      ]
      // One way over every row before the next, so that a group of rows sharing a SKU grows and shrinks around a row.
      A.reduce(
        A.flatMap(ways, (way) => A.map(opened.rows, (row) => [row.id, RowDecision.fromFlags(way(row))] as const)),
        opened,
        (before, [id, decision]) => {
          const now = worded(R.set(before.decisions, id, decision), O.some(before))
          expect(now.rows).toStrictEqual(worded(now.decisions, O.none()).rows)
          return now
        }
      )
    })
  )

  it.effect(
    "are the same objects, but for the row decided and those that share a SKU",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const table = yield* stage(sample("items_clean.csv"))
      const worded = wordedOver(table)
      const opened = worded({}, O.none())
      const now = worded({ "row-3": RowDecision.fromFlags({ out: true }) }, O.some(opened))
      const made = A.filter(now.rows, (row) => !A.some(opened.rows, (held) => held === row))
      expect(A.map(made, ({ id }) => id)).toEqual(["row-3"])
    })
  )
})
