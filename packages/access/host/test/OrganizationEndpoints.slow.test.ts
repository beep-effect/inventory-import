/**
 * The organization plugin can gain routes on upgrade. Exercise its actual router on
 * an operator-led host, independently of the list of routes closed by the app.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"

import type { BetterAuthPlugin } from "better-auth"
import { betterAuth } from "better-auth"
import { memoryAdapter } from "better-auth/adapters/memory"

import { authOptions } from "@inventory/access-host/AuthOptions"

import type { AuthCallFailed } from "./support/authOptions.ts"
import { choices, rejectedAuthCall, secret } from "./support/authOptions.ts"

// These two lookups use POST. The session selectors, rename, teams and custom roles
// remain Better Auth's. Only the exact POSTs below are exempt from the closure rule.
const retained = [
  "/organization/check-slug",
  "/organization/has-permission",
  "/organization/set-active",
  "/organization/update",
  "/organization/create-team",
  "/organization/update-team",
  "/organization/remove-team",
  "/organization/set-active-team",
  "/organization/add-team-member",
  "/organization/remove-team-member",
  "/organization/create-role",
  "/organization/update-role",
  "/organization/delete-role"
]

it.effect(
  "every other writing endpoint in the installed organization plugin answers 404",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, AuthCallFailed> {
    const origin = "https://inventory.example.test"
    const options = authOptions({
      ...choices,
      baseURL: O.some(origin),
      secret,
      database: memoryAdapter({}),
      canCreateOrganization: false
    })
    const auth = betterAuth(options)
    const plugins: ReadonlyArray<BetterAuthPlugin> = options.plugins
    const organization = A.filter(plugins, (plugin) => plugin.id === "organization")
    expect(organization).toHaveLength(1)
    const endpoints = A.flatMap(organization, (plugin) =>
      A.flatMap(O.toArray(O.fromUndefinedOr(plugin.endpoints)), R.values)
    )
    const writes = A.flatMap(endpoints, (endpoint) => {
      // Server-only methods such as addMember have no HTTP address.
      const path = endpoint.path
      if (!P.isString(path)) return []
      const method = endpoint.options.method
      const methods = method === "*" ? ["POST", "PUT", "PATCH", "DELETE"] : P.isString(method) ? [method] : method
      return A.map(
        A.filter(
          methods,
          (verb) => verb !== "GET" && verb !== "HEAD" && !(verb === "POST" && A.contains(retained, path))
        ),
        (verb) => ({ path, verb })
      )
    })
    expect(A.map(writes, ({ path }) => path)).toEqual(
      expect.arrayContaining([
        "/organization/create",
        "/organization/delete",
        "/organization/leave",
        "/organization/remove-member",
        "/organization/update-member-role",
        "/organization/invite-member",
        "/organization/accept-invitation",
        "/organization/reject-invitation",
        "/organization/cancel-invitation"
      ])
    )
    for (const { path, verb } of writes) {
      const request = new Request(origin + "/api/auth" + path, {
        method: verb,
        headers: { "content-type": "application/json", origin },
        body: "{}"
      })
      const response = yield* Effect.tryPromise({ try: () => auth.handler(request), catch: rejectedAuthCall })
      expect(response.status, verb + " " + path).toBe(404)
    }
  })
)
