/**
 * What `conflicts census` measures (goals/merge-conflicts, step 7): each merge commit replayed with git's merge-tree,
 * the files it conflicted in, and the kind of each file, so the goal is judged from git and not asserted.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../../internal/identity.ts"
import { CivilDay } from "../../internal/time.ts"

/**
 * A conflicted file's kind: a log, a status document, a generated file, a root registry or source
 *
 * **Details**
 *
 * The kind of a file a merge conflicted in, as research 01 counts them: an append-only log, a status or standing
 * document, a generated file, a root registry, or source and tests. Only the last is two people changing the same
 * code; the other four are the bookkeeping the goal takes out of conflicts.
 *
 * @category models
 */
export const ConflictKind = LiteralKit(["Log", "Status", "Generated", "Registry", "Source"]).pipe(
  $I.annotate("ConflictKind", {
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
  /**
   * The encoded form accepted by the `ConflictKind` schema, with `brand`.
   *
   * @category models
   */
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
 * A merge commit replayed with git merge-tree, and its conflicted files
 *
 * **Details**
 *
 * One merge commit, replayed: its commit, the day it was made, and the files it conflicted in (none when it merged
 * clean).
 *
 * @category models
 */
export class ReplayedMerge extends S.Class<ReplayedMerge, { readonly brand: unique symbol }>($I.id("ReplayedMerge"))(
  {
    commit: S.String.pipe(S.annotateKey({ description: "The merge commit" })),
    day: CivilDay.pipe(S.annotateKey({ description: "The day it was committed, as YYYY-MM-DD" })),
    files: S.Array(S.String).pipe(
      S.annotateKey({ description: "The files git's merge-tree named as conflicted, none when it merged clean" })
    )
  },
  { description: "A merge commit replayed with git merge-tree, and its conflicted files" }
) {}

/**
 * `ReplayedMerge` as it is written.
 *
 * @category models
 */
export declare namespace ReplayedMerge {
  /**
   * The encoded form accepted by the `ReplayedMerge` schema, with `commit`, `day`, `files`.
   *
   * @category models
   */
  export interface Encoded {
    readonly commit: string
    readonly day: string
    readonly files: ReadonlyArray<string>
  }
}

/**
 * What the merge driver does with a file: merges a plan's tables row by row, or keeps a generated page
 *
 * **Details**
 *
 * What `conflicts merge` does with a file `.gitattributes` gives it: a plan, whose tables merge row by row, or a page
 * generated from the code, which is never merged as text but written again by its own command.
 *
 * @category models
 */
export const DriverKind = LiteralKit(["Plan", "Generated"]).pipe(
  $I.annotate("DriverKind", {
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
  /**
   * The encoded form accepted by the `DriverKind` schema, with `brand`.
   *
   * @category models
   */
  export type Encoded = "Plan" | "Generated"
}

/**
 * One table's rows merged row by row, and the rows left in conflict
 *
 * **Details**
 *
 * The rows of one table, merged: the lines in their merged order, and the first cell of each row the two sides
 * changed in a way the driver cannot settle (none when the table merged clean).
 *
 * @category models
 */
export class MergedRows extends S.Class<MergedRows, { readonly brand: unique symbol }>($I.id("MergedRows"))(
  {
    lines: S.Array(S.String).pipe(
      S.annotateKey({ description: "The table's rows as merged, a conflict's two rows between git's markers" })
    ),
    conflicted: S.Array(S.String).pipe(
      S.annotateKey({ description: "The first cell of each row both sides changed differently, none when clean" })
    )
  },
  { description: "One table's rows merged row by row, and the rows left in conflict" }
) {}

/**
 * `MergedRows` as it is written.
 *
 * @category models
 */
export declare namespace MergedRows {
  /**
   * The encoded form accepted by the `MergedRows` schema, with `lines`, `conflicted`.
   *
   * @category models
   */
  export interface Encoded {
    readonly lines: ReadonlyArray<string>
    readonly conflicted: ReadonlyArray<string>
  }
}

/**
 * A plan's prose with its tables' rows taken out, and those rows
 *
 * **Details**
 *
 * A plan's text cut for merging: each table's rows taken out and a marker line left in their place, so git merges the
 * prose and the headings around them, and the rows of each table in the order they were found.
 *
 * @category models
 */
export class CutPlan extends S.Class<CutPlan, { readonly brand: unique symbol }>($I.id("CutPlan"))(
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
  { description: "A plan's prose with its tables' rows taken out, and those rows" }
) {}

/**
 * `CutPlan` as it is written.
 *
 * @category models
 */
export declare namespace CutPlan {
  /**
   * The encoded form accepted by the `CutPlan` schema, with `skeleton`, `tables`.
   *
   * @category models
   */
  export interface Encoded {
    readonly skeleton: string
    readonly tables: ReadonlyArray<ReadonlyArray<string>>
  }
}

/**
 * A generated page and its docs command
 *
 * **Details**
 *
 * A tracked page generated by a subcommand of `beep docs`.
 *
 * @category models
 */
export class GeneratedPage extends S.Opaque<GeneratedPage, { readonly brand: unique symbol }>()(
  S.Struct({
    path: S.String.pipe(S.annotateKey({ description: "The tracked page relative to the repository root" })),
    command: S.String.pipe(S.annotateKey({ description: "The docs subcommand that writes the page with --write" }))
  }).pipe($I.annotate("GeneratedPage", { description: "A generated page and its docs command" }))
) {}

/**
 * `GeneratedPage` as it is written.
 *
 * @category models
 */
export declare namespace GeneratedPage {
  /**
   * The encoded form accepted by the `GeneratedPage` schema, with `path`, `command`.
   *
   * @category models
   */
  export interface Encoded {
    readonly path: string
    readonly command: string
  }
}
