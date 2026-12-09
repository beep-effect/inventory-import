/**
 * The dimensions popover's form held to `readDimensions`, the reader its Save was checked with before it moved onto
 * `@inventory/form`: on the same typed boxes, the form reads exactly when the reader reads the
 * cell the popover writes, to the same dimensions and the same cell, and when it does not, the reader's sentence is
 * the form's, on the box it is about. Then the sentences written out, and the popover's Save on TanStack Form.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertDefined, assertFailure, assertNone, assertSuccess, assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { identity } from "effect/Function"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as Struct from "effect/Struct"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"

import { FormApi } from "@tanstack/react-form"

import { readerTags } from "@beep/locale/LocaleTag"

import { englishReason, rowReasons } from "@inventory/catalog-contract/Import/RowReason.catalog"
import { Dimensions } from "@inventory/catalog-contract/Item/values/Dimensions.value"
import { Read, readDimensions } from "@inventory/catalog-domain/Review/CellReading.rules"
import { dimensionsCell } from "@inventory/catalog-web/Review/CellDrafts.rules"
import { readerLanguage, readerWording } from "@inventory/client/Reader.atoms"
import type { Problems } from "@inventory/form/values/Problems.value"
import { noProblems } from "@inventory/form/values/Problems.value"

import type { DimensionsForm } from "../../src/Review/Dimensions.form.ts"
import { dimensionsForm, dimensionsFormFor, dimensionsText } from "../../src/Review/Dimensions.form.ts"
import type { SubmitFailed } from "../support/promised.ts"
import { submitted } from "../support/promised.ts"

const cannotBeRead = "Dimensions cannot be read: the cell is cut off or is not length, width, height and unit."
const notAboveZero = "Dimensions has a measurement that is not above zero."

const measures = ["length", "width", "height"] as const

const good: DimensionsForm.Encoded = { length: "31.2", width: "41.4", height: "2", unit: "cm" }

/** What the reader says of the cell the popover writes from these boxes: before this step, Save's own check. */
const readerSaid = (boxes: DimensionsForm.Encoded): O.Option<string> =>
  Read.$match({ Ok: () => O.none<string>(), Bad: ({ reason }) => O.some(englishReason(reason)) })(
    readDimensions(dimensionsCell(boxes))
  )

/** What the form says of the same boxes: nothing when they read. */
const formSaid = (boxes: DimensionsForm.Encoded): Problems =>
  Result.match(dimensionsForm.read(boxes), { onFailure: identity, onSuccess: () => noProblems })

const texts = ["", "  ", "abc", "0", "-2", "12.5", " 7 ", "1e3", "Infinity", "3,5"]
const every: ReadonlyArray<DimensionsForm.Encoded> = A.flatMap(texts, (length) =>
  A.flatMap(texts, (width) =>
    A.flatMap(texts, (height) => A.map(Dimensions.fields.unit.literals, (unit) => ({ length, width, height, unit })))
  )
)

describe("the dimensions form against readDimensions, on the same typed boxes", () => {
  it(`reads exactly when the reader reads the cell, to the same dimensions and the same cell (${every.length} cases)`, () => {
    A.forEach(every, (boxes) => {
      const read = readDimensions(dimensionsCell(boxes))
      Result.match(dimensionsForm.read(boxes), {
        onFailure: () => expect(Read.$is("Bad")(read), dimensionsCell(boxes)).toBe(true),
        onSuccess: (sizes) => {
          expect(read, dimensionsCell(boxes)).toEqual(Read.Ok({ value: O.some(sizes) }))
          // What Save writes is the cell the popover wrote before.
          expect(dimensionsText(sizes)).toBe(dimensionsCell(boxes))
        }
      })
    })
  })

  it("says the reader's sentence, on the box it is about, and each box's sentence is the reader's for that box", () => {
    A.forEach(every, (boxes) => {
      const problems = formSaid(boxes)
      O.match(readerSaid(boxes), {
        onNone: () => expect(problems).toEqual(noProblems),
        onSome: (sentence) => {
          assertNone(problems.form)
          expect(R.values(problems.fields), dimensionsCell(boxes)).toContain(sentence)
          // A box's sentence is what the reader says once every other box reads.
          A.forEach(measures, (box) =>
            O.match(R.get(problems.fields, box), {
              onNone: () => undefined,
              onSome: (said) =>
                expect(readerSaid({ ...good, [box]: boxes[box] }), `${box} of ${dimensionsCell(boxes)}`).toEqual(
                  O.some(said)
                )
            })
          )
        }
      })
    })
  })
})

describe("the dimensions form's sentences", () => {
  const fields = (boxes: Partial<DimensionsForm.Encoded>) => formSaid({ ...good, ...boxes }).fields

  it("keeps a rejected measurement on its box and explains it in the active reader's language", () => {
    const registry = AtomRegistry.make()
    registry.set(readerLanguage, readerTags.preview)
    const words = registry.get(readerWording)
    const boxes = { ...good, length: "0" }
    const read = readDimensions(dimensionsCell(boxes))
    const issues = dimensionsFormFor(words).read(boxes)
    assertTrue(Read.$is("Bad")(read), "Expected a rejected length")
    const text = words.say(read.reason, rowReasons)
    expect(text).toMatch(/^\[/)
    assertFailure(issues, Struct.assign(noProblems, { fields: { length: text } }))
  })

  it("says what is wrong with each box alone, as the reader says it", () => {
    expect(fields({ length: "abc" })).toEqual({ length: cannotBeRead })
    expect(fields({ width: "" })).toEqual({ width: cannotBeRead })
    expect(fields({ height: "0" })).toEqual({ height: notAboveZero })
    expect(fields({ length: "-2" })).toEqual({ length: notAboveZero })
    expect(fields({ height: "3,5" })).toEqual({ height: cannotBeRead })
  })

  it("says every problem at once, each on its box, where the reader says the first", () => {
    expect(fields({ length: "-2", width: "x", height: "" })).toEqual({
      length: notAboveZero,
      width: cannotBeRead,
      height: cannotBeRead
    })
    expect(readerSaid({ ...good, length: "-2", width: "x", height: "" })).toEqual(O.some(cannotBeRead))
    expect(fields({ length: "", width: "", height: "" })).toEqual({
      length: cannotBeRead,
      width: cannotBeRead,
      height: cannotBeRead
    })
  })

  it("reads good boxes into the item's dimensions, the spaces around a number away", () => {
    assertSuccess(
      dimensionsForm.read({ ...good, length: " 7 ", unit: "in" }),
      Dimensions.make({ length: 7, width: 41.4, height: 2, unit: "in" })
    )
  })

  it("opens on cm when the cell names no unit", () => {
    expect(dimensionsForm.blank({})).toEqual({ length: "", width: "", height: "", unit: "cm" })
  })
})

/** The popover as it holds the form: mounted, its Save written to the submit atom with the panel's `save`. */
const opened = (boxes: DimensionsForm.Encoded) => {
  const saved: Array<string> = []
  const registry = AtomRegistry.make()
  const form = new FormApi({
    ...dimensionsForm.options(boxes),
    onSubmit: dimensionsForm.onSubmit((submission) =>
      registry.set(dimensionsForm.submitOf(form), { ...submission, onDone: (cell) => saved.push(cell) })
    )
  })
  form.mount()
  registry.mount(dimensionsForm.submitOf(form))
  return { form, saved }
}

describe("the popover's Save, on TanStack Form", () => {
  it.effect(
    "marks nothing as typed, every bad box on Save, then follows what is typed, and saves the cell",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, SubmitFailed> {
      const { form, saved } = opened({ ...good, height: "" })
      form.setFieldValue("width", "0")
      expect(form.state.errorMap.onDynamic).toBeUndefined()

      yield* submitted(form)
      const said = form.state.errorMap.onDynamic
      assertDefined(said)
      expect(said["width"]?.[0]?.message).toBe(notAboveZero)
      expect(said["height"]?.[0]?.message).toBe(cannotBeRead)
      expect(saved).toEqual([])

      form.setFieldValue("width", "41.4")
      const after = form.state.errorMap.onDynamic
      assertDefined(after)
      expect(after["width"]).toBeUndefined()
      expect(after["height"]?.[0]?.message).toBe(cannotBeRead)

      form.setFieldValue("height", "2")
      yield* submitted(form)
      expect(saved).toEqual(['{"length":31.2,"width":41.4,"height":2,"unit":"cm"}'])
    })
  )
})
