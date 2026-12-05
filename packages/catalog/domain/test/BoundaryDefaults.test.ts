import { expect, it } from "@effect/vitest"
import { assertNone, assertSome } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as TestSchema from "effect/testing/TestSchema"

import { ProposalReading } from "@inventory/catalog-contract/Import/values/Proposal.value"
import { ProposalEvidence } from "@inventory/catalog-contract/Import/values/ProposalEvidence.value"
import { ProposalGroup } from "@inventory/catalog-contract/Import/values/ProposalGroup.value"
import { RowReason } from "@inventory/catalog-contract/Import/values/RowReason.value"
import { maxPart, maxStagedRows } from "@inventory/catalog-contract/Staging/Staged.read"
import { DecisionHistory } from "@inventory/catalog-domain/Draft/values/DecisionHistory.value"
import { DecisionStep } from "@inventory/catalog-domain/Draft/values/DecisionStep.value"
import { DraftFact } from "@inventory/catalog-domain/Draft/values/DraftFact.value"
import { UndoLevel } from "@inventory/catalog-domain/Draft/values/UndoLevel.value"
import * as ActCounted from "@inventory/catalog-domain/Import/events/ActCounted.event"
import * as GroupCounted from "@inventory/catalog-domain/Import/events/GroupCounted.event"
import { StoredDecisions, noStoredDecisions } from "@inventory/catalog-domain/Import/values/StoredDecisions.value"
import { Cell } from "@inventory/catalog-domain/Reading/values/Cell.value"
import { ExtraCell } from "@inventory/catalog-domain/Reading/values/ExtraCell.value"
import { Row } from "@inventory/catalog-domain/Reading/values/Row.value"
import { readCount, withPreferred } from "@inventory/catalog-domain/Review/CellReading.rules"
import { Problem, Proposal, Review, ReviewedRow } from "@inventory/catalog-domain/Review/Review.rules"
import { ActionNotice, ActionNoticeText } from "@inventory/catalog-domain/Review/values/ActionNotice.value"
import { DateField } from "@inventory/catalog-domain/Review/values/DateField.value"
import { RowPart } from "@inventory/catalog-domain/Review/values/RowPart.value"
import { RedoneChange } from "@inventory/catalog-domain/values/Change.value"
import { noLevel } from "@inventory/catalog-domain/values/Level.value"

import { ReviewProgress } from "../src/Draft/ImportReview.query.ts"
import { $I } from "../src/internal/identity.ts"
import { RowKey } from "../src/values/RowKey.id.ts"
import { unstocked } from "./confirmFixture.ts"

it.effect(
  "a row starts visible without extra cells and leaves both empty keys out when encoded",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const codec = new TestSchema.Asserts(Row)
    const wire = { rowNumber: 2, cells: [] }
    const row = Row.make(wire)
    expect(row).toEqual({ ...wire, extra: [], hidden: false })
    yield* codec.decoding().succeedEffect(wire, row)
    yield* codec.encoding().succeedEffect(row, wire)
    expect(structuredClone(row)).toEqual(row)
    const cell = Cell.make({ type: "Text", text: "kept" })
    const full = Row.make(Struct.assign(row, { hidden: true, extra: [ExtraCell.make({ letter: "D", cell })] }))
    const fullWire: Row.Encoded = {
      ...wire,
      hidden: true,
      extra: [{ letter: "D", cell: { type: "Text", text: "kept" } }]
    }
    yield* codec.decoding().succeedEffect(fullWire, full)
    yield* codec.encoding().succeedEffect(full, fullWire)
  })
)

it("changing the preferred vendor preserves both missing keys and explicit nulls", () => {
  const written =
    '[{"vendor_name":"A","unit_cost":1},{"vendor_name":"B","unit_cost":2,"vendor_sku":null,"lead_time_days":null}]'
  expect(withPreferred({ text: written, keep: 1 })).toEqual(
    O.some(
      '[{"vendor_name":"A","unit_cost":1,"is_preferred":false},{"vendor_name":"B","vendor_sku":null,"unit_cost":2,"lead_time_days":null,"is_preferred":true}]'
    )
  )
})

it.prop("StoredDecisions generates only valid values", [Arbitrary.schema(StoredDecisions)], ([value]) => {
  expect(S.is(StoredDecisions)(value)).toBe(true)
})

const decisionsWire = { decisions: {}, authors: {}, deciders: {}, savedAt: {}, lastSavedBy: {}, lastSavedOn: {} }

it.effect(
  "keeps the action notice wire case and fits the worst-case escaped value",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
    const value = Str.repeat(120)("\u0000")
    const wire = ActionNotice.cases.ActionSet.make({ count: maxStagedRows, value })
    const text = yield* S.decodeEffect(ActionNoticeText)(wire)
    const decoded = yield* S.encodeEffect(ActionNoticeText)(text)
    expect(decoded).toEqual(wire)
    expect(S.decodeOption(ActionNoticeText)({ ...wire, count: maxStagedRows + 1 })).toEqual(O.none())
    expect(S.decodeOption(ActionNoticeText)({ ...wire, value: `${value}x` })).toEqual(O.none())
    expect(S.encodeOption(ActionNoticeText)(Str.repeat(801)("x"))).toEqual(O.none())
    expect(S.encodeOption(ActionNoticeText)('{"_tag":"UnknownAction"}')).toEqual(O.none())
  })
)
it.effect("constructs empty saved decisions and decodes all six maps", () => {
  expect(StoredDecisions.make({})).toEqual({ ...decisionsWire, saves: 0 })
  expect(noStoredDecisions).toEqual(StoredDecisions.make({}))
  return new TestSchema.Asserts(StoredDecisions).decoding().succeedEffect(decisionsWire, noStoredDecisions)
})

it.effect.each(R.keys(decisionsWire))("refuses saved decisions without %s", (missing) =>
  S.decodeUnknownEffect(StoredDecisions)(R.remove(decisionsWire, missing)).pipe(
    Effect.flip,
    Effect.map((error) => {
      expect(error).toBeInstanceOf(S.SchemaError)
    })
  )
)

it("redo markers generate valid optional changes", () => {
  new TestSchema.Asserts(S.Struct({ redoes: RedoneChange })).arbitrary().verifyGeneration()
})

it("review problems generate valid cases", () => {
  new TestSchema.Asserts(Problem).arbitrary().verifyGeneration()
})

it.effect(
  "preserves stored row counts with and without a redo marker",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const codec = new TestSchema.Asserts(ActCounted.Event)
    const fields = {
      change: 2,
      step: "press",
      label: "Row",
      by: "ana",
      actor: "ana",
      flags: "",
      madeOn: 0
    }
    const row = "row-2"
    const ordinary = ActCounted.Event.make({ ...fields, row: RowKey.make(row), holds: O.none() })
    const wire: ActCounted.Event.Encoded = { ...Struct.pick(ordinary, ["_tag"]), ...fields, row, holds: 0 }
    const redo = ActCounted.Event.make(Struct.assign(ordinary, { redoes: O.some(1) }))
    yield* codec.decoding().succeedEffect(wire, ordinary)
    yield* codec.decoding().succeedEffect({ ...wire, redoes: undefined }, ordinary)
    yield* codec.encoding().succeedEffect(ordinary, wire)
    yield* codec.decoding().succeedEffect({ ...wire, redoes: 1 }, redo)
    yield* codec.encoding().succeedEffect(redo, { ...wire, redoes: 1 })
  })
)

it.effect(
  "preserves stored group counts with and without a redo marker",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const asserts = new TestSchema.Asserts(GroupCounted.Event)
    const ordinary = GroupCounted.Event.make({ change: 2, step: "press", rows: 2, label: "Group", by: "ana", top: 2 })
    const wire: GroupCounted.Event.Encoded = {
      ...Struct.pick(ordinary, ["_tag"]),
      change: 2,
      step: "press",
      rows: 2,
      label: "Group",
      by: "ana",
      top: 2
    }
    const redo = GroupCounted.Event.make(Struct.assign(ordinary, { redoes: O.some(1) }))
    yield* asserts.decoding().succeedEffect(wire, ordinary)
    yield* asserts.decoding().succeedEffect({ ...wire, redoes: undefined }, ordinary)
    yield* asserts.encoding().succeedEffect(ordinary, wire)
    yield* asserts.decoding().succeedEffect({ ...wire, redoes: 1 }, redo)
    yield* asserts.encoding().succeedEffect(redo, { ...wire, redoes: 1 })
  })
)

it.effect(
  "encodes ordinary counts without a Redo marker and round-trips a named Redo",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
    const ordinary = DraftFact.cases.Counted.make({ change: 2, group: false })
    expect(ordinary.redoes).toEqual(O.none())
    const written = yield* S.encodeEffect(DraftFact)(ordinary)
    expect(written).toMatchObject({ change: 2, group: false })
    expect(written).not.toHaveProperty("redoes")
    yield* new TestSchema.Asserts(DraftFact).decoding().succeedEffect(written, ordinary)
    const redo = DraftFact.cases.Counted.make({ change: 3, group: true, redoes: O.some(1) })
    const encoded = yield* S.encodeEffect(DraftFact)(redo)
    const decoded = yield* S.decodeEffect(DraftFact)(encoded)
    expect(decoded).toEqual(redo)
  })
)

it("recognizes only the two date fields", () => {
  const read = S.decodeUnknownOption(DateField)
  expect(read("firstReceivedOn")).toEqual(O.some("firstReceivedOn"))
  expect(read("discontinuedOn")).toEqual(O.some("discontinuedOn"))
  expect(read("quantityOnHand")).toEqual(O.none())
})

it.each([
  { text: " 00012 ", expected: O.some(12) },
  { text: "123456789012", expected: O.some(123456789012) },
  { text: "1234567890123", expected: O.none() },
  { text: "+12", expected: O.none() },
  { text: "1,200", expected: O.none() },
  { text: "12.5", expected: O.none() }
])("reads count text $text by the same digit rule", ({ text, expected }) => {
  expect(readCount(text)).toEqual(expected)
})

it("accepts zero and positive review counts and generates no negatives", () => {
  const counts = { needsAtStart: 0, needs: 0, decision: 0, cannot: 0, ready: 1, fixedRows: 0, fixedCells: 0, rows: 1 }
  const read = S.decodeUnknownOption(ReviewProgress)
  assertSome(read(counts), ReviewProgress.make(counts))
  assertNone(read({ ...counts, ready: -1 }))
  new TestSchema.Asserts(ReviewProgress).arbitrary().verifyGeneration({ runs: 30 })
})

it("requires ready rows to carry an item and forbids item or replacement data on blocked rows", () => {
  const ready = O.getOrThrow(A.findFirst(unstocked.rows, ReviewedRow.guards.Ready))
  const cannot = O.getOrThrow(A.findFirst(unstocked.rows, ReviewedRow.guards.Cannot))
  const valid = S.is(ReviewedRow)
  expect(valid(ready)).toBe(true)
  expect(valid(cannot)).toBe(true)
  expect(valid(Struct.assign(ready, { item: O.none() }))).toBe(false)
  expect(valid(Struct.assign(cannot, { item: ready.item }))).toBe(false)
  expect(valid(Struct.assign(cannot, { update: true }))).toBe(false)
  expect(valid(Struct.assign(cannot, { status: "Ready" }))).toBe(false)
})

it.effect(
  "describes the nullable undo input and keeps both historical encodings",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
    const entry = DecisionStep.cases.Group.make({
      step: "step-1",
      label: "Keep",
      change: 2,
      inForce: true,
      undone: false,
      undoneAt: 0,
      redo: false,
      group: 2
    })
    const empty = DecisionHistory.make({ by: "ana", entry, under: O.none() })
    const under = UndoLevel.make({ row: RowKey.make("row-2"), next: noLevel, below: "" })
    const populated = DecisionHistory.make(Struct.assign(empty, { under: O.some(under) }))
    const wireEntry = yield* S.encodeEffect(DecisionStep)(entry)
    expect(wireEntry).not.toHaveProperty("notice")
    const wire = { by: "ana", entry: wireEntry }
    const codec = new TestSchema.Asserts(DecisionHistory)
    const doc = S.toJsonSchemaDocument(DecisionHistory)
    expect(doc.definitions[$I.id("DecisionHistory")]).toMatchObject({
      properties: { under: { allOf: [{ description: "The undo input for the current decision on a row" }] } }
    })
    yield* codec.decoding().succeedEffect({ ...wire, under: null }, empty)
    yield* codec.encoding().succeedEffect(empty, { ...wire, under: null })
    yield* codec.decoding().succeedEffect({ ...wire, under }, populated)
    yield* codec.encoding().succeedEffect(populated, { ...wire, under })
  })
)

it.effect(
  "review counts only decode as nonnegative whole rows and cells",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const counts = Review.fields.counts
    const fixed = Review.fields.fixed
    const reviewCounts = new TestSchema.Asserts(counts).decoding()
    const fixedCounts = new TestSchema.Asserts(fixed).decoding()
    const zero = { rows: 0, fileRows: 0, ready: 0, needs: 0, decision: 0, cannot: 0, out: 0, already: 0, updates: 0 }
    yield* reviewCounts.succeedEffect(zero)
    yield* reviewCounts.succeedEffect({ ...zero, rows: 2, fileRows: 2, ready: 2 })
    yield* fixedCounts.succeedEffect({ rows: 0, cells: 0 })
    yield* fixedCounts.succeedEffect({ rows: 2, cells: 3 })
    const negativeRows = yield* S.decodeEffect(counts)({ ...zero, rows: -1 }).pipe(Effect.flip, Effect.orDie)
    const fractionalRows = yield* S.decodeEffect(counts)({ ...zero, rows: 0.5 }).pipe(Effect.flip, Effect.orDie)
    const negativeCells = yield* S.decodeEffect(fixed)({ rows: 1, cells: -1 }).pipe(Effect.flip, Effect.orDie)
    const fractionalCells = yield* S.decodeEffect(fixed)({ rows: 1, cells: 0.5 }).pipe(Effect.flip, Effect.orDie)
    expect([negativeRows, fractionalRows, negativeCells, fractionalCells]).toEqual([
      expect.any(S.SchemaError),
      expect.any(S.SchemaError),
      expect.any(S.SchemaError),
      expect.any(S.SchemaError)
    ])
  })
)

it.effect(
  "proposal and problem defaults fill constructor fields while keeping those fields required on the wire",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const proposal = {
      field: "name",
      kind: "Missing",
      to: "Copper Plate",
      by: "Rule",
      basis: ProposalEvidence.cases.Legacy.make({ text: "Description" }),
      group: ProposalGroup.cases.Legacy.make({ key: "" }),
      reading: ProposalReading.cases.Question.make({})
    } as const
    const problem = {
      kind: "Missing",
      tone: "Blocker",
      field: O.some("name" as const),
      reason: RowReason.cases.Missing.make({ field: "name" }),
      ask: O.none()
    } as const
    const options = { choices: [], note: O.none(), proposal: O.none(), rivals: [] }
    const arrays = { alternatives: [], labels: [], targets: [] }
    expect(Proposal.make(proposal)).toEqual(proposal)
    expect(Problem.make(problem)).toEqual({ ...problem, ...options })
    const proposalWire = {
      ...Struct.omit(proposal, ["reading"]),
      ...arrays,
      group: "",
      lossless: false,
      confidence: "Low"
    }
    const problemWire = { ...problem, ...options }
    const proposals = new TestSchema.Asserts(Proposal).decoding()
    const problems = new TestSchema.Asserts(Problem).decoding()
    yield* proposals.succeedEffect(proposalWire, Proposal.make(proposal))
    yield* problems.succeedEffect(problemWire, Problem.make(problem))
    for (const key of ["alternatives", "labels", "targets"] as const) {
      const read = yield* proposals.decodeUnknownEffect(Struct.omit(proposalWire, [key])).pipe(Effect.result)
      expect(Result.isFailure(read), `Proposal requires ${key} on the wire`).toBe(true)
    }
    for (const key of ["choices", "note", "proposal", "rivals"] as const) {
      const read = yield* problems.decodeUnknownEffect(Struct.omit(problemWire, [key])).pipe(Effect.result)
      expect(Result.isFailure(read), `Problem requires ${key} on the wire`).toBe(true)
    }
  })
)

const parts = new TestSchema.Asserts(RowPart)

it.effect(
  "row parts are whole numbers from one through the supported maximum",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    for (const number of [1, maxPart]) {
      const wire = { number, label: "part" }
      yield* parts.decoding().succeedEffect(wire, RowPart.make(wire))
    }
    const bounds = `Expected a value between 1 and ${maxPart}\n  at ["number"]`
    yield* parts.decoding().failEffect({ number: 0, label: "part" }, bounds)
    yield* parts.decoding().failEffect({ number: 1.5, label: "part" }, 'Expected an integer\n  at ["number"]')
    yield* parts.decoding().failEffect({ number: maxPart + 1, label: "part" }, bounds)
  })
)

it("RowPart generates supported part numbers", () => {
  parts.arbitrary().verifyGeneration()
})
