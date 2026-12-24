/**
 * What `leftovers` reads of the host before it judges anything: every process with its command line and working
 * folder, every worktree git registers with what git says of it, the turbo run records in each, and the folders
 * under each one's `workspaces` globs that hold no tracked file, at one moment.
 * `Leftovers.rules.ts` makes the rows from it with no further read, so a test gives it a fixture and the real host's
 * lines never enter one.
 *
 * **Details**
 *
 * `worktreeEntriesOf` reads `git worktree list --porcelain -z`: each worktree's stanza, its fields ended by NUL and
 * the stanza by an empty field.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Filter from "effect/Filter"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { $I } from "../../internal/identity.ts"
import { ProcStat } from "../Check/ProcessTable.schema.ts"

/** A count of zero or more. */
const Count0 = S.Int.check(S.isGreaterThanOrEqualTo(0))

/**
 * One process as leftovers sees it
 *
 * **Details**
 *
 * One process: its stat, its command line split at each NUL, the folder it works in (none when it cannot be read,
 * as another user's), and its resident memory in KiB, read only for a process of a dev stack.
 *
 * @see {@link SeenProcess.Encoded} for fields such as `stat` and `args`
 * @category models
 */
export class SeenProcess extends S.Opaque<SeenProcess, { readonly brand: unique symbol }>()(
  S.Struct({
    stat: ProcStat.pipe(S.annotateKey({ description: "The process as its stat says it" })),
    args: S.Array(S.String).pipe(
      S.annotateKey({ description: "Its command line, word by word; empty for a kernel thread" })
    ),
    cwd: S.String.pipe(
      S.annotateKey({ description: "The folder it works in; none when it cannot be read" }),
      S.OptionFromOptionalKey
    ),
    residentKib: Count0.pipe(
      S.annotateKey({ description: "VmRSS in KiB; read only for a process of a dev stack" }),
      S.OptionFromOptionalKey
    )
  }).pipe($I.annotate("SeenProcess", { description: "One process as leftovers sees it" }))
) {}

export declare namespace SeenProcess {
  /**
   * `SeenProcess` as it is written.
   *
   * @see {@link SeenProcess} for the schema that checks fields such as `stat` and `args`
   * @category models
   */
  export interface Encoded {
    readonly stat: ProcStat.Encoded
    readonly args: ReadonlyArray<string>
    readonly cwd?: string
    readonly residentKib?: number
  }
}

/**
 * One worktree as git worktree list says it
 *
 * **Details**
 *
 * One stanza of `git worktree list --porcelain`: the folder, its HEAD and branch (none on a bare repository; no
 * branch when detached), why it is locked, and whether git calls it prunable, its folder gone.
 *
 * @see {@link WorktreeEntry.Encoded} for fields such as `path` and `head`
 * @category models
 */
export class WorktreeEntry extends S.Opaque<WorktreeEntry, { readonly brand: unique symbol }>()(
  S.Struct({
    path: S.String.pipe(S.annotateKey({ description: "The worktree's folder, absolute" })),
    head: S.String.pipe(S.annotateKey({ description: "The commit checked out" }), S.OptionFromOptionalKey),
    branch: S.String.pipe(
      S.annotateKey({ description: "The branch checked out, without refs/heads/; none when detached" }),
      S.OptionFromOptionalKey
    ),
    bare: S.Boolean.pipe(S.annotateKey({ description: "Whether it is the bare repository itself" })),
    locked: S.String.pipe(
      S.annotateKey({ description: "Why it is locked, possibly empty; none when it is not" }),
      S.OptionFromOptionalKey
    ),
    prunable: S.Boolean.pipe(S.annotateKey({ description: "Whether git calls it prunable: its folder is gone" }))
  }).pipe($I.annotate("WorktreeEntry", { description: "One worktree as git worktree list says it" }))
) {}

export declare namespace WorktreeEntry {
  /**
   * `WorktreeEntry` as it is written.
   *
   * @see {@link WorktreeEntry} for the schema that checks fields such as `path` and `head`
   * @category models
   */
  export interface Encoded {
    readonly path: string
    readonly head?: string
    readonly branch?: string
    readonly bare: boolean
    readonly locked?: string
    readonly prunable: boolean
  }
}

/** One stanza's fields as a worktree, or none when it names no folder. */
const entryOf = (fields: ReadonlyArray<string>): O.Option<WorktreeEntry> => {
  const value = (key: string): O.Option<string> =>
    A.findFirst(fields, (field) =>
      field === key
        ? O.some("")
        : Str.startsWith(`${key} `)(field)
          ? O.some(Str.slice(key.length + 1)(field))
          : O.none()
    )
  return O.map(value("worktree"), (path) =>
    WorktreeEntry.make({
      path,
      head: value("HEAD"),
      branch: O.map(value("branch"), (ref) => (Str.startsWith("refs/heads/")(ref) ? Str.slice(11)(ref) : ref)),
      bare: O.isSome(value("bare")),
      locked: value("locked"),
      prunable: O.isSome(value("prunable"))
    })
  )
}

/**
 * The worktrees `git worktree list --porcelain -z` names, the first the main worktree as git lists it; a stanza that
 * names no folder is dropped.
 *
 * @category converting
 */
export const worktreeEntriesOf = (text: string): ReadonlyArray<WorktreeEntry> =>
  A.filterMap(
    Str.split("\u0000\u0000")(text),
    Filter.fromPredicateOption((stanza) => entryOf(Str.split("\u0000")(stanza)))
  )

/**
 * One worktree with what git says of it
 *
 * **Details**
 *
 * A worktree as git lists it, whether it is the repository's main worktree, whether its HEAD is an ancestor of
 * `origin/main`, how many files `git status` names in it (none when it was not asked, as of a worktree not merged),
 * and when git last wrote its own files for it (its HEAD, index or reflog; none when they cannot be read).
 *
 * @see {@link SeenWorktree.Encoded} for fields such as `entry` and `primary`
 * @see {@link WorktreeEntry} for the worktree details supplied by Git
 * @category models
 */
export class SeenWorktree extends S.Opaque<SeenWorktree, { readonly brand: unique symbol }>()(
  S.Struct({
    entry: WorktreeEntry.pipe(S.annotateKey({ description: "What git worktree list says of it" })),
    primary: S.Boolean.pipe(S.annotateKey({ description: "Whether it is the repository's main worktree" })),
    merged: S.Boolean.pipe(S.annotateKey({ description: "Whether its HEAD is an ancestor of origin/main" })),
    changes: Count0.pipe(
      S.annotateKey({ description: "Files git status names, untracked ones too; none when not asked" }),
      S.OptionFromOptionalKey
    ),
    touched: S.DateTimeUtcFromMillis.pipe(
      S.annotateKey({ description: "When git last wrote its HEAD, index or reflog; none when not read" }),
      S.OptionFromOptionalKey
    )
  }).pipe($I.annotate("SeenWorktree", { description: "One worktree with what git says of it" }))
) {}

export declare namespace SeenWorktree {
  /**
   * `SeenWorktree` as it is written.
   *
   * @see {@link SeenWorktree} for the schema that checks fields such as `entry` and `primary`
   * @category models
   */
  export interface Encoded {
    readonly entry: WorktreeEntry.Encoded
    readonly primary: boolean
    readonly merged: boolean
    readonly changes?: number
    readonly touched?: number
  }
}

/**
 * One turbo run record
 *
 * **Details**
 *
 * One file of a worktree's `.turbo/runs`, the summary turbo writes of a run: the worktree, the file, its size and
 * when it was last written.
 *
 * @see {@link SeenRunRecord.Encoded} for fields such as `worktree` and `path`
 * @category models
 */
export class SeenRunRecord extends S.Opaque<SeenRunRecord, { readonly brand: unique symbol }>()(
  S.Struct({
    worktree: S.String.pipe(S.annotateKey({ description: "The worktree whose .turbo/runs holds it" })),
    path: S.String.pipe(S.annotateKey({ description: "The file, absolute" })),
    size: S.ByteSizeFromNumber.pipe(S.annotateKey({ description: "Its size" })),
    modified: S.DateTimeUtcFromMillis.pipe(S.annotateKey({ description: "When it was last written" }))
  }).pipe($I.annotate("SeenRunRecord", { description: "One turbo run record" }))
) {}

export declare namespace SeenRunRecord {
  /**
   * `SeenRunRecord` as it is written.
   *
   * @see {@link SeenRunRecord} for the schema that checks fields such as `worktree` and `path`
   * @category models
   */
  export interface Encoded {
    readonly worktree: string
    readonly path: string
    readonly size: number
    readonly modified: number
  }
}

/**
 * One folder of a worktree that holds no tracked file
 *
 * **Details**
 *
 * A folder one of the root's `workspaces` globs names in a worktree, in which git tracks no file: the worktree, the
 * folder, and every path in it that is no build output and inside none, each from the folder. A folder that holds only
 * build outputs holds none.
 *
 * @see {@link SeenFolder.Encoded} for fields such as `worktree` and `path`
 * @category models
 */
export class SeenFolder extends S.Opaque<SeenFolder, { readonly brand: unique symbol }>()(
  S.Struct({
    worktree: S.String.pipe(S.annotateKey({ description: "The worktree the folder is in, absolute" })),
    path: S.String.pipe(S.annotateKey({ description: "The folder, absolute" })),
    holds: S.Array(S.String).pipe(
      S.annotateKey({ description: "Each file or link in it outside the build outputs, from the folder" })
    )
  }).pipe($I.annotate("SeenFolder", { description: "One folder of a worktree that holds no tracked file" }))
) {}

export declare namespace SeenFolder {
  /**
   * `SeenFolder` as it is written.
   *
   * @see {@link SeenFolder} for the schema that checks fields such as `worktree` and `path`
   * @category models
   */
  export interface Encoded {
    readonly worktree: string
    readonly path: string
    readonly holds: ReadonlyArray<string>
  }
}

/**
 * The host as leftovers read it at one moment
 *
 * **Details**
 *
 * What the rows are made from: when it was read, the host's uptime in seconds (none where `/proc/uptime` cannot be
 * read), the pid of the command reading it, every process, every worktree, every run record and every workspace
 * folder without a tracked file.
 *
 * @see {@link LeftoverSnapshot.Encoded} for fields such as `now` and `uptimeSeconds`
 * @see {@link SeenRunRecord} for the fields read from each run record
 * @see {@link SeenProcess} for the details recorded for each process
 * @see {@link SeenWorktree} for the details recorded for each worktree
 * @see {@link SeenFolder} for the details collected for each folder
 * @category models
 */
export class LeftoverSnapshot extends S.Opaque<LeftoverSnapshot, { readonly brand: unique symbol }>()(
  S.Struct({
    now: S.DateTimeUtcFromMillis.pipe(S.annotateKey({ description: "When the host was read" })),
    uptimeSeconds: S.Finite.check(S.isGreaterThanOrEqualTo(0)).pipe(
      S.annotateKey({ description: "Seconds since the host booted; none when not read" }),
      S.OptionFromOptionalKey
    ),
    self: Count0.pipe(S.annotateKey({ description: "The pid of the command that read it" })),
    processes: S.Array(SeenProcess).pipe(S.annotateKey({ description: "Every process" })),
    worktrees: S.Array(SeenWorktree).pipe(S.annotateKey({ description: "Every worktree git registers" })),
    runRecords: S.Array(SeenRunRecord).pipe(S.annotateKey({ description: "Every file of each .turbo/runs" })),
    folders: S.Array(SeenFolder).pipe(
      S.annotateKey({ description: "Every folder under a workspaces glob that holds no tracked file" })
    )
  }).pipe($I.annotate("LeftoverSnapshot", { description: "The host as leftovers read it at one moment" }))
) {}

export declare namespace LeftoverSnapshot {
  /**
   * `LeftoverSnapshot` as it is written.
   *
   * @see {@link LeftoverSnapshot} for the schema that checks fields such as `now` and `uptimeSeconds`
   * @category models
   */
  export interface Encoded {
    readonly now: number
    readonly uptimeSeconds?: number
    readonly self: number
    readonly processes: ReadonlyArray<SeenProcess.Encoded>
    readonly worktrees: ReadonlyArray<SeenWorktree.Encoded>
    readonly runRecords: ReadonlyArray<SeenRunRecord.Encoded>
    readonly folders: ReadonlyArray<SeenFolder.Encoded>
  }
}
