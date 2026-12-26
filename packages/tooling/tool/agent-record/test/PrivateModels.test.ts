/**
 * Which lines of a Claude Code transcript name a private model. Every line here is invented.
 *
 * @packageDocumentation
 */

import { describe, it } from "@effect/vitest"
import { assertNone, assertSome, assertTrue, deepStrictEqual, strictEqual } from "@effect/vitest/utils"
import * as A from "effect/Array"

import { namesPrivateModel, runsPrivately, settledLength } from "../src/PrivateModels.rules.ts"
import { modelLine } from "./support/ModelLines.fixture.ts"

const typed = '{"type":"user","message":{"content":"go"}}\n'
const ordinary = '{"type":"assistant","message":{"model":"example-model","content":[]}}\n'
/** Each line in which the harness itself names a model. */
const marks = {
  request: '{"type":"api-request","params":{"model":"private/one"}}\n',
  identity: modelLine("private/one"),
  asked: '{"type":"assistant","requestedModel":"private/one","message":{"model":"one","content":[]}}\n',
  answered: '{"type":"assistant","message":{"model":"private/one","content":[]}}\n'
}
/** A tool's answer to the model, holding such a name. */
const toolAnswer =
  '{"type":"user","message":{"content":[{"type":"tool_result","content":"{\\"model\\":\\"private/one\\"}"}]}}\n'
/** Lines that hold such a name in other places: a tool's answer, typed words, a cut line and a name further in. */
const others = [
  toolAnswer,
  '{"type":"user","toolUseResult":{"type":"api-request","params":{"model":"private/one"}}}\n',
  '{"type":"user","message":{"content":"use private/one"}}\n',
  '{"type":"assistant","message":{"model":"example-model","content":[{"type":"text","text":"private/one"}]}}\n',
  '{"type":"assistant","message":{"model":"example-private/one","content":[]}}\n',
  '{"type":"api-request","params":{"model":"private/one"'
]

describe("the lines that name a private model", () => {
  it("knows a private model by any one of the harness's own lines", () => {
    for (const mark of [marks.request, marks.identity, marks.asked, marks.answered]) {
      assertTrue(namesPrivateModel(typed + ordinary + mark))
      assertSome(runsPrivately(typed + mark + ordinary), true)
    }
  })

  it("takes no such name from a tool's answer, from words, or from a line cut short", () => {
    deepStrictEqual(
      A.filter(others, (line) => namesPrivateModel(typed + line)),
      []
    )
  })

  it("says nothing of lines that name no model, and holds one private model against all the others", () => {
    assertSome(runsPrivately(typed + toolAnswer + ordinary), false)
    assertSome(runsPrivately(typed + ordinary + typed + marks.request), true)
    assertNone(runsPrivately(""))
    assertNone(runsPrivately(typed + toolAnswer))
    // The harness writes some answers itself, before any model has spoken.
    const own = '{"type":"assistant","message":{"model":"<synthetic>","content":[]}}\n'
    assertNone(runsPrivately(typed + own))
    assertSome(runsPrivately(typed + own + marks.asked), true)
  })

  it("settles lines up to the last answer of a model, or of a tool to one, and none that follow it", () => {
    const settled = (lines: string) => settledLength(new TextEncoder().encode(lines))
    const closing = '{"type":"system","subtype":"turn_duration"}\n'
    strictEqual(settled(typed + ordinary), typed.length + ordinary.length)
    strictEqual(settled(typed + ordinary + closing + typed), typed.length + ordinary.length)
    strictEqual(settled(toolAnswer + typed), toolAnswer.length)
    strictEqual(settled(typed), 0)
    strictEqual(settled(""), 0)
  })
})
