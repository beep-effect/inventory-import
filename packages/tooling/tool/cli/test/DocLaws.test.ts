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

import type { DocApi, DocLink, DocModel, DocSignatures } from "@beep/doc-model/DocModel.schema"

import { linkResolver } from "../src/commands/Docs/DocLinks.rules.ts"
import { readSource } from "../src/commands/Docs/DocSource.rules.ts"
import { docBlocks } from "../src/commands/Laws/DocBlocks.check.ts"
import { companionLinks } from "../src/commands/Laws/DocCompanionLinks.rules.ts"
import { docLayout } from "../src/commands/Laws/DocLayout.check.ts"
import { docLinks } from "../src/commands/Laws/DocLinks.check.ts"
import { docOverloads } from "../src/commands/Laws/DocOverloads.check.ts"
import { docTags } from "../src/commands/Laws/DocTags.check.ts"

const file = "src/Rows.ts"
const modelWith =
  (signatures: DocSignatures) =>
  (
    fixture: string | { readonly source: string; readonly implementation: string }
  ): DocModel.Encoded & { readonly directions: ReadonlyArray<readonly [string, string]> } => {
    const project = new Project({ useInMemoryFileSystem: true, compilerOptions: { noLib: true, types: [] } })
    const tree = project.createSourceFile(file, typeof fixture === "string" ? fixture : fixture.source)
    if (typeof fixture !== "string") project.createSourceFile("src/Implementation.ts", fixture.implementation)
    const program = project.getProgram().compilerObject
    const read = readSource({
      context: { root: "/", file, moduleName: "Rows", exported: true, checker: program.getTypeChecker(), program },
      sourceFile: tree.compilerNode,
      signatures,
      captureCompanions: true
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
      directions: read.companionDirections,
      generatedBy: "@beep/repo-cli",
      generatedAt: "2000-01-01T00:00:00Z",
      inputHash: null,
      signatures,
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

/** The model as the laws are given it. */
const modelOf = modelWith("Overloads")

/** The records without the texts the laws' reading leaves out: all that remains must be equal in both readings. */
const unsigned = (apis: ReadonlyArray<DocApi.Encoded>) =>
  A.map(apis, (api) => ({ ...api, signature: null, twins: A.map(api.twins, (twin) => ({ ...twin, signature: null })) }))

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

  it("finds the same places in the laws' own reading as in one that prints every signature", () => {
    const source = `import { dual } from "effect/Function"
      /** A row, which {@link Missing} is not. */
      export const Row = { size: 1 }
      export type Row = typeof Row
      /** Counts a row.
       * @param row the row */
      export function count(row: Row): number { return row.size }
      export const bare = (row: Row) => row.size
      /** Adds two numbers. */
      export const plus: ${forms("plus(1, 2)")("plus(1)(2)")} = dual(2, (a: number, b: number) => a + b)`
    const own = modelOf(source)
    const whole = modelWith("Every")(source)
    const texts = (model: DocModel.Encoded) =>
      A.map(model.apis, (api) => [api.apiName, api.signature !== null, A.some(api.twins, (t) => t.signature !== null)])
    expect(texts(whole)).toEqual([
      ["Row", false, true],
      ["count", true, false],
      ["bare", true, false],
      ["plus", true, false]
    ])
    expect(A.map(texts(own), A.drop(1))).toEqual(A.makeBy(4, () => [false, false]))
    expect(unsigned(own.apis)).toEqual(unsigned(whole.apis))
    expect(own.modules).toEqual(whole.modules)
    expect(A.map([docBlocks, docLinks, docTags], (law) => law(own).length)).toEqual([1, 1, 1])
    expect(docOverloads(own)).toHaveLength(2)
    const laws = [docBlocks, docLayout, docLinks, docOverloads, docTags]
    expect(A.map(laws, (law) => law(own))).toEqual(A.map(laws, (law) => law(whole)))
    expect(companionLinks(own)).toEqual(companionLinks(whole))
  })

  it.each([
    {
      parameter: "an optional parameter",
      first: ["(a: number, b?: number): number", "plus(1, 2)"],
      last: ["(b?: number): (a: number) => number", "plus(2)(1)"]
    },
    {
      parameter: "a rest parameter that is a tuple",
      first: ["(a: number, ...rest: [number, number]): number", "plus(1, 2, 3)"],
      last: ["(...rest: [number, number]): (a: number) => number", "plus(2, 3)(1)"]
    },
    {
      parameter: "a this parameter",
      first: ["(this: void, a: number, b: number): number", "plus(1, 2)"],
      last: ["(this: void, b: number): (a: number) => number", "plus(2)(1)"]
    },
    {
      parameter: "a type predicate",
      first: ["(a: unknown, b: number): a is number", "plus(1, 2)"],
      last: ["(b: number): (a: unknown) => a is number", "plus(2)(1)"]
    },
    {
      parameter: "a parameter whose type has no name",
      first: ["(a: A, b: number): number", "plus(1, 2)"],
      last: ["(b: number): (a: A) => number", "plus(2)(1)"]
    }
  ] as const)("counts $parameter of a dual the same in the laws' own reading", ({ first, last }) => {
    const overload = (form: string) => (call: string) =>
      block(`${form}. Adds the rows.`, "", "**Example** (Adding)", "", "\x60\x60\x60ts", call, "\x60\x60\x60")
    const source = `import { dual } from "effect/Function"
      const nameless = new (class { size = 1 })()
      interface Plus<A> {
        ${overload("Data-first")(first[1])}
        ${first[0]}
        ${overload("Data-last")(last[1])}
        ${last[0]}
      }
      /** Adds the rows. */
      export const plus: Plus<typeof nameless> = dual(2, (a: number, b: number) => a + b)`
    const own = modelOf(source)
    const whole = modelWith("Every")(source)
    expect(A.map(own.apis, (api) => [api.form, A.map(api.overloads, ({ form }) => form)])).toEqual([
      ["Dual", ["DataFirst", "DataLast"]]
    ])
    expect(unsigned(own.apis)).toEqual(unsigned(whole.apis))
    expect(docOverloads(own)).toEqual(docOverloads(whole))
  })
})

const account = "RootDeclaration:Value:Rows.Account"
const encoded = "NamespaceDeclaration:Type:Rows.Account.Encoded"
const forward = "@see {@link Account.Encoded} for the supplied fields."
const reverse = "@see {@link Account} for the schema that derives the key."

const fixture = (tags: ReadonlyArray<string>) => (back: ReadonlyArray<string>) =>
  `
declare class Base {
  static readonly ast: unknown
  static readonly Rebuild: unknown
  static readonly DecodingServices: never
  static readonly EncodingServices: never
}
export declare namespace Other { export type Encoded = string }
${block("An account.", "", ...tags)}
export class Account extends Base {}
export declare namespace Account {
  ${block("Supplied fields.", "", ...back)}
  export interface Encoded { readonly email: string }
}
`

const checkForward = (...tags: ReadonlyArray<string>) => companionLinks(modelOf(fixture(tags)([reverse])))

describe("companion links", () => {
  it("locates both absent directions at their own declarations with qualified destinations", () => {
    const source = fixture([])([])
    const model = modelOf(source)
    const result = companionLinks(model)
    expect(result.missing).toMatchObject([
      {
        code: "missing-companion-link",
        from: encoded,
        to: account,
        direction: "encoded-to-schema",
        file,
        offset: O.getOrThrow(Str.indexOf("export interface Encoded")(source)),
        expected: "Rows.Account",
        actual: []
      },
      {
        from: account,
        to: encoded,
        direction: "schema-to-encoded",
        file,
        offset: O.getOrThrow(Str.indexOf("export class Account")(source)),
        expected: "Rows.Account.Encoded",
        actual: []
      }
    ])
    expect(result.missing[1]?.message).toContain("@see {@link Account.Encoded} for <purpose>")
    expect(companionLinks({ ...model, directions: A.reverse(model.directions) })).toEqual(result)
  })

  it("uses the resolved destination even when a label names the right input", () => {
    const wrong = checkForward("@see {@link Other.Encoded | Account.Encoded} for the input.")
    expect(wrong.missing).toMatchObject([
      {
        from: account,
        to: encoded,
        actual: [{ resolution: { apiId: "NamespaceDeclaration:Type:Rows.Other.Encoded" } }]
      }
    ])
    expect(checkForward("@see {@link Account} for the decoded account.").missing).toHaveLength(1)
    expect(
      checkForward("@see {@link Other.Encoded} for comparison with {@link Account.Encoded}.").missing
    ).toHaveLength(1)
  })

  it("ignores inline links, examples and tags without a purpose while retaining existing link diagnostics", () => {
    expect(checkForward("Read {@link Account.Encoded} first.").missing).toHaveLength(1)
    expect(checkForward("**Example** (Read an account)", "", "```ts", forward, "```").missing).toHaveLength(1)
    const model = modelOf(fixture(["@see {@link Account.Encoded} for"])([reverse]))
    expect(companionLinks(model).missing).toMatchObject([{ from: account, actual: [{ purpose: false }] }])
    expect(docLinks(model)).toHaveLength(1)
    expect(checkForward("@see {@link Missing} for input fields.").missing).toHaveLength(1)
  })

  it("keeps repeats separate from gaps and accepts reciprocal tags", () => {
    expect(checkForward(forward)).toEqual({ missing: [], duplicates: [], deferred: [] })
    const again = "@see {@link Account.Encoded | fields} for the input."
    const result = checkForward(forward, again)
    expect(result.missing).toEqual([])
    expect(result.duplicates).toMatchObject([
      {
        code: "duplicate-companion-link",
        from: account,
        to: encoded,
        offset: O.getOrThrow(Str.indexOf("{@link Account.Encoded | fields}")(fixture([forward, again])([reverse])))
      }
    ])
    expect(checkForward(again)).toEqual({ missing: [], duplicates: [], deferred: [] })
  })

  it("counts one gap even when two tags omit the purpose", () => {
    const bare = "@see {@link Account.Encoded}"
    const result = checkForward(bare, bare)
    expect(result.missing).toHaveLength(1)
    expect(result.duplicates).toHaveLength(1)
    expect(checkForward(bare, forward).missing).toEqual([])
    expect(checkForward(forward, "@see {@link Other.Encoded} for a comparison.").duplicates).toEqual([])
  })

  it("defers either direction with absent or ambiguous endpoints", () => {
    const model = modelOf(fixture([forward])([reverse]))
    const inputs = A.filter(model.apis, (api) => api.id === encoded)
    for (const apis of [inputs, [...model.apis, ...inputs]]) {
      expect(companionLinks({ apis, directions: model.directions })).toEqual({
        missing: [],
        duplicates: [],
        deferred: [
          { from: encoded, to: account },
          { from: account, to: encoded }
        ]
      })
    }
  })
})
