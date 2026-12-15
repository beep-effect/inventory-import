/**
 * The real access-domain checker distinguishes a transformed seed from the class it feeds.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"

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
    captureCompanions: true
  })
  for (const name of ["MemoryAccount", "SeedAccount"]) {
    const owner = `RootDeclaration:Value:${moduleName}.${name}`
    const member = `NamespaceDeclaration:Type:${moduleName}.${name}.Encoded`
    expect(reading.companionDirections).toContainEqual([owner, member])
    expect(reading.companionDirections).toContainEqual([member, owner])
  }
}, 60_000)
