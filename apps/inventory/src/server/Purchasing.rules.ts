/**
 * Browser boundary for the private purchasing exercise. A request cannot supply a host,
 * credentials for another service, account identity, or a confirmed catalog.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Str from "effect/String"
import * as Hex from "effect/encoding/Hex"

const prefix = "/purchasing/"
const service = "https://purchasing.internal"
const cookieName = "__Secure-purchase"
const sessionHeader = "X-Purchasing-Session"
const principalHeader = "X-Purchasing-Principal"
const cookieOf = (request: Request) =>
  /(?:^|;\s*)__Secure-purchase=([gm]\.[0-9a-f-]{36}\.[0-9a-f-]{36})(?:;|$)/u.exec(
    request.headers.get("cookie") ?? ""
  )?.[1]
const sessionCookies = (request: Request) =>
  A.filter(Str.split(request.headers.get("cookie") ?? "", ";"), (part) =>
    Str.startsWith(Str.trim(part), cookieName + "=")
  )
const api = (path: string) => Str.startsWith(path, prefix + "api/")

/**
 * Data from a confirmed import always requires the member who opened that exercise.
 *
 * @category predicates
 */
export const needsPurchasingMember = (request: Request) =>
  api(new URL(request.url).pathname) && cookieOf(request)?.startsWith("m.") === true

/**
 * The session lookup supplies both identifiers. Only their joint digest is bound to the session.
 *
 * @category models
 */
export interface PurchasingMember {
  readonly organizationId: string
  readonly memberId: string
}

const principal = async (actor: PurchasingMember) => {
  const bytes = new TextEncoder().encode(JSON.stringify([actor.organizationId, actor.memberId]))
  return Hex.encode(new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)))
}

/**
 * Accept same-origin JSON writes, including requests to open saved items.
 *
 * @category predicates
 */
export const purchasingWrite = (request: Request) =>
  request.method === "POST" &&
  request.headers.get("origin") === new URL(request.url).origin &&
  (!request.headers.has("sec-fetch-site") || request.headers.get("sec-fetch-site") === "same-origin") &&
  Str.toLowerCase(Str.trim(A.headNonEmpty(Str.split(request.headers.get("content-type") ?? "", ";")))) ===
    "application/json"

const deny = (status: number) => (message: string) =>
  Response.json({ message }, { status, headers: { "Cache-Control": "no-store" } })

const reads = ["/api/desk", "/api/contract", "/api/knowledge", "/api/knowledge/stream"]
const liveActions = ["/api/lineage/ask", "/api/knowledge/ingest", "/api/live/purchase"]
const writes = [
  ...liveActions,
  "/api/demo/session",
  "/api/demo/example",
  "/api/demo/new",
  "/api/knowledge/interpret",
  "/api/knowledge/draft/preview",
  "/api/knowledge/draft/approve",
  "/api/knowledge/draft/install",
  "/api/knowledge/mark",
  "/api/knowledge/review",
  "/api/knowledge/install",
  "/api/preview",
  "/api/install",
  "/api/documents",
  "/api/reviews",
  "/api/buyer",
  "/api/create",
  "/api/grant",
  "/api/revoke"
]
const missing = () => deny(404)("Unknown purchasing page.")

/**
 * Construct a new request for a known service route. Strip site cookies, authorization,
 * client identity and all internal headers. A role grant only travels with a live purchase.
 *
 * @category constructors
 */
export async function purchasingRequest({
  request,
  member
}: {
  readonly request: Request
  readonly member?: PurchasingMember | undefined
}): Promise<Request | Response> {
  const url = new URL(request.url)
  if (url.search || !Str.startsWith(url.pathname, prefix)) return missing()
  const path = Str.slice(url.pathname, prefix.length - 1)
  const headers = new Headers()
  if (api(url.pathname)) {
    const write = request.method === "POST"
    if (write ? !A.contains(writes, path) : request.method !== "GET" || !A.contains(reads, path)) return missing()
    if (
      write
        ? !purchasingWrite(request)
        : (request.headers.has("origin") && request.headers.get("origin") !== url.origin) ||
          (request.headers.has("sec-fetch-site") && request.headers.get("sec-fetch-site") !== "same-origin") ||
          (path !== "/api/knowledge/stream" && request.headers.get("X-Purchasing-Client") !== "desk")
    )
      return deny(403)("Open Purchasing from the same website.")
    const cookie = cookieOf(request)
    const cookies = sessionCookies(request)
    if (A.length(cookies) > 1 || (!cookie && A.isReadonlyArrayNonEmpty(cookies)))
      return deny(400)("Use a single exercise session.")
    if (cookie) headers.set(sessionHeader, cookie)
    if (needsPurchasingMember(request)) {
      if (!member) return deny(401)("Sign in again to reopen this saved sample.")
      headers.set(principalHeader, await principal(member))
    }
    if (write) {
      headers.set("Content-Type", "application/json")
      if (request.headers.get("X-Purchasing-Mode") === "live" && A.contains(liveActions, path)) {
        headers.set("X-Purchasing-Mode", "live")
        const grant = request.headers.get("X-Order-Grant")
        if (grant && path === "/api/live/purchase") headers.set("X-Order-Grant", grant)
      }
    }
  } else if (request.method !== "GET" || !(path === "/" || /^\/[a-z0-9.-]+\.(?:js|css|woff2|svg)$/u.test(path))) {
    return missing()
  }
  const stream = request.body ? { body: request.body, duplex: "half" as const } : {}
  return new Request(service + path, {
    method: request.method,
    headers,
    ...stream,
    signal: request.signal,
    redirect: "manual"
  })
}

/**
 * Only the website can construct this launch from a current membership and a checked catalog read.
 *
 * @category constructors
 */
export async function confirmedPurchasingRequest({
  member,
  read
}: {
  readonly member: PurchasingMember
  readonly read: {
    readonly importId: string
    readonly batchId: string
    readonly organizationId: string
    readonly items: ReadonlyArray<unknown>
    readonly at: string
  }
}): Promise<Request> {
  const scope = { organizationId: member.organizationId, importId: read.importId, batchId: read.batchId }
  return new Request(service + "/internal/confirmed", {
    method: "POST",
    headers: { "Content-Type": "application/json", [principalHeader]: await principal(member) },
    body: JSON.stringify({ scope, confirmed: read }),
    redirect: "manual"
  })
}
