/**
 * Source positions with independent reported extraction observations.
 *
 * **Details**
 *
 * An extraction observation sits beside the anchor and can never alter it; a missing measurement keeps its stated
 * reason instead of becoming a score.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"
import * as Str from "effect/String"

import type { AbsenceReason } from "@beep/schema/Signal"
import { makeSignal } from "@beep/schema/Signal"
import { TextAnchor } from "@beep/text/TextAnchor"

import { ReportedConfidence } from "./Confidence.schema.ts"
import { $I } from "./internal/identity.ts"

/**
 * Reported extraction confidence or an explicit absence reason.
 *
 * **Example** (Keeping an unassessed extraction absent)
 *
 * ```ts
 * import { ExtractorConfidence } from "@beep/epistemics/EvidencePosition"
 *
 * ExtractorConfidence.cases.Absent.make({ reason: "not-assessed" })._tag // => "Absent"
 * ```
 *
 * @see {@link ExtractorConfidence.Encoded} for the input alternatives `Present.Encoded` and `Absent.Encoded`
 * @see {@link ReportedConfidence} for the value carried when confidence is present
 * @category models
 */
export const ExtractorConfidence = makeSignal(ReportedConfidence).pipe(
  $I.annotate("ExtractorConfidence", {
    description: "Reported extraction confidence or an explicit absence reason."
  })
)

export type ExtractorConfidence = typeof ExtractorConfidence.Type

export declare namespace ExtractorConfidence {
  /**
   * A reported extraction confidence.
   *
   * @category models
   */
  export type Present = Extract<ExtractorConfidence, { readonly _tag: "Present" }>
  /**
   * The wire representation of the `Present` case of `ExtractorConfidence` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Present {
    /**
     * Encoded representation of {@link ExtractorConfidence.Present}.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Present"
      readonly value: ReportedConfidence.Encoded
    }
  }
  /**
   * An absent extraction confidence with its stated reason.
   *
   * @category models
   */
  export type Absent = Extract<ExtractorConfidence, { readonly _tag: "Absent" }>
  /**
   * The wire representation of the `Absent` case of `ExtractorConfidence` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Absent {
    /**
     * Encoded representation of {@link ExtractorConfidence.Absent}.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Absent"
      readonly reason: AbsenceReason
    }
  }
  /**
   * Encoded representation of {@link ExtractorConfidence}.
   *
   * @see {@link ExtractorConfidence} for the schema that distinguishes the cases `Present.Encoded` and `Absent.Encoded`
   * @category models
   */
  export type Encoded = Present.Encoded | Absent.Encoded
}

/**
 * Versioned text anchor and independent extraction observation.
 *
 * **Details**
 *
 * An evidence quote fits within one 65,536-code-unit page; a longer quote is refused with "Expected at most 65,536
 * UTF-16 code units."
 *
 * **Example** (Representing source evidence without a model score)
 *
 * ```ts
 * import { EvidencePosition, ExtractorConfidence } from "@beep/epistemics/EvidencePosition"
 * import { TextAnchor } from "@beep/text/TextAnchor"
 * import * as S from "effect/Schema"
 *
 * const position = EvidencePosition.make({
 *   position: TextAnchor.make({ startChar: S.Natural.make(0), endChar: S.Natural.make(4), quote: "fact" }),
 *   extractorConfidence: ExtractorConfidence.cases.Absent.make({ reason: "not-assessed" })
 * })
 * position.version // => "evidence-position/v2"
 * ```
 *
 * @see {@link EvidencePosition.Encoded} for fields such as `version` and `position`
 * @category models
 */
export class EvidencePosition extends S.Opaque<EvidencePosition, { readonly brand: unique symbol }>()(
  S.Struct({
    // literal-case: a stored format version marker, written as the stored evidence rows hold it
    version: S.tag("evidence-position/v2"),
    position: TextAnchor.check(
      S.makeFilter(
        (anchor: TextAnchor) =>
          Str.length(anchor.quote) <= 65_536 ? undefined : "Expected at most 65,536 UTF-16 code units.",
        { description: "An evidence quote fits within one 65,536-code-unit page." }
      )
    ).pipe(S.annotateKey({ description: "The exact text anchor of the evidence." })),
    extractorConfidence: ExtractorConfidence.pipe(
      S.annotateKey({ description: "The extraction observation, independent of the anchor." })
    )
  }).pipe(
    $I.annotate("EvidencePosition", {
      description: "Versioned text anchor and independent extraction observation."
    })
  )
) {}

export declare namespace EvidencePosition {
  /**
   * Encoded representation of {@link EvidencePosition}.
   *
   * @see {@link EvidencePosition} for the schema that checks fields such as `version` and `position`
   * @category models
   */
  export interface Encoded {
    readonly version: "evidence-position/v2"
    readonly position: TextAnchor.Encoded
    readonly extractorConfidence: ExtractorConfidence.Encoded
  }
}
