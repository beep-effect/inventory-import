/**
 * The five block laws on exported declarations, folded twins, member signatures and a named re-export.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"

import { Project } from "ts-morph"

import { linkResolver } from "../src/commands/Docs/DocLinks.rules.ts"
import type { DocLink, DocModel } from "../src/commands/Docs/DocModel.schema.ts"
import { readSource } from "../src/commands/Docs/DocSource.rules.ts"
import { docBlocks } from "../src/commands/Laws/DocBlocks.check.ts"
import { docLayout } from "../src/commands/Laws/DocLayout.check.ts"
import { docLinks } from "../src/commands/Laws/DocLinks.check.ts"
import { docOverloads } from "../src/commands/Laws/DocOverloads.check.ts"
import { docTags } from "../src/commands/Laws/DocTags.check.ts"

const file = "src/Rows.ts"
const modelOf = (source: string): DocModel.Encoded => {
  const project = new Project({ useInMemoryFileSystem: true })
  const tree = project.createSourceFile(file, source)
  const read = readSource({
    context: { root: "/", file, moduleName: "Rows", exported: true, checker: project.getTypeChecker().compilerObject },
    sourceFile: tree.compilerNode
  })
  const resolve = linkResolver(read.apis)
  const apis = A.map(read.apis, (api) => {
    const here = resolve(api)
    const link = (l: DocLink.Encoded) => ({ ...l, resolution: here(l) })
    return {
      ...api,
      links: A.map(api.links, link),
      see: A.map(api.see, (tag) => ({ ...tag, links: A.map(tag.links, link) }))
    }
  })
  return {
    version: 1,
    generatedBy: "@beep/repo-cli",
    generatedAt: "2000-01-01T00:00:00Z",
    inputHash: null,
    apis,
    modules: [
      {
        ...read.module,
        file,
        moduleName: "Rows",
        packageName: "rows",
        id: "module:Rows",
        hash: "hash",
        diagnostics: read.diagnostics
      }
    ]
  }
}

const block = (...lines: ReadonlyArray<string>) => ["/**", ...A.map(lines, (line) => ` * ${line}`), " */"].join("\n")
const forms = (name: string) => (first: string) =>
  `{
  ${block("Data-first. Count both arguments.", "", "**Example** (Count two)", "", "\x60\x60\x60ts", first, "\x60\x60\x60")}
  (a: number, b: number): number
  ${block("Data-last. Supply the increment.", "", "**Example** (Increment)", "", "\x60\x60\x60ts", `${name}(1)(2)`, "\x60\x60\x60")}
  (b: number): (a: number) => number
}`

describe("documentation laws", () => {
  it("requires a lead on exports and named re-exports, folds a twin and leaves undocumented ordinary members alone", () => {
    const source =
      "/** A row. */\nexport const Row = 1\nexport type Row = number\n/** A box. */\nexport interface Box { size: number }\n"
    expect(docBlocks(modelOf(source))).toEqual([])
    expect(docBlocks(modelOf(source + "export { Row as R }"))).toHaveLength(1)
  })
  it("requires sections in order and one titled fence of an allowed language", () => {
    const clean = block(
      "Count rows.",
      "",
      "**Details**",
      "",
      "Counting.",
      "",
      "**Example** (One row)",
      "",
      "\x60\x60\x60ts check",
      "count(1)",
      "\x60\x60\x60"
    )
    const read = (doc: string) => docLayout(modelOf(doc + "\nexport const count = 1"))
    expect(read(clean)).toEqual([])
    expect(read(clean.replace("ts check", "js"))).toHaveLength(1)
    expect(read(clean.replace("**Example** (One row)", "**Example (One row)**")).length).toBeGreaterThan(0)
    expect(
      read(clean.replace("Counting.", "Counting.\n *\n * **When to use**\n *\n * Use when counting.")).length
    ).toBeGreaterThan(0)
  })
  it("allows the four tags in any order and counts each refused tag by name", () => {
    const read = (...tags: ReadonlyArray<string>) =>
      docTags(modelOf(block("A row.", "", ...tags) + "\nexport const row = 1"))
    expect(read("@category models", "@deprecated use count", "@default 1", "@see {@link count} for totals")).toEqual([])
    expect(A.map(read("@param x", "@param y", "@unknown value"), (place) => place.key)).toEqual([
      file + "#@param",
      file + "#@param",
      file + "#@unknown"
    ])
  })
  it("requires a purpose and catches an unresolved inline link outside code", () => {
    const read = (...lines: ReadonlyArray<string>) => docLinks(modelOf(block(...lines) + "\nexport const row = 1"))
    expect(read("The current {@link row}.", "", "@see {@link row} for its value")).toEqual([])
    expect(read("The spelling is `{@link Missing}`.")).toEqual([])
    expect(read("See {@link Missing}.", "", "@see")).toHaveLength(2)
  })
  it("checks the call in each exported, static and interface overload example", () => {
    const exported = (call: string) => `import { dual } from "effect/Function"
      /** Count rows. */
      export const count: ${forms("count")(call)} = dual(2, (a: number, b: number) => a + b)`
    expect(docOverloads(modelOf(exported("count(1, 2)")))).toEqual([])
    expect(docOverloads(modelOf(exported("count(1)(2)")))).toHaveLength(1)
    const tagged = exported("count(1, 2)").replace(
      "Data-first. Count both arguments.",
      "See {@link Missing}.\n * @since 1"
    )
    expect(docTags(modelOf(tagged))).toHaveLength(1)
    expect(docLinks(modelOf(tagged))).toHaveLength(1)
    const member = (call: string) => `import { dual as both } from "effect/Function"
      export interface Rows {
        ${block("Count rows.")}
        count: ${forms("count")(call)}
      }
      export class Box {
        ${block("Count rows.")}
        static count: ${forms("count")(call)} = both(2, (a: number, b: number) => a + b)
      }`
    expect(docOverloads(modelOf(member("rows.count(1, 2)")))).toEqual([])
    expect(docOverloads(modelOf(member("rows.count(1)(2)")))).toHaveLength(2)
  })
})
