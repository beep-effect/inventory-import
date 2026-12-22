/**
 * Tagged errors of the orchestrator role's store.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"

/**
 * Another session moved the record's ref first, so this write is refused
 *
 * @see {@link StaleTip.Encoded} for the `_tag` and `said` fields
 * @category errors
 */
export class StaleTip extends S.TaggedError<StaleTip, { readonly brand: unique symbol }>($I.id("StaleTip"))(
  "StaleTip",
  {
    said: S.String.annotateKey({ description: "What git said when it refused the push, on one line" })
  },
  { description: "Another session moved the record's ref first, so this write is refused" }
) {
  /** Whether a value is this refusal. */
  static readonly is = S.is(StaleTip)
}

export declare namespace StaleTip {
  /**
   * The encoded refusal.
   *
   * @see {@link StaleTip} for the schema that checks the `_tag` and `said` fields
   * @category models
   */
  export interface Encoded {
    readonly _tag: "StaleTip"
    readonly said: string
  }
}

/**
 * The record could not be read or written
 *
 * @see {@link RoleStoreFailed.Encoded} for the `_tag` and `said` fields
 * @category errors
 */
export class RoleStoreFailed extends S.TaggedError<RoleStoreFailed, { readonly brand: unique symbol }>(
  $I.id("RoleStoreFailed")
)(
  "RoleStoreFailed",
  {
    said: S.String.annotateKey({ description: "What git or the decoder said, on one line" })
  },
  { description: "The record could not be read or written" }
) {}

export declare namespace RoleStoreFailed {
  /**
   * The encoded failure.
   *
   * @see {@link RoleStoreFailed} for the schema that checks the `_tag` and `said` fields
   * @category models
   */
  export interface Encoded {
    readonly _tag: "RoleStoreFailed"
    readonly said: string
  }
}
