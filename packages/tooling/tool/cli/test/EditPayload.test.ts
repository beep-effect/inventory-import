/**
 * The files an edit payload names: Claude and Junie name one, a patch names each updated or added file, and a payload
 * that names none is left as it arrived. Cursor reads the answer back as one JSON reply it can keep.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as O from "effect/Option"
import * as Str from "effect/String"

import { UnknownValue } from "@beep/schema/Wire"

import {
  CursorEditReply,
  cursorContextLimit,
  cursorDeliveryOf,
  cursorReplyOf,
  payloadsOf
} from "../src/commands/Hook/EditPayload.schema.ts"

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

  it("reads the file Cursor's postToolUse names for its Write tool", () => {
    const written = { tool_name: "Write", tool_input: { file_path: "src/one.ts", content: "x" }, tool_output: "{}" }
    expect(payloadsOf(jsonText(written))).toEqual([claude("src/one.ts")])
  })

  it("returns a payload that names no file, and one that is not JSON", () => {
    const command = jsonText({ tool_input: { command: "ls" } })
    expect(payloadsOf(command)).toEqual([command])
    expect(payloadsOf("{")).toEqual(["{"])
    expect(payloadsOf("{}")).toEqual(["{}"])
  })
})

describe("the reply Cursor reads", () => {
  const contextOf = (reply: O.Option<string>): O.Option<string> =>
    reply.pipe(
      O.flatMap(CursorEditReply.FromJson.decodeOption),
      O.map((decoded) => decoded.additional_context)
    )

  it("says every file's words in one reply, past a blank line each", () => {
    expect(contextOf(cursorReplyOf(["one refused", "two hinted"]))).toEqual(O.some("one refused\n\ntwo hinted"))
  })

  it("says nothing when no file said anything", () => {
    expect(cursorReplyOf([])).toEqual(O.none())
  })

  it("credits only whole replies before the cut, counting silent files and the separator", () => {
    const first = Str.repeat(cursorContextLimit - 3)("x")
    const exact = cursorDeliveryOf([O.none(), O.some(first), O.some("y"), O.some("later")])
    expect(contextOf(exact.line)).toEqual(O.some(`${first}\n\ny`))
    expect(exact.complete).toBe(3)
    const clipped = cursorDeliveryOf([O.some(first), O.none(), O.some("yz"), O.some("later")])
    expect(clipped.line).toEqual(exact.line)
    expect(clipped.complete).toBe(2)
    expect(cursorDeliveryOf([O.some(Str.repeat(cursorContextLimit + 1)("z"))]).complete).toBe(0)
  })

  it("cuts the words to what Cursor keeps", () => {
    const long = Str.repeat(cursorContextLimit + 5)("x")
    expect(O.map(contextOf(cursorReplyOf([long])), Str.length)).toEqual(O.some(cursorContextLimit))
  })
})
