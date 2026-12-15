/**
 * The `NGrams` tool: a text's character n-grams in bag, edge or set mode, ranked deterministically.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import * as S from "effect/Schema"
import * as Tool from "effect/ai/Tool"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../internal/identity.ts"
import { PosInt } from "../internal/posInt.ts"
import { AiNGram, AiToolError } from "./_schemas.schema.ts"

// literal-case: the generation modes an AI tool caller sends, as the tool's published JSON Schema names them
const NGramsMode = LiteralKit(["bag", "edge", "set"]).pipe(
  $I.annotate("NGramsMode", { description: "Character n-gram generation mode." })
)

class NGramsParameters extends S.Opaque<NGramsParameters, { readonly brand: unique symbol }>()(
  S.Struct({
    mode: S.optionalKey(NGramsMode).annotateKey({
      description: "Generation mode: bag counts all n-grams, edge uses edge n-grams, set keeps unique n-grams."
    }),
    size: PosInt.annotateKey({
      description: "N-gram size such as 2 for bigrams or 3 for trigrams",
      examples: [PosInt.make(3)]
    }),
    text: S.String.annotateKey({
      description: "Input text used to generate n-grams",
      examples: ["internationalization"]
    }),
    topN: S.optionalKey(PosInt).annotateKey({
      description: "Maximum n-gram entries to return after sorting by count descending then value ascending."
    })
  }).pipe(
    $I.annotate("NGramsParameters", {
      description: "Inputs required to extract deterministic character n-grams from text."
    })
  )
) {}

class NGramsSuccess extends S.Opaque<NGramsSuccess, { readonly brand: unique symbol }>()(
  S.Struct({
    mode: NGramsMode.annotateKey({ description: "The mode the n-grams were generated in" }),
    ngrams: S.Array(AiNGram).annotateKey({ description: "The n-grams with their counts" }),
    size: PosInt.annotateKey({ description: "The n-gram size" }),
    totalNGrams: S.Natural.annotateKey({ description: "Number of n-grams generated" }),
    uniqueNGrams: S.Natural.annotateKey({ description: "Number of distinct n-grams" })
  }).pipe(
    $I.annotate("NGramsSuccess", {
      description: "Extracted n-gram entries and summary counts for the selected mode."
    })
  )
) {}

/**
 * The agent-facing tool contract for extracting fixed-size character n-grams from text.
 *
 * **When to use**
 *
 * When a workflow needs repeatable shingles, top-frequency n-grams, or bag-style n-gram features for downstream
 * matching.
 *
 * @category constants
 */
export const NGrams = Tool.make("NGrams", {
  description: "Extract character n-grams from text using bag, edge, or set mode with deterministic ranking.",
  failure: AiToolError,
  failureMode: "return",
  parameters: NGramsParameters,
  success: S.toEncoded(NGramsSuccess)
}).annotateMerge(
  Context.make(Tool.Readonly, true).pipe(
    Context.add(Tool.Destructive, false),
    Context.add(Tool.Idempotent, true),
    Context.add(Tool.OpenWorld, false)
  )
)
