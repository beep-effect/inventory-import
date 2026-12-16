/**
 * The `PhoneticMatch` tool: compare two texts by the overlap of their phonetic encodings.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"
import * as Tool from "effect/ai/Tool"

import { PosInt } from "@beep/schema/PosInt"

import { $I } from "../internal/identity.ts"
import { readOnlyToolHints } from "../internal/toolHints.ts"
import { AiPhoneticAlgorithm, AiPhoneticMatch, AiToolError } from "./_schemas.schema.ts"

class PhoneticMatchParameters extends S.Opaque<PhoneticMatchParameters, { readonly brand: unique symbol }>()(
  S.Struct({
    algorithm: S.optionalKey(AiPhoneticAlgorithm).annotateKey({
      description: "Phonetic algorithm to apply (default: soundex)"
    }),
    minTokenLength: S.optionalKey(PosInt).annotateKey({
      description: "Ignore tokens shorter than this length before encoding (default: 2)"
    }),
    text1: S.String.annotateKey({
      description: "First text to compare phonetically",
      examples: ["Stephen Hawking"]
    }),
    text2: S.String.annotateKey({
      description: "Second text to compare phonetically",
      examples: ["Steven Hocking"]
    })
  }).pipe(
    $I.annotate("PhoneticMatchParameters", {
      description: "Inputs required to compare two texts by phonetic overlap."
    })
  )
) {}

/**
 * The agent-facing tool contract for comparing two texts by phonetic encodings.
 *
 * **When to use**
 *
 * For fuzzy name or phrase matching where spelling differences should still match similar-sounding tokens.
 *
 * @category constants
 */
export const PhoneticMatch = Tool.make("PhoneticMatch", {
  description: "Compute phonetic overlap between two texts using Soundex or phonetization.",
  failure: AiToolError,
  failureMode: "return",
  parameters: PhoneticMatchParameters,
  success: S.toEncoded(AiPhoneticMatch)
}).annotateMerge(readOnlyToolHints)
