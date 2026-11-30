/**
 * Where focus goes when the Dimensions or the Vendors popover refuses a Save (Benjamin, 2026-11-29, "where focus goes
 * when a form refuses a save"): to the first marked box, in the order the popover draws its boxes, a box of a vendor
 * line included. Each form is opened with the handlers `useForm` gives (`saving`, with the panel's `save` as
 * `onDone`) and Save is pressed through the definition's `press` atom, as the popover's `useSave` presses it. Node has
 * no document, so where the popover is drawn is a stand-in: its first marked box is the first box in drawing order
 * that TanStack holds a problem for, and focusing it is written down.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"

import { FieldApi, FormApi } from "@tanstack/react-form"

import type { DimensionsDraft } from "@inventory/catalog-web/CellDrafts"
import { VendorDraft } from "@inventory/catalog-web/CellDrafts"
import { drawnIn } from "@inventory/form/FormHook"

import { dimensionsForm } from "../src/Dimensions.form.ts"
import type { VendorsValues } from "../src/Vendors.form.ts"
import { vendorsForm } from "../src/Vendors.form.ts"

/** The boxes of the dimensions popover, as it draws them: Length, Width, Height, then Unit. */
const dimensionsBoxes = ["length", "width", "height", "unit"] as const

/** The boxes of the vendors popover, line by line as it draws them: Name, Vendor SKU, Unit cost, Lead time. */
const vendorBoxes = (lines: number): ReadonlyArray<`vendors[${number}].${"name" | "sku" | "cost" | "lead"}`> =>
  A.flatMap(
    A.makeBy(lines, (at) => at),
    (at) => A.map(["name", "sku", "cost", "lead"] as const, (box) => `vendors[${at}].${box}` as const)
  )

/** The dimensions popover opened on `boxes`, its Save pressed through `press`, focus and saves written down. */
const dimensionsOpened = Effect.fn("dimensionsOpened")(function* (
  boxes: DimensionsDraft.Encoded
): Effect.fn.Return<{ readonly focused: ReadonlyArray<string>; readonly saved: ReadonlyArray<string> }> {
  const focused: Array<string> = []
  const saved: Array<string> = []
  const registry = AtomRegistry.make()
  registry.mount(dimensionsForm.submit)
  registry.mount(dimensionsForm.press)
  const form = new FormApi({
    ...dimensionsForm.options(boxes),
    ...dimensionsForm.saving((submission) =>
      registry.set(dimensionsForm.submit, { ...submission, onDone: (cell) => saved.push(cell) })
    )
  })
  form.mount()
  A.forEach(dimensionsBoxes, (name) => new FieldApi({ form, name }).mount())
  drawnIn(form, () =>
    O.map(
      A.findFirst(dimensionsBoxes, (name) =>
        O.exists(O.fromUndefinedOr(form.getFieldMeta(name)), (meta) => A.isReadonlyArrayNonEmpty(meta.errors))
      ),
      (name) => ({ focus: () => focused.push(name) })
    )
  )
  registry.set(dimensionsForm.press, form)
  yield* AtomRegistry.getResult(registry, dimensionsForm.press)
  return { focused, saved }
})

/** The vendors popover opened on `lines`, as `dimensionsOpened` opens the dimensions popover. */
const vendorsOpened = Effect.fn("vendorsOpened")(function* (
  values: VendorsValues
): Effect.fn.Return<{ readonly focused: ReadonlyArray<string>; readonly saved: ReadonlyArray<string> }> {
  const focused: Array<string> = []
  const saved: Array<string> = []
  const registry = AtomRegistry.make()
  registry.mount(vendorsForm.submit)
  registry.mount(vendorsForm.press)
  const form = new FormApi({
    ...vendorsForm.options(values),
    ...vendorsForm.saving((submission) =>
      registry.set(vendorsForm.submit, { ...submission, onDone: (cell) => saved.push(cell) })
    )
  })
  form.mount()
  new FieldApi({ form, name: "vendors" }).mount()
  const boxes = vendorBoxes(values.vendors.length)
  A.forEach(boxes, (name) => new FieldApi({ form, name }).mount())
  drawnIn(form, () =>
    O.map(
      A.findFirst(boxes, (name) =>
        O.exists(O.fromUndefinedOr(form.getFieldMeta(name)), (meta) => A.isReadonlyArrayNonEmpty(meta.errors))
      ),
      (name) => ({ focus: () => focused.push(name) })
    )
  )
  registry.set(vendorsForm.press, form)
  yield* AtomRegistry.getResult(registry, vendorsForm.press)
  return { focused, saved }
})

const line = (typed: Partial<VendorDraft.Encoded>): VendorDraft.Encoded => VendorDraft.make(typed)

describe("focus on a refused Save in the dimensions popover", () => {
  it.effect(
    "goes to the one box the Save was refused on, and saves nothing",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      // LBT-5792 of the sample file: its cell has no height.
      const { focused, saved } = yield* dimensionsOpened({ length: "31.2", width: "41.4", height: "", unit: "cm" })
      expect(focused).toEqual(["height"])
      expect(saved).toEqual([])
    })
  )

  it.effect(
    "goes to the first of several marked boxes as they are drawn",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const { focused } = yield* dimensionsOpened({ length: "31.2", width: "0", height: "", unit: "cm" })
      expect(focused).toEqual(["width"])
    })
  )

  it.effect(
    "moves nothing on a Save that goes through",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const { focused, saved } = yield* dimensionsOpened({ length: "31.2", width: "41.4", height: "2", unit: "cm" })
      expect(focused).toEqual([])
      expect(saved).toEqual(['{"length":31.2,"width":41.4,"height":2,"unit":"cm"}'])
    })
  )
})

describe("focus on a refused Save in the vendors popover", () => {
  it.effect(
    "goes to the box of the vendor line the Save was refused on",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      // RCY-3664 of the sample file: its cut-off cell gives a name and an SKU, no unit cost.
      const { focused, saved } = yield* vendorsOpened({
        vendors: [line({ name: "Keystone Components", sku: "KE-61504" })]
      })
      expect(focused).toEqual(["vendors[0].cost"])
      expect(saved).toEqual([])
    })
  )

  it.effect(
    "goes to the first marked box of the first marked line, a later line's box after it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const { focused } = yield* vendorsOpened({
        vendors: [line({ name: "Acme", cost: "7", lead: "2.5" }), line({ sku: "K-1" })]
      })
      expect(focused).toEqual(["vendors[0].lead"])
      const second = yield* vendorsOpened({ vendors: [line({ name: "Acme", cost: "7" }), line({ sku: "K-1" })] })
      expect(second.focused).toEqual(["vendors[1].name"])
    })
  )

  it.effect(
    "moves nothing on a Save that goes through",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const { focused, saved } = yield* vendorsOpened({ vendors: [line({ name: "Acme", cost: "7" })] })
      expect(focused).toEqual([])
      expect(saved).toEqual([
        '[{"vendor_name":"Acme","vendor_sku":null,"unit_cost":7,"lead_time_days":null,"is_preferred":false}]'
      ])
    })
  )
})
