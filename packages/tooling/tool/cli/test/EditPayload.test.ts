/**
 * The files an edit payload names: Claude and Junie name one, a patch names each updated or added file, and a payload
 * that names none is left as it arrived.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as O from "effect/Option"

import { UnknownValue } from "@beep/schema/Wire"

import { payloadsOf } from "../src/commands/Hook/EditPayload.schema.ts"

const jsonText = (value: unknown): string => O.getOrElse(UnknownValue.FromJson.encodeOption(value), () => "")

const claude = (file_path: string): string => jsonText({ tool_input: { file_path } })

const patch = `*** Begin Patch
*** Update File: src/one.ts
@@
-a
+b
*** Add File: src/two.ts
+c
*** Delete File: src/gone.ts
*** Update File: src/one.ts
*** End Patch
`

describe("the payloads an edit hook reads", () => {
  it("reads the file Claude or Junie names", () => {
    expect(payloadsOf(jsonText({ tool_input: { file_path: "src/one.ts", content: "x" } }))).toEqual([
      claude("src/one.ts")
    ])
  })

  it("reads each file a Codex patch updates or adds, once, and skips a delete", () => {
    expect(payloadsOf(jsonText({ tool_input: { command: patch } }))).toEqual([
      claude("src/one.ts"),
      claude("src/two.ts")
    ])
  })

  it("reads a Junie patch on tool_input.patch and on tool_input itself", () => {
    expect(payloadsOf(jsonText({ tool_input: { patch } }))).toEqual([claude("src/one.ts"), claude("src/two.ts")])
    expect(payloadsOf(jsonText({ tool_input: patch }))).toEqual([claude("src/one.ts"), claude("src/two.ts")])
  })

  it("reads the file Grok's toolInput names", () => {
    expect(payloadsOf(jsonText({ toolInput: { filePath: "src/one.ts" } }))).toEqual([claude("src/one.ts")])
    expect(payloadsOf(jsonText({ toolInput: { path: " src/two.ts " } }))).toEqual([claude("src/two.ts")])
  })

  it("reads the file Cursor names at the top", () => {
    expect(payloadsOf(jsonText({ file_path: "src/one.ts", edits: [] }))).toEqual([claude("src/one.ts")])
    expect(payloadsOf(jsonText({ filePath: "src/two.ts" }))).toEqual([claude("src/two.ts")])
  })

  it("returns a payload that names no file, and one that is not JSON", () => {
    const command = jsonText({ tool_input: { command: "ls" } })
    expect(payloadsOf(command)).toEqual([command])
    expect(payloadsOf("{")).toEqual(["{"])
    expect(payloadsOf("{}")).toEqual(["{}"])
  })
})
