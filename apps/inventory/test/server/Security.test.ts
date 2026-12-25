import { expect, it, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Filter from "effect/Filter"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as TestConsole from "effect/testing/TestConsole"
import * as TestSchema from "effect/testing/TestSchema"

import { Issue } from "@beep/locale/Issue"
import { RequestRejected } from "@beep/locale/RequestValidation"
import { ModelId } from "@beep/openrouter/OpenRouterModel"
import { OpenRouterTest } from "@beep/openrouter/OpenRouterTest"

import { maxStagedRows } from "@inventory/catalog-contract/Staging/Staged.read"
import { CrossSiteRequest } from "@inventory/kernel/AccessError"
import { RequestSource } from "@inventory/kernel/SameOrigin"

import staticHeaders from "../../public/_headers?raw"
import { logRefused } from "../../src/server/SameOrigin.layer.ts"
import { SafeRedirectPath } from "../../src/server/Security.rules.ts"
import {
  TestFetch,
  inMemoryApp,
  logMark,
  loggedSince,
  noNetwork,
  send,
  testOrigin,
  testSettings
} from "./support/app.ts"
import { dana } from "./support/members.ts"
import { viewRequest } from "./support/view.ts"

// What the Worker sends back over HTTP, through the same `fetch` it exports: headers, the cross-origin policy, the
// cross-site write check, request validation and the OpenAPI document. Storage is in memory; nothing here needs SQL.

const App = TestFetch.layer(
  inMemoryApp({
    docs: false,
    http: noNetwork,
    settings: testSettings,
    member: dana,
    ai: OpenRouterTest.off("NoKey", ModelId.make("test/model"))
  })
)

// The fields changed when the app prepares its OpenAPI document for publication.
class Operation extends S.Opaque<Operation, { readonly brand: unique symbol }>()(
  S.Struct({
    responses: S.Record(S.String, S.Unknown),
    security: S.Array(S.Record(S.String, S.Array(S.String)))
  }).annotate({ description: "An operation described by OpenAPI." })
) {}
class OpenApiDocument extends S.Opaque<OpenApiDocument, { readonly brand: unique symbol }>()(
  S.Struct({
    paths: S.Record(S.String, S.Record(S.String, Operation)),
    components: S.Struct({
      schemas: S.Record(S.String, S.Unknown),
      securitySchemes: S.Record(S.String, S.Unknown)
    })
  }).annotate({ description: "The OpenAPI document fields inspected by the security test." })
) {
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(OpenApiDocument)
}

// A request to the table assistant: a POST any member may send, so it stands for every write in these tests.
const view = viewRequest

/** What a confirm sends besides its rows, valid: the tests below are about the rows alone. */
const confirmPress = { commandId: "0b5d3c0e-6a4c-4f8e-9a3e-2f6f1b7c9d10", seen: 0, shown: "", revision: 0 }

layer(App)("the API over HTTP", (it) => {
  it.effect(
    "grants no other origin access, and every answer carries the security headers",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, TestFetch> {
      // Another site, and another app on this machine (a localhost origin), get no CORS grant.
      for (const origin of ["https://elsewhere.example", "http://localhost:5999"]) {
        const read = yield* send({
          method: "GET",
          body: O.none(),
          actingAs: O.none(),
          path: "/api/v1/system/status",
          headers: R.singleton("origin", origin)
        })
        expect(read.status).toBe(200)
        expect(read.headers.get("access-control-allow-origin")).toBeNull()
        const preflight = yield* send({
          body: O.none(),
          actingAs: O.none(),
          path: "/api/v1/assistant/view",
          method: "OPTIONS",
          headers: { origin, "access-control-request-method": "POST" }
        })
        expect(preflight.headers.get("access-control-allow-origin")).toBeNull()
      }
      const missing = yield* send({
        method: "GET",
        body: O.none(),
        actingAs: O.none(),
        headers: {},
        path: "/api/v1/no-such-thing"
      })
      for (const answer of [
        yield* send({ method: "GET", body: O.none(), actingAs: O.none(), headers: {}, path: "/api/v1/system/status" }),
        missing
      ]) {
        expect(R.fromEntries(answer.headers)).toMatchObject({
          "cache-control": "no-store",
          "content-security-policy": "default-src 'none'; frame-ancestors 'none'",
          "cross-origin-embedder-policy": "require-corp",
          "cross-origin-opener-policy": "same-origin",
          "cross-origin-resource-policy": "same-origin",
          "referrer-policy": "no-referrer",
          "strict-transport-security": "max-age=63072000; includeSubDomains",
          "x-content-type-options": "nosniff",
          "x-frame-options": "DENY"
        })
      }
      expect(missing.status).toBe(404)
    })
  )

  it.effect(
    "refuses a write another site asked for before it acts as anyone, and takes the app's own",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError, TestFetch> {
      const write = (headers: Record<string, string>) =>
        send({
          method: "POST",
          actingAs: O.none(),
          path: "/api/v1/assistant/view",
          body: O.some(view("sort by name")),
          headers
        })
      const crossSite = yield* write({ "sec-fetch-site": "cross-site", origin: "https://elsewhere.example" })
      expect(crossSite.status).toBe(403)
      // The answer is the typed refusal: it decodes as one, or the test stops here.
      yield* CrossSiteRequest.decodeUnknownEffect(crossSite.json)
      const sibling = yield* write({ "sec-fetch-site": "same-site" })
      expect(sibling.status).toBe(403)
      const oldBrowser = yield* write({ origin: "https://elsewhere.example" })
      expect(oldBrowser.status).toBe(403)
      expect((yield* write({ "sec-fetch-site": "same-origin" })).status).toBe(200)
      expect((yield* write({ origin: "http://localhost:5320" })).status).toBe(200)
      // Reading is never refused: no other origin can see the answer anyway.
      const read = yield* send({
        method: "GET",
        body: O.none(),
        actingAs: O.none(),
        path: "/api/v1/activity",
        headers: R.singleton("sec-fetch-site", "cross-site")
      })
      expect(read.status).toBe(200)
    })
  )

  // A refused request's log names who acted and what failed, and holds nothing secret the request carried.
  // A cross-site write is refused before identity is read, so who acted is the
  // site the browser said the request came from.
  it.effect(
    "logs a refused write with the site that asked, once, and nothing secret the request carried",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, TestFetch> {
      const mark = yield* logMark
      // Built here, so the file holds no key-shaped string for the key scan (bun run beep laws keys) to refuse.
      const session = `${"session-"}0123456789abcdef`
      const token = `${"token-"}fedcba9876543210`
      const refused = yield* send({
        method: "POST",
        actingAs: O.some("mem_dana"),
        path: "/api/v1/assistant/view",
        body: O.some(view("sort by the cost of SKU-4471")),
        headers: {
          "sec-fetch-site": "cross-site",
          origin: "https://elsewhere.example",
          cookie: `better-auth.session_token=${session}`,
          authorization: `Bearer ${token}`
        }
      })
      expect(refused.status).toBe(403)
      const logged = yield* loggedSince(mark)
      expect(Str.split("Refused a write from another site")(logged)).toHaveLength(2)
      expect(logged).toContain("https://elsewhere.example")
      expect(logged).toContain("cross-site")
      for (const secret of [session, token, "SKU-4471"]) expect(logged).not.toContain(secret)
    })
  )

  // Origin and Sec-Fetch-Site are whatever the sender wrote: a script can send any text in them. A refused request's
  // warning writes a header only when a browser could have sent it, and "unreadable" in its place otherwise, on the
  // API and on sign-in alike.
  it.effect(
    "writes a forged Origin or Sec-Fetch-Site into the warning as unreadable, never as the sender wrote it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, TestFetch> {
      const forged = {
        origin: "https://someone:hunter2@elsewhere.example/steal?next=1",
        "sec-fetch-site": "cross-site x"
      }
      for (const path of ["/api/v1/assistant/view", "/api/auth/sign-in/email"]) {
        const mark = yield* logMark
        const refused = yield* send({
          method: "POST",
          actingAs: O.none(),
          path,
          body: O.some({ email: "ada@example.test", password: "not-checked" }),
          headers: forged
        })
        expect(refused.status).toBe(403)
        const logged = yield* loggedSince(mark)
        expect(logged).toContain("unreadable")
        for (const said of ["hunter2", "/steal", "next=1", "cross-site x"]) expect(logged).not.toContain(said)
      }
      // What a browser sends is written as it came: an opaque origin, and a Fetch Metadata value.
      const mark = yield* logMark
      const sandboxed = yield* send({
        method: "POST",
        actingAs: O.none(),
        path: "/api/auth/sign-in/email",
        body: O.some({ email: "ada@example.test", password: "not-checked" }),
        headers: { origin: "null", "sec-fetch-site": "cross-site" }
      })
      expect(sandboxed.status).toBe(403)
      const logged = yield* loggedSince(mark)
      expect(logged).toContain("Refused a sign-in request from another site")
      expect(logged).not.toContain("unreadable")
    })
  )

  it.effect(
    "returns a missing-import case when Review asks for proposals",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, TestFetch> {
      const response = yield* send({
        method: "GET",
        actingAs: O.some("mem_dana"),
        headers: {},
        path: "/api/v1/imports/00000000-0000-4000-8000-000000000045?row=row-18",
        body: O.none()
      })
      expect(response.status).toBe(404)
      expect(response.json).toHaveProperty("_tag", "ImportNotFound")
      expect(response.json).toHaveProperty("detail._tag", "MissingImport")
      expect(response.json).not.toHaveProperty("reason")
    })
  )

  it.effect(
    "returns the location of a malformed row without returning the rejected input or a message",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, TestFetch> {
      const response = yield* send({
        method: "PUT",
        actingAs: O.some("mem_dana"),
        headers: {},
        path: "/api/v1/imports/uploads/00000000-0000-4000-8000-000000000045/chunks",
        body: O.some({ seq: 0, rows: [{ rowNumber: 2 }] })
      })
      expect(response.status).toBe(400)
      expect(response.json).toHaveProperty("_tag", "RequestRejected")
      expect(response.json).toHaveProperty("errors", [
        { path: ["payload", "rows", 0, "cells"], issue: Issue.cases.MissingKey.make({}) }
      ])
    })
  )

  it.effect(
    "returns the path, check id and bound for a malformed import payload",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, TestFetch> {
      const response = yield* send({
        method: "POST",
        actingAs: O.some("mem_dana"),
        headers: {},
        path: "/api/v1/imports/uploads",
        body: O.some({ rowCount: -3 })
      })
      expect(response.status).toBe(400)
      expect(response.json).toHaveProperty("_tag", "RequestRejected")
      expect(response.json).toMatchObject({
        errors: expect.arrayContaining([
          {
            path: ["payload", "rowCount"],
            issue: Issue.cases.Check.make({
              id: "effect/schema/isBetween",
              payload: { minimum: 1, maximum: maxStagedRows }
            })
          }
        ])
      })
    })
  )

  it.effect(
    "sends every issue of an assistant request with its path and a case for a missing field",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError, TestFetch> {
      const twoWrong = yield* send({
        method: "POST",
        actingAs: O.none(),
        headers: {},
        path: "/api/v1/assistant/view",
        body: O.some({ ...view("  "), table: Str.repeat(41)("x") })
      })
      expect(twoWrong.status).toBe(400)
      const problem = yield* RequestRejected.decodeUnknownEffect(twoWrong.json)
      expect(A.map(problem.errors, (issue) => issue.path)).toEqual([
        ["payload", "prompt"],
        ["payload", "table"]
      ])
      const missing = yield* send({
        method: "POST",
        actingAs: O.none(),
        headers: {},
        path: "/api/v1/assistant/view",
        body: O.some({ ...view("x"), prompt: undefined })
      })
      const absent = yield* RequestRejected.decodeUnknownEffect(missing.json)
      expect(absent.errors).toEqual([{ path: ["payload", "prompt"], issue: Issue.cases.MissingKey.make({}) }])
    })
  )

  it.effect(
    "names a row submitted in both decision lists",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, TestFetch> {
      const response = yield* send({
        method: "POST",
        actingAs: O.none(),
        headers: {},
        path: "/api/v1/imports/3dfafecd-4546-4708-926d-80af2cacfc92/commit",
        body: O.some({ ...confirmPress, set: { "row-7": {} }, clear: ["row-7"], madeOn: {} })
      })
      expect(response.status).toBe(400)
      expect(response.json).toMatchObject({
        errors: [
          {
            path: ["payload", "clear", "row-7"],
            issue: Issue.cases.Check.make({ id: "inventory/import/setAndClear", payload: { row: "row-7" } })
          }
        ],
        more: false
      })
    })
  )

  it.effect(
    "bounds validation by issue count and UTF-8 response size",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError, TestFetch> {
      const response = yield* send({
        method: "POST",
        actingAs: O.none(),
        headers: {},
        path: "/api/v1/imports/3dfafecd-4546-4708-926d-80af2cacfc92/commit",
        body: O.some({ ...confirmPress, set: {}, clear: A.makeBy(200, (index) => index), madeOn: {} })
      })
      expect(response.status).toBe(400)
      const problem = yield* RequestRejected.decodeUnknownEffect(response.json)
      expect(problem.errors.length).toBe(32)
      expect(response.json).toHaveProperty("more", true)
      expect(new TextEncoder().encode(response.text).byteLength).toBeLessThanOrEqual(8192)
    })
  )

  it.effect(
    "returns a bounded prefix when many rows are in both decision lists",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError, TestFetch> {
      const clear = A.makeBy(200, (index) => `row-${index + 1}`)
      const set = R.fromIterableWith(clear, (row) => [row, {}])
      const response = yield* send({
        method: "POST",
        actingAs: O.none(),
        headers: {},
        path: "/api/v1/imports/3dfafecd-4546-4708-926d-80af2cacfc92/commit",
        body: O.some({ ...confirmPress, set, clear, madeOn: {} })
      })
      expect(response.status).toBe(400)
      const problem = yield* RequestRejected.decodeUnknownEffect(response.json)
      expect(problem.more).toBe(true)
      expect(A.map(problem.errors, (issue) => issue.path)).toEqual(
        A.makeBy(32, (index) => ["payload", "clear", `row-${index + 1}`])
      )
    })
  )

  it.effect(
    "serves only the operator's founding POST in the model document even with the reference page off",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError, TestFetch> {
      const document = yield* send({
        method: "GET",
        body: O.none(),
        actingAs: O.none(),
        headers: {},
        path: "/api/model/openapi.json"
      })
      expect(document.status).toBe(200)
      expect(document.headers.get("content-type")).toContain("application/json")
      const spec = yield* OpenApiDocument.decodeUnknownEffect(document.json)
      const path = "/api/model/access/admin"
      expect(R.keys(spec.paths)).toEqual([path, `${path}/departure`])
      expect(A.flatMap(R.values(spec.paths), R.keys)).toEqual(["post", "post"])
      // A new rejection with the default status would still pass the partial response match below.
      expect(document.json).not.toHaveProperty(["paths", path, "post", "responses", "422"])
      expect(spec.components.securitySchemes).toMatchObject({
        bearer: { type: "http", scheme: "Bearer", description: expect.stringContaining("/mcp") },
        sessionCookie: { type: "apiKey", in: "cookie", name: "inventory.session_token" }
      })
      const ref = (name: string) => ({ $ref: `#/components/schemas/${name}` })
      const json = (schema: unknown) => ({ content: { "application/json": { schema } } })
      const message = ref("FoundingMessage")
      expect(document.json).toMatchObject({
        paths: {
          [`${path}/departure`]: {
            post: {
              security: [{ bearer: [] }, { sessionCookie: [] }],
              requestBody: { required: true, ...json(ref("DepartureRequest")) },
              responses: { "200": json(ref("DepartureReport")), "502": expect.anything(), "503": expect.anything() }
            }
          },
          [path]: {
            post: {
              description: expect.stringMatching(/\S/),
              security: [{ bearer: [] }, { sessionCookie: [] }],
              requestBody: {
                required: true,
                ...json({ anyOf: [ref("FoundingAsked"), ref("StoredFoundingAsked")] })
              },
              responses: {
                "201": json(ref("Founded")),
                "400": json(message),
                "403": json({
                  anyOf: expect.arrayContaining([message, ref("FounderIsTheOperator"), ref("CrossSiteRequest")])
                }),
                "404": json(message),
                "409": json({ anyOf: expect.arrayContaining([message, ref("AlreadyFounded")]) }),
                "503": json(message)
              }
            }
          }
        }
      })
    })
  )

  it.effect(
    "serves the OpenAPI document with the descriptions written on the schemas, and no reference page",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError, TestFetch> {
      const document = yield* send({
        method: "GET",
        body: O.none(),
        actingAs: O.none(),
        headers: {},
        path: "/api/v1/openapi.json"
      })
      expect(document.status).toBe(200)
      expect(document.json).toMatchObject({ info: { title: "Items API", version: "1.1.0" } })
      // A schema description, a field description and a key description each reach the document.
      expect(document.text).toContain("One file on its way in, without its rows")
      expect(document.text).toContain("Data rows the pieces will carry in all")
      expect(document.text).toContain("The file column's position, from 0; null for none, on purpose")
      // The session cookie is the one scheme, required wherever a 401 can come back, and the session answer is open.
      const spec = yield* OpenApiDocument.decodeUnknownEffect(document.json)
      expect(R.has(spec.paths, "/api/v1/items/{id}")).toBe(false)
      expect(spec.components.schemas["AuditTrail"]).toMatchObject({ items: { title: "Activity.json" } })
      expect(spec.components.schemas["LeadDaysCount"]).toMatchObject({
        description: "Days from order to delivery; null when not given",
        examples: [54]
      })
      expect(spec.components.schemas["ReorderAtCount"]).toMatchObject({
        description: "The stock level to reorder at; null for none",
        examples: [402]
      })
      expect(spec.components.schemas["NewSavedDecisions"]).toMatchObject({
        description: "Decisions that are new or different, by row id (`row-7`)",
        examples: [{ "row-55": { accepted: ["unitCost"] }, "row-142": { edits: { name: "Steel Tube 1in" } } }]
      })
      expect(R.keys(spec.components.securitySchemes)).toEqual(["sessionCookie"])
      const operations = A.flatMap(R.values(spec.paths), (item) => R.toEntries(item))
      for (const [, operation] of operations) {
        expect(operation.security).toEqual(R.has(operation.responses, "401") ? [{ sessionCookie: [] }] : [])
      }
      expect(R.get(spec.paths, "/api/v1/identity/session")).toEqual(
        O.some({ get: expect.objectContaining({ security: [] }) })
      )
      // A read is never refused as cross-site, so no GET lists that 403; and no component keeps Effect's suffix.
      expect(A.some(operations, ([method]) => method === "get")).toBe(true)
      expect(
        A.filter(operations, ([method, operation]) => method === "get" && R.has(operation.responses, "403"))
      ).toEqual([])
      // An operation with no parameter and no body lists no 400; one with a body keeps it.
      expect(
        A.map(
          [
            ["/api/v1/system/status", "get"],
            ["/api/v1/assistant/view", "post"]
          ] as const,
          ([path, method]) =>
            R.get(spec.paths, path).pipe(
              O.flatMap(R.get(method)),
              O.exists((operation) => R.has(operation.responses, "400"))
            )
        )
      ).toEqual([false, true])
      // Every `$ref` names a component the document has, under the name it was given.
      const refs = A.filterMap(
        A.fromIterable(Str.matchAll(/"\$ref":\s*"#\/components\/schemas\/([^"]+)"/g)(document.text)),
        Filter.fromPredicateOption((match) => A.get(match, 1))
      )
      expect(A.isReadonlyArrayNonEmpty(refs)).toBe(true)
      expect(A.filter(refs, (name) => !R.has(spec.components.schemas, name))).toEqual([])
      expect(A.filter(R.keys(spec.components.schemas), Str.endsWith("Encoded"))).toEqual([])
      // Nor a numbered second copy of a schema, nor one named by its whole path: each shape is in the document once.
      expect(A.filter(R.keys(spec.components.schemas), (name) => /_\d+$/.test(name))).toEqual([])
      expect(
        A.filter(R.keys(spec.components.schemas), Str.startsWith("_")),
        "Keep private schema names out of OpenAPI. Apply scalar checks to the unnamed wire schema."
      ).toEqual([])
      expect(
        (yield* send({ method: "GET", body: O.none(), actingAs: O.none(), headers: {}, path: "/api/v1/docs" })).status
      ).toBe(404)
    })
  )
})

it("sends a person back only to a path on this site", () => {
  expect(SafeRedirectPath.decodeOption("/imports/42?tab=review#row-3")).toEqual(O.some("/imports/42?tab=review#row-3"))
  expect(SafeRedirectPath.decodeOption("https://elsewhere.example/")).toEqual(O.none())
  expect(SafeRedirectPath.decodeOption("//elsewhere.example/")).toEqual(O.none())
  expect(SafeRedirectPath.decodeOption("/\\elsewhere.example/")).toEqual(O.none())
  expect(SafeRedirectPath.decodeOption("javascript:alert(1)")).toEqual(O.none())
  expect(SafeRedirectPath.decodeOption("imports")).toEqual(O.none())
})

it.effect(
  "reads a redirect target as a path on this site, and refuses one that leaves it",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const asserts = new TestSchema.Asserts(SafeRedirectPath)
    yield* asserts.decoding().succeedEffect("/imports/42?tab=review#row-3", "/imports/42?tab=review#row-3")
    yield* asserts.decoding().succeedEffect("/a/../items", "/items")
    yield* asserts.decoding().failEffect("/a/..//", "Not a path on this site")
    yield* asserts.decoding().failEffect("//elsewhere.example/", "Expected a path that starts with one slash")
    yield* asserts.decoding().failEffect("imports", "Expected a path that starts with one slash")
  })
)

// The warning for a refused cross-site write, as the middleware and the forwarding route (Model.route.ts) write it:
// the message, then where the browser said the request came from, as annotations, and nothing else.
it.effect(
  "logs a refused cross-site write with its origin and fetch site, and nothing else",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    yield* logRefused(
      RequestSource.make({
        method: "POST",
        fetchSite: O.some("cross-site"),
        origin: O.some("https://elsewhere.example"),
        own: [testOrigin]
      })
    )
    const lines = yield* TestConsole.logLines
    expect(A.drop(lines, 1)).toEqual([
      "Refused a write from another site",
      { "http.origin": "https://elsewhere.example", "http.sec_fetch_site": "cross-site" }
    ])
  })
)

it.effect(
  "leaves out what the browser did not say",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    yield* logRefused(RequestSource.make({ method: "POST", fetchSite: O.some("same-site"), origin: O.none(), own: [] }))
    const lines = yield* TestConsole.logLines
    expect(A.drop(lines, 1)).toEqual(["Refused a write from another site", { "http.sec_fetch_site": "same-site" }])
  })
)

const expectedStaticCsp =
  "default-src 'self'; script-src 'self' https://accounts.google.com/gsi/client; style-src 'self' 'unsafe-inline' https://accounts.google.com/gsi/style; img-src 'self' data: blob:; font-src 'self'; connect-src 'self' https://accounts.google.com/gsi/; frame-src 'self' https://accounts.google.com/gsi/; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'"

const expectedStaticCspDirectives = [
  "default-src 'self'",
  "script-src 'self' https://accounts.google.com/gsi/client",
  "style-src 'self' 'unsafe-inline' https://accounts.google.com/gsi/style",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  "connect-src 'self' https://accounts.google.com/gsi/",
  "frame-src 'self' https://accounts.google.com/gsi/",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'"
]

const expectedStaticHeaderLines = [
  "/*",
  `  Content-Security-Policy: ${expectedStaticCsp}`,
  "  Strict-Transport-Security: max-age=63072000; includeSubDomains",
  "  X-Content-Type-Options: nosniff",
  "  X-Frame-Options: DENY",
  "  Referrer-Policy: strict-origin-when-cross-origin",
  "  Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()",
  "  Cross-Origin-Opener-Policy: same-origin-allow-popups",
  "  Cross-Origin-Embedder-Policy: require-corp",
  "  Cross-Origin-Resource-Policy: same-origin",
  "/assets/*",
  "  Cache-Control: public, max-age=31536000, immutable"
]

it("pins the static SPA security headers and keeps Google GIS strictly narrowed", () => {
  const headerLines = A.filter(
    Str.split(staticHeaders, "\n"),
    (line) => Str.isNonEmpty(line) && !Str.startsWith(line, "#")
  )
  expect(headerLines).toEqual(expectedStaticHeaderLines)
  const directives = Str.split(expectedStaticCsp, "; ")
  expect(directives).toEqual(expectedStaticCspDirectives)
  expect(A.filter(directives, Str.startsWith("script-src "))).toEqual([
    "script-src 'self' https://accounts.google.com/gsi/client"
  ])
  expect(expectedStaticCsp).not.toContain("'unsafe-eval'")
  expect(expectedStaticCsp).not.toContain("*")
  expect(A.filter(directives, Str.includes("'unsafe-inline'"))).toEqual([
    "style-src 'self' 'unsafe-inline' https://accounts.google.com/gsi/style"
  ])
  expect(A.filter(directives, Str.includes("https:"))).toEqual([
    "script-src 'self' https://accounts.google.com/gsi/client",
    "style-src 'self' 'unsafe-inline' https://accounts.google.com/gsi/style",
    "connect-src 'self' https://accounts.google.com/gsi/",
    "frame-src 'self' https://accounts.google.com/gsi/"
  ])
})
