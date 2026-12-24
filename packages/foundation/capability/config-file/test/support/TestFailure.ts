/**
 * The failure a test raises on purpose: a step that fails, a hook that throws, a key that is not there.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../../src/internal/identity.ts"

/**
 * A failure a test raises on purpose, carrying only its words.
 *
 * @see {@link TestFailure.Encoded} for the `_tag` and `message` fields
 * @category errors
 */
export class TestFailure extends S.TaggedError<TestFailure, { readonly brand: unique symbol }>($I.id("TestFailure"))(
  "TestFailure",
  { message: S.String },
  { description: "A failure a test raises on purpose, carrying only its words." }
) {}

export declare namespace TestFailure {
  /**
   * `TestFailure` as it is encoded.
   *
   * @see {@link TestFailure} for the schema that checks the `_tag` and `message` fields
   * @category models
   */
  export interface Encoded {
    readonly _tag: "TestFailure"
    readonly message: string
  }
}
