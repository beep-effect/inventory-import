/**
 * The vendors popover's form held to `readVendors`, the reader its Save was checked with before it moved onto
 * `@inventory/form`: on the same typed lines, the form reads exactly when the reader reads the
 * cell the popover writes, to the same cell, and when it does not, the reader's sentence is the form's, on the box it
 * is about (`vendors[1].cost`). Then the sentences written out, and the popover's lines on TanStack Form: added, made
 * bad, removed and saved.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertDefined, assertNone, assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { identity } from "effect/Function"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"

import { FieldApi, FormApi } from "@tanstack/react-form"

import { englishReason } from "@inventory/catalog-contract/Import/RowReason.catalog"
import { Read, readVendors } from "@inventory/catalog-domain/Review/CellReading.rules"
import { vendorsCell, vendorsDraft } from "@inventory/catalog-web/Review/CellDrafts.rules"
import { VendorDraft, emptyVendor } from "@inventory/catalog-web/Review/values/VendorDraft.value"
import type { Problems } from "@inventory/form/values/Problems.value"
import { noProblems } from "@inventory/form/values/Problems.value"

import type { VendorsValues } from "../../src/Review/Vendors.form.ts"
import { vendorsForm } from "../../src/Review/Vendors.form.ts"
import type { SubmitFailed } from "../support/promised.ts"
import { submitted } from "../support/promised.ts"

const cannotBeRead = "Vendors cannot be read: the cell is cut off or is not a list of vendors."

const line = (typed: Partial<VendorDraft.Encoded>): VendorDraft.Encoded => VendorDraft.make(typed)
const acme = line({ name: "Acme", cost: "7" })

/** What the reader says of the cell the popover writes from these lines: before this step, Save's own check. */
const readerSaid = (lines: ReadonlyArray<VendorDraft.Encoded>): O.Option<string> =>
  Read.$match({ ok: () => O.none<string>(), bad: ({ reason }) => O.some(englishReason(reason)) })(
    readVendors(vendorsCell(lines))
  )

const typed = (lines: ReadonlyArray<VendorDraft.Encoded>): VendorsValues => ({ vendors: lines })

/** What the form says of the same lines: nothing when they read. */
const formSaid = (lines: ReadonlyArray<VendorDraft.Encoded>): Problems =>
  Result.match(vendorsForm.read(typed(lines)), { onFailure: identity, onSuccess: () => noProblems })

/** Every line of a small set of typed values: blank, spaced, wrong and right in each box. */
const lines = (choice: {
  readonly names: ReadonlyArray<string>
  readonly skus: ReadonlyArray<string>
  readonly costs: ReadonlyArray<string>
  readonly leads: ReadonlyArray<string>
}): ReadonlyArray<VendorDraft.Encoded> =>
  A.flatMap(A.cartesian(choice.names, choice.skus), ([name, sku]) =>
    A.map(A.cartesian(choice.costs, choice.leads), ([cost, lead]) => line({ name, sku, cost, lead }))
  )

const oneLine = A.map(
  lines({
    names: ["", "  ", "Acme", " Bolt Supply "],
    skus: ["", "K-1"],
    costs: ["", "abc", "-1", "12.50", "1.12345", "1.00000", "7", "$7"],
    leads: ["", "abc", "2.5", "-1", "3", " 3 "]
  }),
  (one) => [one]
)
const fewer = lines({ names: ["", "Acme"], skus: [""], costs: ["", "abc", "7"], leads: ["", "abc", "2.5", "3"] })
const twoLines = A.map(A.cartesian(fewer, fewer), ([first, second]) => [first, { ...second, preferred: true }])
const threeLines = A.map(fewer, (third) => [acme, line({ name: "Bolt", cost: "1.5", lead: "4" }), third])
const every: ReadonlyArray<ReadonlyArray<VendorDraft.Encoded>> = [[], ...oneLine, ...twoLines, ...threeLines]

describe("the vendors form against readVendors, on the same typed lines", () => {
  it("keeps the exact vendor cost when opening, recovering and saving the cell", () => {
    const cell = '[{"vendor_name":"Acme","unit_cost":999999999999.0003'
    expect(vendorsDraft(cell)).toMatchObject([{ name: "Acme", cost: "999999999999.0003" }])
    const opened = vendorsDraft(cell + "}]")
    expect(opened).toMatchObject([{ name: "Acme", cost: "999999999999.0003" }])
    expect(vendorsCell(opened)).toContain('"unit_cost":999999999999.0003')
  })
  it(`reads exactly when the reader reads the cell, and Save writes that cell (${every.length} cases)`, () => {
    A.forEach(every, (typedLines) => {
      Result.match(vendorsForm.read(typed(typedLines)), {
        onFailure: () => assertTrue(O.isSome(readerSaid(typedLines)), vendorsCell(typedLines)),
        onSuccess: (read) => {
          expect(readerSaid(typedLines), vendorsCell(typedLines)).toEqual(O.none())
          expect(vendorsCell(read.vendors)).toBe(vendorsCell(typedLines))
        }
      })
    })
  })

  it("says the reader's sentence, on a box of the form, and nothing of the form as a whole", () => {
    A.forEach(every, (typedLines) => {
      const problems = formSaid(typedLines)
      assertNone(problems.form)
      O.match(readerSaid(typedLines), {
        onNone: () => expect(problems).toEqual(noProblems),
        onSome: (sentence) => expect(R.values(problems.fields), vendorsCell(typedLines)).toContain(sentence)
      })
    })
  })
})

describe("the vendors form's sentences", () => {
  it("says a line with no name once, on its name, however much of the line is filled in", () => {
    expect(formSaid([line({})]).fields).toEqual({ "vendors[0].name": "Vendor 1 has no name." })
    expect(formSaid([line({ name: "  ", sku: "K-1", cost: "7", lead: "3" })]).fields).toEqual({
      "vendors[0].name": "Vendor 1 has no name."
    })
  })

  it("says each box of a named line alone, as the reader says it", () => {
    expect(formSaid([line({ name: "Acme" })]).fields).toEqual({
      "vendors[0].cost": "Vendor 1 (Acme) has no unit cost."
    })
    expect(formSaid([{ ...acme, cost: "abc" }]).fields).toEqual({
      "vendors[0].cost": "Vendor 1 (Acme) has the unit cost abc, not 0 or more with up to 4 decimals."
    })
    expect(formSaid([{ ...acme, lead: "2.5" }]).fields).toEqual({
      "vendors[0].lead": "Vendor 1 (Acme) has the lead time 2.5, not a whole number of days."
    })
    expect(formSaid([{ ...acme, lead: "abc" }]).fields).toEqual({ "vendors[0].lead": cannotBeRead })
  })

  it("says every problem at once, each on its own line's box, where the reader says the first", () => {
    expect(formSaid([{ ...acme, cost: "-1", lead: "-1" }]).fields).toEqual({
      "vendors[0].cost": "Vendor 1 (Acme) has the unit cost -1, not 0 or more with up to 4 decimals.",
      "vendors[0].lead": "Vendor 1 (Acme) has the lead time -1, not a whole number of days."
    })
    const two = [line({ name: "Acme" }), line({ sku: "K-1", lead: "abc" })]
    expect(formSaid(two).fields).toEqual({
      "vendors[0].cost": "Vendor 1 (Acme) has no unit cost.",
      "vendors[1].name": "Vendor 2 has no name.",
      "vendors[1].lead": cannotBeRead
    })
    expect(readerSaid(two)).toEqual(O.some(cannotBeRead))
  })

  it("says a fourth vendor of the lines together, as the reader counts them", () => {
    expect(formSaid([acme, acme, acme, acme]).fields).toEqual({
      vendors: "Vendors lists 4 vendors. An item has at most 3."
    })
  })

  it("reads no line as no vendors, and good lines as the cell they write", () => {
    expect(vendorsForm.read(typed([]))).toEqual(Result.succeed({ vendors: [] }))
    const good = [
      { ...acme, sku: "AC-1", cost: "12.50", lead: "3", preferred: true },
      line({ name: "Bolt", cost: "1" })
    ]
    expect(Result.map(vendorsForm.read(typed(good)), (read) => vendorsCell(read.vendors))).toEqual(
      Result.succeed(
        '[{"vendor_name":"Acme","vendor_sku":"AC-1","unit_cost":12.5,"lead_time_days":3,"is_preferred":true},' +
          '{"vendor_name":"Bolt","vendor_sku":null,"unit_cost":1,"lead_time_days":null,"is_preferred":false}]'
      )
    )
  })

  it("opens on one empty line when the cell names no vendor", () => {
    expect(vendorsForm.blank({})).toEqual({ vendors: [emptyVendor] })
  })
})

/** The popover as it holds the form: mounted, its Save written to the submit atom with the panel's `save`. */
const opened = (values: VendorsValues) => {
  const saved: Array<string> = []
  const registry = AtomRegistry.make()
  const form = new FormApi({
    ...vendorsForm.options(values),
    onSubmit: vendorsForm.onSubmit((submission) =>
      registry.set(vendorsForm.submitOf(form), { ...submission, onDone: (cell) => saved.push(cell) })
    )
  })
  form.mount()
  registry.mount(vendorsForm.submitOf(form))
  return { form, saved }
}

/** What the form shows on each box after a Save: the sentences TanStack holds, by the box's path. */
const shown = (form: ReturnType<typeof opened>["form"]) =>
  O.map(O.fromUndefinedOr(form.state.errorMap.onDynamic), (said) =>
    R.map(said, (issues) => A.map(issues, (issue) => issue.message))
  )

describe("the popover's lines, on TanStack Form", () => {
  it.effect(
    "marks each bad box on Save, follows what is typed, and a line added or removed takes its marks",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, SubmitFailed> {
      const { form, saved } = opened(typed([line({ sku: "K-1" })]))
      expect(form.state.errorMap.onDynamic).toBeUndefined()

      yield* submitted(form)
      expect(shown(form)).toEqual(O.some({ "vendors[0].name": ["Vendor 1 has no name."] }))

      // Named, the line's own cost is said as it is typed.
      form.setFieldValue("vendors[0].name", "Acme")
      expect(shown(form)).toEqual(O.some({ "vendors[0].cost": ["Vendor 1 (Acme) has no unit cost."] }))
      form.setFieldValue("vendors[0].cost", "7")
      expect(shown(form)).toEqual(O.none())

      // A second line, made bad, then removed.
      form.setFieldValue("vendors", A.append(form.state.values.vendors, emptyVendor))
      form.setFieldValue("vendors[1].name", "Bolt")
      form.setFieldValue("vendors[1].cost", "1")
      form.setFieldValue("vendors[1].lead", "2.5")
      expect(shown(form)).toEqual(
        O.some({ "vendors[1].lead": ["Vendor 2 (Bolt) has the lead time 2.5, not a whole number of days."] })
      )
      // As the popover's "Remove vendor 2" does: the lines' own array field takes the line out.
      const lines = new FieldApi({ form, name: "vendors" })
      lines.mount()
      lines.removeValue(1)
      expect(form.state.values.vendors.length).toBe(1)
      expect(shown(form)).toEqual(O.none())
      expect(saved).toEqual([])

      yield* submitted(form)
      expect(saved).toEqual([
        '[{"vendor_name":"Acme","vendor_sku":"K-1","unit_cost":7,"lead_time_days":null,"is_preferred":false}]'
      ])
      assertDefined(form.state.values.vendors[0])
    })
  )
})
