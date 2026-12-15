/**
 * The `ExtractEntities` tool: the named entities of a text, built-in and optionally learned custom ones.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import * as S from "effect/Schema"
import * as Tool from "effect/ai/Tool"

import { $I } from "../internal/identity.ts"
import { AiEntity, AiToolError } from "./_schemas.schema.ts"

class ExtractEntitiesParameters extends S.Opaque<ExtractEntitiesParameters, { readonly brand: unique symbol }>()(
  S.Struct({
    includeCustom: S.optionalKey(S.Boolean).annotateKey({
      default: true,
      description: "Include custom entities learned via LearnCustomEntities (default: true)"
    }),
    text: S.String.annotateKey({
      description: "The text to analyze for entities",
      examples: ["Email john@example.com by 2026-01-15. Budget is $1200 for New York."]
    })
  }).pipe(
    $I.annotate("ExtractEntitiesParameters", {
      description: "Inputs required to extract built-in and optional custom entities from text."
    })
  )
) {}

class ExtractEntitiesSuccess extends S.Opaque<ExtractEntitiesSuccess, { readonly brand: unique symbol }>()(
  S.Struct({
    allEntities: S.Array(AiEntity).annotateKey({ description: "Combined built-in and custom entity matches" }),
    allEntityCount: S.Natural.annotateKey({ description: "Number of combined entity matches" }),
    customEntities: S.Array(AiEntity).annotateKey({ description: "Custom learned entity matches" }),
    customEntityCount: S.Natural.annotateKey({ description: "Number of custom entity matches" }),
    customEntityTypes: S.Array(S.String).annotateKey({ description: "Distinct custom entity type labels" }),
    entities: S.Array(AiEntity).annotateKey({ description: "Built-in entity matches" }),
    entityCount: S.Natural.annotateKey({ description: "Number of built-in entity matches" }),
    entityTypes: S.Array(S.String).annotateKey({ description: "Distinct built-in entity type labels" })
  }).pipe(
    $I.annotate("ExtractEntitiesSuccess", {
      description: "Entity extraction result including built-in entities and optional learned custom entities."
    })
  )
) {}

/**
 * The agent-facing tool contract for extracting built-in and custom named entities from text.
 *
 * **When to use**
 *
 * When a caller needs entity values, entity types, token boundaries, and character offsets for dates, money, emails,
 * URLs, or learned custom patterns.
 *
 * @category constants
 */
export const ExtractEntities = Tool.make("ExtractEntities", {
  description: "Extract named entities from text, including optional learned custom entities.",
  failure: AiToolError,
  failureMode: "return",
  parameters: ExtractEntitiesParameters,
  success: S.toEncoded(ExtractEntitiesSuccess)
}).annotateMerge(
  Context.make(Tool.Readonly, true).pipe(
    Context.add(Tool.Destructive, false),
    Context.add(Tool.Idempotent, true),
    Context.add(Tool.OpenWorld, false)
  )
)
