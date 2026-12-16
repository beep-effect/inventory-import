/**
 * Exercise the website boundary without external services, a model key or real account data.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as Effect from "effect/Effect"
import type * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Digest from "effect/crypto/Digest"

import {
  confirmedPurchasingRequest,
  needsPurchasingMember,
  purchasingRequest,
  purchasingResponse,
  purchasingWrite
} from "../../src/server/Purchasing.rules.ts"
import type { UnreadablePage } from "../../src/server/Security.rules.ts"
import { withSecurityHeaders } from "../../src/server/Security.rules.ts"

const origin = "https://inventory.example"
const url = origin + "/purchasing/"
const session = "cd52e65e-0a6b-4b3a-96bd-e50a4b8691cb.ef498b43-7342-457b-842b-4b00b48b9e5b"
const guest = "__Secure-purchase=g." + session
const saved = "__Secure-purchase=m." + session
const member = { organizationId: "org_example", memberId: "mem_editor" }
const headers = {
  cookie: guest + "; site_session=other",
  origin,
  "content-type": "application/json; charset=utf-8",
  "sec-fetch-site": "same-origin",
  "X-Purchasing-Client": "desk",
  "X-Purchasing-Principal": "browser-supplied",
  "X-Purchasing-Session": "browser-supplied",
  "X-Order-Grant": "only-for-this-purchase",
  "X-Purchasing-Mode": "live",
  authorization: "Basic example"
}
const post = (path: string) => new Request(url + path, { method: "POST", headers, body: "{}" })

layer(Digest.layerWebCrypto)("the purchasing website boundary", (it) => {
  it.effect(
    "serves the workspace module and its styles without forwarding member or exercise credentials",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError, Digest.Digest> {
      for (const file of ["workspace.js", "workspace.css"]) {
        const request = new Request(url + file, { headers: { ...headers, cookie: saved + "; site_session=other" } })
        const asset = yield* purchasingRequest({ request, member })
        assertTrue(asset instanceof Request)
        expect(asset.url).toBe("https://purchasing.internal/" + file)
        expect(asset.method).toBe("GET")
        expect(asset.headers.has("cookie")).toBe(false)
        expect(asset.headers.has("authorization")).toBe(false)
        expect(asset.headers.has("X-Purchasing-Principal")).toBe(false)
        expect(asset.headers.has("X-Purchasing-Session")).toBe(false)
      }
    })
  )

  it.effect(
    "keeps the exercise cookie separate and sends the grant to one live operation only",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError, Digest.Digest> {
      const request = post("api/lineage/ask")
      const question = yield* purchasingRequest({ request })
      assertTrue(question instanceof Request)
      expect(question.url).toBe("https://purchasing.internal/api/lineage/ask")
      expect(question.headers.get("cookie")).toBeNull()
      expect(question.headers.get("authorization")).toBeNull()
      expect(question.headers.get("X-Purchasing-Principal")).toBeNull()
      expect(question.headers.get("X-Order-Grant")).toBeNull()
      expect(question.headers.get("X-Purchasing-Session")).toBe("g." + session)
      expect(question.headers.get("X-Purchasing-Mode")).toBe("live")
      const body = yield* Effect.promise(() => question.text())
      expect(body).toBe("{}")
      const delegated = yield* purchasingRequest({ request: post("api/live/purchase") })
      assertTrue(delegated instanceof Request)
      expect(delegated.headers.get("X-Order-Grant")).toBe("only-for-this-purchase")
      const local = post("api/live/purchase")
      local.headers.delete("X-Purchasing-Mode")
      const withheld = yield* purchasingRequest({ request: local })
      assertTrue(withheld instanceof Request)
      expect(withheld.headers.get("X-Order-Grant")).toBeNull()
    })
  )

  it.effect(
    "opens a fictional desk only on an explicit same-site choice and sends no saved record or authority",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError, Digest.Digest> {
      const choice = post("api/guest")
      choice.headers.set("cookie", saved)
      expect(needsPurchasingMember(choice)).toBe(false)
      const opened = yield* purchasingRequest({ request: choice, member })
      assertTrue(opened instanceof Request)
      expect(opened.url).toBe("https://purchasing.internal/api/desk")
      expect(opened.method).toBe("GET")
      expect(opened.body).toBeNull()
      for (const name of [
        "cookie",
        "authorization",
        "X-Purchasing-Session",
        "X-Purchasing-Principal",
        "X-Order-Grant",
        "X-Purchasing-Mode",
        "X-Purchasing-Client",
        "content-type"
      ])
        expect(opened.headers.has(name)).toBe(false)
      const navigate = new Request(url + "api/guest", { headers: { ...headers, cookie: saved } })
      expect(needsPurchasingMember(navigate)).toBe(true)
      const refused = yield* purchasingRequest({ request: navigate, member })
      assertTrue(refused instanceof Response)
      expect(refused.status).toBe(404)
      const elapsed = post("api/guest")
      elapsed.headers.delete("cookie")
      const fresh = yield* purchasingRequest({ request: elapsed })
      assertTrue(fresh instanceof Request)
      expect(fresh.url).toBe("https://purchasing.internal/api/desk")
      expect(fresh.headers.has("X-Purchasing-Session")).toBe(false)
      expect(fresh.headers.has("X-Purchasing-Principal")).toBe(false)
    })
  )

  it.effect(
    "a late guest response cannot select itself over a newly confirmed import in either cookie order",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError, Digest.Digest> {
      const choice = post("api/guest")
      choice.headers.set("cookie", saved)
      const attributes = "; Path=/purchasing/; Secure; HttpOnly; SameSite=Strict; Max-Age=3600"
      const response = new Response("{}", { headers: { "Set-Cookie": guest + attributes } })
      const late = purchasingResponse(choice)(response)
      const selected = "__Secure-purchase-guest=cd52e65e-0a6b-4b3a-96bd-e50a4b8691cb.g." + session
      expect(late.headers.get("Set-Cookie")).toBe(selected + attributes)
      const read = (cookie: string) => new Request(url + "api/desk", { headers: { ...headers, cookie } })
      const current = read(saved + "; " + selected)
      expect(needsPurchasingMember(current)).toBe(false)
      const opened = yield* purchasingRequest({ request: current })
      assertTrue(opened instanceof Request)
      expect(opened.headers.get("X-Purchasing-Session")).toBe("g." + session)
      expect(opened.headers.has("X-Purchasing-Principal")).toBe(false)

      const next = "m.736bcc8c-976e-4e4e-bcb7-20419dc2718f.f9febcc1-2400-4620-af23-c7cedc434af2"
      const confirmed = "__Secure-purchase=" + next
      for (const cookie of [confirmed + "; " + selected, selected + "; " + confirmed]) {
        const request = read(cookie)
        expect(needsPurchasingMember(request)).toBe(true)
        const refused = yield* purchasingRequest({ request })
        assertTrue(refused instanceof Response)
        expect(refused.status).toBe(401)
        const linked = yield* purchasingRequest({ request, member })
        assertTrue(linked instanceof Request)
        expect(linked.headers.get("X-Purchasing-Session")).toBe(next)
        expect(linked.headers.has("X-Purchasing-Principal")).toBe(true)
      }
      const duplicate = yield* purchasingRequest({ request: read(selected + "; " + selected) })
      assertTrue(duplicate instanceof Response)
      expect(duplicate.status).toBe(400)
    })
  )

  it.effect(
    "rejects a guest switch from a different site, an ambiguous cookie or an existing guest exercise",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError, Digest.Digest> {
      const cross = post("api/guest")
      cross.headers.set("cookie", saved)
      cross.headers.set("origin", "https://elsewhere.example")
      const ambiguous = post("api/guest")
      ambiguous.headers.set("cookie", saved + "; " + guest)
      const unmarked = post("api/guest")
      unmarked.headers.delete("X-Purchasing-Client")
      for (const [request, status] of [
        [cross, 403],
        [unmarked, 403],
        [ambiguous, 400],
        [post("api/guest"), 409],
        [post("api/guest?importId=other"), 404]
      ] as const) {
        const denied = yield* purchasingRequest({ request })
        assertTrue(denied instanceof Response)
        expect(denied.status).toBe(status)
        expect(denied.headers.has("set-cookie")).toBe(false)
      }
    })
  )

  it.effect(
    "requires the member to reopen an imported sample and never accepts a browser launch",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError, Digest.Digest> {
      const request = new Request(url + "api/desk", { headers: { ...headers, cookie: saved } })
      expect(needsPurchasingMember(request)).toBe(true)
      const refusal = yield* purchasingRequest({ request })
      assertTrue(refusal instanceof Response)
      expect(refusal.status).toBe(401)
      const open = yield* purchasingRequest({ request, member })
      assertTrue(open instanceof Request)
      const read = {
        organizationId: member.organizationId,
        importId: "file",
        batchId: "batch",
        items: [],
        at: "2026-12-01T00:00:00.000Z"
      }
      const handoff = yield* confirmedPurchasingRequest({ member, read })
      expect(handoff.url).toBe("https://purchasing.internal/internal/confirmed")
      const principal = open.headers.get("X-Purchasing-Principal")
      expect(principal).toMatch(/^[a-f0-9]{64}$/u)
      expect(principal).toBe(handoff.headers.get("X-Purchasing-Principal"))
      expect(handoff.headers.get("cookie")).toBeNull()
      const other = yield* purchasingRequest({ request, member: { ...member, memberId: "mem_other" } })
      assertTrue(other instanceof Request)
      expect(other.headers.get("X-Purchasing-Principal")).not.toBe(principal)
      for (const path of ["internal/confirmed", "api/agent", "api/desk?organization=org_other", "api/other"]) {
        const denied = yield* purchasingRequest({ request: post(path) })
        assertTrue(denied instanceof Response)
        expect(denied.status).toBe(404)
      }
    })
  )

  it.effect(
    "refuses cross-site posts, unauthenticated browser navigations to data, and duplicate exercise cookies",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError, Digest.Digest> {
      const cross = post("api/knowledge/ingest")
      cross.headers.set("origin", "https://elsewhere.example")
      expect(purchasingWrite(cross)).toBe(false)
      for (const request of [cross, new Request(url + "api/desk")]) {
        const denied = yield* purchasingRequest({ request })
        assertTrue(denied instanceof Response)
        expect(denied.status).toBe(403)
      }
      const invalid = "__Secure-purchase=invalid"
      for (const cookie of [
        guest + "; " + saved,
        invalid,
        guest + "; " + invalid,
        invalid + "; " + saved,
        guest + "; " + guest
      ]) {
        const request = new Request(url + "api/desk", { headers: { ...headers, cookie } })
        const denied = yield* purchasingRequest({ request, member })
        assertTrue(denied instanceof Response)
        expect(denied.status).toBe(400)
      }
    })
  )

  it.effect(
    "allows the exercise shell to load same-origin assets and keeps the API policy on every other response",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, UnreadablePage, Digest.Digest> {
      const page = () => new Response("<!doctype html>", { headers: { "content-type": "text/html" } })
      const html = yield* withSecurityHeaders(page(), new Request(url))
      const policy = html.headers.get("content-security-policy")
      expect(policy).toContain("default-src 'self'")
      expect(policy).toContain("connect-src 'self'")
      expect(policy).toContain("frame-ancestors 'none'")
      expect(html.headers.get("cache-control")).toBe("no-store")
      for (const path of ["api/desk", "other", ""]) {
        const response = Str.isNonEmpty(path) ? page() : Response.json({})
        const other = yield* withSecurityHeaders(response, new Request(url + path))
        expect(other.headers.get("content-security-policy")).toBe("default-src 'none'; frame-ancestors 'none'")
      }
    })
  )
})
