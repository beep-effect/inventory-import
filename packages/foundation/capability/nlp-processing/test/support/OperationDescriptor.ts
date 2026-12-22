/**
 * The law operations, described as data: each appends its event to the trace, then succeeds with
 * `scale * input + shift` or fails with its code.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import type { Operation } from "@beep/nlp-processing/Operation"
import { iri } from "@beep/rdf/Registry"
import { TermIri } from "@beep/rdf/Term"

import type { Trace } from "./OperationObservation.ts"
import { appendEvent } from "./OperationObservation.ts"
import { $T } from "./identity.ts"

const SmallInt = S.Int.check(S.isBetween({ minimum: -1_000, maximum: 1_000 }))

class Succeed extends S.Opaque<Succeed, { readonly brand: unique symbol }>()(
  S.TaggedStruct("Succeed", { scale: SmallInt, shift: SmallInt }).pipe(
    $T.annotate("Succeed", { description: "A law operation that answers scale times its input plus shift" })
  )
) {}

class Fail extends S.Opaque<Fail, { readonly brand: unique symbol }>()(
  S.TaggedStruct("Fail", { code: SmallInt }).pipe(
    $T.annotate("Fail", { description: "A law operation that fails with its code" })
  )
) {}

const DescribedOutcome = S.Union([Succeed, Fail]).pipe(S.toTaggedUnion("_tag"))

/**
 * One law operation: the event it traces and how it ends
 *
 * @see {@link OperationDescriptor.Encoded} for the `event` and `outcome` fields
 * @category models
 */
export class OperationDescriptor extends S.Opaque<OperationDescriptor, { readonly brand: unique symbol }>()(
  S.Struct({ event: SmallInt, outcome: DescribedOutcome }).pipe(
    $T.annotate("OperationDescriptor", { description: "One law operation: the event it traces and how it ends" })
  )
) {}

export declare namespace OperationDescriptor {
  /**
   * `OperationDescriptor` as it is encoded.
   *
   * @see {@link OperationDescriptor} for the schema that checks the `event` and `outcome` fields
   * @category models
   */
  export interface Encoded {
    readonly event: number
    readonly outcome:
      | { readonly _tag: "Succeed"; readonly scale: number; readonly shift: number }
      | { readonly _tag: "Fail"; readonly code: number }
  }
}

/**
 * Two law operations that trace different events.
 *
 * @see {@link DistinctPair.Encoded} for the two operation descriptors
 * @see {@link OperationDescriptor} for the operation at each position
 * @category models
 */
export const DistinctPair = S.Tuple([OperationDescriptor, OperationDescriptor]).check(
  S.makeFilter(([left, right]) => left.event !== right.event)
)

export type DistinctPair = typeof DistinctPair.Type

export declare namespace DistinctPair {
  /**
   * `DistinctPair` as it is encoded.
   *
   * @see {@link DistinctPair} for the schema that checks the two operation descriptors
   * @category models
   */
  export type Encoded = readonly [OperationDescriptor.Encoded, OperationDescriptor.Encoded]
}

/**
 * The typed failure of a law operation
 *
 * @see {@link OperationFailure.Encoded} for the `_tag` and `code` fields
 * @category models
 */
export class OperationFailure extends S.Opaque<OperationFailure, { readonly brand: unique symbol }>()(
  S.TaggedStruct("OperationFailure", { code: SmallInt }).pipe(
    $T.annotate("OperationFailure", { description: "The typed failure of a law operation" })
  )
) {}

export declare namespace OperationFailure {
  /**
   * `OperationFailure` as it is encoded.
   *
   * @see {@link OperationFailure} for the schema that checks the `_tag` and `code` fields
   * @category models
   */
  export interface Encoded {
    readonly _tag: "OperationFailure"
    readonly code: number
  }
}

/**
 * The inputs a law runs on.
 *
 * @see {@link SmallInput.Encoded} for the small input supplied as a number
 * @category models
 */
export const SmallInput = SmallInt

export type SmallInput = typeof SmallInput.Type

export declare namespace SmallInput {
  /**
   * `SmallInput` as it is encoded.
   *
   * @see {@link SmallInput} for the schema that checks the small input supplied as a number
   * @category models
   */
  export type Encoded = number
}

/**
 * The operation term every law operation runs under.
 *
 * @category constants
 */
export const lawTerm = TermIri.make(iri("operation:Extract"))

/**
 * Builds a succeeding outcome.
 *
 * @category constructors
 */
export const succeedWith = (parts: { readonly scale: number; readonly shift: number }): Succeed => Succeed.make(parts)

/**
 * Builds a failing outcome.
 *
 * @category constructors
 */
export const failWith = (code: number): Fail => Fail.make({ code })

/**
 * The operation a descriptor describes.
 *
 * @category constructors
 */
export const interpret = (descriptor: OperationDescriptor): Operation<number, number, OperationFailure, Trace> => ({
  name: lawTerm,
  run: (input) =>
    appendEvent(descriptor.event).pipe(
      Effect.andThen(
        DescribedOutcome.match(descriptor.outcome, {
          Fail: ({ code }): Effect.Effect<number, OperationFailure> => Effect.fail(OperationFailure.make({ code })),
          Succeed: ({ scale, shift }): Effect.Effect<number, OperationFailure> => Effect.succeed(scale * input + shift)
        })
      )
    )
})
