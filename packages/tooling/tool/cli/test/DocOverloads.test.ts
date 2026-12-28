/**
 * The duals one file binds to the members of another file's interface: each way a written property reaches one, and
 * what programs that hold the same parsed files share.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import { identity } from "effect/Function"
import * as R from "effect/Record"

import { ts } from "ts-morph"

import { memberOverloads } from "../src/commands/Laws/DocOverloads.check.ts"

const parse = (name: string) => (text: string) => ts.createSourceFile(name, text, ts.ScriptTarget.Latest, true)

const getFile = "/src/Get.ts"
const memoryFile = "/src/Memory.ts"
const barrelFile = "/src/Barrel.ts"

const storeNaming = (member: string) =>
  parse("/src/Rows.ts")(`const key = "get"
/** A store. */
export interface Store {
  ${member}: {
    (id: number, version: number): number
    (version: number): (id: number) => number
  }
}`)

// Every program below holds this one parsed file, but for the test that names the member in other ways.
const rows = storeNaming("get")

type Files = R.ReadonlyRecord<string, ts.SourceFile>

const parsed = (texts: R.ReadonlyRecord<string, string>): Files => R.map(texts, (text, name) => parse(name)(text))

/** What the member overloads of a store are refused for in a program of its own that holds these files. */
const refusalsOf = ({ rows, files }: { readonly rows: ts.SourceFile; readonly files: Files }) => {
  const held: Files = { ...files, [rows.fileName]: rows }
  const program = ts.createProgram(
    R.keys(held),
    {
      noLib: true,
      types: [],
      target: ts.ScriptTarget.Latest,
      module: ts.ModuleKind.ESNext,
      moduleResolution: ts.ModuleResolutionKind.Bundler
    },
    {
      getSourceFile: (name) => held[name],
      fileExists: (name) => R.has(held, name),
      readFile: (name) => held[name]?.text,
      writeFile: () => undefined,
      getDefaultLibFileName: () => "/lib.d.ts",
      getCurrentDirectory: () => "/",
      getCanonicalFileName: identity,
      useCaseSensitiveFileNames: () => true,
      getNewLine: () => "\n"
    }
  )
  return A.map(
    memberOverloads({
      file: "src/Rows.ts",
      source: rows,
      moduleName: "Rows",
      checker: program.getTypeChecker(),
      program,
      readSignature: () => undefined
    }),
    ({ message }) => message
  )
}

const refusals = (files: Files): ReadonlyArray<string> => refusalsOf({ rows, files })

const noLead = "get: The dual needs a shared block with a lead"
const undocumented = [
  noLead,
  "get: The data-first overload needs its own block",
  "get: The data-last overload needs its own block"
]

const dualImport = 'import { dual } from "effect/Function"'
const storeImport = 'import type { Store } from "./Rows"'
const call = "(2, (id: number, version: number) => id + version)"
const lines = (...parts: ReadonlyArray<string>): string => A.join(parts, "\n")

const memory = (...parts: ReadonlyArray<string>) => ({ [memoryFile]: lines(storeImport, ...parts) })
const suppliedGet = { [getFile]: lines(dualImport, `export const get = dual${call}`) }

const bound: R.ReadonlyRecord<string, R.ReadonlyRecord<string, string>> = {
  "called in place": memory(dualImport, `export const store: Store = { get: dual${call} }`),
  "called under another name": memory(
    'import { dual as both } from "effect/Function"',
    `export const store: Store = { get: both${call} }`
  ),
  "called through a namespace": memory(
    'import * as F from "effect/Function"',
    `export const store: Store = { get: F.dual${call} }`
  ),
  "wrapped, under a quoted name": memory(
    dualImport,
    `export const store: Store = { "get": (dual${call} as Store["get"]) }`
  ),
  "written inside another property": memory(
    dualImport,
    `export const stores: { readonly first: Store } = { first: { get: dual${call} } }`
  ),
  "held by a class": memory(dualImport, `export class Memory implements Store { get = dual${call} }`),
  "an imported const": {
    ...suppliedGet,
    ...memory('import { get } from "./Get"', "export const store: Store = { get }")
  },
  "an imported const under another name": {
    ...suppliedGet,
    ...memory('import { get as read } from "./Get"', "export const store: Store = { get: read }")
  },
  "an imported const passed on by a const": {
    ...suppliedGet,
    ...memory('import { get as first } from "./Get"', "const read = first", "export const store: Store = { get: read }")
  },
  "a const a barrel renames": {
    ...suppliedGet,
    [barrelFile]: 'export { get as read } from "./Get"',
    ...memory('import { read } from "./Barrel"', "export const store: Store = { get: read }")
  },
  "an imported const held by a class": {
    ...suppliedGet,
    ...memory('import { get as read } from "./Get"', "export class Memory implements Store { get = read }")
  }
}

describe("member overloads bound by another file", () => {
  it("binds the interface's member however the other file reaches the dual", () => {
    expect(R.map(bound, (texts) => refusals(parsed(texts)))).toEqual(R.map(bound, () => undocumented))
  })

  it("binds a member whose name is written in quotes, in brackets or by a constant", () => {
    const files = parsed(memory(dualImport, `export const store: Store = { get: dual${call} }`))
    const refused = A.map([`"get"`, `["get"]`, "[key]"], (member) =>
      A.length(refusalsOf({ rows: storeNaming(member), files }))
    )
    expect(refused).toEqual([3, 3, 3])
  })

  it("leaves a member alone when the other file supplies an ordinary function", () => {
    const text = "export const store: Store = { get: (id: number, version: number) => id + version }"
    expect(refusals(parsed(memory(dualImport, text)))).toEqual([])
  })

  it("keeps the last dual a file writes for a member", () => {
    const ofTwo = `export const two: Store = { get: dual${call} }`
    const ofThree = "export const three: Store = { get: dual(3, (id: number, version: number, more: number) => id) }"
    expect(refusals(parsed(memory(dualImport, ofThree, ofTwo)))).toEqual(undocumented)
    expect(refusals(parsed(memory(dualImport, ofTwo, ofThree)))).toEqual([
      noLead,
      "get: Declare the data-first and data-last overloads with their blocks"
    ])
  })

  it("asks each program what a file they share binds", () => {
    const shared = parsed(memory('import { get } from "./Get"', "export const store: Store = { get }"))
    const plain = parsed({ [getFile]: "export const get = (id: number, version: number) => id + version" })
    expect(refusals({ ...shared, ...plain })).toEqual([])
    expect(refusals({ ...shared, ...parsed(suppliedGet) })).toEqual(undocumented)
    expect(refusals({ ...shared, ...plain })).toEqual([])
  })

  it("reads a second parse of a path on its own", () => {
    expect(refusals(parsed(memory("export const store = {}")))).toEqual([])
    expect(refusals(parsed(memory(dualImport, `export const store: Store = { get: dual${call} }`)))).toEqual(
      undocumented
    )
  })
})
