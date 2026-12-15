import { describe, it } from "@effect/vitest"
import { assertFalse, assertTrue, strictEqual } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"
import type * as Tool from "effect/ai/Tool"

import type { NlpToolkit } from "@beep/nlp-processing/Tools/NlpToolkit"
import { Paragraphize } from "@beep/nlp-processing/Tools/Paragraphize"
import { RemoveStopWords } from "@beep/nlp-processing/Tools/RemoveStopWords"
import { Stem } from "@beep/nlp-processing/Tools/Stem"
import { WordCount } from "@beep/nlp-processing/Tools/WordCount"
import { WinkNlpToolkitLive } from "@beep/wink/WinkTools"

import type { RunToolError } from "./support/runTool.ts"
import { runTool } from "./support/runTool.ts"

type ToolkitHandlers = Tool.HandlersFor<typeof NlpToolkit.tools>

describe("Adjunct-parity NLP tools", () => {
  it.layer(WinkNlpToolkitLive, { timeout: "30 seconds" })("WordCount counts word-like tokens", (it) => {
    it.effect(
      "WordCount counts word-like tokens",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, RunToolError | S.SchemaError, ToolkitHandlers> {
        const first = yield* runTool({ name: "WordCount", params: { text: "Hello brave new world." } })
        assertFalse(first.isFailure)
        const success = yield* S.decodeUnknownEffect(WordCount.successSchema)(first.encodedResult)
        strictEqual(success.wordCount, 4)
      })
    )
  })

  it.layer(WinkNlpToolkitLive, { timeout: "30 seconds" })("RemoveStopWords drops at least one stop word", (it) => {
    it.effect(
      "RemoveStopWords drops at least one stop word",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, RunToolError | S.SchemaError, ToolkitHandlers> {
        const first = yield* runTool({
          name: "RemoveStopWords",
          params: { text: "the quick brown fox jumps over the lazy dog" }
        })
        assertFalse(first.isFailure)
        const success = yield* S.decodeUnknownEffect(RemoveStopWords.successSchema)(first.encodedResult)
        assertTrue(success.removedCount >= 1)
      })
    )
  })

  it.layer(WinkNlpToolkitLive, { timeout: "30 seconds" })("Paragraphize splits on blank-line boundaries", (it) => {
    it.effect(
      "Paragraphize splits on blank-line boundaries",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, RunToolError | S.SchemaError, ToolkitHandlers> {
        const first = yield* runTool({ name: "Paragraphize", params: { text: "A.\n\nB." } })
        assertFalse(first.isFailure)
        const success = yield* S.decodeUnknownEffect(Paragraphize.successSchema)(first.encodedResult)
        strictEqual(success.count, 2)
      })
    )
  })

  it.layer(WinkNlpToolkitLive, { timeout: "30 seconds" })("Stem returns a stem for each word token", (it) => {
    it.effect(
      "Stem returns a stem for each word token",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, RunToolError | S.SchemaError, ToolkitHandlers> {
        const first = yield* runTool({ name: "Stem", params: { text: "running runners ran" } })
        assertFalse(first.isFailure)
        const success = yield* S.decodeUnknownEffect(Stem.successSchema)(first.encodedResult)
        strictEqual(success.count, 3)
        strictEqual(A.length(success.stems), 3)
      })
    )
  })
})
