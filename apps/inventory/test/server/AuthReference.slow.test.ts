import { expect, layer } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Str from "effect/String"

import { authReferenceUrl, sessionCookieScheme } from "@inventory/access-host/AuthReference"

import { authReferenceTitle, inventoryReferenceTitle } from "../../src/server/App.layer.ts"
import type { TestFetch } from "./support/app.ts"
import { send, signInApp, signInStart, testOrigin } from "./support/app.ts"

// The API reference page offers two documents, "Inventory API" and "Authentication", each from its own route and
// with its own base, through the Worker's own composition (`makeApp`, Better Auth on a real D1 database in workerd).
// That Scalar renders both and sends a request to each base was not seen in a browser here: no dev server ran.

const get = (path: string) => send({ method: "GET", body: O.none(), actingAs: O.none(), headers: {}, path })

/** Every `$ref` in `document` that points inside it, as `#/a/b`. */
const localReferences = (node: unknown): ReadonlyArray<string> =>
  A.isArray(node)
    ? A.flatMap(node, localReferences)
    : P.isObject(node)
      ? A.flatMap(R.toEntries(node), ([key, value]) =>
          key === "$ref" && P.isString(value) && Str.startsWith("#/")(value) ? [value] : localReferences(value)
        )
      : []

/** The local references in `document` that name nothing in it: none, in a document a viewer can render whole. */
const unresolved = (document: unknown): ReadonlyArray<string> =>
  A.filter(localReferences(document), (reference) =>
    O.isNone(
      A.reduce(Str.split(Str.slice(2)(reference), "/"), O.some(document), (found, key) =>
        O.flatMap(found, (node) => (P.isObject(node) && key in node ? O.some(node[key]) : O.none()))
      )
    )
  )

const operationsOf = (document: unknown): ReadonlyArray<unknown> =>
  P.isObject(document) && P.isObject(document["paths"])
    ? A.flatMap(R.values(document["paths"]), (item) => (P.isObject(item) ? R.values(item) : []))
    : []

layer(signInApp({ ...signInStart, docs: true }), { timeout: "60 seconds" })("a development build", (it) => {
  it.effect(
    "offers both documents on one reference page, Better Auth's from its own route",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, TestFetch> {
      const page = yield* get("/api/v1/docs")
      expect(page.status).toBe(200)
      expect(page.text).toContain(`"title":"${inventoryReferenceTitle}"`)
      expect(page.text).toContain(`"title":"${authReferenceTitle}"`)
      expect(page.text).toContain(`"url":"${authReferenceUrl}"`)
      expect(page.text).toContain(`"content":null`)
      // Nothing from another origin: Better Auth's own page would load Scalar from a CDN.
      expect(page.text).not.toContain("cdn.jsdelivr.net")
    })
  )

  it.effect(
    "serves Better Auth's document with its own base, the real session cookie and no bearer scheme",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, TestFetch> {
      const answer = yield* get(authReferenceUrl)
      expect(answer.status).toBe(200)
      const document = answer.json
      expect(document).toMatchObject({
        servers: [{ url: `${testOrigin}/api/auth` }],
        security: [R.singleton(sessionCookieScheme, []), {}],
        components: {
          securitySchemes: R.singleton(sessionCookieScheme, {
            type: "apiKey",
            in: "cookie",
            name: "inventory.session_token"
          })
        }
      })
      assertTrue(P.isObject(document), "expected the document to be an object")
      expect(document["paths"]).toHaveProperty(["/sign-in/email", "post"])
      // The closed routes stay out of the document, and no operation keeps the generator's bearer requirement.
      expect(document["paths"]).not.toHaveProperty(["/update-user"])
      expect(A.filter(operationsOf(document), (operation) => P.isObject(operation) && "security" in operation)).toEqual(
        []
      )
      expect(answer.text).not.toContain("bearerAuth")
      expect(answer.text).not.toContain("apiKeyCookie")
      // Every reference inside it resolves.
      expect(unresolved(document)).toEqual([])
    })
  )

  it.effect(
    "keeps the Inventory document on its own base, and Better Auth's HTML page closed",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, TestFetch> {
      const inventory = yield* get("/api/v1/openapi.json")
      expect(inventory.status).toBe(200)
      expect(inventory.json).toHaveProperty(["paths", "/api/v1/system/status"])
      expect(unresolved(inventory.json)).toEqual([])
      const reference = yield* get("/api/auth/reference")
      expect(reference.status).toBe(404)
    })
  )
})

layer(signInApp({ ...signInStart, production: true }), { timeout: "60 seconds" })("a production build", (it) => {
  it.effect(
    "serves neither the page nor Better Auth's document",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, TestFetch> {
      const page = yield* get("/api/v1/docs")
      expect(page.status).toBe(404)
      const document = yield* get(authReferenceUrl)
      expect(document.status).toBe(404)
    })
  )
})
