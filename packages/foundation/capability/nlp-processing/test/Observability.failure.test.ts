/**
 * An exported tool call that cannot decode its arguments is refused, and its span says so: `app.outcome` Refused
 * and the failure's type.
 *
 * @packageDocumentation
 */

import { describe, it } from "@effect/vitest"
import { deepStrictEqual, strictEqual } from "@effect/vitest/utils"
import * as A from "effect/Array"
import type * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as S from "effect/Schema"
import type * as Tool from "effect/ai/Tool"

import { NlpToolkit } from "@beep/nlp-processing/Tools/NlpToolkit"
import type { ExportedToolError } from "@beep/nlp-processing/Tools/ToolExport"
import { exportTools } from "@beep/nlp-processing/Tools/ToolExport"

import { attributesNamed, recordSpans } from "./support/SpanRecorder.ts"
import { $T } from "./support/identity.ts"

class HandlerReached extends S.TaggedError<HandlerReached, { readonly brand: unique symbol }>($T.id("HandlerReached"))(
  "HandlerReached",
  {}
) {}

const unused = () => Effect.die(HandlerReached.make({}))

const UnusedHandlers = NlpToolkit.toLayer({
  Analyze: unused,
  BagOfWords: unused,
  BowCosineSimilarity: unused,
  ChunkBySentences: unused,
  CorpusStats: unused,
  CreateCorpus: unused,
  DeleteCorpus: unused,
  DocumentStats: unused,
  ExtractEntities: unused,
  ExtractKeywords: unused,
  LearnCorpus: unused,
  LearnCustomEntities: unused,
  NGrams: unused,
  Paragraphize: unused,
  PhoneticMatch: unused,
  QueryCorpus: unused,
  RankByRelevance: unused,
  RemoveStopWords: unused,
  Sentences: unused,
  Stem: unused,
  TextSimilarity: unused,
  Tokenize: unused,
  TransformText: unused,
  TverskySimilarity: unused,
  WordCount: unused
})

describe("@beep/nlp-processing exported tool failures", () => {
  it.layer(UnusedHandlers, { timeout: "30 seconds" })("a refused call", (it) => {
    it.effect(
      "an exported tool call that fails to decode its arguments ends Refused on its span",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        ExportedToolError | Cause.NoSuchElementError,
        Tool.HandlersFor<typeof NlpToolkit.tools>
      > {
        const tools = yield* exportTools
        const found = A.findFirst(tools, (tool) => tool.name === "Tokenize")
        const tokenize = yield* Effect.fromOption(found)
        const recorded = yield* recordSpans(tokenize.handle([42, 42, 42]))
        const refused = yield* recorded.exit.pipe(Exit.findErrorOption, Effect.fromOption)
        strictEqual(refused.toolName, "Tokenize")
        deepStrictEqual(
          A.map(attributesNamed({ spans: recorded.spans, name: "ToolExport.handle" }), (attributes) => [
            attributes["app.outcome"],
            attributes["error.type"]
          ]),
          [["Refused", "ExportedToolError"]]
        )
      })
    )
  })
})
