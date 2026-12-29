/**
 * The real access-domain checker distinguishes a transformed seed from the class it feeds.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import * as A from "effect/Array"

import { Project } from "ts-morph"

import { readSource } from "../src/commands/Docs/DocSource.rules.ts"

it("finds both account companions without importing the domain module", () => {
  const root = new URL("../../../../../", import.meta.url).pathname
  const dir = "packages/access/domain"
  const file = `${dir}/src/AccessState.memory.ts`
  const project = new Project({ tsConfigFilePath: `${root}${dir}/tsconfig.json` })
  const tree = project.getSourceFileOrThrow(`${root}${file}`)
  const program = project.getProgram().compilerObject
  const moduleName = "@inventory/access-domain/AccessState.memory"
  const reading = readSource({
    context: { root, file, moduleName, exported: true, checker: program.getTypeChecker(), program },
    sourceFile: tree.compilerNode,
    signatures: "Overloads",
    captureCompanions: true
  })
  for (const name of ["MemoryAccount", "SeedAccount"]) {
    const owner = `RootDeclaration:Value:${moduleName}.${name}`
    const member = `NamespaceDeclaration:Type:${moduleName}.${name}.Encoded`
    expect(reading.companionDirections).toContainEqual([owner, member])
    expect(reading.companionDirections).toContainEqual([member, owner])
  }
}, 60_000)

it("links both internal GroupRecord hovers to the opposite declaration", () => {
  const project = new Project({ compilerOptions: { noResolve: true, noLib: true, types: [] } })
  const tree = project.addSourceFileAtPath(
    new URL("../../../../access/domain/src/internal/groupsAudit.ts", import.meta.url).pathname
  )
  const schema = tree.getClassOrThrow("GroupRecord")
  const encoded = tree.getModuleOrThrow("GroupRecord").getInterfaceOrThrow("Encoded")
  const service = project.getLanguageService().compilerObject
  for (const { from, to, name } of [
    { from: schema.getNameNodeOrThrow(), to: encoded, name: "GroupRecord.Encoded" },
    { from: encoded.getNameNode(), to: schema, name: "GroupRecord" }
  ]) {
    const hover = service.getQuickInfoAtPosition(tree.getFilePath(), from.getStart())
    const parts = A.flatMap(hover?.tags ?? [], (tag) => (tag.name === "see" ? (tag.text ?? []) : []))
    expect(parts).toContainEqual(
      expect.objectContaining({
        kind: "linkName",
        text: name,
        target: { fileName: tree.getFilePath(), textSpan: { start: to.getStart(), length: to.getWidth() } }
      })
    )
  }
})
