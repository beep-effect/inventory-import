/**
 * Reads one organization's items with an organization API key. The key is verified for the items-read permission.
 * A key that belongs to another organization is refused before any items are read.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { itemsReadPermission } from "./OrganizationKeys.config.ts"
import { $I } from "./internal/identity.ts"

/**
 * An organization API key was refused.
 *
 * @category errors
 */
export class ApiKeyRefused extends S.TaggedError<ApiKeyRefused, { readonly brand: unique symbol }>(
  $I.id("ApiKeyRefused")
)(
  "ApiKeyRefused",
  {
    reason: LiteralKit(["Invalid", "Expired", "WrongOrganization"]).pipe(
      S.annotateKey({ description: "Which check refused the key" })
    )
  },
  { description: "An organization API key was refused" }
) {}

export declare namespace ApiKeyRefused {
  /**
   * The refusal on the wire.
   *
   * @category models
   */
  export interface Encoded {
    readonly _tag: "ApiKeyRefused"
    readonly reason: "Invalid" | "Expired" | "WrongOrganization"
  }
}

const VerifyError = S.Struct({
  code: S.String.pipe(S.annotateKey({ description: "The refusal code" }))
}).pipe($I.annotate("VerifyError", { description: "Why a key was not accepted" }))

const VerifiedKey = S.Struct({
  referenceId: S.String.pipe(S.annotateKey({ description: "The organization the key belongs to" }))
}).pipe($I.annotate("VerifiedKey", { description: "An accepted organization key" }))

const VerifyResult = S.Struct({
  valid: S.Boolean.pipe(S.annotateKey({ description: "Whether the key was accepted" })),
  error: S.NullOr(VerifyError).pipe(S.annotateKey({ description: "The refusal, when the key was not accepted" })),
  key: S.NullOr(VerifiedKey).pipe(S.annotateKey({ description: "The accepted key, when there is one" }))
}).pipe($I.annotate("VerifyResult", { description: "The answer from verifying an organization key" }))

const expired = "KEY_EXPIRED"

const invalidReason = (error: O.Option<{ readonly code: string }>): "Invalid" | "Expired" =>
  O.match(
    O.map(error, ({ code }) => code),
    {
      onNone: () => "Invalid",
      onSome: (code) => (code === expired ? "Expired" : "Invalid")
    }
  )

const refused = (verified: typeof VerifyResult.Type): O.Option<ApiKeyRefused["reason"]> => {
  if (!verified.valid) return O.some(invalidReason(O.fromNullishOr(verified.error)))
  const referenceId = O.map(O.fromNullishOr(verified.key), (row) => row.referenceId)
  if (O.isNone(referenceId)) return O.some("Invalid")
  return O.none()
}

const organizationOf = (verified: typeof VerifyResult.Type): O.Option<string> =>
  O.map(O.fromNullishOr(verified.key), (row) => row.referenceId)

/**
 * The items of `organizationId` when `key` verifies for that organization. Any other organization is refused.
 *
 * @category effects
 */
export const readOrganizationItems = Effect.fn("apiKey.readOrganizationItems")(function* (input: {
  readonly verify: (key: string) => Promise<unknown>
  readonly key: string
  readonly organizationId: string
  readonly list: (organizationId: string) => Effect.Effect<ReadonlyArray<S.Json>>
}): Effect.fn.Return<ReadonlyArray<S.Json>, ApiKeyRefused> {
  const verified = yield* Effect.tryPromise({
    try: () => input.verify(input.key),
    catch: () => ApiKeyRefused.make({ reason: "Invalid" })
  }).pipe(
    Effect.flatMap((body) =>
      S.decodeUnknownEffect(VerifyResult)(body).pipe(Effect.mapError(() => ApiKeyRefused.make({ reason: "Invalid" })))
    )
  )
  const reason = refused(verified)
  if (O.isSome(reason)) return yield* Effect.fail(ApiKeyRefused.make({ reason: reason.value }))
  const referenceId = organizationOf(verified)
  if (O.isNone(referenceId) || referenceId.value !== input.organizationId) {
    return yield* Effect.fail(ApiKeyRefused.make({ reason: "WrongOrganization" }))
  }
  return yield* input.list(referenceId.value)
})

/**
 * Verifies `key` for the items-read permission through Better Auth's API.
 *
 * @category constructors
 */
export const verifyOrganizationKey =
  (
    verifyApiKey: (input: {
      readonly body: { readonly key: string; readonly permissions: typeof itemsReadPermission }
    }) => Promise<unknown>
  ) =>
  (key: string): Promise<unknown> =>
    verifyApiKey({ body: { key, permissions: itemsReadPermission } })
