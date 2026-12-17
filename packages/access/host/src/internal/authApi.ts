/**
 * Shared helpers for calling Better Auth server endpoints from access-host stores.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import type { BetterAuthApiError } from "@beep/better-auth/BetterAuthError"

import { Invariant } from "@inventory/kernel/Invariant"
import type { StorageUnavailable } from "@inventory/kernel/Storage"
import { storageUnreachable } from "@inventory/kernel/Storage"

import { ActingHeaders } from "./actingHeaders.ts"
import { $I } from "./identity.ts"

class ApiRefusalBody extends S.Opaque<ApiRefusalBody, { readonly brand: unique symbol }>()(
  S.Struct({
    code: S.String.pipe(
      S.annotateKey({ description: "The Better Auth error code when present on a refusal" }),
      S.OptionFromOptionalKey
    )
  }).pipe($I.annotate("ApiRefusalBody", { description: "The error body returned by Better Auth API calls" }))
) {
  static readonly decodeUnknownOption = S.decodeUnknownOption(this)
}

/**
 * Extracts Better Auth's structured error code from a {@link BetterAuthApiError} body when present.
 *
 * @category getters
 */
export const refusalCodeOf = (failure: BetterAuthApiError): O.Option<string> =>
  O.flatMap(ApiRefusalBody.decodeUnknownOption(failure.body), ({ code }) => code)

/**
 * Reports an unmounted Better Auth plugin endpoint as {@link StorageUnavailable} because the write depends on
 * it.
 *
 * @category errors
 */
export const missingEndpoint = (name: string): Effect.Effect<never, StorageUnavailable> =>
  storageUnreachable({
    during: "Write",
    failure: Invariant.make({ message: `BetterAuth.api.${name} is not enabled on this host` })
  })

/**
 * Reads the acting person's HTTP headers from {@link ActingHeaders} for a session-scoped Better Auth write.
 * Fails with {@link StorageUnavailable} if the headers are absent.
 *
 * @category getters
 */
export const requireActingHeaders = Effect.fnUntraced(function* (
  operation: string
): Effect.fn.Return<Headers, StorageUnavailable> {
  const acting = yield* Effect.serviceOption(ActingHeaders)
  if (O.isSome(acting)) return acting.value.headers
  return yield* storageUnreachable({
    during: "Write",
    failure: Invariant.make({ message: `${operation} requires acting person headers` })
  })
})
