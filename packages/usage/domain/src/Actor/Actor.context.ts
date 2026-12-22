/**
 * The usage model's request context carries the acting member, their organization and their role with each command.
 *
 * **Details**
 *
 * `Session` supplies this context from the kernel's shared session lookup. Decisions and read validation take identity
 * from the context; command payloads and view keys supply no identity. The usage model declares its own context so
 * the prover can read its definition through a relative import.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import * as Domain from "@alchemy.run/domain"

import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
import { Role } from "@inventory/kernel/Role"

import { $I } from "../internal/identity.ts"

/**
 * The person a command or a read of the usage model acts as
 *
 * **Details**
 *
 * The person a command or a read acts as. The ids are the texts of the kernel's `OrganizationId` and `MemberId`: the
 * model compares them and never reads inside them.
 *
 * @see {@link Actor.Encoded} for fields such as `organizationId` and `memberId`
 * @see {@link MemberId} for the identity of the member within that organization
 * @see {@link OrganizationId} for the organization the actor belongs to
 * @category models
 */
export class Actor extends S.Opaque<Actor, { readonly brand: unique symbol }>()(
  S.Struct({
    organizationId: OrganizationId.pipe(S.annotateKey({ description: "The organization the person acts in" })),
    memberId: MemberId.pipe(S.annotateKey({ description: "Who this is: people are told apart by this id" })),
    role: Role.pipe(S.annotateKey({ description: "What they may do there: a viewer takes only the assistant's call" }))
  }).pipe($I.annotate("Actor", { description: "The person a command or a read of the usage model acts as" }))
) {
  static readonly is = S.is(this)
}
export declare namespace Actor {
  /**
   * The organization, member and role passed to the allowance model's request context.
   *
   * @see {@link Actor} for the schema that checks fields such as `organizationId` and `memberId`
   * @category models
   */
  export interface Encoded {
    readonly organizationId: OrganizationId.Encoded
    readonly memberId: MemberId.Encoded
    readonly role: Role.Encoded
  }
}

/**
 * The person asking, provided around every command and read by the session, and in a story by `Story.provide`.
 *
 * @category services
 */
export class CurrentActor extends Domain.RequestContext<CurrentActor>()(
  $I.requestContext("Actor", "CurrentActor"),
  Actor
) {}
