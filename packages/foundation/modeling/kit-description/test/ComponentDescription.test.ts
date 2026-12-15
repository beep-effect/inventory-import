/**
 * A renderer can trust state selection and word references after decoding a kit entry.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as O from "effect/Option"

import { ComponentDescription } from "../src/ComponentDescription.schema.ts"

const control: ComponentDescription.Encoded = {
  name: "Disclosure",
  tokens: ["foreground"],
  words: [["Open", "Ouvrir le menu"]],
  states: [
    ["Closed", []],
    ["Expanded", ["accent", "accent-foreground"]]
  ],
  accessibility: { _tag: "Named", slot: "Open" }
}

describe("ComponentDescription", () => {
  it("preserves application order and localized names across a round trip", () => {
    const decoded = ComponentDescription.decodeUnknownOption(control)
    expect(O.flatMap(decoded, ComponentDescription.encodeOption)).toEqual(O.some(control))
  })

  it("resolves common keys before state keys and reads the localized name", () => {
    const entry = ComponentDescription.make(control)
    expect(ComponentDescription.tokensFor(entry.states[0][0])(entry)).toEqual(O.some(["foreground"]))
    expect(ComponentDescription.tokensFor("Expanded")(entry)).toEqual(
      O.some(["foreground", "accent", "accent-foreground"])
    )
    expect(ComponentDescription.tokensFor("Missing")(entry)).toEqual(O.none())
    expect(ComponentDescription.accessibleName(entry)).toEqual(O.some("Ouvrir le menu"))
  })

  it.each(["Content", "Native", "Decorative"])("allows %s without a word set", (_tag) => {
    const entry = { ...control, accessibility: { _tag }, words: [] }
    const decoded = ComponentDescription.decodeUnknownOption(entry)
    expect(O.isSome(decoded)).toBe(true)
    expect(O.flatMap(decoded, ComponentDescription.accessibleName)).toEqual(O.none())
  })

  it.each([
    { name: "" },
    { tokens: ["--accent"] },
    { tokens: ["accent", "accent"] },
    { states: [] },
    {
      states: [
        ["Open", []],
        ["Open", ["accent"]]
      ]
    },
    { states: [["Open", ["accent", "accent"]]] },
    { states: [["Open", ["a class"]]] },
    { words: [["Open", " "]] },
    {
      words: [
        ["Open", "Open"],
        ["Open", "Ouvrir"]
      ]
    },
    { words: [["Other", "Open"]] },
    { accessibility: { _tag: "Named" } },
    { accessibility: { _tag: "Decorative", slot: "Open" } },
    { accessibility: { _tag: "Unknown" } },
    { children: { type: "span" } },
    { words: [["Open", () => "Open"]] }
  ])("refuses an inconsistent description %j", (change) => {
    expect(ComponentDescription.decodeUnknownOption({ ...control, ...change })).toEqual(O.none())
  })
})
