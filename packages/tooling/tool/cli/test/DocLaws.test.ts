/**
 * The five block laws on exported declarations, folded twins, member signatures and a named re-export.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as O from "effect/Option"
import * as Str from "effect/String"

import { Project } from "ts-morph"

import type { DocLink, DocModel } from "@beep/doc-model/DocModel.schema"

import { linkResolver } from "../src/commands/Docs/DocLinks.rules.ts"
import { readSource } from "../src/commands/Docs/DocSource.rules.ts"
import { docBlocks } from "../src/commands/Laws/DocBlocks.check.ts"
import { docLayout } from "../src/commands/Laws/DocLayout.check.ts"
import { companionFindings, docLinks } from "../src/commands/Laws/DocLinks.check.ts"
import { docOverloads } from "../src/commands/Laws/DocOverloads.check.ts"
import { docTags } from "../src/commands/Laws/DocTags.check.ts"

const file = "src/Rows.ts"
const modelOf = (fixture: string | { readonly source: string; readonly implementation: string }): DocModel.Encoded => {
  const project = new Project({ useInMemoryFileSystem: true, compilerOptions: { noLib: true, types: [] } })
  const tree = project.createSourceFile(file, typeof fixture === "string" ? fixture : fixture.source)
  if (typeof fixture !== "string") project.createSourceFile("src/Implementation.ts", fixture.implementation)
  const program = project.getProgram().compilerObject
  const read = readSource({
    context: { root: "/", file, moduleName: "Rows", exported: true, checker: program.getTypeChecker(), program },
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

const block = (...lines: ReadonlyArray<string>) => A.join(["/**", ...A.map(lines, (line) => ` * ${line}`), " */"], "\n")
const forms = (last: string) => (first: string) =>
  `{
  ${block("Data-first. Count both arguments.", "", "**Example** (Count two)", "", "\x60\x60\x60ts", first, "\x60\x60\x60")}
  (a: number, b: number): number
  ${block("Data-last. Supply the increment.", "", "**Example** (Increment)", "", "\x60\x60\x60ts", last, "\x60\x60\x60")}
  (b: number): (a: number) => number
}`

describe("documentation laws", () => {
  it("requires a lead on exports and named re-exports, folds a twin and leaves undocumented ordinary members alone", () => {
    const source =
      "/** A row. */\nexport const Row = 1\nexport type Row = number\n/** A box. */\nexport interface Box { size: number }\n"
    expect(docBlocks(modelOf(source))).toEqual([])
    expect(docBlocks(modelOf(source + "export { Row as R }"))).toHaveLength(1)
  })
  it("requires a lead on defaults, binding names and exported namespace values", () => {
    const source = `export default function nowhere() {}
      export const { absent } = { absent: 1 }
      /** Container. */
      export namespace Box { export const missing = 1 }`
    expect(A.map(docBlocks(modelOf(source)), (place) => Str.split(place.message, ":")[0])).toEqual([
      "default",
      "absent",
      "Box.missing"
    ])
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
    expect(read(Str.replace("ts check", "js")(clean))).toHaveLength(1)
    expect(read(Str.replace("**Example** (One row)", "**Example (One row)**")(clean)).length).toBeGreaterThan(0)
    expect(
      read(Str.replace("Counting.", "Counting.\n *\n * **When to use**\n *\n * Use when counting.")(clean)).length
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
      export const count: ${forms("count(1)(2)")(call)} = dual(2, (a: number, b: number) => a + b)`
    expect(docOverloads(modelOf(exported("count(1, 2)")))).toEqual([])
    expect(docOverloads(modelOf(exported('import { count } from "./Rows.ts"; count(1, 2)')))).toEqual([])
    expect(docOverloads(modelOf(exported('import { count } from "./Other.ts"; count(1, 2)')))).toHaveLength(1)
    expect(docOverloads(modelOf(exported("count(1)(2)")))).toHaveLength(1)
    const tagged = Str.replace(
      "Data-first. Count both arguments.",
      "See {@link Missing}.\n * @since 1"
    )(exported("count(1, 2)"))
    expect(docTags(modelOf(tagged))).toHaveLength(1)
    expect(docLinks(modelOf(tagged))).toHaveLength(1)
    const member = (args: string) => `import { dual as both } from "effect/Function"
      export interface Rows {
        ${block("Count rows.")}
        count: ${forms("declare const rows: Rows; rows.count(1)(2)")(`declare const rows: Rows; rows.count${args}`)}
      }
      const rows: Rows = { count: both(2, (a: number, b: number) => a + b) }
      export class Box {
        ${block("Count rows.")}
        static count: ${forms("Box.count(1)(2)")(`Box.count${args}`)} = both(2, (a: number, b: number) => a + b)
      }`
    expect(docOverloads(modelOf(member("(1, 2)")))).toEqual([])
    expect(docOverloads(modelOf(member("(1)(2)")))).toHaveLength(2)
  })
  it("reads the shared lead immediately above the first method signature's example", () => {
    const method = (shared: string) => `import { dual } from "effect/Function"
      export interface Rows {
        ${shared}
        ${block("Data-first. Count both rows.", "", "**Example** (Both rows)", "", "\x60\x60\x60ts", "declare const rows: Rows; rows.count(1, 2)", "\x60\x60\x60")}
        count(a: number, b: number): number
        ${block("Data-last. Count one more row.", "", "**Example** (One more)", "", "\x60\x60\x60ts", "declare const rows: Rows; rows.count(1)(2)", "\x60\x60\x60")}
        count(b: number): (a: number) => number
      }
      export const rows: Rows = { count: dual(2, (a: number, b: number) => a + b) }`
    expect(docOverloads(modelOf(method(block("Count rows."))))).toEqual([])
    expect(docOverloads(modelOf(method("// An ordinary comment.")))).toHaveLength(1)
  })
  it("checks confirmed duals, including callable returns and narrowed bindings", () => {
    const ordinary = `/** A store. */
      export interface Store {
        get(id: number): () => number
        get(id: number, version: number): number
      }`
    expect(docOverloads(modelOf(ordinary))).toEqual([])
    const callable = `import { dual } from "effect/Function"
      /** A box. */
      export class Box {
        static count: {
          (a: number, b: number): () => number
          (b: number): (a: number) => () => number
        } = dual(2, (a: number, b: number) => () => a + b)
      }`
    expect(docOverloads(modelOf(callable))).toHaveLength(3)
    const narrow = `import { dual } from "effect/Function"
      /** Count rows. */
      export const narrow: (a: number, b: number) => number = dual(2, (a: number, b: number) => a + b)`
    expect(A.some(docOverloads(modelOf(narrow)), (place) => Str.includes("data-last")(place.message))).toBe(true)
  })
  it("recognizes an interface dual when another file supplies its typed implementation", () => {
    const source = `/** A store. */
      export interface Store {
        get: {
          (id: number, version: number): number
          (version: number): (id: number) => number
        }
      }`
    const implementation = `import { dual } from "effect/Function"
      import type { Store } from "./Rows"
      const get = dual(2, (id: number, version: number) => id + version)
      const store: Store = { get }`
    expect(docOverloads(modelOf({ source, implementation }))).toHaveLength(3)
  })
  it("checks default exports made with Effect dual", () => {
    const effect = 'import { dual } from "effect/Function"'
    const make = "dual(2, (a: number, b: number) => a + b)"
    const defaultDual = modelOf(`${effect}
      /** Count rows. */
      export default ${make}`)
    expect(A.some(docOverloads(defaultDual), (place) => Str.includes("data-last")(place.message))).toBe(true)
    const signatures = forms('import plus from "Rows"; plus(1)(2)')('import plus from "Rows"; plus(1, 2)')
    const documentedDefault = modelOf(`${effect}
      const plus: ${signatures} = ${make}
      /** Count rows. */
      export default plus`)
    expect(A.some(documentedDefault.apis, (api) => api.apiName === "default" && api.form === "Dual")).toBe(true)
    expect(docOverloads(documentedDefault)).toEqual([])
  })

  it("checks a public static bound to an Effect dual", () => {
    const aliasedStatic = modelOf(`import { dual } from "effect/Function"
      const plus = dual(2, (a: number, b: number) => a + b)
      /** Count rows. */
      export class Box { static plus = plus }`)
    expect(A.some(docOverloads(aliasedStatic), (place) => Str.includes("data-last")(place.message))).toBe(true)
  })

  it("does not treat a mutable variable's outdated initializer as the exported dual", () => {
    const source = `import { dual } from "effect/Function"
      let plus: (a: number, b: number) => number = dual(2, (a: number, b: number) => a + b)
      plus = (a, b) => a + b
      /** Count rows. */
      export class Box { static plus = plus }
      /** Count rows. */
      export default plus`
    expect(docOverloads(modelOf(source))).toEqual([])
  })

  it("counts the arguments supplied by a tuple spread", () => {
    const read = (last: string) => (first: string) =>
      docOverloads(
        modelOf(`import { dual } from "effect/Function"
        /** Count rows. */
        export const plus: ${forms(last)(first)} = dual(2, (a: number, b: number) => a + b)`)
      )
    expect(read("plus(...[1, 2] as const)")("plus(1, ...[] as const)")).toHaveLength(2)
    expect(read("plus(1, ...[] as const)(2)")("plus(...[1, 2] as const)")).toEqual([])
    expect(read("plus(1)(2)")("const pair: readonly [number, number] = [1, 2]; plus(...pair)")).toEqual([])
    expect(read("plus(1)(2)")("declare const args: number[]; plus(1, ...args)")).toHaveLength(1)
  })

  it("matches a static dual accessed by a literal member name", () => {
    const read = (last: string) => (first: string) =>
      docOverloads(
        modelOf(`import { dual } from "effect/Function"
        /** Count rows. */
        export class Box {
          /** Count rows. */
          static plus: ${forms(last)(first)} = dual(2, (a: number, b: number) => a + b)
        }`)
      )
    expect(read('Box["plus"](1)(2)')('Box["plus"](1, 2)')).toEqual([])
    expect(
      read("Box.plus(1)(2)")('const other = { plus(a: number, b: number) { return a + b } }; other["plus"](1, 2)')
    ).toHaveLength(1)
  })

  it("requires the example to call the documented export", () => {
    const read = (call: string) =>
      docOverloads(
        modelOf(`import { dual } from "effect/Function"
      /** Count rows. */
      export const plus: ${forms("plus(1)(2)")(call)} = dual(2, (a: number, b: number) => a + b)`)
      )
    expect(read("const other = { plus(a: number, b: number) { return 42 } }; other.plus(1, 2)")).toHaveLength(1)
    expect(read('import { plus as add } from "Rows"; add(1, 2)')).toEqual([])
    expect(read('import { plus } from "Other"; plus(1, 2)')).toHaveLength(1)
    expect(read("const plus = (a: number, b: number) => 42; plus(1, 2)")).toHaveLength(1)
  })
})

describe("companion reference tags", () => {
  const forward = "@see {@link SeedAccount.Encoded} for the fields supplied before deriving the key."
  const reverse = "@see {@link SeedAccount} for the schema that derives the key."
  const compare = ({ lines, back = reverse }: { readonly lines: ReadonlyArray<string>; readonly back?: string }) => {
    const source = `
export declare namespace MemoryAccount { export interface Encoded { email: string } }
${block("A new account.", "", ...lines)}
export declare const SeedAccount: unknown
export declare namespace SeedAccount {
  ${block("The supplied fields.", "", back)}
  export type Encoded = MemoryAccount.Encoded
}`
    const model = modelOf(source)
    const owner = O.getOrThrow(
      A.findFirst(model.apis, (api) => api.apiFqn === "Rows.SeedAccount" && api.bucket === "Value")
    )
    const input = O.getOrThrow(A.findFirst(model.apis, (api) => api.apiFqn === "Rows.SeedAccount.Encoded"))
    return {
      source,
      strict: docLinks(model),
      findings: [
        ...companionFindings({ source: owner, target: input }),
        ...companionFindings({ source: input, target: owner })
      ]
    }
  }

  it("reports each absent direction at its declaration", () => {
    const { findings, source } = compare({ lines: [], back: "" })
    expect(A.map(findings, ({ file, offset, direction, expected }) => [file, offset, direction, expected])).toEqual([
      [
        file,
        O.getOrThrow(Str.indexOf("SeedAccount: unknown")(source)),
        "schema-to-encoded",
        "Rows.SeedAccount.Encoded"
      ],
      [file, O.getOrThrow(Str.indexOf("export type Encoded")(source)), "encoded-to-schema", "Rows.SeedAccount"]
    ])
  })

  it("reports the resolved wrong owner even with the right label and a second link in the purpose", () => {
    const result = compare({
      lines: [
        "@see {@link MemoryAccount.Encoded | SeedAccount.Encoded} for comparison with {@link SeedAccount.Encoded}."
      ]
    })
    expect(result.strict).toEqual([])
    expect(result.findings).toMatchObject([
      {
        rule: "doc-companion-missing",
        actual: ["Rows.MemoryAccount.Encoded"],
        message: expect.stringContaining("@see {@link SeedAccount.Encoded} for <purpose>")
      }
    ])
  })

  it("ignores self links, inline mentions and fenced examples", () => {
    const cases = [
      ["@see {@link SeedAccount} for itself."],
      ["Read {@link SeedAccount.Encoded}."],
      ["```ts", forward, "```"]
    ]
    expect(A.map(cases, (lines) => A.map(compare({ lines }).findings, (finding) => finding.rule))).toEqual([
      ["doc-companion-missing"],
      ["doc-companion-missing"],
      ["doc-companion-missing"]
    ])
  })

  it("keeps strict validity and requires a purpose", () => {
    const result = compare({ lines: ["@see {@link SeedAccount.Encoded} for"] })
    expect(result.strict).toHaveLength(1)
    expect(result.findings).toMatchObject([{ rule: "doc-companion-missing" }])
  })

  it("covers reciprocal links and flags a repeated destination for review", () => {
    expect(compare({ lines: [forward] }).findings).toEqual([])
    expect(compare({ lines: [forward, forward] }).findings).toMatchObject([{ rule: "doc-companion-duplicate" }])
  })
})
