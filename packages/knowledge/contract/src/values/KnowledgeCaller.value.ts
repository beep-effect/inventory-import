/**
 * Who called a knowledge route, as its credential says: a signed-in person, or an agent's token for a member. The
 * route sets a proposal's proposer and a ruling's ruler from this, never from the request body.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { AgentRun } from "@inventory/kernel/AgentRun"
import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
import { Role } from "@inventory/kernel/Role"

import { $I } from "../internal/identity.ts"

/**
 * Who called a knowledge route, as its credential says.
 *
 * **Details**
 *
 * A `Person` is signed in with a session; an `Agent` holds a member's access token. An `Agent`'s `run` names its OAuth
 * client and caps it at the role its token's scope allows (`agentCapFor`), so the model judges both the member's role
 * and the cap.
 *
 * @see {@link KnowledgeCaller.Encoded} for the two cases on the wire.
 * @category models
 */
export const KnowledgeCaller = S.TaggedUnion({
  Person: {
    organizationId: OrganizationId.annotateKey({ description: "Organization of the session." }),
    memberId: MemberId.annotateKey({ description: "Signed-in member." }),
    role: Role.annotateKey({ description: "Member role in this organization." })
  },
  Agent: {
    organizationId: OrganizationId.annotateKey({ description: "Organization the token names." }),
    memberId: MemberId.annotateKey({ description: "Member who approved the token." }),
    role: Role.annotateKey({ description: "That member's role in this organization." }),
    run: AgentRun.annotateKey({ description: "The token's client and the most it may do." })
  }
}).pipe($I.annotate("KnowledgeCaller", { description: "Who called a knowledge route, as its credential says." }))
export type KnowledgeCaller = typeof KnowledgeCaller.Type
export declare namespace KnowledgeCaller {
  /**
   * The Person case of KnowledgeCaller.
   *
   * @category models
   */
  export type Person = Extract<KnowledgeCaller, { readonly _tag: "Person" }>
  /**
   * Encoded fields for Person.
   *
   * @category models
   */
  export namespace Person {
    /**
     * The Person case on the wire.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Person"
      readonly organizationId: OrganizationId.Encoded
      readonly memberId: MemberId.Encoded
      readonly role: Role.Encoded
    }
  }
  /**
   * The Agent case of KnowledgeCaller.
   *
   * @category models
   */
  export type Agent = Extract<KnowledgeCaller, { readonly _tag: "Agent" }>
  /**
   * Encoded fields for Agent.
   *
   * @category models
   */
  export namespace Agent {
    /**
     * The Agent case on the wire.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Agent"
      readonly organizationId: OrganizationId.Encoded
      readonly memberId: MemberId.Encoded
      readonly role: Role.Encoded
      readonly run: AgentRun.Encoded
    }
  }
  /**
   * The encoded form of KnowledgeCaller.
   *
   * @see {@link KnowledgeCaller} for the credential each case comes from.
   * @category models
   */
  export type Encoded = Person.Encoded | Agent.Encoded
}
