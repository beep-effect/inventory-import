/**
 * The defect every `makeTest` double of this package dies with when a member it was not given is used.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "./identity.ts"

/**
 * A test-double member was used without an override.
 *
 * **Example** (Read the message of an unstubbed member)
 *
 * ```ts
 * import { UnstubbedMemberError } from "./testDouble.ts"
 *
 * UnstubbedMemberError.make({ message: "Repo.makeTest: get() was called but not stubbed — pass an override." }).message
 * // => "Repo.makeTest: get() was called but not stubbed — pass an override."
 * ```
 *
 * @category errors
 */
export class UnstubbedMemberError extends S.TaggedError<UnstubbedMemberError, { readonly brand: unique symbol }>(
  $I.id("UnstubbedMemberError")
)(
  "UnstubbedMemberError",
  {
    message: S.String.pipe(S.annotateKey({ description: "The test-double member that needs an override." }))
  },
  { description: "A test-double member was used without an override." }
) {}

export declare namespace UnstubbedMemberError {
  /**
   * {@link UnstubbedMemberError} as it is encoded.
   *
   * @category models
   */
  export interface Encoded {
    readonly _tag: "UnstubbedMemberError"
    readonly message: string
  }
}

/**
 * How a test double's unstubbed member was used: called as a function, or read as a value.
 *
 * @category models
 */
export const UnstubbedAccess = LiteralKit(["Called", "Read"]).pipe(
  $I.annotate("UnstubbedAccess", {
    description: "How a test double's unstubbed member was used: called as a function, or read as a value."
  })
)

export type UnstubbedAccess = typeof UnstubbedAccess.Type

export declare namespace UnstubbedAccess {
  /**
   * {@link UnstubbedAccess} as it is encoded.
   *
   * @category models
   */
  export type Encoded = "Called" | "Read"
}

/**
 * The test double an unstubbed member reports for.
 *
 * @category models
 */
export class UnstubbedTarget extends S.Opaque<UnstubbedTarget, { readonly brand: unique symbol }>()(
  S.Struct({
    service: S.String.pipe(S.annotateKey({ description: "The service whose `makeTest` built the double." })),
    hint: S.String.pipe(
      S.annotateKey({ description: "What the caller should do instead." }),
      S.withConstructorDefault(Effect.succeed("pass an override"))
    ),
    access: UnstubbedAccess.pipe(
      S.annotateKey({ description: "How unstubbed members are used." }),
      S.withConstructorDefault(Effect.succeed(UnstubbedAccess.Enum.Called))
    )
  }).pipe($I.annotate("UnstubbedTarget", { description: "The test double an unstubbed member reports for." }))
) {}

export declare namespace UnstubbedTarget {
  /**
   * {@link UnstubbedTarget} as it is encoded.
   *
   * @category models
   */
  export interface Encoded {
    readonly service: string
    readonly hint: string
    readonly access: UnstubbedAccess.Encoded
  }
}

/**
 * The error a double's member reports when it was used without an override, for the double `target` names.
 *
 * **Details**
 *
 * A member that returns an Effect dies with it (`Effect.die(unstubbed("get"))`), one that returns a Stream fails as
 * a stream (`Stream.die(unstubbed("list"))`), and a member that is itself an Effect is `Effect.die(unstubbed("x"))`.
 * Nothing throws: the defect arrives when the returned effect runs.
 *
 * **Example** (Name the member a double was not given)
 *
 * ```ts
 * import { UnstubbedTarget, unstubbedFor } from "./testDouble.ts"
 *
 * const unstubbed = unstubbedFor(UnstubbedTarget.make({ service: "Repo" }))
 * unstubbed("get").message
 * // => "Repo.makeTest: get() was called but not stubbed — pass an override."
 * ```
 *
 * @category constructors
 */
export const unstubbedFor =
  (target: UnstubbedTarget) =>
  (member: string): UnstubbedMemberError =>
    UnstubbedMemberError.make({
      message: `${target.service}.makeTest: ${UnstubbedAccess.match(target.access, {
        Called: () => `${member}() was called`,
        Read: () => `${member} was read`
      })} but not stubbed — ${target.hint}.`
    })
