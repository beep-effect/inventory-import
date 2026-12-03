/**
 * Where focus goes when the Dimensions or the Vendors popover refuses a Save (Benjamin, 2026-11-29, "where focus goes
 * when a form refuses a save"): to the first marked box, in the order the popover draws its boxes, a box of a vendor
 * line included. Each form is opened with the handlers `useForm` gives (`saving`, with the panel's `save` as
 * `onDone`) and Save is pressed through the definition's `press` atom, as the popover's `useSave` presses it. Node has
 * no document, so where the popover is drawn is a stand-in: its first marked box is the first box in drawing order
 * that TanStack holds a problem for, and focusing it is written down. The Review step's waiting row is held here too:
 * it keeps focus when the confirm dialog closes (`focusReturned`, given the Import button's mark and one second, as
 * the step gives them), against a stand-in document.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as Fiber from "effect/Fiber"
import * as O from "effect/Option"
import type * as Scope from "effect/Scope"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"
import * as TestClock from "effect/testing/TestClock"

import { FieldApi, FormApi } from "@tanstack/react-form"
import { vi } from "vitest"

import { focusReturned } from "@beep/browser/Focus.browser"

import type { DimensionsDraft } from "@inventory/catalog-web/Review/values/DimensionsDraft.value"
import { VendorDraft } from "@inventory/catalog-web/Review/values/VendorDraft.value"
import { drawnIn } from "@inventory/form/FormFocus.browser"

import { dimensionsForm } from "../../src/Review/Dimensions.form.ts"
import type { VendorsValues } from "../../src/Review/Vendors.form.ts"
import { vendorsForm } from "../../src/Review/Vendors.form.ts"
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
  const form = new FormApi({
    ...dimensionsForm.options(boxes),
    ...dimensionsForm.saving((submission) =>
      registry.set(dimensionsForm.submitOf(form), { ...submission, onDone: (cell) => saved.push(cell) })
    )
  })
  form.mount()
  registry.mount(dimensionsForm.submitOf(form))
  registry.mount(dimensionsForm.pressOf(form))
  A.forEach(dimensionsBoxes, (name) => new FieldApi({ form, name }).mount())
  drawnIn(form, () =>
    O.map(
      A.findFirst(dimensionsBoxes, (name) =>
        O.exists(O.fromUndefinedOr(form.getFieldMeta(name)), (meta) => A.isReadonlyArrayNonEmpty(meta.errors))
      ),
      (name) => ({ focus: () => focused.push(name) })
    )
  )
  registry.set(dimensionsForm.pressOf(form), form)
  yield* AtomRegistry.getResult(registry, dimensionsForm.pressOf(form))
  return { focused, saved }
})

/** The vendors popover opened on `lines`, as `dimensionsOpened` opens the dimensions popover. */
const vendorsOpened = Effect.fn("vendorsOpened")(function* (
  values: VendorsValues
): Effect.fn.Return<{ readonly focused: ReadonlyArray<string>; readonly saved: ReadonlyArray<string> }> {
  const focused: Array<string> = []
  const saved: Array<string> = []
  const registry = AtomRegistry.make()
  const form = new FormApi({
    ...vendorsForm.options(values),
    ...vendorsForm.saving((submission) =>
      registry.set(vendorsForm.submitOf(form), { ...submission, onDone: (cell) => saved.push(cell) })
    )
  })
  form.mount()
  registry.mount(vendorsForm.submitOf(form))
  registry.mount(vendorsForm.pressOf(form))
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
  registry.set(vendorsForm.pressOf(form), form)
  yield* AtomRegistry.getResult(registry, vendorsForm.pressOf(form))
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

/** A stand-in document and focus target: the returned function restores focus to the Import button or to an ordinary control. */
const focusEvents = Effect.fnUntraced(function* (): Effect.fn.Return<(onImport: boolean) => void, never, Scope.Scope> {
  const document = new EventTarget()
  class Element {
    readonly onImport: boolean
    constructor(onImport: boolean) {
      this.onImport = onImport
    }

    hasAttribute(name: string): boolean {
      return this.onImport && name === "data-import-button"
    }
  }
  yield* Effect.addFinalizer(() =>
    Effect.sync(() => {
      vi.unstubAllGlobals()
    })
  )
  vi.stubGlobal("document", document)
  vi.stubGlobal("HTMLElement", Element)
  return (onImport) => {
    const restored = new Event("focusin")
    Object.defineProperty(restored, "target", { value: new Element(onImport) })
    document.dispatchEvent(restored)
  }
})

describe("focus on the Review step when the confirm dialog closes", () => {
  it.effect(
    "returns focus to the row once when the dialog restores focus within one second",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const restore = yield* focusEvents()
      const row = vi.fn()
      const handoff = yield* Effect.forkScoped(
        focusReturned({ marked: "data-import-button", move: row, within: Duration.seconds(1) }),
        { startImmediately: true }
      )
      restore(true)
      const result = yield* Fiber.join(handoff)
      expect(result).toEqual(O.some(undefined))
      restore(true)
      expect(row).toHaveBeenCalledTimes(1)
    })
  )

  it.effect(
    "removes the listener at one second and leaves later focus alone",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const restore = yield* focusEvents()
      const row = vi.fn()
      const handoff = yield* Effect.forkScoped(
        focusReturned({ marked: "data-import-button", move: row, within: Duration.seconds(1) }),
        { startImmediately: true }
      )
      yield* TestClock.adjust(Duration.seconds(1))
      const result = yield* Fiber.join(handoff)
      expect(result).toEqual(O.none())
      restore(true)
      expect(row).not.toHaveBeenCalled()
    })
  )

  it.effect(
    "leaves focus alone after the first focus target is an ordinary control",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const restore = yield* focusEvents()
      const row = vi.fn()
      const handoff = yield* Effect.forkScoped(
        focusReturned({ marked: "data-import-button", move: row, within: Duration.seconds(1) }),
        { startImmediately: true }
      )
      yield* TestClock.adjust(Duration.millis(100))
      restore(false)
      restore(true)
      expect(row).not.toHaveBeenCalled()
      const result = yield* Fiber.join(handoff)
      expect(result).toEqual(O.some(undefined))
    })
  )
})
