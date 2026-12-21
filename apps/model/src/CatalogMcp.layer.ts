/**
 * Read-only Items tools for the stateless MCP transport on the model Worker.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as McpProtocol from "effect/ai/McpProtocol"
import * as McpServer from "effect/ai/McpServer"
import * as Headers from "effect/http/Headers"

import * as DomainAi from "@alchemy.run/domain/Ai"

import { Actor, CurrentActor } from "@inventory/catalog-domain/Actor/Actor.context"
import { Session } from "@inventory/catalog-domain/Actor/Session.middleware"
import { CatalogMemberApi } from "@inventory/catalog-domain/CatalogMember.api"
import { AccessReason, NotSignedIn } from "@inventory/kernel/AccessError"
import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
import type { Member } from "@inventory/kernel/Member"
import type { SessionLookupShape } from "@inventory/kernel/SessionLookup"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

/**
 * The complete read surface shared by the table assistant and the MCP server.
 *
 * @category constants
 */
export const itemReads = ["ItemFacets", "ItemsPage"] as const satisfies ReadonlyArray<
  DomainAi.Exposable<typeof CatalogMemberApi>
>

/**
 * Register the two catalog queries for a single request. The host provides the catalog model and its member
 * session. No command is available through this transport.
 *
 * @category layers
 */
export const CatalogMcp = McpServer.layerHttpRequestScoped({
  name: "inventory",
  version: "1.0.0",
  path: "/mcp",
  protocols: [McpProtocol.v2026_07_28],
  registrations: DomainAi.toMcp(CatalogMemberApi, { expose: itemReads })
})

const memberHeader = "x-inventory-mcp-member"
const organizationHeader = "x-inventory-mcp-organization"

/**
 * Forward the site-verified membership over the private binding. Replace both identifiers and strip credentials.
 *
 * @category constructors
 */
export const catalogMcpRequest = (input: {
  readonly web: Request
  readonly member: Pick<Member, "id" | "organizationId">
}) => {
  const request = new Request("http://model/mcp", input.web)
  request.headers.delete("cookie")
  request.headers.delete("authorization")
  request.headers.set(memberHeader, input.member.id)
  request.headers.set(organizationHeader, input.member.organizationId)
  return request
}

/**
 * Only the private MCP handler uses this session. Resolve the current membership again before each query.
 *
 * @category constructors
 */
export const catalogMcpSession = (sessions: SessionLookupShape) => {
  const refused = NotSignedIn.make({ detail: AccessReason.cases.SignIn.make({}), cause: "NoSession" })
  const actor = Effect.fn("CatalogMcp.actor")(function* (
    headers: Headers.Headers
  ): Effect.fn.Return<Actor, NotSignedIn | StorageUnavailable> {
    const id = O.flatMap(Headers.get(headers, memberHeader), MemberId.decodeOption)
    const organizationId = O.flatMap(Headers.get(headers, organizationHeader), OrganizationId.decodeOption)
    if (O.isNone(id) || O.isNone(organizationId)) return yield* refused
    const current = yield* sessions.memberNow({ id: id.value, organizationId: organizationId.value })
    if (O.isNone(current)) return yield* refused
    const member = current.value
    return Actor.make({
      organizationId: member.organizationId,
      memberId: member.id,
      name: member.name,
      role: member.role,
      agent: O.none()
    })
  })
  return Session.of((effect, { headers }) => Effect.provideServiceEffect(effect, CurrentActor, actor(headers)))
}
