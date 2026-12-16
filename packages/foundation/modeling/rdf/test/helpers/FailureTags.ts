/**
 * Test helpers for projecting tagged failure payloads while preserving causes.
 *
 * @packageDocumentation
 */

import * as Cause from "effect/Cause"
import * as Exit from "effect/Exit"
import { flow } from "effect/Function"
import * as Result from "effect/Result"
import * as Struct from "effect/Struct"

/**
 * Map tagged failure payloads while retaining every cause reason and annotation.
 *
 * @category converting
 */
export const mapFailureTags = <A, E extends { readonly _tag: string }>(
  exit: Exit.Exit<A, E>
): Exit.Exit<A, E["_tag"]> =>
  Exit.match(exit, {
    onSuccess: Exit.succeed,
    onFailure: flow(Cause.map<E, E["_tag"]>(Struct.get<E, "_tag">("_tag")), Exit.failCause)
  })

/**
 * Map a tagged `Result` failure to its tag while keeping the success value.
 *
 * @category converting
 */
export const mapResultFailureTag = <A, E extends { readonly _tag: string }>(
  result: Result.Result<A, E>
): Result.Result<A, E["_tag"]> => Result.mapError(result, Struct.get<E, "_tag">("_tag"))
