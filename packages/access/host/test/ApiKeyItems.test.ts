/**
 * Unit checks for `verifyOrganizationKey` over `@beep/better-auth`'s typed server `api`: an absent `verifyApiKey`
 * route, a mapped `BetterAuthApiError`, organization-then-personal configuration fallback, non-fallback on expired
 * organization keys, and the real in-memory driver API (`BetterAuth.memoryApi`) without `RuntimeContext` leaking to
 * callers.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertFailure } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Ref from "effect/Ref"

import { APIError } from "better-auth"

import type { BetterAuthDriverApi } from "@beep/better-auth/BetterAuth"
import { BetterAuth } from "@beep/better-auth/BetterAuth"
import { BetterAuthApiError } from "@beep/better-auth/BetterAuthError"

import { ApiKeyRefused, readOrganizationItems, verifyOrganizationKey } from "@inventory/access-host/ApiKeyItems"
import { organizationKeyConfigId, personalKeyConfigId } from "@inventory/access-host/OrganizationKeys"

const sampleKey = "sample-organization-key"
const sampleOrganization = "org_prairie"

type VerifyApiKey = NonNullable<BetterAuthDriverApi["verifyApiKey"]>
type VerifyApiKeyInput = Parameters<VerifyApiKey>[0]

interface RefusedVerifyAnswer {
  readonly valid: false
  readonly error: { readonly code: string; readonly message: string }
  readonly key: null
}

const apiWith = (verifyApiKey: BetterAuthDriverApi["verifyApiKey"]): Pick<BetterAuthDriverApi, "verifyApiKey"> => ({
  verifyApiKey
})

const expiredResponse: RefusedVerifyAnswer = {
  valid: false,
  error: { code: "KEY_EXPIRED", message: "key expired" },
  key: null
}

const notInConfigResponse: RefusedVerifyAnswer = {
  valid: false,
  error: { code: "INVALID_API_KEY", message: "not in configuration" },
  key: null
}

const verifyViaItems = (api: Pick<BetterAuthDriverApi, "verifyApiKey">) =>
  readOrganizationItems({
    verify: verifyOrganizationKey(api),
    key: sampleKey,
    organizationId: sampleOrganization,
    memberRemains: () => Effect.succeed(true),
    list: () => Effect.succeed([])
  })

describe("verifyOrganizationKey", () => {
  it.effect(
    "refuses with Invalid when verifyApiKey is absent from api",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const outcome = yield* verifyOrganizationKey({})(sampleKey).pipe(Effect.result)
      assertFailure(outcome, ApiKeyRefused.make({ reason: "Invalid" }))
    })
  )

  it.effect(
    "maps BetterAuthApiError to ApiKeyRefused with reason Invalid",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const api = apiWith(() =>
        Effect.fail(BetterAuthApiError.fromAPIError(new APIError("INTERNAL_SERVER_ERROR", { message: "boom" })))
      )
      const outcome = yield* verifyOrganizationKey(api)(sampleKey).pipe(Effect.result)
      assertFailure(outcome, ApiKeyRefused.make({ reason: "Invalid" }))
    })
  )

  it.effect(
    "checks organizationKeyConfigId first and falls back to personalKeyConfigId on INVALID_API_KEY",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const seen = yield* Ref.make<ReadonlyArray<O.Option<string>>>([])
      const api = apiWith(
        Effect.fnUntraced(function* (input?: VerifyApiKeyInput): Effect.fn.Return<RefusedVerifyAnswer> {
          const configId = O.fromUndefinedOr(input).pipe(O.flatMap((ctx) => O.fromUndefinedOr(ctx.body.configId)))
          yield* Ref.update(seen, A.append(configId))
          return configId.pipe(
            O.match({
              onNone: () => expiredResponse,
              onSome: (id) => (id === organizationKeyConfigId ? notInConfigResponse : expiredResponse)
            })
          )
        })
      )
      const outcome = yield* verifyViaItems(api).pipe(Effect.result)
      assertFailure(outcome, ApiKeyRefused.make({ reason: "Expired" }))
      const recorded = yield* Ref.get(seen)
      expect(recorded).toEqual([O.some(organizationKeyConfigId), O.some(personalKeyConfigId)])
    })
  )

  it.effect(
    "does not fall back to personalKeyConfigId on non-INVALID_API_KEY refusals",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const seen = yield* Ref.make<ReadonlyArray<O.Option<string>>>([])
      const api = apiWith(
        Effect.fnUntraced(function* (input?: VerifyApiKeyInput): Effect.fn.Return<RefusedVerifyAnswer> {
          const configId = O.fromUndefinedOr(input).pipe(O.flatMap((ctx) => O.fromUndefinedOr(ctx.body.configId)))
          yield* Ref.update(seen, A.append(configId))
          return expiredResponse
        })
      )
      const outcome = yield* verifyViaItems(api).pipe(Effect.result)
      assertFailure(outcome, ApiKeyRefused.make({ reason: "Expired" }))
      const recorded = yield* Ref.get(seen)
      expect(recorded).toEqual([O.some(organizationKeyConfigId)])
    })
  )

  it.effect(
    "runs against BetterAuth.memoryApi with R = never",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const api = yield* BetterAuth.memoryApi
      const outcome = yield* verifyViaItems(api).pipe(Effect.result)
      assertFailure(outcome, ApiKeyRefused.make({ reason: "Invalid" }))
    })
  )
})
