/**
 * Which models the model's Worker hosts, and each one's two addresses on it: `/<model>/member` for what a member's page
 * may send, `/<model>/server` for what only the site's Worker sends ("A model's address: `/api/model/<model>/member`",
 * `explorations/alchemy-domain/DECISIONS.md`, "Move 3, second round"). The site's Worker forwards a page's call from
 * `/api/model/<model>/member` to the first, and the web's client sends there. The one thing not to break: the list is
 * closed, so a name that is not hosted reaches no Api, and a model joins by being added here and to the Worker's table
 * of Apis (`Models.host.ts`), which the type-check holds to this list.
 *
 * @packageDocumentation
 */

import type * as O from "effect/Option"
import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

/**
 * The models the Worker hosts, by the name their addresses carry: the usage model and the catalog's (host-14).
 *
 * @category schemas
 */
export const HostedModel = LiteralKit(["usage", "catalog"]).annotate({
  identifier: "@inventory/model-app/HostedModel/HostedModel",
  description: "A model the model's Worker hosts, by the name its addresses carry",
  examples: ["usage", "catalog"]
})

/**
 * One model the Worker hosts.
 *
 * @category models
 */
export type HostedModel = typeof HostedModel.Type

/**
 * `HostedModel` on the wire.
 *
 * @category models
 */
export declare namespace HostedModel {
  export type Encoded = "usage" | "catalog"
}

/** Which of a model's two Apis a path's second segment names. */
const ApiSegment = LiteralKit(["member", "server"]).annotate({
  description: "The member or server segment of a hosted model's address"
})

/** One segment selecting a hosted model's Api. */
export type ApiSegment = typeof ApiSegment.Type

/** The segment when it names one of the hosted model's two Apis. */
export const apiSegmentOf: (input: unknown) => O.Option<ApiSegment> = S.decodeUnknownOption(ApiSegment)

/**
 * Where a member's page reaches `model` on the Worker: `/usage/member`. A live read's address adds the member's id as
 * its last segment (decided by the rule on 2026-11-27, for Benjamin to overrule), so a path under it is the member's
 * too.
 *
 * @category behaviour
 */
export const memberPathOf = (model: HostedModel): string => `/${model}/${ApiSegment.Enum.member}`

/**
 * Where the site's Worker reaches what only a server may send to `model` (`TakeCall` for usage), over the service
 * binding: `/usage/server`.
 *
 * @category behaviour
 */
export const serverPathOf = (model: HostedModel): string => `/${model}/${ApiSegment.Enum.server}`
