/**
 * A schema owns only its own encoded input, regardless of links already written on either declaration.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Str from "effect/String"

import { Project } from "ts-morph"

import { companionInventory } from "../src/commands/Docs/DocCompanions.rules.ts"
import { readSource } from "../src/commands/Docs/DocSource.rules.ts"

const readWith = (captureCompanions: boolean) => (source: string) => {
  const project = new Project({ useInMemoryFileSystem: true, compilerOptions: { noLib: true, types: [] } })
  const file = "src/Accounts.ts"
  const tree = project.createSourceFile(file, source)
  const program = project.getProgram().compilerObject
  return readSource({
    context: { root: "/", file, moduleName: "Accounts", exported: true, checker: program.getTypeChecker(), program },
    sourceFile: tree.compilerNode,
    signatures: "Overloads",
    captureCompanions
  }).companionDirections
}

const read = readWith(true)

const schemas = `
declare class SchemaBase {
  static readonly ast: unknown
  static readonly Rebuild: unknown
  static readonly DecodingServices: never
  static readonly EncodingServices: never
}
export class MemoryAccount extends SchemaBase {}
export declare namespace MemoryAccount {
  export interface Encoded { readonly email: string }
}
export declare const SeedAccount: typeof SchemaBase
export type SeedAccount = { readonly key: string }
export declare namespace SeedAccount {
  export type Encoded = MemoryAccount.Encoded
}
`

const expected = [
  ["RootDeclaration:Value:Accounts.MemoryAccount", "NamespaceDeclaration:Type:Accounts.MemoryAccount.Encoded"],
  ["NamespaceDeclaration:Type:Accounts.MemoryAccount.Encoded", "RootDeclaration:Value:Accounts.MemoryAccount"],
  ["RootDeclaration:Value:Accounts.SeedAccount", "NamespaceDeclaration:Type:Accounts.SeedAccount.Encoded"],
  ["NamespaceDeclaration:Type:Accounts.SeedAccount.Encoded", "RootDeclaration:Value:Accounts.SeedAccount"]
]

describe("expected companion directions", () => {
  it("keeps the class and the constant distinct even when their inputs have the same type", () => {
    expect(read(schemas)).toEqual(expected)
    expect(readWith(false)(schemas)).toEqual([])
  })

  it("does not infer ownership from a written link to another schema's member", () => {
    expect(
      read(`${schemas}
      /** @see {@link MemoryAccount.Encoded} for the shape supplied to the seed. */
      export declare const OtherSeed: typeof SchemaBase
      export declare namespace OtherSeed { export type Encoded = string }
    `)
    ).toEqual([
      ...expected,
      ["RootDeclaration:Value:Accounts.OtherSeed", "NamespaceDeclaration:Type:Accounts.OtherSeed.Encoded"],
      ["NamespaceDeclaration:Type:Accounts.OtherSeed.Encoded", "RootDeclaration:Value:Accounts.OtherSeed"]
    ])
  })

  it("excludes unrelated classes, nested types, missing companions and values called Encoded", () => {
    expect(
      read(`${schemas}
      export class Other {}
      export declare namespace Other { export interface Encoded {} }
      export declare const Nested: typeof SchemaBase
      export declare namespace Nested { export namespace Child { export type Encoded = string } }
      export declare const Alone: typeof SchemaBase
      export declare const WithValue: typeof SchemaBase
      export declare namespace WithValue { export const Encoded: string }
    `)
    ).toEqual(expected)
  })
})

const inventory = (
  files: ReadonlyArray<{
    readonly name: string
    readonly text: string
    readonly moduleName?: string
    readonly omit?: boolean
  }>
) => {
  const project = new Project({ useInMemoryFileSystem: true, compilerOptions: { noLib: true, types: [] } })
  const trees = A.map(files, ({ name, text, moduleName, omit }) => ({
    file: `src/${name}.ts`,
    tree: project.createSourceFile(`src/${name}.ts`, text),
    moduleName: moduleName ?? name,
    omit
  }))
  const program = project.getProgram().compilerObject
  const checker = program.getTypeChecker()
  const sources = A.flatMap(trees, ({ file, tree, moduleName, omit }) => {
    if (omit === true) return []
    const sourceFile = tree.compilerNode
    const { apis } = readSource({
      context: { root: "/", file, moduleName, exported: true, checker, program },
      sourceFile,
      signatures: "Overloads"
    })
    return [{ sourceFile, apis }]
  })
  return companionInventory({ checker, sources })
}

const accounts = { name: "Accounts", text: schemas }
const barrel = {
  name: "ABarrel",
  text: `import { MemoryAccount as Local } from "./Accounts"
    export { Local as Public, Local as Second }
    export { SeedAccount as Seed } from "./Accounts"`
}

describe("companion identities across a program", () => {
  it("follows renamed imports, chained barrels and circular wildcard exports exactly once", () => {
    const result = inventory([
      { name: "Front", text: 'export * from "./ABarrel"; export * as All from "./Accounts"' },
      { ...barrel, text: `${barrel.text}\nexport * from "./Front"` },
      accounts
    ])
    expect(result.diagnostics).toEqual([])
    expect(result.directions).toEqual(expected)
  })

  it("keeps same-named schemas in separate modules and nested namespaces distinct", () => {
    const result = inventory([
      accounts,
      { name: "Other", text: schemas },
      { name: "Nested", text: `export namespace Group { ${schemas} }` }
    ])
    expect(result.diagnostics).toEqual([])
    expect(result.directions).toHaveLength(12)
    expect(result.directions).toContainEqual([
      "NamespaceDeclaration:Value:Nested.Group.SeedAccount",
      "NamespaceDeclaration:Type:Nested.Group.SeedAccount.Encoded"
    ])
    expect(result.directions).toContainEqual([
      "RootDeclaration:Value:Other.MemoryAccount",
      "NamespaceDeclaration:Type:Other.MemoryAccount.Encoded"
    ])
  })

  it("refuses collisions even when modules share identical source offsets", () => {
    const result = inventory([accounts, { name: "Other", moduleName: "Accounts", text: schemas }])
    expect(result.directions).toEqual([])
    expect(A.map(result.diagnostics, (item) => item.code)).toEqual(A.makeBy(4, () => "companion-record"))
  })

  it("reports an omitted source instead of treating two aliases as declarations", () => {
    const result = inventory([barrel, { ...accounts, omit: true }])
    expect(result.directions).toEqual([])
    expect(result.diagnostics).toHaveLength(2)
    expect(result.diagnostics).toContainEqual(
      expect.objectContaining({
        file: "/src/Accounts.ts",
        code: "companion-record"
      })
    )
  })

  it("reports unresolved imports, wildcard targets and uncheckable schema types", () => {
    const result = inventory([
      {
        name: "Missing",
        text: `
      export { Absent } from "./absent"
      export * from "./unknown"
      export declare const Row: MissingSchema
      export declare namespace Row { export type Encoded = string }
      export class Item extends MissingBase {}
      export declare namespace Item { export interface Encoded {} }
    `
      }
    ])
    expect(result.directions).toEqual([])
    expect(A.map(result.diagnostics, (item) => item.code)).toEqual([
      "companion-barrel",
      "companion-alias",
      "companion-type",
      "companion-type"
    ])
  })

  it("does not select one of multiple merged Encoded declarations", () => {
    const result = inventory([
      {
        name: "Accounts",
        text: `${schemas}
      export declare namespace MemoryAccount { export interface Encoded { readonly id: string } }
    `
      }
    ])
    expect(result.directions).toEqual(A.drop(expected, 2))
    expect(A.map(result.diagnostics, (item) => item.code)).toEqual(["companion-ambiguous"])
  })
})

describe("wildcard export collisions", () => {
  const left = { name: "Left", text: schemas }
  const right = { name: "Right", text: schemas }
  const stars = 'export * from "./Left"; export * from "./Right"'

  it("reports competing declarations while retaining the pairs in both defining files", () => {
    const result = inventory([{ name: "Both", text: stars }, left, right])
    expect(result.directions).toHaveLength(8)
    expect(A.map(result.diagnostics, (item) => item.code)).toEqual(["companion-conflict", "companion-conflict"])
  })

  it("honors explicit selection and two paths to the same declaration", () => {
    const result = inventory([
      { name: "Both", text: `${stars}; export { MemoryAccount, SeedAccount } from "./Left"` },
      { name: "Again", text: 'export * from "./Left"; export * from "./Both"' },
      left,
      right
    ])
    expect(result.diagnostics).toEqual([])
    expect(result.directions).toHaveLength(8)
  })
})

it("keeps diagnostics tied to the defining file even in a single barrel read", () => {
  const project = new Project({ useInMemoryFileSystem: true, compilerOptions: { noLib: true, types: [] } })
  project.createSourceFile("src/Accounts.ts", schemas)
  const file = "src/View.ts"
  const tree = project.createSourceFile(file, barrel.text)
  const program = project.getProgram().compilerObject
  const reading = readSource({
    context: { root: "/", file, moduleName: "View", exported: true, checker: program.getTypeChecker(), program },
    sourceFile: tree.compilerNode,
    signatures: "Overloads",
    captureCompanions: true
  })
  expect(reading.companionDirections).toEqual([])
  expect(
    A.map(reading.companionDiagnostics, ({ file, range }) => [file, Str.slice(range[0], range[1])(schemas)])
  ).toEqual([
    ["/src/Accounts.ts", "export class MemoryAccount extends SchemaBase {}"],
    ["/src/Accounts.ts", "SeedAccount: typeof SchemaBase"]
  ])
})

it("returns the same directions regardless of input order", () => {
  const other = { name: "Other", text: schemas }
  expect(inventory([accounts, other, barrel])).toEqual(inventory([other, barrel, accounts]))
})
