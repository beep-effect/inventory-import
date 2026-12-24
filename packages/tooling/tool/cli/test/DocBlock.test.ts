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

import { Project } from "ts-morph"

import { DocLinkResolution } from "@beep/doc-model/DocModel.schema"

import { blockLines, fenceStretches, readBlock, rewriteCategories } from "../src/commands/Docs/DocBlock.rules.ts"
import { isUrlTarget, linkResolver, writtenLink, writtenLinks } from "../src/commands/Docs/DocLinks.rules.ts"
import { readSource, unresolvedLink } from "../src/commands/Docs/DocSource.rules.ts"

const block = (lines: ReadonlyArray<string>): string =>
  `/**\n${A.join(
    A.map(lines, (line) => ` * ${line}`),
    "\n"
  )}\n */`

const codes = (raw: string): ReadonlyArray<string> => A.map(readBlock(raw).problems, (problem) => problem.code)

const sourceOf = (source: string) => {
  const project = new Project({ useInMemoryFileSystem: true })
  const file = "src/Rows.ts"
  const tree = project.createSourceFile(file, source)
  return readSource({
    context: { root: "/", file, moduleName: "Rows", exported: true, checker: project.getTypeChecker().compilerObject },
    sourceFile: tree.compilerNode,
    signatures: "Overloads"
  })
}

describe("a doc block", () => {
  it("preserves CRLF when a category value continues onto the closing line", () => {
    const raw = "/**\r\n * A layer.\r\n * @category old\r\n * obsolete */"
    expect(rewriteCategories("layers")(raw)).toEqual(O.some("/**\r\n * A layer.\r\n * @category layers\r\n */"))
  })

  it("reports real tags outside quoted, list and indented code blocks", () => {
    for (const example of [
      ["> ```text", "> @returns literal", "> ```"],
      ["- List item", "", "  ~~~text", "  @returns literal"],
      ["    @returns literal"]
    ]) {
      const findings = codes(block(["Prose.", "", ...example, "", "@since real"]))
      expect(A.filter(findings, Str.startsWith("forbidden-tag:"))).toEqual(["forbidden-tag:@since"])
    }
  })

  it("counts each TypeScript tag outside code, even when it shares a line", () => {
    const source = A.join(
      [
        "/** Rows. @packageDocumentation */",
        "const table = []",
        "/** One row. @since 1 @since 2 @packageDocumentation */",
        "export const row = 1",
        block(["More rows.", "", "**Example** (Counting)", "", "```ts", "@author", "```", "", "@internal"]),
        "export const count = 1"
      ],
      "\r\n"
    )
    const read = sourceOf(source)
    expect(read.module.description.lead).toBe("Rows.")
    const forbidden = A.filter(read.diagnostics, (found) => Str.startsWith("forbidden-tag:")(found.code))
    expect(A.map(forbidden, (found) => found.code)).toEqual([
      "forbidden-tag:@since",
      "forbidden-tag:@since",
      "forbidden-tag:@packageDocumentation",
      "forbidden-tag:@internal"
    ])
    expect(A.map(forbidden, (found) => Str.slice(...found.range)(source))).toEqual([
      "@since",
      "@since",
      "@packageDocumentation",
      "@internal"
    ])
  })

  it("keeps a declaration block when its example mentions the module tag", () => {
    const raw = block(["One row.", "", "**Example** (Documenting)", "", "```ts", "@packageDocumentation", "```"])
    const read = sourceOf(raw + "\nexport const row = 1")
    expect(read.module.description.lead).toBeNull()
    expect(O.getOrThrow(A.head(read.apis)).description.lead).toBe("One row.")
  })

  it("gives each invalid example fence its own diagnostic", () => {
    const raw = block([
      "Rows.",
      "",
      "**Example** (One)",
      "",
      "```js",
      "1",
      "```",
      "",
      "**Example** (Two)",
      "",
      "```js",
      "2",
      "```"
    ])
    const wrongLanguages = (text: string) =>
      A.filter(sourceOf(text + "\nexport const row = 1").diagnostics, (found) => found.code === "example-language")
    const found = wrongLanguages(raw)
    expect(found).toHaveLength(2)
    expect(A.map(found, ({ range }) => Str.slice(...range)(raw))).toEqual(["```js", "```js"])
    expect(A.dedupe(A.map(found, ({ range }) => range[0]))).toHaveLength(2)
    expect(wrongLanguages(Str.replace("```js", "```ts")(raw))).toHaveLength(1)
  })

  it("requires a prose lead before a fence and before its titled example", () => {
    const fence = ["```ts", "1", "```"]
    const loose = block(fence)
    expect(readBlock(loose).description.lead).toBeNull()
    expect(codes(loose)).toEqual(["missing-description", "loose-ts-fence"])
    const titled = block(["**Example** (One)", "", ...fence])
    expect(readBlock(titled).description.lead).toBeNull()
    expect(codes(titled)).toEqual(["missing-description"])
    expect(readBlock(block(["One row.", ...fence])).description.lead).toBe("One row.")
  })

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

  it("keeps both example bodies and the first section while reporting problems in reading order", () => {
    const raw = block([
      "A description.",
      "",
      "**Example** (Adding)",
      "",
      "```ts",
      "1",
      "```",
      "",
      "**Example** (adding)",
      "",
      "```ts",
      "2",
      "```",
      "",
      "**Details**",
      "",
      "First details.",
      "",
      "**Details**",
      "",
      "Other details."
    ])
    const read = readBlock(raw)
    expect(A.map(read.examples, (example) => [example.title, example.code])).toEqual([
      ["Adding", "1"],
      ["adding", "2"]
    ])
    expect(read.description.details).toBe("First details.")
    expect(A.map(read.problems, ({ code, range }) => [code, Str.slice(...range)(raw)])).toEqual([
      ["duplicate-example", "**Example** (adding)"],
      ["section-after-example", "**Details**"],
      ["section-after-example", "**Details**"],
      ["section-out-of-order", "**Details**"],
      ["duplicate-section", "**Details**"]
    ])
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
  it("uses only the target to resolve an export and keeps its display text", () => {
    const read = sourceOf("/** See {@link Gone | item}. */ export const item = 1")
    const api = O.getOrThrow(A.head(read.apis))
    const link = O.getOrThrow(A.head(api.links))
    const resolve = linkResolver(read.apis)(api)
    expect(link.text).toBe("item")
    expect(resolve(link)).toEqual(unresolvedLink)
    expect(resolve({ ...link, symbol: { file: api.source.file, range: [0, 0] } })).toEqual(unresolvedLink)
    expect(resolve({ ...link, target: "item", text: "Gone" })).toEqual(
      DocLinkResolution.cases.Resolved.make({ apiId: api.id, apiFqn: api.apiFqn })
    )
  })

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
