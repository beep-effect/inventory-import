/**
 * A doc block read into its parts: the lead and the three sections, the titled examples with their fence's language
 * and info string, the tags (a tag's value runs on to the next blank line), and the problems of a block that breaks
 * the layout, which leave the rest of it read. A link is read from its text with its display text.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as O from "effect/Option"
import * as Str from "effect/String"

import { blockLines, fenceStretches, readBlock } from "../src/commands/Docs/DocBlock.rules.ts"
import { isUrlTarget, writtenLink, writtenLinks } from "../src/commands/Docs/DocLinks.rules.ts"

const block = (lines: ReadonlyArray<string>): string =>
  `/**\n${A.join(
    A.map(lines, (line) => ` * ${line}`),
    "\n"
  )}\n */`

const codes = (raw: string): ReadonlyArray<string> => A.map(readBlock(raw).problems, (problem) => problem.code)

describe("a doc block", () => {
  it("is read into its lead, sections, examples and tags", () => {
    const reading = readBlock(
      block([
        "A lead of one line.",
        "",
        "**When to use**",
        "",
        "Use when it helps.",
        "",
        "**Details**",
        "",
        "More words.",
        "",
        "**Example** (Adding)",
        "",
        "```ts check",
        "1 + 1 // => 2",
        "```",
        "",
        "@see {@link add} for addition",
        "@category combinators",
        "@deprecated use plus",
        "  from now on"
      ])
    )
    expect(reading.description).toEqual({
      lead: "A lead of one line.",
      whenToUse: "Use when it helps.",
      details: "More words.",
      gotchas: null
    })
    expect(reading.examples).toEqual([
      { title: "Adding", body: null, language: "ts", info: "ts check", code: "1 + 1 // => 2" }
    ])
    expect(reading.tags).toEqual({ category: "combinators", deprecated: "use plus\nfrom now on", default: null })
    expect(reading.see).toEqual(["{@link add} for addition"])
    expect(reading.problems).toEqual([])
  })

  it("takes the first line's text after the opening", () => {
    expect(blockLines("/** One line. */")).toEqual(["One line."])
  })

  it("names a loose paragraph and an untitled example, and still reads the lead", () => {
    const raw = block(["The lead.", "", "A loose paragraph.", "", "**Example**", "", "```ts", "x", "```"])
    expect(readBlock(raw).description.lead).toBe("The lead.")
    expect(codes(raw)).toContain("invalid-description")
    expect(codes(raw)).toContain("malformed-example")
    expect(readBlock(raw).examples).toEqual([])
  })

  it("reads an example only under Effect's heading, and names the title written inside the bold", () => {
    const effects = block(["The lead.", "", "**Example** (Adding)", "", "```ts", "1 + 1", "```"])
    expect(A.map(readBlock(effects).examples, (example) => example.title)).toEqual(["Adding"])
    expect(codes(effects)).toEqual([])
    const inside = block(["The lead.", "", "**Example (Adding)**", "", "```ts", "1 + 1", "```"])
    expect(readBlock(inside).examples).toEqual([])
    expect(codes(inside)).toEqual(["example-heading-spelling"])
    expect(A.map(readBlock(inside).problems, (problem) => problem.message)).toEqual([
      "Example headings are written **Example** (Title), not **Example (Title)**"
    ])
  })

  it("reads a section the block opens with, and one with no blank line after the lead", () => {
    const opening = block(["**Details**", "", "Body text.", "", "@category models"])
    expect(readBlock(opening).description).toEqual({
      lead: null,
      whenToUse: null,
      details: "Body text.",
      gotchas: null
    })
    expect(codes(opening)).toEqual(["missing-description"])
    const tight = block(["The lead.", "**Gotchas**", "", "Mind the gap."])
    expect(readBlock(tight).description).toEqual({
      lead: "The lead.",
      whenToUse: null,
      details: null,
      gotchas: "Mind the gap."
    })
    expect(codes(tight)).toEqual(["invalid-spacing"])
  })

  it("finds the stretch of each fence, so a link inside one is no link", () => {
    const raw = block(["Lead.", "", "```ts", "{@link X}", "```"])
    const stretches = fenceStretches(raw)
    expect(A.length(stretches)).toBe(1)
    const at = O.getOrElse(Str.indexOf("{@link X}")(raw), () => -1)
    expect(A.some(stretches, ([start, end]) => start <= at && at < end)).toBe(true)
  })
})

describe("a written link", () => {
  it("reads its target and its display text, after a bar or a space", () => {
    expect(writtenLink("{@link Box.area}")).toEqual({ raw: "{@link Box.area}", target: "Box.area", text: null })
    expect(writtenLink("{@link Box | the box}")).toEqual({
      raw: "{@link Box | the box}",
      target: "Box",
      text: "the box"
    })
    expect(writtenLink("{@linkcode Box the box}")).toEqual({
      raw: "{@linkcode Box the box}",
      target: "Box",
      text: "the box"
    })
  })

  it("is found in order in a text, and a web address is told apart", () => {
    expect(A.map(writtenLinks("see {@link A} and {@linkplain B}"), (link) => link.target)).toEqual(["A", "B"])
    expect(isUrlTarget("https://example.test")).toBe(true)
    expect(isUrlTarget("Box")).toBe(false)
  })
})
