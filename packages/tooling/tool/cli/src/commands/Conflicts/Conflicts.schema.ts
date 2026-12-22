/**
 * Describes each replayed Git merge, the files that conflicted and their classifications for the census.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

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
 * @see {@link ConflictKind.Encoded} for the input alternatives including `"Log"` and `"Status"`
 * @category models
 */
export const ConflictKind = LiteralKit(["Log", "Status", "Generated", "Registry", "Source"]).pipe(
  $I.annotate("ConflictKind", {
    description: "A conflicted file's kind: a log, a status document, a generated file, a root registry or source"
  }),
  withStatics((schema) => ({
    /**
     * What each kind is called in the report.
     *
     * @category models
     */
    kindWords: schema.match({
      Log: () => "Append-only logs",
      Status: () => "Status and standing documents",
      Generated: () => "Generated files",
      Registry: () => "Root registries",
      Source: () => "Source and tests"
    })
  }))
)

export type ConflictKind = typeof ConflictKind.Type

export declare namespace ConflictKind {
  /**
   * `ConflictKind` encodes as `"Log"`, `"Status"`, `"Generated"`, `"Registry"`, or `"Source"`.
   *
   * @see {@link ConflictKind} for the schema that distinguishes the cases including `"Log"` and `"Status"`
   * @category models
   */
  export type Encoded = "Log" | "Status" | "Generated" | "Registry" | "Source"
}

/**
 * A merge commit replayed with git merge-tree, and its conflicted files
 *
 * **Details**
 *
 * A clean merge has an empty file list. The record also keeps the commit and the day it was made.
 *
 * @see {@link ReplayedMerge.Encoded} for fields such as `commit` and `day`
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

export declare namespace ReplayedMerge {
  /**
   * The encoded form accepted by the `ReplayedMerge` schema, with `commit`, `day`, `files`.
   *
   * @see {@link ReplayedMerge} for the schema that checks fields such as `commit` and `day`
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
 * @see {@link DriverKind.Encoded} for the input alternatives `"Plan"` and `"Generated"`
 * @see {@link GeneratedPage} for the pages handled by the generated file driver
 * @category models
 */
export const DriverKind = LiteralKit(["Plan", "Generated"]).pipe(
  $I.annotate("DriverKind", {
    description: "What the merge driver does with a file: merges a plan's tables row by row, or keeps a generated page"
  })
)

export type DriverKind = typeof DriverKind.Type

export declare namespace DriverKind {
  /**
   * `DriverKind` encodes as `"Plan"` or `"Generated"`.
   *
   * @see {@link DriverKind} for the schema that distinguishes the cases `"Plan"` and `"Generated"`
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
 * @see {@link MergedRows.Encoded} for the `lines` and `conflicted` fields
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

export declare namespace MergedRows {
  /**
   * The encoded form accepted by the `MergedRows` schema, with `lines`, `conflicted`.
   *
   * @see {@link MergedRows} for the schema that checks the `lines` and `conflicted` fields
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
 * @see {@link CutPlan.Encoded} for the `skeleton` and `tables` fields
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

export declare namespace CutPlan {
  /**
   * The encoded form accepted by the `CutPlan` schema, with `skeleton`, `tables`.
   *
   * @see {@link CutPlan} for the schema that checks the `skeleton` and `tables` fields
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
 * @see {@link GeneratedPage.Encoded} for the `path` and `command` fields
 * @category models
 */
export class GeneratedPage extends S.Opaque<GeneratedPage, { readonly brand: unique symbol }>()(
  S.Struct({
    path: S.String.pipe(S.annotateKey({ description: "The tracked page relative to the repository root" })),
    command: S.String.pipe(S.annotateKey({ description: "The docs subcommand that writes the page with --write" }))
  }).pipe($I.annotate("GeneratedPage", { description: "A generated page and its docs command" }))
) {}

export declare namespace GeneratedPage {
  /**
   * The encoded form accepted by the `GeneratedPage` schema, with `path`, `command`.
   *
   * @see {@link GeneratedPage} for the schema that checks the `path` and `command` fields
   * @category models
   */
  export interface Encoded {
    readonly path: string
    readonly command: string
  }
}
