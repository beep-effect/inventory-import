/**
 * Where a branch left `main`, as a law that holds files against `main` asks for it: the plan law (`planChanges`) and
 * the freeze of the decisions (`freeze`) read the same answer.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"

/**
 * Where a branch left main, and what it changed since
 *
 * **Details**
 *
 * Where a branch left `main`: a commit and the files changed since it, nothing to compare (outside a git checkout, no
 * commit yet, no history shared with `main`), or a checkout in which the comparison would pass in silence (no `main`,
 * a shallow clone), which a law refuses.
 *
 * @see {@link MainBase.Encoded} for the input alternatives including `Found.Encoded` and `NotCompared.Encoded`
 * @category models
 */
export const MainBase = S.TaggedUnion({
  Found: {
    base: S.NonEmptyString.pipe(
      S.annotateKey({
        description:
          "Where the branch left main, a commit's hash: the merge base of HEAD and main, or in a merge group the commit the group was built on"
      })
    ),
    changed: S.Array(S.String).pipe(
      S.annotateKey({
        description:
          "Each path changed since the base, tracked or new and not ignored, from the root; a renamed file is its old path and its new one"
      })
    )
  },
  NotCompared: {
    why: S.String.pipe(S.annotateKey({ description: "Why nothing needs comparing" }))
  },
  Uncompared: {
    problem: S.String.pipe(S.annotateKey({ description: "Why the comparison cannot be made, and what to do" }))
  }
}).pipe($I.annotate("MainBase", { description: "Where a branch left main, and what it changed since" }))

export type MainBase = typeof MainBase.Type

export declare namespace MainBase {
  /**
   * Narrows `MainBase` to records whose `_tag` is `"Found"`.
   *
   * @category models
   */
  export type Found = Extract<MainBase, { readonly _tag: "Found" }>
  /**
   * The wire representation of the `Found` case of `MainBase` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Found {
    /**
     * The `Found` case of `MainBase` in its serialized form, with `base`, `changed`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Found"
      readonly base: string
      readonly changed: ReadonlyArray<string>
    }
  }
  /**
   * Narrows `MainBase` to records whose `_tag` is `"NotCompared"`. Read the decoded payload from `why`.
   *
   * @category models
   */
  export type NotCompared = Extract<MainBase, { readonly _tag: "NotCompared" }>
  /**
   * The wire representation of the `NotCompared` case of `MainBase` is available as `Encoded`.
   *
   * @category models
   */
  export namespace NotCompared {
    /**
     * The `NotCompared` case of `MainBase` in its serialized form, with `why`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "NotCompared"
      readonly why: string
    }
  }
  /**
   * Narrows `MainBase` to records whose `_tag` is `"Uncompared"`. Read the decoded payload from `problem`.
   *
   * @category models
   */
  export type Uncompared = Extract<MainBase, { readonly _tag: "Uncompared" }>
  /**
   * The wire representation of the `Uncompared` case of `MainBase` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Uncompared {
    /**
     * The `Uncompared` case of `MainBase` in its serialized form, with `problem`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Uncompared"
      readonly problem: string
    }
  }
  /**
   * The encoded form accepted by the `MainBase` schema.
   *
   * @see {@link MainBase} for the schema that distinguishes the cases including `Found.Encoded` and `NotCompared.Encoded`
   * @category models
   */
  export type Encoded = Found.Encoded | NotCompared.Encoded | Uncompared.Encoded
}
