/**
 * The dependency named by a claim, including its target.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { WellFormedText } from "@beep/schema/WellFormedText"

import { $I } from "../internal/identity.ts"

/**
 * The dependency named by a claim, including its target.
 *
 * @see {@link Reason.Encoded} for the dependency tag and its target fields.
 * @category models
 */
export const Reason = S.TaggedUnion({
  WaitsOnPullRequest: {
    number: S.Natural.check(S.isGreaterThan(0)).annotateKey({ description: "Pull request number." })
  },
  WaitsOnGoal: { goal: WellFormedText.annotateKey({ description: "Goal slug." }) },
  WaitsOnStep: {
    goal: WellFormedText.annotateKey({ description: "Goal slug." }),
    step: S.Natural.check(S.isGreaterThan(0)).annotateKey({ description: "Numbered plan row." })
  },
  WaitsOnDecision: { decision: WellFormedText.annotateKey({ description: "Decision path without its extension." }) },
  CheckFailing: { check: WellFormedText.annotateKey({ description: "Required check name." }) },
  WaitsOnBenjamin: {}
}).pipe($I.annotate("Reason", { description: "The dependency named by a claim, including its target." }))
export type Reason = typeof Reason.Type
export declare namespace Reason {
  /**
   * The WaitsOnPullRequest case of Reason.
   *
   * @category models
   */
  export type WaitsOnPullRequest = Extract<Reason, { readonly _tag: "WaitsOnPullRequest" }>
  /**
   * Encoded fields for WaitsOnPullRequest.
   *
   * @category models
   */
  export namespace WaitsOnPullRequest {
    /**
     * The WaitsOnPullRequest case on the wire.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "WaitsOnPullRequest"

      readonly number: number
    }
  }
  /**
   * The WaitsOnGoal case of Reason.
   *
   * @category models
   */
  export type WaitsOnGoal = Extract<Reason, { readonly _tag: "WaitsOnGoal" }>
  /**
   * Encoded fields for WaitsOnGoal.
   *
   * @category models
   */
  export namespace WaitsOnGoal {
    /**
     * The WaitsOnGoal case on the wire.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "WaitsOnGoal"

      readonly goal: string
    }
  }
  /**
   * The WaitsOnStep case of Reason.
   *
   * @category models
   */
  export type WaitsOnStep = Extract<Reason, { readonly _tag: "WaitsOnStep" }>
  /**
   * Encoded fields for WaitsOnStep.
   *
   * @category models
   */
  export namespace WaitsOnStep {
    /**
     * The WaitsOnStep case on the wire.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "WaitsOnStep"

      readonly goal: string
      readonly step: number
    }
  }
  /**
   * The WaitsOnDecision case of Reason.
   *
   * @category models
   */
  export type WaitsOnDecision = Extract<Reason, { readonly _tag: "WaitsOnDecision" }>
  /**
   * Encoded fields for WaitsOnDecision.
   *
   * @category models
   */
  export namespace WaitsOnDecision {
    /**
     * The WaitsOnDecision case on the wire.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "WaitsOnDecision"

      readonly decision: string
    }
  }
  /**
   * The CheckFailing case of Reason.
   *
   * @category models
   */
  export type CheckFailing = Extract<Reason, { readonly _tag: "CheckFailing" }>
  /**
   * Encoded fields for CheckFailing.
   *
   * @category models
   */
  export namespace CheckFailing {
    /**
     * The CheckFailing case on the wire.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "CheckFailing"

      readonly check: string
    }
  }
  /**
   * The WaitsOnBenjamin case of Reason.
   *
   * @category models
   */
  export type WaitsOnBenjamin = Extract<Reason, { readonly _tag: "WaitsOnBenjamin" }>
  /**
   * Encoded fields for WaitsOnBenjamin.
   *
   * @category models
   */
  export namespace WaitsOnBenjamin {
    /**
     * The WaitsOnBenjamin case on the wire.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "WaitsOnBenjamin"
    }
  }
  /**
   * The encoded form of Reason.
   *
   * @see {@link Reason} for checking which target the dependency requires.
   * @category models
   */
  export type Encoded =
    | WaitsOnPullRequest.Encoded
    | WaitsOnGoal.Encoded
    | WaitsOnStep.Encoded
    | WaitsOnDecision.Encoded
    | CheckFailing.Encoded
    | WaitsOnBenjamin.Encoded
}
