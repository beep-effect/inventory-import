/**
 * The en-XA text of an English message: its words accented, bracketed and padded, and every variable, key,
 * placeholder and piece of markup kept.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertNone, assertSome } from "@effect/vitest/utils"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"

import { parseMessage, validate } from "messageformat"

import { pseudo } from "@beep/locale/Pseudo"

const variablesOf = (text: string): HashSet.HashSet<string> =>
  HashSet.fromIterable(validate(parseMessage(text)).variables)

const plural = ".input {$count :integer}\n.match $count\none {{One row of {$field}}}\n* {{{$count} rows of {$field}}}"

describe("pseudo", () => {
  it("accents, brackets and pads a simple message", () => {
    assertSome(pseudo("{$field} is empty."), "[{$field} ís émptý. ~~~~]")
  })

  it("keeps the declaration, the selector, the keys and the variables of a plural", () => {
    const made = pseudo(plural)
    assertSome(
      made,
      ".input {$count :integer}\n.match $count\none {{[Óñé rów óf {$field} ~~~~]}}\n* {{[{$count} róws óf {$field} ~~~~]}}"
    )
    expect(O.map(made, variablesOf)).toEqual(O.some(variablesOf(plural)))
  })

  it("leaves markup and a literal as they read, a literal's needless quotes dropped", () => {
    const english = "{#b}Cost{/b} is {|due| :string}."
    const made = pseudo(english)
    assertSome(made, "[{#b}Çóst{/b} ís {due :string}. ~~~~]")
    expect(O.map(made, variablesOf)).toEqual(O.some(variablesOf(english)))
  })

  it("gives None for text that does not parse", () => {
    assertNone(pseudo("Hello {$x"))
  })
})
