import { describe, expect, it } from "@effect/vitest"
import { assertFalse, assertNone, assertSome, assertTrue } from "@effect/vitest/utils"
import * as O from "effect/Option"
import * as Str from "effect/String"

import { choicesOf } from "@inventory/review/Draft/DraftWords.rules"
import { Action } from "@inventory/review/Draft/values/Action.value"
import { cellTextMax } from "@inventory/review/Draft/values/CellText.value"
import { Choice } from "@inventory/review/Region/values/Choice.value"
import { EditText } from "@inventory/review/Row/values/EditText.value"

const longest = Str.repeat(cellTextMax)("x")
const tooMany = Str.repeat(cellTextMax + 1)("x")

describe("a value over 32,767 characters is refused in the form (answer 3)", () => {
  it("the edit box keeps a value one character too long, never submits it, and says why", () => {
    const edit = EditText.codec.read(tooMany)
    expect(edit.text).toBe(tooMany)
    assertNone(edit.submission)
    expect(EditText.shape.tooLong(edit)).toBe(true)
  })

  it("the edit box submits a value of exactly 32,767 characters, and the outside spaces do not count", () => {
    const edit = EditText.codec.read(`  ${longest}  `)
    assertSome(edit.submission, longest)
    expect(EditText.shape.tooLong(edit)).toBe(false)
    expect(EditText.shape.tooLong(EditText.codec.read("   "))).toBe(false)
  })

  it("a group never offers an alternative longer than a cell as a button, and keeps the others in order", () => {
    const fix = { to: "40 L", confidence: O.none(), why: { alternatives: ["4 L", tooMany, "400 L"] } }
    expect(choicesOf(fix)).toStrictEqual(O.some(["40 L", "4 L", "400 L"]))
  })

  it("a choice whose value no decision can hold is refused, and one of 32,767 characters is kept", () => {
    assertNone(Choice.decodeUnknownOption({ value: tooMany, label: "Too long" }))
    assertSome(
      Choice.decodeUnknownOption({ value: longest, label: "Longest" }),
      Choice.make({ value: longest, label: "Longest" })
    )
  })

  it("a typed value and a group's chosen value are refused past the limit", () => {
    assertFalse(Action.is({ type: "Edit", rowId: "r1", column: "name", value: tooMany }))
    assertFalse(Action.is({ type: "ChooseGroup", groupId: "g1", value: tooMany, except: [] }))
    assertTrue(Action.is({ type: "Edit", rowId: "r1", column: "name", value: longest }))
  })
})
