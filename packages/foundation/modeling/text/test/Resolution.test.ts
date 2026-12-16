import { describe, expect, it } from "@effect/vitest"
import * as O from "effect/Option"
import * as Str from "effect/String"

import { IRI } from "@beep/iri/Iri"
import { Position } from "@beep/text/OffsetUnit"
import { Resolution, resolve } from "@beep/text/Resolution"
import { FragmentSelector, QuoteSelector, RangeSelector, RefinedSelector } from "@beep/text/Selector"

const quote = (exact: string) => QuoteSelector.make({ exact, prefix: O.none(), suffix: O.none() })

const quoteWithPrefix = (args: { readonly exact: string; readonly prefix: string }) =>
  QuoteSelector.make({ exact: args.exact, prefix: O.some(args.prefix), suffix: O.none() })

const at = (args: { readonly unit: Position["unit"]; readonly start: number; readonly end: number }) =>
  Position.make(args)

const notFound = Resolution.cases.NotFound.make({})
const ambiguous = (count: number) => Resolution.cases.Ambiguous.make({ count })
const unique = (args: { readonly start: number; readonly end: number; readonly text: string }) =>
  Resolution.cases.Unique.make({
    position: at({ unit: "Utf16CodeUnit", start: args.start, end: args.end }),
    quote: args.text
  })

const fragment = FragmentSelector.make({
  conformsTo: IRI.make("http://tools.ietf.org/rfc/rfc5147"),
  value: "char=0,1"
})

describe("@beep/text Resolution", () => {
  it("resolves a position in any unit to its UTF-16 range, and a refused conversion to NotFound", () => {
    expect(resolve("A😀B", at({ unit: "UnicodeCodePoint", start: 1, end: 2 }))).toEqual(
      unique({ start: 1, end: 3, text: "😀" })
    )
    expect(resolve("A😀B", at({ unit: "Utf8Byte", start: 5, end: 6 }))).toEqual(unique({ start: 3, end: 4, text: "B" }))
    expect(resolve("A😀B", at({ unit: "Utf16CodeUnit", start: 1, end: 2 }))).toEqual(notFound)
    expect(resolve("A😀B", at({ unit: "Utf16CodeUnit", start: 3, end: 9 }))).toEqual(notFound)
  })

  it("counts a quote only at scalar boundaries and needs its whole context", () => {
    expect(
      resolve("A😀B", quote("\ude00B")),
      "the low half of the emoji is not a scalar, so a quote of it matches nowhere"
    ).toEqual(notFound)
    expect(resolve("A😀B", quoteWithPrefix({ exact: "B", prefix: "\ude00" }))).toEqual(
      unique({ start: 3, end: 4, text: "B" })
    )
    expect(resolve("aaab", quote("aab"))).toEqual(unique({ start: 1, end: 4, text: "aab" }))
    expect(resolve("abcabe", quoteWithPrefix({ exact: "d", prefix: "abcab" }))).toEqual(notFound)
    expect(resolve("", quote("a"))).toEqual(notFound)
    expect(resolve("abc", quote("abcd"))).toEqual(notFound)
  })

  it("resolves no fragment over plain text", () => {
    expect(resolve("char=0,1", fragment)).toEqual(notFound)
    expect(resolve("abc", RefinedSelector.make({ base: fragment, by: quote("a") }))).toEqual(notFound)
  })

  it("refines inside the base selection, relative to it", () => {
    const text = "x fact y fact z"
    expect(
      resolve(text, RefinedSelector.make({ base: at({ unit: "Utf16CodeUnit", start: 7, end: 15 }), by: quote("fact") }))
    ).toEqual(unique({ start: 9, end: 13, text: "fact" }))
    expect(
      resolve(
        text,
        RefinedSelector.make({ base: quote("y fact"), by: at({ unit: "UnicodeCodePoint", start: 2, end: 6 }) })
      )
    ).toEqual(unique({ start: 9, end: 13, text: "fact" }))
    expect(
      resolve(text, RefinedSelector.make({ base: quote("fact"), by: quote("a") })),
      "a base that is not Unique has no segment for by: the outcome is the base's"
    ).toEqual(ambiguous(2))
    expect(
      resolve(text, RefinedSelector.make({ base: quote("w"), by: quote("a") })),
      "a base that is not Unique has no segment for by: the outcome is the base's"
    ).toEqual(notFound)
    expect(
      resolve(
        text,
        RefinedSelector.make({ base: at({ unit: "Utf16CodeUnit", start: 0, end: 15 }), by: quote("fact") })
      ),
      "by may itself be ambiguous inside the base"
    ).toEqual(ambiguous(2))
    expect(
      resolve(text, RefinedSelector.make({ base: at({ unit: "Utf16CodeUnit", start: 0, end: 4 }), by: quote("y") })),
      "by may itself be absent inside the base"
    ).toEqual(notFound)
  })

  it("runs a range from the start of `from` to the start of `to`, exclusive", () => {
    const text = "Claim 1. one. Claim 2. two."
    expect(resolve(text, RangeSelector.make({ from: quote("Claim 1."), to: quote("Claim 2.") }))).toEqual(
      unique({ start: 0, end: 14, text: "Claim 1. one. " })
    )
    expect(
      resolve(text, RangeSelector.make({ from: quote("Claim 2."), to: quote("Claim 2.") })),
      "an empty range is NotFound"
    ).toEqual(notFound)
    expect(
      resolve(text, RangeSelector.make({ from: quote("Claim 2."), to: quote("Claim 1.") })),
      "an inverted range is NotFound"
    ).toEqual(notFound)
    expect(
      resolve(text, RangeSelector.make({ from: quote("Claim 3."), to: quote("Claim") })),
      "a NotFound part is NotFound whatever the other part is"
    ).toEqual(notFound)
    expect(
      resolve(text, RangeSelector.make({ from: quote("Claim"), to: fragment })),
      "a NotFound part is NotFound whatever the other part is"
    ).toEqual(notFound)
    expect(
      resolve(text, RangeSelector.make({ from: quote("Claim"), to: quote("two") })),
      "an ambiguous part makes the range ambiguous with the product of the counts"
    ).toEqual(ambiguous(2))
    expect(
      resolve(text, RangeSelector.make({ from: quote("Claim"), to: quote(".") })),
      "an ambiguous part makes the range ambiguous with the product of the counts"
    ).toEqual(ambiguous(8))
  })

  it("saturates the count of nested ranges instead of throwing", () => {
    const text = Str.repeat(10_000)("a")
    const inner = RangeSelector.make({ from: quote("a"), to: quote("a") })
    const nested = RangeSelector.make({ from: inner, to: inner })
    expect(resolve(text, inner)).toEqual(ambiguous(100_000_000))
    expect(
      resolve(text, nested),
      "(10^4 * 10^4)^2 = 10^16 selections, past Number.MAX_SAFE_INTEGER: the count saturates there"
    ).toEqual(ambiguous(Number.MAX_SAFE_INTEGER))
    expect(resolve(text, RangeSelector.make({ from: nested, to: nested }))).toEqual(ambiguous(Number.MAX_SAFE_INTEGER))
    expect(resolve(text, RefinedSelector.make({ base: nested, by: quote("a") }))).toEqual(
      ambiguous(Number.MAX_SAFE_INTEGER)
    )
  })

  it("resolves through the pipeable form", () => {
    expect(resolve(quote("b"))("abc")).toEqual(unique({ start: 1, end: 2, text: "b" }))
  })
})
