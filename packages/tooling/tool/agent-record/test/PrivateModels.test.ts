/**
 * Which lines of a Claude Code transcript name a private model. Every line here is invented.
 *
 * @packageDocumentation
 */

import { describe, it } from "@effect/vitest"
import { assertNone, assertSome, assertTrue, deepStrictEqual, strictEqual } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { PrivateModelList } from "../src/PrivateModelList.schema.ts"
import { namesPrivateModel, runsPrivately, settledLength } from "../src/PrivateModels.rules.ts"
import { modelLine, privateModels } from "./support/ModelLines.fixture.ts"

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
/** Lines that hold such a name in other places: a tool's answer, typed words and a name further in. */
const others = [
  toolAnswer,
  '{"type":"user","toolUseResult":{"type":"api-request","params":{"model":"private/one"}}}\n',
  '{"type":"user","message":{"content":"use private/one"}}\n',
  '{"type":"assistant","message":{"model":"example-model","content":[{"type":"text","text":"private/one"}]}}\n',
  '{"type":"assistant","message":{"model":"example-private/one","content":[]}}\n'
]

describe("the lines that name a private model", () => {
  it("knows a private model by any one of the harness's own lines", () => {
    for (const mark of [marks.request, marks.identity, marks.asked, marks.answered]) {
      assertTrue(namesPrivateModel({ lines: typed + ordinary + mark, models: privateModels }))
      assertSome(runsPrivately({ lines: typed + mark + ordinary, models: privateModels }), true)
    }
  })

  it("takes no such name from a tool's answer or from words", () => {
    deepStrictEqual(
      A.filter(others, (line) => namesPrivateModel({ lines: typed + line, models: privateModels })),
      []
    )
  })

  it("knows a private model by a line of the harness that was cut off, and not by words cut off", () => {
    const isPrivateWhenCut = (line: string) =>
      namesPrivateModel({ lines: typed + Str.slice(0, -4)(line), models: privateModels })
    deepStrictEqual(A.map([marks.request, marks.identity, marks.asked, marks.answered], isPrivateWhenCut), [
      true,
      true,
      true,
      true
    ])
    // What a tool gave back beside its answer is no text, and nobody can tell it from the harness's own keys then.
    const words = A.filter(others, (line) => !Str.includes("toolUseResult")(line))
    deepStrictEqual(A.filter(words, isPrivateWhenCut), [])
    // A cut line never shows that a session is ordinary.
    assertNone(runsPrivately({ lines: typed + Str.slice(0, -4)(ordinary), models: privateModels }))
  })

  it.effect(
    "compares the beginnings on the list without case and the spaces around them, and refuses a blank one",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const models = yield* PrivateModelList.FromJson.decodeEffect('{"prefixes":[" Private/ "]}')
      deepStrictEqual(models.prefixes, ["private/"])
      assertTrue(namesPrivateModel({ lines: modelLine("PRIVATE/One"), models }))
      assertTrue(namesPrivateModel({ lines: marks.asked, models }))
      const blank = yield* PrivateModelList.FromJson.decodeEffect('{"prefixes":[" "]}').pipe(Effect.option)
      assertNone(blank)
    })
  )

  it("knows a private model by any beginning on the list, and none where the list is empty", () => {
    const listed = PrivateModelList.make({ prefixes: ["other/", "private/"] })
    const empty = PrivateModelList.make({ prefixes: [] })
    for (const lines of [marks.asked, modelLine("other/two")]) {
      assertTrue(namesPrivateModel({ lines, models: listed }))
      assertSome(runsPrivately({ lines, models: empty }), false)
    }
  })

  it("says nothing of lines that name no model, and holds one private model against all the others", () => {
    assertSome(runsPrivately({ lines: typed + toolAnswer + ordinary, models: privateModels }), false)
    assertSome(runsPrivately({ lines: typed + ordinary + typed + marks.request, models: privateModels }), true)
    assertNone(runsPrivately({ lines: "", models: privateModels }))
    assertNone(runsPrivately({ lines: typed + toolAnswer, models: privateModels }))
    // The harness writes some answers itself, before any model has spoken.
    const own = '{"type":"assistant","message":{"model":"<synthetic>","content":[]}}\n'
    assertNone(runsPrivately({ lines: typed + own, models: privateModels }))
    assertSome(runsPrivately({ lines: typed + own + marks.asked, models: privateModels }), true)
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
