/**
 * A renderer can trust state selection and word references after decoding a {@link ComponentDescription}.
 *
 * @packageDocumentation
 */

import { describe, it } from "@effect/vitest"
import { assertNone, assertSome } from "@effect/vitest/utils"
import * as O from "effect/Option"
import * as Struct from "effect/Struct"

import { ComponentDescription } from "@beep/kit-description/ComponentDescription"

const { Content, Decorative, Named, Native } = ComponentDescription.accessibility
const label = Named.make({ slot: "Open" })

const control: ComponentDescription.Encoded = {
  name: "Disclosure",
  tokens: ["foreground"],
  words: [["Open", "Ouvrir le menu"]],
  states: [
    ["Closed", []],
    ["Expanded", ["accent", "accent-foreground"]]
  ],
  accessibility: label
}

describe("ComponentDescription", () => {
  it("preserves application order and localized names across a round trip", () => {
    const decoded = ComponentDescription.decodeUnknownOption(control)
    assertSome(O.flatMap(decoded, ComponentDescription.encodeOption), control)
  })

  it("resolves common keys before state keys and reads the localized name", () => {
    const entry = ComponentDescription.make(control)
    assertSome(ComponentDescription.tokensFor(entry.states[0][0])(entry), ["foreground"])
    assertSome(ComponentDescription.tokensFor("Expanded")(entry), ["foreground", "accent", "accent-foreground"])
    assertNone(ComponentDescription.tokensFor("Missing")(entry))
    assertSome(ComponentDescription.accessibleName(entry), "Ouvrir le menu")
  })

  it.each([Content.make({}), Native.make({}), Decorative.make({})])("allows %j without a word set", (accessibility) => {
    const entry = { ...control, accessibility, words: [] }
    const decoded = ComponentDescription.decodeUnknownOption(entry)
    assertSome(decoded, ComponentDescription.make(entry))
    const name = decoded.pipe(O.flatMap(ComponentDescription.accessibleName))
    assertNone(name)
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
    { accessibility: Struct.omit(label, ["slot"]) },
    { accessibility: { ...Decorative.make({}), slot: "Open" } },
    { accessibility: O.none() },
    { children: { type: "span" } },
    { words: [["Open", () => "Open"]] }
  ])("refuses an inconsistent description %j", (change) => {
    assertNone(ComponentDescription.decodeUnknownOption({ ...control, ...change }))
  })
})
