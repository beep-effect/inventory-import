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
export const ConflictKind = LiteralKit(["log", "status", "generated", "registry", "source"]).pipe(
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
  export type Encoded = "log" | "status" | "generated" | "registry" | "source"
}

/**
 * What each kind is called in the report.
 *
 * @category models
 */
export const kindWords: (kind: ConflictKind) => string = ConflictKind.match({
  log: () => "Append-only logs",
  status: () => "Status and standing documents",
  generated: () => "Generated files",
  registry: () => "Root registries",
  source: () => "Source and tests"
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

/**
 * What `conflicts merge` does with a file `.gitattributes` gives it: a plan, whose tables merge row by row, or a page
 * generated from the code, which is never merged as text but written again by its own command.
 *
 * @category schemas
 */
export const DriverKind = LiteralKit(["plan", "generated"]).pipe(
  $I.annoteSchema("DriverKind", {
    description: "What the merge driver does with a file: merges a plan's tables row by row, or keeps a generated page"
  })
)

/**
 * The decoded value of `DriverKind`.
 *
 * @category models
 */
export type DriverKind = typeof DriverKind.Type

/**
 * `DriverKind` as it is written.
 *
 * @category models
 */
export declare namespace DriverKind {
  export type Encoded = "plan" | "generated"
}

/**
 * The rows of one table, merged: the lines in their merged order, and the first cell of each row the two sides
 * changed in a way the driver cannot settle (none when the table merged clean).
 *
 * @category schemas
 */
export class MergedRows extends S.Class<MergedRows, { readonly brand: unique symbol }>($I`MergedRows`)(
  {
    lines: S.Array(S.String).pipe(
      S.annotateKey({ description: "The table's rows as merged, a conflict's two rows between git's markers" })
    ),
    conflicted: S.Array(S.String).pipe(
      S.annotateKey({ description: "The first cell of each row both sides changed differently, none when clean" })
    )
  },
  $I.annote("MergedRows", { description: "One table's rows merged row by row, and the rows left in conflict" })
) {}

/**
 * `MergedRows` as it is written.
 *
 * @category models
 */
export declare namespace MergedRows {
  export interface Encoded {
    readonly lines: ReadonlyArray<string>
    readonly conflicted: ReadonlyArray<string>
  }
}

/**
 * A plan's text cut for merging: each table's rows taken out and a marker line left in their place, so git merges the
 * prose and the headings around them, and the rows of each table in the order they were found.
 *
 * @category schemas
 */
export class CutPlan extends S.Class<CutPlan, { readonly brand: unique symbol }>($I`CutPlan`)(
  {
    skeleton: S.String.pipe(
      S.annotateKey({ description: "The plan's text with each table's rows as one marker line" })
    ),
    tables: S.String.pipe(
      S.Array,
      S.Array,
      S.annotateKey({ description: "Each table's rows, in the order the tables are found" })
    )
  },
  $I.annote("CutPlan", { description: "A plan's prose with its tables' rows taken out, and those rows" })
) {}

/**
 * `CutPlan` as it is written.
 *
 * @category models
 */
export declare namespace CutPlan {
  export interface Encoded {
    readonly skeleton: string
    readonly tables: ReadonlyArray<ReadonlyArray<string>>
  }
}

/**
 * A tracked page generated by a subcommand of `beep docs`.
 *
 * @category schemas
 */
export class GeneratedPage extends S.Opaque<GeneratedPage, { readonly brand: unique symbol }>()(
  S.Struct({
    path: S.String.pipe(S.annotateKey({ description: "The tracked page relative to the repository root" })),
    command: S.String.pipe(S.annotateKey({ description: "The docs subcommand that writes the page with --write" }))
  }).pipe($I.annoteSchema("GeneratedPage", { description: "A generated page and its docs command" }))
) {}

/**
 * `GeneratedPage` as it is written.
 *
 * @category models
 */
export declare namespace GeneratedPage {
  export interface Encoded {
    readonly path: string
    readonly command: string
  }
}
