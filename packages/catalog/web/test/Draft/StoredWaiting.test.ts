/**
 * One import's waiting rows as this browser keeps them, pinned as text: what is written today, and what an older page
 * of the app wrote, read back to the same rows. A change to the stored shape that this file does not follow would
 * make a person's kept rows read as none after the next release, and be written over.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"

import { withStatics } from "@beep/schema/SchemaUtils"

import { RowDecision } from "@inventory/catalog-contract/Import/values/RowDecision.value"
import { fileNameOf, storedFromText, toStored, toWaiting } from "@inventory/catalog-web/Draft/StoredWaiting.rules"
import { Line } from "@inventory/catalog-web/Draft/values/Line.value"
import { Named } from "@inventory/catalog-web/Draft/values/Named.value"
import { Side } from "@inventory/catalog-web/Draft/values/Side.value"
import { StoredWaiting } from "@inventory/catalog-web/Draft/values/StoredWaiting.value"
import { Waiting } from "@inventory/catalog-web/Draft/values/Waiting.value"

const out = RowDecision.fromFlags({ out: true })
const kept = RowDecision.fromFlags({ kept: true })
const asText = S.fromJsonString(StoredWaiting).pipe(
  withStatics((schema) => ({
    encodeOption: S.encodeOption(schema)
  }))
)
const encoded = (stored: StoredWaiting): O.Option<string> => asText.encodeOption(stored)

/** A side as it comes back from this browser: it waited, so it is never live. */
const side = (parts: Partial<Side>): Side =>
  Side.make({ decision: O.some(out), madeOn: 4, here: true, overtaken: false, refused: O.none(), ...parts })

// Rows that wait, a decision taken back with its parts dated and two values seen, and two lines: one refused with
// what the import holds now, one overtaken with nothing kept of theirs.
const waiting = Waiting.make({
  rows: {
    "row-1": side({}),
    "row-2": side({ decision: O.none(), dates: { edits: 3 }, seen: [O.some(kept), O.none()] })
  },
  lines: {
    "row-3": Line.make({
      sides: [side({ here: false, refused: O.some("Row 3 was removed") })],
      theirs: O.some(O.some(kept))
    }),
    "row-4": Line.make({ sides: [side({ overtaken: true })], theirs: O.none() })
  },
  confirms: O.some(2),
  leftOver: O.none()
})

const waitingText =
  `{"waits":{"row-1":{"decision":{"out":true},"madeOn":4,"seen":[null],"here":true,"overtaken":false,"refused":null},` +
  `"row-2":{"decision":null,"madeOn":4,"dates":{"edits":3},"seen":[{"kept":true},null],"here":true,"overtaken":false,` +
  `"refused":null}},"lines":{"row-3":{"sides":[{"decision":{"out":true},"madeOn":4,"seen":[null],"here":false,` +
  `"overtaken":false,"refused":"Row 3 was removed"}],"theirs":{"kept":true}},"row-4":{"sides":[{"decision":` +
  `{"out":true},"madeOn":4,"seen":[null],"here":true,"overtaken":true,"refused":null}]}},"confirms":2,` +
  `"leftOver":false,"rows":{},"madeOn":{},"fileName":"items_messy.csv"}`

// The same rows with no count of confirms known and no file name.
const waitingUnnamedText =
  `{"waits":{"row-1":{"decision":{"out":true},"madeOn":4,"seen":[null],"here":true,"overtaken":false,"refused":null},` +
  `"row-2":{"decision":null,"madeOn":4,"dates":{"edits":3},"seen":[{"kept":true},null],"here":true,"overtaken":false,` +
  `"refused":null}},"lines":{"row-3":{"sides":[{"decision":{"out":true},"madeOn":4,"seen":[null],"here":false,` +
  `"overtaken":false,"refused":"Row 3 was removed"}],"theirs":{"kept":true}},"row-4":{"sides":[{"decision":` +
  `{"out":true},"madeOn":4,"seen":[null],"here":true,"overtaken":true,"refused":null}]}},"confirms":null,` +
  `"leftOver":false,"rows":{},"madeOn":{}}`

// Rows a closed import left over: only to be named, with what else was decided of them and what the import holds.
const leftOver = Waiting.make({
  rows: {},
  lines: {},
  confirms: O.some(1),
  leftOver: O.some(
    Named.make({
      rows: { "row-5": O.some(out), "row-6": O.none() },
      beside: { "row-5": [O.some(kept), O.none()] },
      theirs: { "row-6": O.some(kept) }
    })
  )
})

const leftOverText =
  `{"confirms":1,"leftOver":true,"rows":{"row-5":{"out":true},"row-6":null},"beside":{"row-5":[{"kept":true},null]},` +
  `"theirs":{"row-6":{"kept":true}},"madeOn":{},"fileName":"items_messy.csv"}`

describe("waiting rows as this browser keeps them today", () => {
  it("are written as this text, and read back to the same rows and file name", () => {
    const stored = toStored(O.some(waiting), O.some("items_messy.csv"))
    expect(encoded(stored)).toEqual(O.some(waitingText))
    const read = storedFromText(O.some(waitingText))
    expect(read).toEqual(stored)
    expect(toWaiting(read)).toEqual(O.some(waiting))
    expect(fileNameOf(read)).toEqual(O.some("items_messy.csv"))
  })

  it("without a count of confirms or a file name, leave the name out and the count null", () => {
    const stored = toStored(O.some(Struct.assign(waiting, { confirms: O.none() })), O.none())
    expect(encoded(stored)).toEqual(O.some(waitingUnnamedText))
    const read = storedFromText(O.some(waitingUnnamedText))
    expect(read).toEqual(stored)
    expect(toWaiting(read)).toEqual(O.some(Struct.assign(waiting, { confirms: O.none() })))
    expect(fileNameOf(read)).toEqual(O.none())
  })

  it("left over by a closed import, are written with leftOver true and read back as rows to name", () => {
    const stored = toStored(O.some(leftOver), O.some("items_messy.csv"))
    expect(encoded(stored)).toEqual(O.some(leftOverText))
    expect(toWaiting(storedFromText(O.some(leftOverText)))).toEqual(O.some(leftOver))
  })

  it("nothing waiting is null, and reads as none", () => {
    expect(encoded(toStored(O.none(), O.some("items_messy.csv")))).toEqual(O.some("null"))
    expect(storedFromText(O.some("null"))).toEqual(O.none())
    expect(storedFromText(O.none())).toEqual(O.none())
  })

  it("text that is not an entry reads as none", () => {
    expect(storedFromText(O.some("{"))).toEqual(O.none())
    expect(storedFromText(O.some(`{"rows":{}}`))).toEqual(O.none())
    expect(storedFromText(O.some(`{"leftOver":false,"rows":{},"madeOn":{},"lines":{"row-1":{"sides":"x"}}}`))).toEqual(
      O.none()
    )
  })
})

// An older page kept what waited in `rows`, with one revision for every row or one each, the values seen apart, and
// the rows on hold in `held`, each with why (`kind`) and the closed tabs' decisions beside it.
describe("waiting rows as an older page kept them", () => {
  it("one revision for every row: each row waits on it, seen as nothing", () => {
    const text = `{"leftOver":false,"rows":{"row-1":{"out":true},"row-2":null},"madeOn":3}`
    expect(toWaiting(storedFromText(O.some(text)))).toEqual(
      O.some({
        rows: { "row-1": side({ madeOn: 3 }), "row-2": side({ decision: O.none(), madeOn: 3 }) },
        lines: {},
        confirms: O.none(),
        leftOver: O.none()
      })
    )
    expect(encoded(storedFromText(O.some(text)))).toEqual(O.some(text))
  })

  it("a revision for each row, and the values seen: a row with no revision kept waits on revision zero", () => {
    const text = `{"leftOver":false,"rows":{"row-1":{"out":true},"row-2":{"kept":true}},"madeOn":{"row-1":3},"seen":{"row-1":[{"kept":true}]}}`
    expect(toWaiting(storedFromText(O.some(text)))).toEqual(
      O.some({
        rows: {
          "row-1": side({ madeOn: 3, seen: [O.some(kept)] }),
          "row-2": side({ decision: O.some(kept), madeOn: 0 })
        },
        lines: {},
        confirms: O.none(),
        leftOver: O.none()
      })
    )
    expect(encoded(storedFromText(O.some(text)))).toEqual(O.some(text))
  })

  it("rows on hold of each kind come back as their lines", () => {
    const text =
      `{"leftOver":false,"rows":{"row-9":{"out":true}},"madeOn":2,"held":{` +
      `"row-7":{"mine":{"out":true},"madeOn":5,"why":{"kind":"refused","reason":"Row 7 was removed"}},` +
      `"row-8":{"mine":{"out":true},"madeOn":5,"why":{"kind":"elsewhere","theirs":{"kept":true}},` +
      `"closed":[{"decision":null,"madeOn":2,"seen":null,"refused":null}]},` +
      `"row-9":{"mine":{"out":true},"madeOn":5,"why":{"kind":"refused","reason":"Row 9 was removed"}},` +
      `"row-10":{"mine":{"out":true},"madeOn":5,"why":{"kind":"othertab"},` +
      `"closed":[{"decision":{"kept":true},"madeOn":1,"seen":[{"out":true}],"refused":"x"}]},` +
      `"row-11":{"mine":{"kept":true},"madeOn":5,"why":{"kind":"othertab","thisTab":null}}}}`
    const gone = (parts: Partial<Side>) => side({ here: false, madeOn: 5, ...parts })
    const closedOf8 = side({ decision: O.none(), madeOn: 2, here: false })
    const closedOf10 = side({
      decision: O.some(kept),
      madeOn: 1,
      here: false,
      seen: [O.some(out)],
      refused: O.some("x")
    })
    expect(toWaiting(storedFromText(O.some(text)))).toEqual(
      O.some({
        rows: { "row-9": side({ madeOn: 2 }) },
        lines: {
          "row-7": { sides: [side({ madeOn: 5, refused: O.some("Row 7 was removed") })], theirs: O.none() },
          "row-8": { sides: [side({ madeOn: 5, overtaken: true }), closedOf8], theirs: O.some(O.some(kept)) },
          "row-9": { sides: [gone({ refused: O.some("Row 9 was removed") })], theirs: O.none() },
          "row-10": { sides: [closedOf10], theirs: O.none() },
          "row-11": { sides: [gone({ decision: O.some(kept) })], theirs: O.none() }
        },
        confirms: O.none(),
        leftOver: O.none()
      })
    )
    expect(encoded(storedFromText(O.some(text)))).toEqual(
      O.some(
        Str.replaceAll(
          '"kind":"othertab"',
          '"kind":"OtherTab"'
        )(
          Str.replaceAll(
            '"kind":"elsewhere"',
            '"kind":"Elsewhere"'
          )(Str.replaceAll('"kind":"refused"', '"kind":"Refused"')(text))
        )
      )
    )
  })

  it("a hold of a kind it does not know makes the whole entry read as none", () => {
    const text = `{"leftOver":false,"rows":{},"madeOn":2,"held":{"row-7":{"mine":null,"madeOn":5,"why":{"kind":"lost"}}}}`
    expect(storedFromText(O.some(text))).toEqual(O.none())
  })
})
