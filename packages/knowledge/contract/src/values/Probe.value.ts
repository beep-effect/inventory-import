/**
 * A reproducible test of a dependency.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { WellFormedText } from "@beep/schema/WellFormedText"

import { $I } from "../internal/identity.ts"
import { Conclusion } from "./Conclusion.value.ts"
import { Digest } from "./Digest.value.ts"

/**
 * A reproducible test of a dependency.
 *
 * @see {@link Probe.Encoded} for the target and condition for each check.
 * @category models
 */
export const Probe = S.TaggedUnion({
  PullRequestState: {
    number: S.Natural.check(S.isGreaterThan(0)).annotateKey({ description: "Pull request number." }),
    is: S.Literals(["Open", "Merged", "Closed"]).annotateKey({ description: "Expected pull request state." })
  },
  GoalDone: { goal: WellFormedText.annotateKey({ description: "Goal slug." }) },
  CheckConclusion: {
    check: WellFormedText.annotateKey({ description: "Check name." }),
    commit: S.String.check(S.isPattern(/^[a-f0-9]{40}$/)).annotateKey({ description: "Commit to verify." }),
    is: Conclusion.annotateKey({ description: "Expected outcome." })
  },
  FileDigestAtHead: {
    path: WellFormedText.annotateKey({ description: "Path on main." }),
    digest: Digest.annotateKey({ description: "Expected file digest." })
  },
  DecisionAnswered: { decision: WellFormedText.annotateKey({ description: "Decision path without its extension." }) }
}).pipe($I.annotate("Probe", { description: "A reproducible test of a dependency." }))
export type Probe = typeof Probe.Type
export declare namespace Probe {
  /**
   * The PullRequestState case of Probe.
   *
   * @category models
   */
  export type PullRequestState = Extract<Probe, { readonly _tag: "PullRequestState" }>
  /**
   * Encoded fields for PullRequestState.
   *
   * @category models
   */
  export namespace PullRequestState {
    /**
     * The PullRequestState case on the wire.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "PullRequestState"

      readonly number: number
      readonly is: "Open" | "Merged" | "Closed"
    }
  }
  /**
   * The GoalDone case of Probe.
   *
   * @category models
   */
  export type GoalDone = Extract<Probe, { readonly _tag: "GoalDone" }>
  /**
   * Encoded fields for GoalDone.
   *
   * @category models
   */
  export namespace GoalDone {
    /**
     * The GoalDone case on the wire.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "GoalDone"

      readonly goal: string
    }
  }
  /**
   * The CheckConclusion case of Probe.
   *
   * @category models
   */
  export type CheckConclusion = Extract<Probe, { readonly _tag: "CheckConclusion" }>
  /**
   * Encoded fields for CheckConclusion.
   *
   * @category models
   */
  export namespace CheckConclusion {
    /**
     * The CheckConclusion case on the wire.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "CheckConclusion"

      readonly check: string
      readonly commit: string
      readonly is: Conclusion.Encoded
    }
  }
  /**
   * The FileDigestAtHead case of Probe.
   *
   * @category models
   */
  export type FileDigestAtHead = Extract<Probe, { readonly _tag: "FileDigestAtHead" }>
  /**
   * Encoded fields for FileDigestAtHead.
   *
   * @category models
   */
  export namespace FileDigestAtHead {
    /**
     * The FileDigestAtHead case on the wire.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "FileDigestAtHead"

      readonly path: string
      readonly digest: Digest.Encoded
    }
  }
  /**
   * The DecisionAnswered case of Probe.
   *
   * @category models
   */
  export type DecisionAnswered = Extract<Probe, { readonly _tag: "DecisionAnswered" }>
  /**
   * Encoded fields for DecisionAnswered.
   *
   * @category models
   */
  export namespace DecisionAnswered {
    /**
     * The DecisionAnswered case on the wire.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "DecisionAnswered"

      readonly decision: string
    }
  }
  /**
   * The encoded form of Probe.
   *
   * @see {@link Probe} for selecting the required fields by probe kind.
   * @category models
   */
  export type Encoded =
    | PullRequestState.Encoded
    | GoalDone.Encoded
    | CheckConclusion.Encoded
    | FileDigestAtHead.Encoded
    | DecisionAnswered.Encoded
}
