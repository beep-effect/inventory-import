/**
 * Who sends a command about people, as the access model reads it: the organization, the member and the role, the
 * agent acting for them, and whether an operator is at the keyboard. The middleware that provides it is `Session`
 * (`Session.middleware.ts`). The one thing not to break: a decide reads who acts from here and never from a command, so
 * no sender can say who they are.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import * as Domain from "@alchemy.run/domain"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { absentAsNone } from "@beep/schema/Wire"

import { AgentRun } from "@inventory/kernel/AgentRun"
import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
import { Role } from "@inventory/kernel/Role"

import { $I } from "../internal/identity.ts"

/**
 * Whether an operator acts: none, an operator impersonating this member, or a named operator signed in as a member
 *
 * **Details**
 *
 * `Impersonating` is an operator signed in as the person; `Named` is an account on the stage's operator list acting
 * under its own membership. Both are refused every change of people, as the People handlers refuse them today.
 *
 * @see {@link OperatorPresence.Encoded} for the words used to record operator involvement
 * @category models
 */
export const OperatorPresence = LiteralKit(["None", "Impersonating", "Named"]).pipe(
  $I.annotate("OperatorPresence", {
    description:
      "Whether an operator acts: none, an operator impersonating this member, or a named operator signed in as a member"
  })
)
export type OperatorPresence = typeof OperatorPresence.Type
export declare namespace OperatorPresence {
  /**
   * The operator's presence as its word on the wire.
   *
   * @see {@link OperatorPresence} for the schema that distinguishes impersonation from a named operator
   * @category models
   */
  export type Encoded = "None" | "Impersonating" | "Named"
}

/**
 * The member a command about people acts as, with the agent and the operator behind them
 *
 * **Details**
 *
 * The ids are the kernel's: the model compares them and never reads inside them.
 * `agent` identifies the {@link AgentRun} acting for the person. A person's own action omits it on the wire and
 * decodes it as `O.none()`. The `operator` field uses {@link OperatorPresence} to distinguish a named operator
 * from one acting as someone else. No name and no email: what the model records holds ids only.
 *
 * @see {@link Actor.Encoded} for the session fields supplied to a people decision
 * @category models
 */
export class Actor extends S.Opaque<Actor, { readonly brand: unique symbol }>()(
  S.Struct({
    organizationId: OrganizationId.pipe(S.annotateKey({ description: "The organization the person acts in" })),
    memberId: MemberId.pipe(S.annotateKey({ description: "Who this is: people are told apart by this id" })),
    role: Role.pipe(S.annotateKey({ description: "What their session says they may do there" })),
    agent: AgentRun.pipe(
      absentAsNone({ description: "The agent acting for them, when one is, and the most it may do" })
    ),
    operator: OperatorPresence.pipe(S.annotateKey({ description: "Whether an operator is at the keyboard" }))
  }).pipe(
    $I.annotate("Actor", {
      description: "The member a command about people acts as, with the agent and the operator behind them"
    })
  )
) {}
export declare namespace Actor {
  /**
   * The `Actor` shape as it is encoded.
   *
   * @see {@link Actor} for the schema that checks who acts on a member's behalf
   * @category models
   */
  export interface Encoded {
    readonly organizationId: OrganizationId.Encoded
    readonly memberId: MemberId.Encoded
    readonly role: Role.Encoded
    readonly agent?: AgentRun.Encoded
    readonly operator: OperatorPresence.Encoded
  }
}

/**
 * The member asking, provided around every command about people by `Session`, and in a story by `Story.provide`.
 *
 * @see {@link Actor} for the identity supplied by the session
 * @category services
 */
export class CurrentActor extends Domain.RequestContext<CurrentActor>()(
  $I.requestContext("Actor", "CurrentActor"),
  Actor
) {}
