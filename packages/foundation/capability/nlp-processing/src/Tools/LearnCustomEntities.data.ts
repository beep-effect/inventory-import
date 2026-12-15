/**
 * The `LearnCustomEntities` tool: learns custom entity patterns written as bracket-string elements.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import * as S from "effect/Schema"
import * as Tool from "effect/ai/Tool"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { MarkRange } from "../Core/Pattern.schema.ts"
import { $I } from "../internal/identity.ts"
import { AiToolError } from "./_schemas.schema.ts"

// literal-case: the merge modes an AI tool caller sends, as the tool's published JSON Schema names them
const LearnCustomEntitiesMode = LiteralKit(["append", "replace"]).pipe(
  $I.annotate("LearnCustomEntitiesMode", {
    description: "How learned custom entities are merged into the current engine state."
  })
)

class LearnCustomEntitiesDefinition extends S.Opaque<
  LearnCustomEntitiesDefinition,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    mark: S.optionalKey(MarkRange).annotateKey({
      description: "Optional [start, end] mark range over matched pattern tokens"
    }),
    name: S.String.check(S.isMinLength(1)).annotateKey({
      description: "Custom entity type label such as PERSON_NAME or MONEY_AMOUNT"
    }),
    patterns: S.NonEmptyArray(S.String).annotateKey({
      description: "Ordered bracket-string pattern elements such as [PROPN], [PROPN]"
    })
  }).pipe(
    $I.annotate("LearnCustomEntitiesDefinition", {
      description: "One custom entity definition consisting of a name and bracket-string patterns."
    })
  )
) {}

class LearnCustomEntitiesParameters extends S.Opaque<
  LearnCustomEntitiesParameters,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    entities: S.NonEmptyArray(LearnCustomEntitiesDefinition).annotateKey({
      description: "One or more custom entity definitions to learn"
    }),
    groupName: S.optionalKey(S.String.check(S.isMinLength(1))).annotateKey({
      description: "Logical group name for this custom entity set. Defaults to custom-entities."
    }),
    mode: S.optionalKey(LearnCustomEntitiesMode).annotateKey({
      description: "append merges with existing learned entities; replace overwrites them."
    })
  }).pipe(
    $I.annotate("LearnCustomEntitiesParameters", {
      description: "Inputs required to learn custom bracket-string entity patterns into the wink engine."
    })
  )
) {}

class LearnCustomEntitiesSuccess extends S.Opaque<LearnCustomEntitiesSuccess, { readonly brand: unique symbol }>()(
  S.Struct({
    entityNames: S.Array(S.String).annotateKey({ description: "Names of the entities learned" }),
    groupName: S.String.annotateKey({ description: "The group the entities were learned into" }),
    learnedEntityCount: S.Natural.annotateKey({ description: "Number of entities learned by this call" }),
    mode: LearnCustomEntitiesMode.annotateKey({ description: "How the entities were merged" }),
    totalEntityCount: S.Natural.annotateKey({ description: "Number of custom entities the engine now holds" })
  }).pipe(
    $I.annotate("LearnCustomEntitiesSuccess", {
      description: "Learning result summary for custom entity definitions."
    })
  )
) {}

/**
 * The agent-facing tool contract for learning custom entity patterns that augment built-in entity extraction.
 *
 * **When to use**
 *
 * Before `ExtractEntities`, when a domain needs bracket-token patterns such as `[PROPN]`, `[CARDINAL]`, or `[$]` to
 * identify custom labels.
 *
 * @category constants
 */
export const LearnCustomEntities = Tool.make("LearnCustomEntities", {
  description: "Learn custom entity patterns using bracket-string elements such as [PROPN], [CARDINAL], or [$].",
  failure: AiToolError,
  failureMode: "return",
  parameters: LearnCustomEntitiesParameters,
  success: S.toEncoded(LearnCustomEntitiesSuccess)
}).annotateMerge(
  Context.make(Tool.Readonly, false).pipe(
    Context.add(Tool.Destructive, false),
    Context.add(Tool.Idempotent, false),
    Context.add(Tool.OpenWorld, false)
  )
)
