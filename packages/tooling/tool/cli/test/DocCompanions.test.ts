/**
 * A schema owns only its own encoded input, regardless of links already written on either declaration.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"

import { Project } from "ts-morph"

import { readSource } from "../src/commands/Docs/DocSource.rules.ts"

const readWith = (captureCompanions: boolean) => (source: string) => {
  const project = new Project({ useInMemoryFileSystem: true, compilerOptions: { noLib: true, types: [] } })
  const file = "src/Accounts.ts"
  const tree = project.createSourceFile(file, source)
  const program = project.getProgram().compilerObject
  return readSource({
    context: { root: "/", file, moduleName: "Accounts", exported: true, checker: program.getTypeChecker(), program },
    sourceFile: tree.compilerNode,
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
