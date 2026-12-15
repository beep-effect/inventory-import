import { describe, it } from "@effect/vitest"
import { assertFalse, assertTrue, strictEqual } from "@effect/vitest/utils"
import * as A from "effect/Array"
import type * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as R from "effect/Record"
import * as Stream from "effect/Stream"
import type * as AiError from "effect/ai/AiError"
import type * as Tool from "effect/ai/Tool"

import { StreamingToolkit } from "@beep/nlp-mcp/StreamingTools"
import { NlpToolkit, NlpTools } from "@beep/nlp-processing/Tools/NlpToolkit"
import { WinkNlpToolkitLive } from "@beep/wink/WinkTools"

type NlpToolkitTools = typeof NlpToolkit.tools

/** What a call of the NLP toolkit here can fail with: the call itself, or a stream that gave no result. */
type CallFailure =
  | AiError.AiError
  | Cause.NoSuchElementError
  | Tool.HandlerError<NlpToolkitTools[keyof NlpToolkitTools]>

const firstResultOf = Effect.fnUntraced(function* (call: {
  readonly name: keyof NlpToolkitTools
  readonly text: string
}): Effect.fn.Return<
  Tool.HandlerResult<NlpToolkitTools[keyof NlpToolkitTools]>,
  CallFailure,
  Tool.HandlersFor<NlpToolkitTools>
> {
  const toolkit = yield* NlpToolkit
  const stream = yield* toolkit.handle(call.name, { text: call.text })
  const results = yield* Stream.runCollect(stream)
  return yield* Effect.fromOption(A.head(results))
})

describe("nlp-mcp tool surface", () => {
  it("mounts the full @beep/nlp-processing NlpToolkit", () => {
    const names = A.map(NlpTools, (tool) => tool.name)
    strictEqual(A.length(names), 25)
    strictEqual(A.length(A.dedupe(names)), A.length(names))
    strictEqual(A.length(R.keys(NlpToolkit.tools)), 25)
    assertTrue(A.contains(names, "Tokenize"))
  })

  it("exposes a combined 42-tool surface across both mounted toolkits", () => {
    const nlpNames = R.keys(NlpToolkit.tools)
    const streamingNames = R.keys(StreamingToolkit.tools)
    const merged = A.appendAll(nlpNames, streamingNames)

    strictEqual(A.length(streamingNames), 17)
    strictEqual(A.length(merged), 42, "makeServerLayer mounts both toolkits")
    strictEqual(A.length(A.dedupe(merged)), 42, "NLP and streaming tool names must be disjoint")
    assertTrue(A.contains(merged, "Tokenize"), "NLP toolkit tool must be present")
    assertTrue(A.contains(merged, "stream_read_lines"), "streaming toolkit tool must be present")
  })
})

describe("nlp-mcp wink-backed handlers", () => {
  it.layer(WinkNlpToolkitLive, { timeout: "30 seconds" })("via the mounted toolkit", (it) => {
    it.effect(
      "Tokenize resolves through the wink handler layer",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, CallFailure, Tool.HandlersFor<NlpToolkitTools>> {
        const first = yield* firstResultOf({ name: "Tokenize", text: "Hello world." })
        assertFalse(first.isFailure)
      })
    )

    it.effect(
      "WordCount resolves through the wink handler layer",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, CallFailure, Tool.HandlersFor<NlpToolkitTools>> {
        const first = yield* firstResultOf({ name: "WordCount", text: "Hello brave new world." })
        assertFalse(first.isFailure)
      })
    )

    it.effect(
      "Stem resolves through the wink handler layer",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, CallFailure, Tool.HandlersFor<NlpToolkitTools>> {
        const first = yield* firstResultOf({ name: "Stem", text: "running runners ran" })
        assertFalse(first.isFailure)
      })
    )

    it.effect(
      "BagOfWords encodes its nested AiNGram array through the wink handler layer",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, CallFailure, Tool.HandlersFor<NlpToolkitTools>> {
        const first = yield* firstResultOf({ name: "BagOfWords", text: "the cat sat on the mat" })
        assertFalse(first.isFailure)
      })
    )

    it.effect(
      "Analyze encodes its nested AiAnalysis token array through the wink handler layer",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, CallFailure, Tool.HandlersFor<NlpToolkitTools>> {
        const first = yield* firstResultOf({ name: "Analyze", text: "The quick brown fox. It was fast." })
        assertFalse(first.isFailure)
      })
    )
  })
})
