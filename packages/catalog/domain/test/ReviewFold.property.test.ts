/**
 * The fold that reads a row through its groups (`ReviewFold`), on the contract's `RowDecision`: one example for each
 * rule of the fold and each kind of patch, then properties over any instances. What these hold: a group taken back
 * gives no row anything, a row decided after a group keeps its whole decision, groups are laid by their number and not
 * by how they are listed, the whole fold is each row's own reading, and a group's two texts carry its parts there and
 * back. That the fold equals what the screen's `act` holds is the fold test of the web package (the web review fold
 * test), which reads this same module.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as TestSchema from "effect/testing/TestSchema"

import { RowDecision } from "@inventory/catalog-contract/Import/values/RowDecision.value"
import { RowPlace } from "@inventory/catalog-contract/Import/values/RowPlace.value"
import { StoredChoice } from "@inventory/catalog-contract/Import/values/StoredChoice.value"
import {
  GroupUnit,
  Instances,
  Own,
  applyPatch,
  coveredIn,
  fold,
  foldRow,
  patchesOver
} from "@inventory/catalog-domain/Review/ReviewFold.rules"
import { GroupPatches } from "@inventory/catalog-domain/Review/values/GroupPatches.value"
import { GroupRows } from "@inventory/catalog-domain/Review/values/GroupRows.value"
import { Part } from "@inventory/catalog-domain/Review/values/Part.value"
import { Patch } from "@inventory/catalog-domain/Review/values/Patch.value"

const typedSku = RowDecision.fromParts({ edits: { sku: "HB-8" } })
const typed = (uom: string) => RowDecision.fromParts({ edits: { uom } })
const typeUom = (value: string) => Patch.cases.Edit.make({ kind: "Edit", column: "uom", value })
const acceptUom = Patch.cases.Accept.make({ kind: "Accept", column: "uom", lift: false })
const revertUom = Patch.cases.Revert.make({ kind: "Revert", column: "uom" })
const leaveOut = Patch.cases.LeaveOut.make({ kind: "LeaveOut" })
const keep = Patch.cases.Keep.make({ kind: "Keep" })
const putBack = Patch.cases.PutBack.make({ kind: "PutBack" })
const groupOf: {
  (parts: ReadonlyArray<Part>, undoneAt: number): (change: number) => GroupUnit
  (change: number, parts: ReadonlyArray<Part>, undoneAt: number): GroupUnit
} = dual(3, (change: number, parts: ReadonlyArray<Part>, undoneAt: number): GroupUnit =>
  GroupUnit.make({ change, undoneAt, parts })
)

describe("the fold, one example a rule", () => {
  it("a row's own decision is what it reads as when no group is over it", () => {
    const instances: Instances = Instances.make({ own: { "row-1": { change: 3, decision: typedSku } }, groups: [] })
    expect(fold(instances)).toEqual({ "row-1": typedSku })
    expect(coveredIn(instances, "row-1")).toBe(false)
  })

  it("a group in force over a row applies its patch, to a row with no decision of its own too", () => {
    const instances: Instances = Instances.make({
      own: { "row-1": { change: 3, decision: typedSku } },
      groups: [groupOf(5, [Part.make({ patch: acceptUom, rows: ["row-1", "row-2"] })], 0)]
    })
    expect(fold(instances)).toEqual({
      "row-1": RowDecision.fromParts({ accepted: ["uom"], edits: { sku: "HB-8" } }),
      "row-2": RowDecision.fromParts({ accepted: ["uom"] })
    })
    expect(coveredIn(instances, "row-1")).toBe(true)
  })

  it("a group taken back gives no row anything", () => {
    const instances: Instances = Instances.make({
      own: { "row-1": { change: 3, decision: typedSku } },
      groups: [groupOf(5, [Part.make({ patch: acceptUom, rows: ["row-1", "row-2"] })], 6)]
    })
    expect(fold(instances)).toEqual({ "row-1": typedSku })
    expect(coveredIn(instances, "row-2")).toBe(false)
  })

  it("a row decided after a group keeps its whole decision; the group stays on its other rows", () => {
    const instances: Instances = Instances.make({
      own: { "row-1": { change: 7, decision: typed("KG") } },
      groups: [groupOf(5, [Part.make({ patch: typeUom("EA"), rows: ["row-1", "row-2"] })], 0)]
    })
    expect(fold(instances)).toEqual({ "row-1": typed("KG"), "row-2": typed("EA") })
    expect(patchesOver(instances, "row-1")).toEqual([])
  })

  it("of two groups over a row the later is laid over the earlier, and its undo uncovers the earlier", () => {
    const earlier = groupOf(5, [Part.make({ patch: typeUom("EA"), rows: ["row-1"] })], 0)
    const later = (undoneAt: number) => groupOf(8, [Part.make({ patch: typeUom("KG"), rows: ["row-1"] })], undoneAt)
    // Listed out of order on purpose: the fold orders groups by their number, not by how they are read back.
    expect(fold(Instances.make({ own: {}, groups: [later(0), earlier] }))).toEqual({ "row-1": typed("KG") })
    expect(fold(Instances.make({ own: {}, groups: [later(9), earlier] }))).toEqual({ "row-1": typed("EA") })
  })

  it("a row a part names twice gets its patch once", () => {
    const instances: Instances = Instances.make({
      own: {},
      groups: [groupOf(2, [Part.make({ patch: keep, rows: ["row-1", "row-1"] })], 0)]
    })
    const twice: Instances = Instances.make({
      own: {},
      groups: [groupOf(2, [Part.make({ patch: leaveOut, rows: ["row-1", "row-1"] })], 0)]
    })
    expect(fold(instances)).toEqual({ "row-1": RowDecision.fromParts({ place: RowPlace.cases.Kept.make({}) }) })
    expect(fold(twice)).toEqual({
      "row-1": RowDecision.fromParts({ place: RowPlace.cases.LeftOut.make({ wasKept: false }) })
    })
    expect(patchesOver(twice, "row-1")).toEqual([leaveOut])
  })
})

describe("one patch on a row's decision", () => {
  it("an accept is the field's last word: it is no longer among the undone ones, whatever `lift` says", () => {
    const undone = applyPatch(O.none(), revertUom)
    const lifting = Patch.cases.Accept.make({ kind: "Accept", column: "uom", lift: true })
    expect(undone).toEqual(RowDecision.fromParts({ reverted: ["uom"] }))
    expect(applyPatch(O.some(undone), acceptUom)).toEqual(RowDecision.fromParts({ accepted: ["uom"] }))
    expect(applyPatch(O.some(undone), lifting)).toEqual(RowDecision.fromParts({ accepted: ["uom"] }))
  })

  it("an undo of a field takes it out of the accepted ones", () => {
    expect(applyPatch(O.some(RowDecision.fromParts({ accepted: ["uom", "name"] })), revertUom)).toEqual(
      RowDecision.fromParts({ accepted: ["name"], reverted: ["uom"] })
    )
  })

  it("a typed value replaces the one typed before, and leaves the other fields", () => {
    expect(applyPatch(O.some(RowDecision.fromParts({ edits: { uom: "EA", sku: "HB-8" } })), typeUom("KG"))).toEqual(
      RowDecision.fromParts({ edits: { sku: "HB-8", uom: "KG" } })
    )
  })

  it("a kept row left out remembers the keep, and is kept again when it is put back", () => {
    const out = O.none().pipe(applyPatch(keep), O.some, applyPatch(leaveOut))
    expect(out.place).toEqual(RowPlace.cases.LeftOut.make({ wasKept: true }))
    expect(applyPatch(O.some(out), putBack).place).toEqual(RowPlace.cases.Kept.make({}))
    expect(applyPatch(O.some(applyPatch(O.none(), leaveOut)), putBack)).toEqual(RowDecision.fromParts({}))
  })

  it("a row put back that was never left out stays where it is", () => {
    expect(applyPatch(O.some(RowDecision.fromParts({ place: RowPlace.cases.Kept.make({}) })), putBack).place).toEqual(
      RowPlace.cases.Kept.make({})
    )
  })

  it("the answer for a stored item is held apart from the typed values", () => {
    const answered = applyPatch(O.some(typedSku), Patch.cases.Stored.make({ kind: "Stored", choice: "Keep" }))
    expect(answered).toEqual(
      RowDecision.fromParts({ edits: { sku: "HB-8" }, stored: StoredChoice.cases.Keep.make({}) })
    )
  })

  it("a patch that names no field of an item is no patch", () => {
    expect(Patch.is({ kind: "Edit", column: "storedItem", value: "keep" })).toBe(false)
    expect(Patch.is({ kind: "Edit", column: "uom", value: "KG" })).toBe(true)
  })

  it("an edit's value is bounded as a decision's typed value is, so a patch that decodes can be laid", () => {
    const longest = Str.repeat(32767)("x")
    expect(Patch.is({ kind: "Edit", column: "description", value: longest })).toBe(true)
    expect(Patch.is({ kind: "Edit", column: "description", value: `${longest}x` })).toBe(false)
    expect(
      applyPatch(O.none(), Patch.cases.Edit.make({ kind: "Edit", column: "description", value: longest }))
    ).toEqual(RowDecision.fromParts({ edits: { description: longest } }))
  })
})

// Any instances: six rows, each with or without a decision of its own (made by laying patches on a row that says
// nothing, so it is a decision a person can reach), and up to six group acts numbered in the order generated.
// literal-case: These values are row identifiers in the import fixture.
const Rows = S.Literals(["row-1", "row-2", "row-3", "row-4", "row-5", "row-6"])
const rowIds = Rows.literals
const Patches = S.Array(Patch).check(S.isMaxLength(4))
class GeneratedOwn extends S.Opaque<GeneratedOwn, { readonly brand: unique symbol }>()(
  S.Struct({ change: S.Int.check(S.isBetween({ minimum: 0, maximum: 8 })), patches: Patches })
) {}
class GeneratedPart extends S.Opaque<GeneratedPart, { readonly brand: unique symbol }>()(
  S.Struct({ patch: Patch, rows: S.Array(Rows).check(S.isMaxLength(4)) })
) {}
class GeneratedGroup extends S.Opaque<GeneratedGroup, { readonly brand: unique symbol }>()(
  S.Struct({
    undone: S.Boolean,
    parts: S.Array(GeneratedPart).check(S.isMaxLength(3))
  })
) {}
class Generated extends S.Opaque<Generated, { readonly brand: unique symbol }>()(
  S.Struct({
    own: S.Tuple(A.map(rowIds, () => S.Option(GeneratedOwn))),
    groups: S.Array(GeneratedGroup).check(S.isMaxLength(6))
  })
) {}

const laid = (patches: ReadonlyArray<Patch>): RowDecision =>
  A.reduce(patches, RowDecision.fromParts({}), (decision, patch) => applyPatch(O.some(decision), patch))

const instancesOf = (generated: Generated): Instances =>
  Instances.make({
    own: R.fromEntries(
      A.getSomes(
        A.zipWith(rowIds, generated.own, (row, own) =>
          O.map(own, ({ change, patches }) => [row, Own.make({ change, decision: laid(patches) })] as const)
        )
      )
    ),
    groups: A.map(generated.groups, (group, index) =>
      groupOf(
        index + 1,
        A.map(group.parts, (part) => Part.make(part)),
        group.undone ? index + 20 : 0
      )
    )
  })

describe("the fold, over any instances", () => {
  it.prop(
    "gives each row what reading that row alone gives, and names no row nothing was said about",
    [Generated],
    ([generated]) => {
      const instances = instancesOf(Generated.make(generated))
      const byRow = R.fromEntries(
        A.getSomes(A.map(rowIds, (row) => O.map(foldRow(instances, row), (decision) => [row, decision] as const)))
      )
      expect(fold(instances)).toEqual(byRow)
    }
  )

  it.prop("reads the same however the groups are listed", [Generated], ([generated]) => {
    const instances = instancesOf(Generated.make(generated))
    expect(fold(Struct.assign(instances, { groups: A.reverse(instances.groups) }))).toEqual(fold(instances))
  })

  it.prop("reads a group taken back as if it had never been made", [Generated], ([generated]) => {
    const instances = instancesOf(Generated.make(generated))
    const inForce = A.filter(instances.groups, (group) => group.undoneAt === 0)
    expect(fold(Struct.assign(instances, { groups: inForce }))).toEqual(fold(instances))
  })

  it.prop(
    "leaves a row as its own instance has it when every group came before its decision",
    [Generated],
    ([generated]) => {
      const instances = instancesOf(Generated.make(generated))
      const own = R.map(instances.own, (held) => Struct.assign(held, { change: instances.groups.length }))
      expect(R.filter(fold(Struct.assign(instances, { own })), (_decision, row) => R.has(own, row))).toEqual(
        R.map(own, (held) => held.decision)
      )
    }
  )

  it.effect.prop(
    "gives a decision that is stored and read back the same",
    [Generated],
    Effect.fnUntraced(function* ([generated]): Effect.fn.Return<void, S.SchemaError> {
      for (const decision of R.values(fold(instancesOf(Generated.make(generated))))) {
        const stored = yield* RowDecision.encodeEffect(decision)
        const read = yield* RowDecision.decodeEffect(stored)
        expect(read).toEqual(decision)
        expect(A.intersection(decision.accepted, decision.reverted)).toEqual([])
      }
    })
  )

  // Each text read back as it was written, in order: the n-th patch still goes with the n-th list of rows.
  it.effect("a group's patches text carries its patches there and back", () =>
    new TestSchema.Asserts(GroupPatches).verifyRoundTripEffect()
  )

  it.effect("a group's rows text carries the rows of each patch there and back", () =>
    new TestSchema.Asserts(GroupRows).verifyRoundTripEffect()
  )
})
