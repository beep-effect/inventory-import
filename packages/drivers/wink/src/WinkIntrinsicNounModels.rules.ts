/**
 * Exact-form intrinsic lexical membership owned by the pinned wink driver: the work a query may spend, the request
 * that carries a raw form, the result it gives and the cost of one query.
 *
 * **Details**
 *
 * The query reads the exact form, never its lemma. Its work is reserved before the private lookup, and the caller
 * carries the remainder forward.
 *
 * @packageDocumentation
 */

import type * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

import type { WinkIntrinsicNounError } from "./WinkIntrinsicNoun.errors.ts"
import { $I } from "./internal/identity.ts"

/**
 * A remaining portion of the caller's existing bounded source allowance.
 *
 * **Example** (Bounding a remainder)
 *
 * ```ts
 * import { WinkIntrinsicSourceWork } from "@beep/wink/WinkIntrinsicNounModels"
 *
 * WinkIntrinsicSourceWork.make(262_144)
 * // => 262144
 * ```
 *
 * @see {@link WinkIntrinsicSourceWork.Encoded} for the wink intrinsic source work supplied as a number
 * @category models
 */
export const WinkIntrinsicSourceWork = S.Int.check(S.isBetween({ minimum: 0, maximum: 262_144 })).pipe(
  $I.annotate("WinkIntrinsicSourceWork", {
    description: "A remaining portion of the caller's existing bounded source allowance."
  })
)

export type WinkIntrinsicSourceWork = typeof WinkIntrinsicSourceWork.Type

export declare namespace WinkIntrinsicSourceWork {
  /**
   * Encoded representation of {@link WinkIntrinsicSourceWork}.
   *
   * @see {@link WinkIntrinsicSourceWork} for the schema that checks the wink intrinsic source work supplied as a number
   * @category models
   */
  export type Encoded = number
}

/**
 * An exact source form and the work it may spend, with no normalization or lemma substitution.
 *
 * **Details**
 *
 * The query uses the exact form rather than its lemma. Its work reservation is paid before the private membership
 * lookup; callers carry the returned remainder forward.
 *
 * **Example** (Preparing an exact-form query)
 *
 * ```ts
 * import { WinkIntrinsicNounRequest } from "@beep/wink/WinkIntrinsicNounModels"
 *
 * WinkIntrinsicNounRequest.make({ rawForm: "joint", remainingWork: 2_000 }).rawForm
 * // => "joint"
 * ```
 *
 * @see {@link WinkIntrinsicNounRequest.Encoded} for the `rawForm` and `remainingWork` fields
 * @category models
 */
export class WinkIntrinsicNounRequest extends S.Opaque<WinkIntrinsicNounRequest, { readonly brand: unique symbol }>()(
  S.Struct({
    rawForm: S.NonEmptyString.check(S.isMaxLength(32_768)).pipe(
      S.annotateKey({ description: "The exact form asked about, as the source spells it." })
    ),
    remainingWork: WinkIntrinsicSourceWork.pipe(
      S.annotateKey({ description: "The work the caller may still spend on this source." })
    )
  }).pipe(
    $I.annotate("WinkIntrinsicNounRequest", {
      description: "An exact source form and the work it may spend, with no normalization or lemma substitution."
    })
  )
) {
  /**
   * Checks a request again before a query spends work on it, so a request made without its checks is refused.
   *
   * @category converting
   */
  static readonly decodeEffect = S.decodeEffect(WinkIntrinsicNounRequest)
}

export declare namespace WinkIntrinsicNounRequest {
  /**
   * Encoded representation of {@link WinkIntrinsicNounRequest}.
   *
   * @see {@link WinkIntrinsicNounRequest} for the schema that checks the `rawForm` and `remainingWork` fields
   * @category models
   */
  export interface Encoded {
    readonly rawForm: string
    readonly remainingWork: number
  }
}

const WinkIntrinsicNounStatus = LiteralKit(["Known", "WorkLimit"]).pipe(
  $I.annotate("WinkIntrinsicNounStatus", {
    description: "Internal status vocabulary used to build WinkIntrinsicNounResult."
  })
)

/**
 * A paid lexical observation, or a refusal for insufficient work that performed no lookup.
 *
 * **Gotchas**
 *
 * False membership does not prove that a source phrase is non-nominal. A known result records base lexeme membership
 * and OOV status without changing the contextual POS.
 *
 * **Example** (Recording a paid observation)
 *
 * ```ts
 * import { WinkIntrinsicNounResult } from "@beep/wink/WinkIntrinsicNounModels"
 *
 * const result = WinkIntrinsicNounResult.cases.Known.make({
 *   baseNoun: true,
 *   oov: false,
 *   rawForm: "joint",
 *   remainingWork: 1_684,
 *   workDebit: 316
 * })
 * result.status // => "Known"
 * ```
 *
 * @see {@link WinkIntrinsicNounResult.Encoded} for the input alternatives `Known.Encoded` and `WorkLimit.Encoded`
 * @category models
 */
export const WinkIntrinsicNounResult = WinkIntrinsicNounStatus.toTaggedUnion("status")({
  Known: {
    baseNoun: S.Boolean.pipe(S.annotateKey({ description: "Whether the exact form is a base noun lexeme." })),
    oov: S.Boolean.pipe(S.annotateKey({ description: "Whether the exact form is out of the model's vocabulary." })),
    rawForm: S.NonEmptyString.pipe(S.annotateKey({ description: "The exact form asked about." })),
    remainingWork: WinkIntrinsicSourceWork.pipe(S.annotateKey({ description: "The work left after the query." })),
    workDebit: WinkIntrinsicSourceWork.pipe(S.annotateKey({ description: "The work the query spent." }))
  },
  WorkLimit: {
    rawForm: S.NonEmptyString.pipe(S.annotateKey({ description: "The exact form asked about." })),
    remainingWork: WinkIntrinsicSourceWork.pipe(S.annotateKey({ description: "The work the caller still holds." })),
    workDebit: S.tag(0).pipe(S.annotateKey({ description: "No work is spent when the lookup is refused." }))
  }
}).pipe(
  $I.annotate("WinkIntrinsicNounResult", {
    description: "A paid lexical observation, or a refusal for insufficient work that performed no lookup."
  })
)

export type WinkIntrinsicNounResult = typeof WinkIntrinsicNounResult.Type

export declare namespace WinkIntrinsicNounResult {
  /**
   * A paid lexical observation.
   *
   * @category models
   */
  export type Known = Extract<WinkIntrinsicNounResult, { readonly status: "Known" }>
  /**
   * The wire representation of the `Known` case of `WinkIntrinsicNounResult` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Known {
    /**
     * Encoded representation of {@link WinkIntrinsicNounResult.Known}.
     *
     * @category models
     */
    export interface Encoded {
      readonly status: "Known"
      readonly baseNoun: boolean
      readonly oov: boolean
      readonly rawForm: string
      readonly remainingWork: number
      readonly workDebit: number
    }
  }
  /**
   * A refusal for insufficient work.
   *
   * @category models
   */
  export type WorkLimit = Extract<WinkIntrinsicNounResult, { readonly status: "WorkLimit" }>
  /**
   * The wire representation of the `WorkLimit` case of `WinkIntrinsicNounResult` is available as `Encoded`.
   *
   * @category models
   */
  export namespace WorkLimit {
    /**
     * Encoded representation of {@link WinkIntrinsicNounResult.WorkLimit}.
     *
     * @category models
     */
    export interface Encoded {
      readonly status: "WorkLimit"
      readonly rawForm: string
      readonly remainingWork: number
      readonly workDebit: 0
    }
  }
  /**
   * Encoded representation of {@link WinkIntrinsicNounResult}.
   *
   * @see {@link WinkIntrinsicNounResult} for the schema that distinguishes the cases `Known.Encoded` and `WorkLimit.Encoded`
   * @category models
   */
  export type Encoded = Known.Encoded | WorkLimit.Encoded
}

/**
 * The work one exact-form query reserves: a fixed 256 plus 12 for each UTF-16 code unit of the form.
 *
 * **Details**
 *
 * The charge covers both pinned lookup paths and the result's construction, and is deducted from the caller's source
 * work. Computing it performs no query and allocates no work.
 *
 * **Example** (Reserving one exact-form lookup)
 *
 * ```ts
 * import { winkIntrinsicNounQueryCost } from "@beep/wink/WinkIntrinsicNounModels"
 *
 * winkIntrinsicNounQueryCost("joint")
 * // => 316
 * ```
 *
 * @category getters
 */
export const winkIntrinsicNounQueryCost = (rawForm: string): number => 256 + rawForm.length * 12

/**
 * Queries the captured engine owner without exposing its cache, core or documents.
 *
 * @category services
 */
export interface WinkIntrinsicNounShape {
  /** The pinned engine and model the membership is read from. */
  readonly provider: string
  /** Reserves the query's work, then reads the exact form's membership. */
  readonly query: (request: WinkIntrinsicNounRequest) => Effect.Effect<WinkIntrinsicNounResult, WinkIntrinsicNounError>
}
