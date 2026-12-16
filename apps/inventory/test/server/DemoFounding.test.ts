/**
 * The site's demo founding port sends only the grant over the private model binding.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import { assertDefined } from "@effect/vitest/utils"
import * as Effect from "effect/Effect"

import { vi } from "vitest"

import { demoFoundingPath } from "@inventory/access-domain/AccessServer.api"
import { DemoEntryRefused } from "@inventory/access-domain/Session/DemoInvitations.port"
import { DemoGrant } from "@inventory/access-domain/Session/values/DemoGrant.value"
import { RequestId, UserId } from "@inventory/kernel/Ids"
import { StorageUnavailable } from "@inventory/kernel/Storage"

import { demoFounding } from "../../src/server/DemoFounding.service.ts"

const answer = (status: number) => vi.fn<typeof globalThis.fetch>().mockResolvedValue(new Response(null, { status }))

const grant = DemoGrant.make({
  invitationId: RequestId.make("5928861a-14a4-490b-9abe-8c8bd6d0a251"),
  userId: UserId.make("u_demo_fixture"),
  issuerId: UserId.make("u_issuer_fixture")
})

it.effect(
  "calls the private model operation without carrying a session or a workspace choice",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
    const fetch = answer(204)
    yield* demoFounding({ fetch }).found(grant)
    expect(fetch).toHaveBeenCalledOnce()
    const [call] = fetch.mock.calls
    assertDefined(call)
    const request = new Request(...call)
    expect(new URL(request.url).pathname).toBe(demoFoundingPath)
    expect(request.method).toBe("POST")
    expect(request.headers.has("cookie")).toBe(false)
    const sent: unknown = yield* Effect.promise(() => request.json())
    expect(sent).toEqual({ invitationId: grant.invitationId, userId: grant.userId, issuerId: grant.issuerId })
  })
)

it.effect(
  "keeps the model's refusal distinct from a retryable transport failure",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
    const failWith = (status: number) => demoFounding({ fetch: answer(status) })
    const refused = yield* Effect.flip(failWith(403).found(grant))
    const unavailable = yield* Effect.flip(failWith(503).found(grant))
    expect(refused).toBeInstanceOf(DemoEntryRefused)
    expect(unavailable).toBeInstanceOf(StorageUnavailable)
  })
)
