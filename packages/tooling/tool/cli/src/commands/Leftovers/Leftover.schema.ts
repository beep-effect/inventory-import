/**
 * What the repository's commands left on this host, one row each, as `bun run beep leftovers` lists them: a dev stack
 * and the processes that run it, a worktree merged into `origin/main`, a worktree's old turbo run records. A row says
 * what it is, where, who owns it, how large and how old it is, what a removal would take and whether removal on
 * request may take it, with the reason in words either way. An orphaned package folder is a row too: what a checkout
 * that took a package away left of it.
 *
 * **Details**
 *
 * The row is the one shape every kind of leftover is listed in, so the pre-push hook's own leftovers (its clones,
 * base folders and refs, listed by `ci leftovers`) can be written as rows of kinds of their own beside these and read
 * in one table. A row is only what was seen when it was read: a removal reads the host again and takes only what is
 * still as it was.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Duration from "effect/Duration"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "../../internal/identity.ts"
import { alignedRows, byteSizeText } from "../../internal/reportFormatting.ts"

/** A count of zero or more. */
const Count0 = S.Int.check(S.isGreaterThanOrEqualTo(0))

/** A count of at least one: a pid or a process group. */
const Pid = S.Int.check(S.isGreaterThanOrEqualTo(1))

/**
 * The kind of a leftover
 *
 * **Details**
 *
 * The kind of a leftover: a dev stack (an `alchemy dev` and its sidecar, with their Node and workerd children), a
 * worktree merged into `origin/main`, a worktree's turbo run records older than a week, or an orphaned package folder:
 * a folder under one of the root's `workspaces` globs that holds no tracked file and no `package.json`.
 *
 * @see {@link LeftoverKind.Encoded} for the input alternatives including `"DevStack"` and `"Worktree"`
 * @category models
 */
export const LeftoverKind = LiteralKit(["DevStack", "Worktree", "RunRecords", "OrphanFolder"]).pipe(
  $I.annotate("LeftoverKind", { description: "The kind of a leftover" })
)

export type LeftoverKind = typeof LeftoverKind.Type

export declare namespace LeftoverKind {
  /**
   * `LeftoverKind` as it is written.
   *
   * @see {@link LeftoverKind} for the schema that distinguishes the cases including `"DevStack"` and `"Worktree"`
   * @category models
   */
  export type Encoded = "DevStack" | "Worktree" | "RunRecords" | "OrphanFolder"
}

/**
 * One process of a leftover
 *
 * **Details**
 *
 * One process of a leftover: its pid, its start in clock ticks after boot, which tells a reused pid apart, and the
 * program it runs as a record names it (`bun Sidecar.js`, `workerd`).
 *
 * @see {@link LeftoverProcess.Encoded} for fields such as `pid` and `startTicks`
 * @category models
 */
export class LeftoverProcess extends S.Opaque<LeftoverProcess, { readonly brand: unique symbol }>()(
  S.Struct({
    pid: Pid.pipe(S.annotateKey({ description: "The process" })),
    startTicks: Count0.pipe(
      S.annotateKey({ description: "Clock ticks after boot when it started: a pid with another start is another" })
    ),
    program: S.String.pipe(S.annotateKey({ description: "The program, as a check record names it" }))
  }).pipe($I.annotate("LeftoverProcess", { description: "One process of a leftover" }))
) {}

export declare namespace LeftoverProcess {
  /**
   * `LeftoverProcess` as it is written.
   *
   * @see {@link LeftoverProcess} for the schema that checks fields such as `pid` and `startTicks`
   * @category models
   */
  export interface Encoded {
    readonly pid: number
    readonly startTicks: number
    readonly program: string
  }
}

/**
 * What a removal of a leftover would take
 *
 * **Details**
 *
 * What a removal would take: a process group and the processes seen in it, which it ends; a worktree, which `git
 * worktree remove` takes without force; files, which it deletes one by one; or a folder of a worktree, which it
 * deletes whole once the folder is read again and still holds only build outputs.
 *
 * @see {@link LeftoverTarget.Encoded} for the input alternatives including `Processes.Encoded` and `Worktree.Encoded`
 * @see {@link LeftoverProcess} for the details recorded for each process
 * @category models
 */
export const LeftoverTarget = S.TaggedUnion({
  Processes: {
    group: Pid.pipe(S.annotateKey({ description: "The process group the stack's first process leads" })),
    processes: S.Array(LeftoverProcess).pipe(
      S.annotateKey({ description: "Every process of the stack, its first process first" })
    )
  },
  Worktree: { path: S.String.pipe(S.annotateKey({ description: "The worktree's folder, absolute" })) },
  Files: R.singleton("paths", S.Array(S.String).pipe(S.annotateKey({ description: "The files, absolute" }))),
  Folder: {
    worktree: S.String.pipe(S.annotateKey({ description: "The worktree the folder is in, absolute" })),
    path: S.String.pipe(S.annotateKey({ description: "The folder, absolute" }))
  }
}).pipe($I.annotate("LeftoverTarget", { description: "What a removal of a leftover would take" }))

export type LeftoverTarget = typeof LeftoverTarget.Type

export declare namespace LeftoverTarget {
  /**
   * The `Processes` case of `LeftoverTarget`.
   *
   * @category models
   */
  export type Processes = Extract<LeftoverTarget, { readonly _tag: "Processes" }>
  /**
   * The written form of the `Processes` case of `LeftoverTarget`.
   *
   * @category models
   */
  export namespace Processes {
    /**
     * The `Processes` case of `LeftoverTarget` as it is written.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Processes"
      readonly group: number
      readonly processes: ReadonlyArray<LeftoverProcess.Encoded>
    }
  }
  /**
   * The `Worktree` case of `LeftoverTarget`.
   *
   * @category models
   */
  export type Worktree = Extract<LeftoverTarget, { readonly _tag: "Worktree" }>
  /**
   * The written form of the `Worktree` case of `LeftoverTarget`.
   *
   * @category models
   */
  export namespace Worktree {
    /**
     * The `Worktree` case of `LeftoverTarget` as it is written.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Worktree"
      readonly path: string
    }
  }
  /**
   * The `Files` case of `LeftoverTarget`.
   *
   * @category models
   */
  export type Files = Extract<LeftoverTarget, { readonly _tag: "Files" }>
  /**
   * The written form of the `Files` case of `LeftoverTarget`.
   *
   * @category models
   */
  export namespace Files {
    /**
     * The `Files` case of `LeftoverTarget` as it is written.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Files"
      readonly paths: ReadonlyArray<string>
    }
  }
  /**
   * The `Folder` case of `LeftoverTarget`.
   *
   * @category models
   */
  export type Folder = Extract<LeftoverTarget, { readonly _tag: "Folder" }>
  /**
   * The written form of the `Folder` case of `LeftoverTarget`.
   *
   * @category models
   */
  export namespace Folder {
    /**
     * The `Folder` case of `LeftoverTarget` as it is written.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Folder"
      readonly worktree: string
      readonly path: string
    }
  }
  /**
   * `LeftoverTarget` as it is written.
   *
   * @see {@link LeftoverTarget} for the schema that distinguishes the cases including `Processes.Encoded` and `Worktree.Encoded`
   * @category models
   */
  export type Encoded = Processes.Encoded | Worktree.Encoded | Files.Encoded | Folder.Encoded
}

/**
 * Whether removal on request may take a leftover, and why
 *
 * **Details**
 *
 * `Removable`: what a dead process of this repository's own commands left, a worktree merged, clean and unused, run
 * records older than a week, or an orphaned package folder of build outputs no process works in; a removal takes it
 * when asked, and git's hooks take the last without being asked. `Kept`: it may be in use or be another session's work,
 * so it is only listed, for a person to decide. The reason is a sentence either way.
 *
 * @see {@link LeftoverVerdict.Encoded} for the input alternatives `Removable.Encoded` and `Kept.Encoded`
 * @category models
 */
export const LeftoverVerdict = S.TaggedUnion({
  Removable: { why: S.String.pipe(S.annotateKey({ description: "Why removal on request may take it, a sentence" })) },
  Kept: { why: S.String.pipe(S.annotateKey({ description: "Why it is only listed, a sentence" })) }
}).pipe($I.annotate("LeftoverVerdict", { description: "Whether removal on request may take a leftover, and why" }))

export type LeftoverVerdict = typeof LeftoverVerdict.Type

export declare namespace LeftoverVerdict {
  /**
   * The `Removable` case of `LeftoverVerdict`.
   *
   * @category models
   */
  export type Removable = Extract<LeftoverVerdict, { readonly _tag: "Removable" }>
  /**
   * The written form of the `Removable` case of `LeftoverVerdict`.
   *
   * @category models
   */
  export namespace Removable {
    /**
     * The `Removable` case of `LeftoverVerdict` as it is written.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Removable"
      readonly why: string
    }
  }
  /**
   * The `Kept` case of `LeftoverVerdict`.
   *
   * @category models
   */
  export type Kept = Extract<LeftoverVerdict, { readonly _tag: "Kept" }>
  /**
   * The written form of the `Kept` case of `LeftoverVerdict`.
   *
   * @category models
   */
  export namespace Kept {
    /**
     * The `Kept` case of `LeftoverVerdict` as it is written.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Kept"
      readonly why: string
    }
  }
  /**
   * `LeftoverVerdict` as it is written.
   *
   * @see {@link LeftoverVerdict} for the schema that distinguishes the cases `Removable.Encoded` and `Kept.Encoded`
   * @category models
   */
  export type Encoded = Removable.Encoded | Kept.Encoded
}

/**
 * One thing the repository's commands left on this host
 *
 * **Details**
 *
 * One leftover: its kind, the folder it is in or of, who owns it in words (the process that started it and whether it
 * lives, a worktree's branch), its size (a stack's resident memory, the bytes of run records), its age (since the
 * stack's first process started, since a worktree was last touched, of the oldest run record), what a removal would
 * take and whether removal on request may take it. A size or an age that was not read is none, never a zero.
 *
 * @see {@link Leftover.Encoded} for fields such as `kind` and `where`
 * @see {@link LeftoverVerdict} for what the tool can do with the resource
 * @see {@link LeftoverTarget} for the resource identified by the finding
 * @see {@link LeftoverKind} for the categories of leftover resources
 * @category models
 */
export class Leftover extends S.Opaque<Leftover, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: LeftoverKind.pipe(S.annotateKey({ description: "What it is" })),
    where: S.String.pipe(S.annotateKey({ description: "The folder it is in or of, absolute" })),
    owner: S.String.pipe(
      S.annotateKey({ description: "Who owns it, in words; none when nothing says" }),
      S.OptionFromOptionalKey
    ),
    size: S.ByteSizeFromNumber.pipe(
      S.annotateKey({ description: "A stack's resident memory, or the bytes of files; none when not read" }),
      S.OptionFromOptionalKey
    ),
    age: S.DurationFromMillis.pipe(
      S.annotateKey({ description: "How long since it started or was last touched; none when not read" }),
      S.OptionFromOptionalKey
    ),
    target: LeftoverTarget.pipe(S.annotateKey({ description: "What a removal would take" })),
    verdict: LeftoverVerdict.pipe(S.annotateKey({ description: "Whether removal on request may take it, and why" }))
  }).pipe($I.annotate("Leftover", { description: "One thing the repository's commands left on this host" }))
) {
  static readonly FromJson = S.fromJsonString(Leftover).pipe(
    withStatics((codec) => ({
      encodeEffect: S.encodeEffect(codec)
    }))
  )
}

export declare namespace Leftover {
  /**
   * `Leftover` as it is written.
   *
   * @see {@link Leftover} for the schema that checks fields such as `kind` and `where`
   * @category models
   */
  export interface Encoded {
    readonly kind: LeftoverKind.Encoded
    readonly where: string
    readonly owner?: string
    readonly size?: number
    readonly age?: number
    readonly target: LeftoverTarget.Encoded
    readonly verdict: LeftoverVerdict.Encoded
  }
}

/** A kind as the table names it. */
const kindText: Record<LeftoverKind, string> = {
  DevStack: "dev stack",
  Worktree: "worktree",
  RunRecords: "run records",
  OrphanFolder: "orphaned folder"
}

/** An age as the table says it, in its largest unit: 3 d, 5 h, 12 min, 40 s. */
const ageText = (age: Duration.Duration): string => {
  const seconds = Math.floor(Duration.toSeconds(age))
  if (seconds >= 86_400) return `${Math.floor(seconds / 86_400)} d`
  if (seconds >= 3_600) return `${Math.floor(seconds / 3_600)} h`
  if (seconds >= 60) return `${Math.floor(seconds / 60)} min`
  return `${seconds} s`
}

/** The words of a verdict in the table: whether removal may take it, then why. */
const verdictCells = (verdict: LeftoverVerdict): readonly [string, string] =>
  LeftoverVerdict.match(verdict, {
    Removable: ({ why }) => ["on request", why] as const,
    Kept: ({ why }) => ["kept", why] as const
  })

/**
 * The table `leftovers` prints: a head, one line for each leftover, then how many there are and how many removal on
 * request may take. No leftover is one sentence that says so.
 *
 * @category formatting
 */
export const leftoverTable = (leftovers: ReadonlyArray<Leftover>): ReadonlyArray<string> => {
  if (A.isReadonlyArrayEmpty(leftovers)) return ["Nothing is left over."]
  const head = ["Kind", "Where", "Owner", "Size", "Age", "Removal", "Why"]
  const rows = A.map(leftovers, (leftover) => [
    kindText[leftover.kind],
    leftover.where,
    O.getOrElse(leftover.owner, () => "-"),
    O.match(leftover.size, { onNone: () => "-", onSome: byteSizeText }),
    O.match(leftover.age, { onNone: () => "-", onSome: ageText }),
    ...verdictCells(leftover.verdict)
  ])
  const removable = A.filter(leftovers, (leftover) => LeftoverVerdict.guards.Removable(leftover.verdict)).length
  return [
    ...alignedRows([head, ...rows]),
    "",
    `${leftovers.length} left over; removal on request may take ${removable}, the rest are kept for a person to decide.`
  ]
}
