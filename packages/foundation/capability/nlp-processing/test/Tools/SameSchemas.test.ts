/**
 * Every NLP tool publishes a shared model under the shared model's own JSON Schema, spans as `Position`, and the
 * four hints its kind of work asks for.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Combiner from "effect/Combiner"
import * as Context from "effect/Context"
import { pipe } from "effect/Function"
import type * as JsonSchema from "effect/JsonSchema"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Tool from "effect/ai/Tool"

import { MarkRange } from "@beep/nlp-processing/Core/Pattern"
import { BM25Norm, PositiveNumber } from "@beep/nlp-processing/Core/Vectorization"
import { NlpToolkit } from "@beep/nlp-processing/Tools/NlpToolkit"
import * as Schemas from "@beep/nlp-processing/Tools/_schemas"
import { UnitInterval } from "@beep/schema/UnitInterval"
import { Position } from "@beep/text/OffsetUnit"

const stackSchemas: ReadonlyArray<S.Top> = [
  Schemas.AiPhoneticAlgorithm,
  Schemas.AiToken,
  Schemas.AiAnalysis,
  Schemas.AiSentence,
  Schemas.AiKeyword,
  Schemas.AiDocumentStats,
  Schemas.AiSentenceChunk,
  Schemas.AiRankedText,
  Schemas.AiEntity,
  Schemas.AiNGram,
  Schemas.AiPhoneticMatch,
  Schemas.AiCorpusConfig,
  Schemas.AiCorpusSummary,
  Schemas.AiCorpusRankedDocument,
  Schemas.AiCorpusIdf,
  Schemas.AiCorpusMatrixShape,
  Schemas.AiCorpusStats,
  Position,
  UnitInterval,
  BM25Norm,
  PositiveNumber,
  MarkRange
]

const stackDefinitions = pipe(
  stackSchemas,
  A.map((schema) => schema.pipe(S.toEncoded, S.toJsonSchemaDocument).definitions),
  R.makeReducerUnion<string, JsonSchema.JsonSchema>(Combiner.last<JsonSchema.JsonSchema>()).combineAll
)

// A tool's own schemas are named for the tool; the positive integer is a shared constraint, not a stack model.
const isToolLocal = (toolName: string) => (identifier: string) =>
  Str.startsWith(`@beep/nlp-processing/${toolName}`)(identifier) || identifier === "@beep/schema/PosInt"

const writeTools = ["CreateCorpus", "LearnCorpus", "LearnCustomEntities", "DeleteCorpus"]

describe("NLP tools publish the stack types they expose", () => {
  it.each(R.keys(NlpToolkit.tools))("%s publishes stack types by their own JSON Schema", (name) => {
    const tool: Tool.Any = NlpToolkit.tools[name]
    for (const schema of [tool.parametersSchema, tool.successSchema]) {
      const definitions = S.toJsonSchemaDocument(schema).definitions
      const shared = A.filter(R.keys(definitions), (identifier) => !isToolLocal(name)(identifier))
      for (const identifier of shared) {
        expect(R.has(stackDefinitions, identifier)).toBe(true)
        expect(definitions[identifier]).toEqual(stackDefinitions[identifier])
      }
    }
  })

  it("the tools that expose spans publish them as Position", () => {
    const withPosition = pipe(
      R.toEntries(NlpToolkit.tools),
      A.filter(([, tool]) => R.has(S.toJsonSchemaDocument(tool.successSchema).definitions, "@beep/text/Position")),
      A.map(([name]) => name)
    )
    expect(A.sort(withPosition, Str.Order)).toEqual(["Analyze", "ExtractEntities", "Sentences", "Tokenize"])
  })

  it.each(R.keys(NlpToolkit.tools))("%s carries the four hints", (name) => {
    const { annotations } = NlpToolkit.tools[name]
    const write = A.contains(writeTools, name)
    expect([
      Context.get(annotations, Tool.Readonly),
      Context.get(annotations, Tool.Destructive),
      Context.get(annotations, Tool.Idempotent),
      Context.get(annotations, Tool.OpenWorld)
    ]).toEqual([!write, name === "DeleteCorpus", !write, false])
  })
})
