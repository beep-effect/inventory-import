/**
 * How every `makeTest` double of this package fails a member a test did not stub: an effect that dies naming the
 * double and the member when it runs.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { $I } from "./identity.ts"

/**
 * A test-double member was called without an override.
 *
 * **Example** (Read the message of an unstubbed member)
 *
 * ```ts
 * import { UnstubbedMemberError } from "./testDouble.ts"
 *
 * UnstubbedMemberError.make({ message: "ActionState.makeTest: get() was called but not stubbed" }).message
 * // => "ActionState.makeTest: get() was called but not stubbed"
 * ```
 *
 * @see {@link UnstubbedMemberError.Encoded} for the encoded shape a caller supplies.
 * @category errors
 */
export class UnstubbedMemberError extends S.TaggedError<UnstubbedMemberError, { readonly brand: unique symbol }>(
  $I.id("UnstubbedMemberError")
)(
  "UnstubbedMemberError",
  {
    message: S.String.pipe(S.annotateKey({ description: "The test-double member that needs an override." }))
  },
  { description: "A test-double member was called without an override." }
) {
  static readonly is = S.is(this)
}

export declare namespace UnstubbedMemberError {
  /**
   * {@link UnstubbedMemberError} as it is encoded.
   *
   * @see {@link UnstubbedMemberError} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly _tag: "UnstubbedMemberError"
    readonly message: string
  }
}

/**
 * The member of the double `double` names, as an effect that dies with {@link UnstubbedMemberError} when it runs.
 *
 * **Details**
 *
 * Nothing throws: the defect arrives when the returned effect runs, so a double's record of members can be built
 * eagerly and a test that never calls a member never sees it fail.
 *
 * **Example** (Name the member a double was not given)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as Exit from "effect/Exit"
 *
 * import { unstubbed } from "./testDouble.ts"
 *
 * const dies = unstubbed("ActionState.makeTest")
 * dies("get").pipe(Effect.runSyncExit, Exit.isFailure) // => true
 * ```
 *
 * @category constructors
 */
export const unstubbed =
  (double: string) =>
  (member: string): Effect.Effect<never> =>
    Effect.die(
      UnstubbedMemberError.make({
        message: `${double}: ${member}() was called but not stubbed — pass a \`${member}\` override.`
      })
    )
