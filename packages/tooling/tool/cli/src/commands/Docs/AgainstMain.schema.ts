/**
 * Where a branch left `main`, as a law that holds files against `main` asks for it: the plan law
 * (`PlanChanges.check.ts`) and the freeze of the decisions (`Decisions/Freeze.check.ts`) read the same answer.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $RepoCliId } from "@beep/identity/packages"

const $I = $RepoCliId.create("commands/Docs/AgainstMain.schema")

/**
 * Where a branch left `main`: a commit and the files changed since it, nothing to compare (outside a git checkout, no
 * commit yet, no history shared with `main`), or a checkout in which the comparison would pass in silence (no `main`,
 * a shallow clone), which a law refuses.
 *
 * @category schemas
 */
export const MainBase = S.TaggedUnion({
  Found: {
    base: S.NonEmptyString.pipe(S.annotateKey({ description: "The merge base of HEAD and main, a commit's hash" })),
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
}).pipe($I.annoteSchema("MainBase", { description: "Where a branch left main, and what it changed since" }))

/**
 * The decoded value of `MainBase`.
 *
 * @category models
 */
export type MainBase = typeof MainBase.Type

/** `MainBase` and each case, written out. */
export declare namespace MainBase {
  export type Found = Extract<MainBase, { readonly _tag: "Found" }>
  export namespace Found {
    export interface Encoded {
      readonly _tag: "Found"
      readonly base: string
      readonly changed: ReadonlyArray<string>
    }
  }
  export type NotCompared = Extract<MainBase, { readonly _tag: "NotCompared" }>
  export namespace NotCompared {
    export interface Encoded {
      readonly _tag: "NotCompared"
      readonly why: string
    }
  }
  export type Uncompared = Extract<MainBase, { readonly _tag: "Uncompared" }>
  export namespace Uncompared {
    export interface Encoded {
      readonly _tag: "Uncompared"
      readonly problem: string
    }
  }
  export type Encoded = Found.Encoded | NotCompared.Encoded | Uncompared.Encoded
}
