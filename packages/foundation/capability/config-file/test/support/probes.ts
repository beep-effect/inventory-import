/**
 * Reads the optional probe members of a resolver, failing when the resolver does not implement one.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"

import type { ConfigResolver } from "@beep/config-file/ConfigResolver"

/**
 * The resolver's `resolveProbe`, run; a resolver without one fails with `NoSuchElementError`.
 *
 * @category utilities
 */
export const probeOf = <R>(resolver: ConfigResolver<R>) =>
  Effect.flatten(Effect.fromOption(O.fromUndefinedOr(resolver.resolveProbe)))

/**
 * The resolver's `resolveMatch`, run; a resolver without one fails with `NoSuchElementError`.
 *
 * @category utilities
 */
export const matchOf = <R>(resolver: ConfigResolver<R>) =>
  Effect.flatten(Effect.fromOption(O.fromUndefinedOr(resolver.resolveMatch)))
