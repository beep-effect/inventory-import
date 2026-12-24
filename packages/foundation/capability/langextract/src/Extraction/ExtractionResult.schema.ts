/**
 * Extraction result over the verified handoff.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { ExtractionHandoff } from "../Handoff/HandoffModel.schema.ts"
import { $I } from "../internal/identity.ts"
import { LangExtractDiagnostics } from "./ExtractionModel.schema.ts"

/**
 * Verified annotation handoff and extraction counts.
 *
 * **Example** (Read a result's candidate count)
 *
 * ```ts
 * import type { LangExtractResult } from "@beep/langextract/Extraction/ExtractionResult"
 *
 * const count = (result: LangExtractResult) => result.handoff.candidateCount
 * typeof count // => "function"
 * ```
 *
 * @see {@link LangExtractResult.Encoded} for the `handoff` and `diagnostics` fields
 * @category models
 */
export class LangExtractResult extends S.Opaque<LangExtractResult, { readonly brand: unique symbol }>()(
  S.Struct({ handoff: ExtractionHandoff, diagnostics: LangExtractDiagnostics }).pipe(
    $I.annotate("LangExtractResult", { description: "Verified annotation handoff and extraction counts." })
  )
) {}

export declare namespace LangExtractResult {
  /**
   * Encoded representation of {@link LangExtractResult}.
   *
   * @see {@link LangExtractResult} for the schema that checks the `handoff` and `diagnostics` fields
   * @category models
   */
  export interface Encoded {
    readonly handoff: ExtractionHandoff.Encoded
    readonly diagnostics: LangExtractDiagnostics.Encoded
  }
}
