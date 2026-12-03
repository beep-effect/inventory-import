/**
 * What `conflicts census` measures (goals/merge-conflicts, step 7): each merge commit replayed with git's merge-tree,
 * the files it conflicted in, and the kind of each file, so the goal is judged from git and not asserted.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $RepoCliId } from "@beep/identity/packages"
import { LiteralKit } from "@beep/schema/LiteralKit"

const $I = $RepoCliId.create("commands/Conflicts/Conflicts.schema")

/**
 * The kind of a file a merge conflicted in, as research 01 counts them: an append-only log, a status or standing
 * document, a generated file, a root registry, or source and tests. Only the last is two people changing the same
 * code; the other four are the bookkeeping the goal takes out of conflicts.
 *
 * @category schemas
 */
export const ConflictKind = LiteralKit(["Log", "Status", "Generated", "Registry", "Source"]).pipe(
  $I.annoteSchema("ConflictKind", {
    description: "A conflicted file's kind: a log, a status document, a generated file, a root registry or source"
  })
)

/**
 * The decoded value of `ConflictKind`.
 *
 * @category models
 */
export type ConflictKind = typeof ConflictKind.Type

/**
 * `ConflictKind` as it is written.
 *
 * @category models
 */
export declare namespace ConflictKind {
  export type Encoded = "Log" | "Status" | "Generated" | "Registry" | "Source"
}

/**
 * What each kind is called in the report.
 *
 * @category models
 */
export const kindWords: (kind: ConflictKind) => string = ConflictKind.match({
  Log: () => "Append-only logs",
  Status: () => "Status and standing documents",
  Generated: () => "Generated files",
  Registry: () => "Root registries",
  Source: () => "Source and tests"
})

/**
 * One merge commit, replayed: its commit, the day it was made, and the files it conflicted in (none when it merged
 * clean).
 *
 * @category schemas
 */
export class ReplayedMerge extends S.Class<ReplayedMerge, { readonly brand: unique symbol }>($I`ReplayedMerge`)(
  {
    commit: S.String.pipe(S.annotateKey({ description: "The merge commit" })),
    day: S.String.pipe(S.annotateKey({ description: "The day it was committed, as YYYY-MM-DD" })),
    files: S.Array(S.String).pipe(
      S.annotateKey({ description: "The files git's merge-tree named as conflicted, none when it merged clean" })
    )
  },
  $I.annote("ReplayedMerge", { description: "A merge commit replayed with git merge-tree, and its conflicted files" })
) {}

/**
 * `ReplayedMerge` as it is written.
 *
 * @category models
 */
export declare namespace ReplayedMerge {
  export interface Encoded {
    readonly commit: string
    readonly day: string
    readonly files: ReadonlyArray<string>
  }
}
