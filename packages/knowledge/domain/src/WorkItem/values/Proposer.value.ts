/**
 * The actor who submitted evidence or raised a challenge.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { MemberId } from "@inventory/kernel/Ids"
import { ProbeResult } from "@inventory/knowledge-contract/values/ProbeResult.value"
import { Revision } from "@inventory/knowledge-contract/values/Revision.value"

import { $I } from "../../internal/identity.ts"
import { SessionLabel } from "./SessionLabel.value.ts"

/**
 * The actor who submitted evidence or raised a challenge.
 *
 * @see {@link Proposer.Encoded} for the identity fields for each kind of proposer.
 * @category models
 */
export const Proposer = S.TaggedUnion({
  Person: { memberId: MemberId.annotateKey({ description: "Member submitting the claim." }) },
  Agent: {
    memberId: MemberId.annotateKey({ description: "Responsible member." }),
    agent: S.NonEmptyString.annotateKey({ description: "Name from the agent run." }),
    session: SessionLabel.annotateKey({ description: "Session attribution." }).pipe(S.OptionFromOptionalKey),
    model: S.NonEmptyString.annotateKey({ description: "Model used by the agent." }).pipe(S.OptionFromOptionalKey)
  },
  Recheck: {
    result: ProbeResult.annotateKey({ description: "Failed check." }),
    against: Revision.annotateKey({ description: "Published revision challenged." })
  }
}).pipe($I.annotate("Proposer", { description: "The actor who submitted evidence or raised a challenge." }))
export type Proposer = typeof Proposer.Type
export declare namespace Proposer {
  /**
   * The Agent case of Proposer.
   *
   * @category models
   */
  export type Agent = Extract<Proposer, { readonly _tag: "Agent" }>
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

      readonly memberId: MemberId.Encoded
      readonly agent: string
      readonly session?: SessionLabel.Encoded
      readonly model?: string
    }
  }
  /**
   * The Person case of Proposer.
   *
   * @category models
   */
  export type Person = Extract<Proposer, { readonly _tag: "Person" }>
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

      readonly memberId: MemberId.Encoded
    }
  }
  /**
   * The Recheck case of Proposer.
   *
   * @category models
   */
  export type Recheck = Extract<Proposer, { readonly _tag: "Recheck" }>
  /**
   * Encoded fields for Recheck.
   *
   * @category models
   */
  export namespace Recheck {
    /**
     * The Recheck case on the wire.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Recheck"

      readonly result: ProbeResult.Encoded
      readonly against: Revision.Encoded
    }
  }
  /**
   * The encoded form of Proposer.
   *
   * @see {@link Proposer} for selecting the identity fields by proposer tag.
   * @category models
   */
  export type Encoded = Agent.Encoded | Person.Encoded | Recheck.Encoded
}
