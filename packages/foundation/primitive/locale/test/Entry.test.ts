/**
 * What a catalog entry accepts: MessageFormat 2 text that parses and validates, the hash of its English, and how it
 * was made.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as DateTime from "effect/DateTime"
import * as TestSchema from "effect/testing/TestSchema"

import { Entry, Made, MessageText, modelEntry, sourceHashOf } from "@beep/locale/Entry"

const text = new TestSchema.Asserts(MessageText)

const plural = ".input {$count :integer}\n.match $count\none {{One row}}\n* {{{$count} rows}}"

describe("MessageText", () => {
  it.effect("reads a simple message", () => text.decoding().succeedEffect("{$field} is empty."))

  it.effect("reads a plural .match", () => text.decoding().succeedEffect(plural))

  it.effect("refuses a placeholder left open, in our words", () =>
    text.decoding().failEffect("Hello {$x", "Expected MessageFormat 2 text")
  )

  it.effect("refuses a .match with no * variant", () =>
    text
      .decoding()
      .failEffect(".input {$count :integer}\n.match $count\none {{One row}}", "Expected MessageFormat 2 text")
  )
})

describe("sourceHashOf", () => {
  it("gives the known SHA-256 of an English text", () => {
    expect(sourceHashOf("{$field} is empty.")).toBe("6d18715b9cf6e83c17cd53fd745253563b53269f008c7caa6e3429affd5fe538")
  })

  it("hashes a composed and a decomposed é the same", () => {
    expect(sourceHashOf("Café")).toBe(sourceHashOf("Café"))
  })
})

describe("Entry", () => {
  const entry = new TestSchema.Asserts(Entry)
  const made = Made.cases.Model.make({ model: "a-model", on: DateTime.makeUnsafe("2024-02-29T00:00:00.000Z") })
  const encoded = modelEntry({
    text: "{$field} está vacío.",
    sourceHash: "6d18715b9cf6e83c17cd53fd745253563b53269f008c7caa6e3429affd5fe538",
    model: "a-model",
    on: "2024-02-29",
    reviewed: false
  })
  const decoded = Entry.make({
    text: MessageText.make("{$field} está vacío."),
    sourceHash: sourceHashOf("{$field} is empty."),
    made,
    reviewed: false
  })

  it.effect("decodes an entry a model made", () => entry.decoding().succeedEffect(encoded, decoded))

  it.effect("encodes it back to what was read", () => entry.encoding().succeedEffect(decoded, encoded))
})
