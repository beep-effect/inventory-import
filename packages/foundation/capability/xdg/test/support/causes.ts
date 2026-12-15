/**
 * A failure with a stack, to carry as an error's `cause` in this package's tests.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../../src/internal/identity.ts"

/**
 * A failure raised by a test, carrying a stack like any thrown error.
 *
 * @category errors
 */
export class FixtureFailure extends S.TaggedError<FixtureFailure, { readonly brand: unique symbol }>(
  $I.id("FixtureFailure")
)("FixtureFailure", { detail: S.String }, { description: "A failure raised by a test, carrying a stack." }) {}

export declare namespace FixtureFailure {
  /**
   * `FixtureFailure` as it is encoded.
   *
   * @category models
   */
  export interface Encoded {
    readonly _tag: "FixtureFailure"
    readonly detail: string
  }
}
