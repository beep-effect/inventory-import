/**
 * The review queue has one entry per physical block, including adjacent docs and private declarations.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as HashSet from "effect/HashSet"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"

import { Project, ts } from "ts-morph"

import { Repo } from "../src/Repo.service.ts"
import { DocExtractorLive } from "../src/commands/Docs/DocExtract.service.ts"
import {
  exclusion,
  inventoryOwner,
  inventoryProblems,
  isInventoryFile,
  reviewBlocks
} from "../src/commands/Docs/DocInventory.rules.ts"
import { linkInventory } from "../src/commands/Docs/DocInventory.task.ts"
import { readSource } from "../src/commands/Docs/DocSource.rules.ts"
import { inGitTree, json } from "./support/tree.ts"

describe("documentation link inventory", () => {
  it("reads import.meta in an ES module package without a CommonJS diagnostic", () => {
    const project = new Project({
      useInMemoryFileSystem: true,
      compilerOptions: {
        noLib: true,
        types: [],
        module: ts.ModuleKind.NodeNext,
        moduleResolution: ts.ModuleResolutionKind.NodeNext
      }
    })
    project.getFileSystem().writeFileSync("/package.json", json({ type: "module" }))
    const reader = project.createSourceFile("/src/Reader.ts", "export const source = import.meta.url")
    const other = project.createSourceFile("/src/Other.ts", "export const value = 1")
    const program = project.getProgram().compilerObject
    for (const file of [reader, other]) {
      expect(file.compilerNode.impliedNodeFormat).toBe(ts.ModuleKind.ESNext)
      expect(A.map(program.getSemanticDiagnostics(file.compilerNode), (diagnostic) => diagnostic.code)).not.toContain(
        1470
      )
    }
  })

  it("separates consecutive blocks, signatures and private docs from text in strings", () => {
    const project = new Project({ useInMemoryFileSystem: true, compilerOptions: { noLib: true, types: [] } })
    const file = "src/Read.ts"
    const tree = project.createSourceFile(
      file,
      `/** A reader. @packageDocumentation */
/** The input. */
export const input = "/** not a block */"
/** Internal. */
const helper = 1
/** The string case. */
export function read(value: string): string
/** The reader. */
export function read(value: string) { return value }
`
    )
    const program = project.getProgram().compilerObject
    const source = tree.compilerNode
    const { apis } = readSource({
      context: { root: "/", file, moduleName: "Read", exported: true, checker: program.getTypeChecker(), program },
      sourceFile: source,
      signatures: "Overloads"
    })
    const { blocks, errors } = reviewBlocks({ source, checker: program.getTypeChecker(), file, apis })
    expect(errors).toEqual([])
    expect(A.map(blocks, (block) => block.kind)).toEqual([
      "Header",
      "Declaration",
      "Private",
      "Signature",
      "Declaration"
    ])
    expect(blocks[0]?.ids).toEqual([])
    expect(blocks[1]?.ids).toEqual(["RootDeclaration:Value:Read.input"])
  })

  it("includes declarations, configs and tests and chooses the deepest workspace", () => {
    const owner = inventoryOwner(["apps/site", "apps/site/tools"])
    expect(owner("apps/site/tools/test/View.tsx")).toBe("apps/site/tools")
    expect(owner("apps/site-other/main.js")).toBe(".")
    expect(
      A.filter(["x.d.mts", "vitest.config.ts", "test/a.cts", "x.jsx", "x.mjs", "x.json"], isInventoryFile)
    ).toEqual(["x.d.mts", "vitest.config.ts", "test/a.cts", "x.jsx", "x.mjs"])
    const skip = exclusion(HashSet.make("kit/Owned.tsx"))
    expect(skip("kit/Owned.tsx")).toEqual(O.some("Hashed kit manifest"))
    expect(skip("src/generated/Data.ts")).toEqual(O.some("Generated module path"))
    expect(skip("apps/inventory/test/server/supported/new.ts")).toEqual(O.some("Frozen deployed caller contract"))
    expect(skip("apps/inventory/test/server/supported-next/new.ts")).toEqual(O.none())
    expect(skip("src/Handwritten.d.ts")).toEqual(O.none())
  })

  it("rejects missing, extra, duplicate and unowned paths and blocks", () => {
    const block = { start: 0, end: 12, kind: "Private" }
    const entry = { file: "a.ts", owner: ".", blocks: [block] }
    const listed = ["a.ts", "b.ts"]
    expect(inventoryProblems({ listed, entries: [entry, { file: "b.ts", owner: "." }] })).toEqual([])
    expect(
      inventoryProblems({
        listed,
        entries: [
          entry,
          entry,
          {
            file: "c.ts",
            owner: "",
            blocks: [block, block, { ...block, start: 13, kind: "Unassigned" }]
          }
        ]
      })
    ).toEqual([
      "Duplicate path: a.ts",
      "Unassigned path: b.ts",
      "Unexpected path: c.ts",
      "Unassigned owner: c.ts",
      "Duplicate block: c.ts:0:12",
      "Unassigned block: c.ts:13"
    ])
  })
})

it.effect("writes a stable partition and refuses broken or missing inputs before replacing it", () =>
  inGitTree(
    {
      "packages/fixture/package.json": json({ name: "@fixture/docs", type: "module" }),
      "packages/fixture/tsconfig.json": json({ compilerOptions: { noLib: true, types: [] } }),
      "packages/fixture/src/Read.ts": "/** Read. */\nexport const read = 1",
      "packages/fixture/test/Read.test.ts": "export const example = 2",
      "packages/fixture/src/Types.d.ts": "export declare const input: string",
      "packages/fixture/src/generated/Other.ts": "export const other = 3"
    },
    Effect.gen(function* () {
      const repo = yield* Repo
      const services = yield* Layer.build(DocExtractorLive)
      const run = linkInventory(O.none()).pipe(Effect.provideContext(services))
      const output = repo.join(repo.root, ".data/docs/link-inventory.json")
      const file = "packages/fixture/test/Read.test.ts"
      yield* run
      const report = yield* repo.text(output)
      expect(report).toContain('"block":"Exempt"')
      expect(report).toContain("Generated module path")
      expect(report).toContain("Types.d.ts")
      yield* run
      const again = yield* repo.text(output)
      expect(again).toBe(report)
      yield* repo.write(repo.join(repo.root, file), "export const broken =")
      expect((yield* Effect.flip(run)).path).toBe(file)
      yield* repo.remove(repo.join(repo.root, file))
      expect((yield* Effect.flip(run)).path).toBe(file)
      const retained = yield* repo.text(output)
      expect(retained).toBe(report)
    })
  )
)
