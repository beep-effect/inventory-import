/**
 * A stable source location without copied evidence.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { WellFormedText } from "@beep/schema/WellFormedText"

import { $I } from "../internal/identity.ts"
import { Span } from "./Span.value.ts"

/**
 * A stable source location without copied evidence.
 *
 * @see {@link Pointer.Encoded} for the location fields for each kind of evidence.
 * @category models
 */
export const Pointer = S.TaggedUnion({
  GitRange: {
    commit: S.String.check(S.isPattern(/^[a-f0-9]{40}$/)).annotateKey({
      description: "Commit containing the cited file."
    }),
    path: WellFormedText.annotateKey({ description: "Repository path." }),
    span: Span.annotateKey({ description: "Cited range." })
  },
  PullRequest: {
    number: S.Natural.check(S.isGreaterThan(0)).annotateKey({ description: "Pull request number." }),
    head: S.String.check(S.isPattern(/^[a-f0-9]{40}$/)).annotateKey({ description: "Reviewed head commit." })
  },
  CheckRun: {
    runId: S.Natural.check(S.isGreaterThan(0)).annotateKey({ description: "Check run identifier." }),
    commit: S.String.check(S.isPattern(/^[a-f0-9]{40}$/)).annotateKey({ description: "Checked commit." })
  },
  PlanRow: {
    goal: WellFormedText.annotateKey({ description: "Goal slug." }),
    step: S.Natural.check(S.isGreaterThan(0)).annotateKey({ description: "Plan step number." }),
    commit: S.String.check(S.isPattern(/^[a-f0-9]{40}$/)).annotateKey({ description: "Plan commit." })
  },
  SessionSegment: {
    session: WellFormedText.annotateKey({ description: "Scrubbed session identifier." }),
    span: Span.annotateKey({ description: "Cited segment." })
  }
}).pipe($I.annotate("Pointer", { description: "A stable source location without copied evidence." }))
export type Pointer = typeof Pointer.Type
export declare namespace Pointer {
  /**
   * The GitRange case of Pointer.
   *
   * @category models
   */
  export type GitRange = Extract<Pointer, { readonly _tag: "GitRange" }>
  /**
   * Encoded fields for GitRange.
   *
   * @category models
   */
  export namespace GitRange {
    /**
     * The GitRange case on the wire.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "GitRange"

      readonly commit: string
      readonly path: string
      readonly span: Span.Encoded
    }
  }
  /**
   * The PullRequest case of Pointer.
   *
   * @category models
   */
  export type PullRequest = Extract<Pointer, { readonly _tag: "PullRequest" }>
  /**
   * Encoded fields for PullRequest.
   *
   * @category models
   */
  export namespace PullRequest {
    /**
     * The PullRequest case on the wire.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "PullRequest"

      readonly number: number
      readonly head: string
    }
  }
  /**
   * The CheckRun case of Pointer.
   *
   * @category models
   */
  export type CheckRun = Extract<Pointer, { readonly _tag: "CheckRun" }>
  /**
   * Encoded fields for CheckRun.
   *
   * @category models
   */
  export namespace CheckRun {
    /**
     * The CheckRun case on the wire.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "CheckRun"

      readonly runId: number
      readonly commit: string
    }
  }
  /**
   * The PlanRow case of Pointer.
   *
   * @category models
   */
  export type PlanRow = Extract<Pointer, { readonly _tag: "PlanRow" }>
  /**
   * Encoded fields for PlanRow.
   *
   * @category models
   */
  export namespace PlanRow {
    /**
     * The PlanRow case on the wire.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "PlanRow"

      readonly goal: string
      readonly step: number
      readonly commit: string
    }
  }
  /**
   * The SessionSegment case of Pointer.
   *
   * @category models
   */
  export type SessionSegment = Extract<Pointer, { readonly _tag: "SessionSegment" }>
  /**
   * Encoded fields for SessionSegment.
   *
   * @category models
   */
  export namespace SessionSegment {
    /**
     * The SessionSegment case on the wire.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "SessionSegment"

      readonly session: string
      readonly span: Span.Encoded
    }
  }
  /**
   * The encoded form of Pointer.
   *
   * @see {@link Pointer} for checking the location fields selected by the tag.
   * @category models
   */
  export type Encoded =
    | GitRange.Encoded
    | PullRequest.Encoded
    | CheckRun.Encoded
    | PlanRow.Encoded
    | SessionSegment.Encoded
}
