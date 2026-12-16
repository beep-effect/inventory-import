/**
 * The authenticated member and any delegation on a knowledge command.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import * as Domain from "@alchemy.run/domain"

import { AgentRun } from "@inventory/kernel/AgentRun"
import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
import { Role } from "@inventory/kernel/Role"

import { $I } from "../internal/identity.ts"

/**
 * Organization membership and the role cap presented by a trusted session.
 *
 * @see {@link Actor.Encoded} for the session fields and optional delegation.
 * @category models
 */
export class Actor extends S.Opaque<Actor, { readonly brand: unique symbol }>()(
  S.Struct({
    organizationId: OrganizationId.annotateKey({ description: "Organization of this session." }),
    memberId: MemberId.annotateKey({ description: "Authenticated member." }),
    role: Role.annotateKey({ description: "Member role in this organization." }),
    agent: AgentRun.annotateKey({ description: "Delegated run and its maximum role." }).pipe(S.OptionFromOptionalKey)
  }).pipe($I.annotate("Actor", { description: "The member acting on a knowledge item." }))
) {}
export declare namespace Actor {
  /**
   * Session identity supplied to the knowledge model.
   *
   * @see {@link Actor} for checking membership and decoding the optional agent.
   * @category models
   */
  export interface Encoded {
    readonly organizationId: OrganizationId.Encoded
    readonly memberId: MemberId.Encoded
    readonly role: Role.Encoded
    readonly agent?: AgentRun.Encoded
  }
}

/**
 * The session identity a command checks before reading proposal history.
 *
 * @category services
 */
export class CurrentActor extends Domain.RequestContext<CurrentActor>()(
  $I.requestContext("Actor", "CurrentActor"),
  Actor
) {}
