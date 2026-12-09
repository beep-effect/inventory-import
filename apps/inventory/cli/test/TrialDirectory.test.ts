/**
 * The hosted directory lifecycle accepts only the expected statuses and the expected roster after each change.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import { assertFailure, assertSuccess } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FetchHttpClient from "effect/http/FetchHttpClient"

import { vi } from "vitest"

import { CommandFailed } from "../src/Cli.errors.ts"
import { authTrialDirectoryCommand } from "../src/commands/Auth/AuthTrialDirectory.command.ts"
import { cliOf, ranIn } from "./support/folder.ts"

const host = "inventory-website-auth-integration-proof.account.workers.dev"
const env = {
  AUTH_INTEGRATION_TURNSTILE_HOST: host,
  AUTH_INTEGRATION_SCIM_TOKEN: "trial-directory-token",
  AUTH_INTEGRATION_ROSTER_ID: "roster",
  CLOUDFLARE_ACCOUNT_ID: "account",
  CLOUDFLARE_API_TOKEN: "cloudflare-token"
}

type Row = {
  readonly id: string
  readonly userId: string | null
  readonly role: string
  readonly removedAt: null | string
}
const northline: Row = { id: "mem_dana_northline", userId: "usr_dana", role: "viewer", removedAt: null }
const viewer: Row = { id: "mem_dana", userId: "usr_dana", role: "viewer", removedAt: null }
const removed: Row = { id: "mem_dana", userId: null, role: "viewer", removedAt: "2026-12-09T12:00:00.000Z" }

const roster = (rows: ReadonlyArray<Row>) =>
  Response.json({
    success: true,
    errors: [],
    messages: [],
    result: [{ success: true, results: rows, meta: {} }]
  })

/** The deployed site and D1 as the lifecycle expects them, with one answer replaceable by its step's index. */
const hosted = (overrides: Readonly<Record<number, () => Response>> = {}) => {
  const answers: ReadonlyArray<() => Response> = [
    () => new Response(null, { status: 401 }),
    () => Response.json({ id: "person" }, { status: 201 }),
    () => Response.json({ id: "group" }, { status: 201 }),
    () => roster([viewer, northline]),
    () => Response.json({ id: "group", displayName: "Prairie viewers" }),
    () => Response.json({ id: "group" }),
    () => Response.json({ id: "group" }),
    () => new Response(null, { status: 204 }),
    () => Response.json({ id: "person", active: false }),
    () => roster([removed, northline]),
    () => Response.json({ id: "person", active: true }),
    () => Response.json({ id: "person", active: true }),
    () => new Response(null, { status: 204 }),
    () => new Response(null, { status: 404 }),
    () => roster([removed, northline])
  ]
  const fetch = vi.fn<typeof globalThis.fetch>()
  A.forEach(answers, (answer, index) => {
    fetch.mockImplementationOnce(() => Promise.resolve((overrides[index] ?? answer)()))
  })
  return fetch
}

const exercise = (fetch: typeof globalThis.fetch) =>
  ranIn({
    tree: {},
    env,
    run: cliOf(authTrialDirectoryCommand)(["trial-directory"]).pipe(Effect.provideService(FetchHttpClient.Fetch, fetch))
  })

it.effect(
  "runs the lifecycle on the trial origin and reads the roster after the grant, deactivation and deletion",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const fetch = hosted()
    const ran = yield* exercise(fetch)
    assertSuccess(ran.result, undefined)
    const calls = A.map(fetch.mock.calls, ([url, init]) => {
      const request = new Request(url, init)
      const address = new URL(request.url)
      return `${request.method} ${address.host === host ? address.pathname : "d1"}`
    })
    expect(calls).toEqual([
      "GET /api/auth/scim/v2/Users",
      "POST /api/auth/scim/v2/Users",
      "POST /api/auth/scim/v2/Groups",
      "POST d1",
      "PATCH /api/auth/scim/v2/Groups/group",
      "PATCH /api/auth/scim/v2/Groups/group",
      "PATCH /api/auth/scim/v2/Groups/group",
      "DELETE /api/auth/scim/v2/Groups/group",
      "PATCH /api/auth/scim/v2/Users/person",
      "POST d1",
      "PATCH /api/auth/scim/v2/Users/person",
      "GET /api/auth/scim/v2/Users/person",
      "DELETE /api/auth/scim/v2/Users/person",
      "GET /api/auth/scim/v2/Users/person",
      "POST d1"
    ])
    const [first, second] = fetch.mock.calls
    expect(new Request(first![0], first![1]).headers.get("authorization")).toBe(
      "Bearer inventory-trial-unknown-directory"
    )
    expect(new Request(second![0], second![1]).headers.get("authorization")).toBe("Bearer trial-directory-token")
  })
)

it.effect(
  "fails when deactivation leaves Dana a Prairie member",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const ran = yield* exercise(hosted({ 9: () => roster([viewer, northline]) }))
    assertFailure(
      ran.result,
      CommandFailed.make({ message: "Deactivation did not remove Dana's Prairie membership in D1." })
    )
  })
)

it.effect(
  "fails when the Prairie directory moves the Northline membership",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const ran = yield* exercise(
      hosted({ 9: () => roster([removed, { ...northline, userId: null, removedAt: "2026-12-09T12:00:00.000Z" }]) })
    )
    assertFailure(
      ran.result,
      CommandFailed.make({ message: "Dana's Northline membership changed with the Prairie directory." })
    )
  })
)

it.effect(
  "fails when another directory's credential is accepted",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const fetch = hosted({ 0: () => Response.json({ Resources: [] }) })
    const ran = yield* exercise(fetch)
    assertFailure(
      ran.result,
      CommandFailed.make({ message: "A request with another directory's credential did not return HTTP 401." })
    )
    expect(fetch).toHaveBeenCalledTimes(1)
  })
)
