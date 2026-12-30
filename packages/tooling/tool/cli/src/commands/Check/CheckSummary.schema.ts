/**
 * Extracts the failed tasks and actionable log lines from a Turbo run. Each task's log path comes from the
 * run summary, whether the task ran a law, type checker, linter or test suite. Running with `--continue`
 * lets independent tasks finish so the report can include more than the first failure.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"
import * as Runtime from "effect/Runtime"
import * as S from "effect/Schema"

import { withStatics } from "@beep/schema/SchemaUtils"
import { jsonCollection } from "@beep/schema/Wire"

import { $I } from "../../internal/identity.ts"

/**
 * How one task of a turbo run ended
 *
 * **Details**
 *
 * One task's execution as turbo records it. Turbo may omit a cancelled or never-started task entirely. A row without execution is tolerated as unattempted.
 *
 * @see {@link TurboExecution.Encoded} for the `exitCode` and `error` fields
 * @see {@link TurboTask} for the task that may lack an execution record
 * @category models
 */
export class TurboExecution extends S.Class<TurboExecution, { readonly brand: unique symbol }>($I.id("TurboExecution"))(
  {
    exitCode: S.OptionFromNullOr(S.Int).pipe(
      S.annotateKey({
        description: "The task's exit code; 0 when it passed or was replayed, none (null) when it never started"
      })
    ),
    error: S.OptionFromOptionalKey(S.String).pipe(
      S.annotateKey({ description: "Why turbo could not run the task, when it says" })
    )
  },
  { description: "How one task of a turbo run ended" }
) {}
export declare namespace TurboExecution {
  /**
   * `TurboExecution` on the wire.
   *
   * @see {@link TurboExecution} for the schema that checks the `exitCode` and `error` fields
   * @category models
   */
  export interface Encoded {
    readonly exitCode: number | null
    readonly error?: string
  }
}

/**
 * One task of a turbo run: its id, its folder, its log and how it ended
 *
 * **Details**
 *
 * One task of a turbo run, with only the fields the summary reads. Turbo writes many more; they are ignored.
 *
 * @see {@link TurboTask.Encoded} for fields such as `taskId` and `directory`
 * @category models
 */
export class TurboTask extends S.Class<TurboTask, { readonly brand: unique symbol }>($I.id("SummaryTurboTask"))(
  {
    taskId: S.String.pipe(
      S.annotateKey({ description: "Turbo's id of the task: `<package>#<task>`, or `//#<task>` for a root task" })
    ),
    directory: S.String.pipe(
      S.annotateKey({ description: "The package's folder, relative to the repository's root; empty for the root" })
    ),
    logFile: S.OptionFromOptionalKey(S.String).pipe(
      S.annotateKey({
        description: "The task's log, relative to the repository root; absent for tasks without a saved log"
      })
    ),
    execution: S.OptionFromOptionalKey(TurboExecution).pipe(
      S.annotateKey({ description: "How the task ended; none when turbo never started it" })
    )
  },
  { description: "One task of a turbo run: its id, its folder, its log and how it ended" }
) {}
export declare namespace TurboTask {
  /**
   * `TurboTask` on the wire.
   *
   * @see {@link TurboTask} for the schema that checks fields such as `taskId` and `directory`
   * @category models
   */
  export interface Encoded {
    readonly taskId: string
    readonly directory: string
    readonly logFile?: string
    readonly execution?: TurboExecution.Encoded
  }
}

/**
 * How a turbo run ended, counted
 *
 * **Details**
 *
 * The run as a whole.
 *
 * @see {@link TurboRunExecution.Encoded} for fields such as `exitCode` and `attempted`
 * @category models
 */
export class TurboRunExecution extends S.Class<TurboRunExecution, { readonly brand: unique symbol }>(
  $I.id("TurboRunExecution")
)(
  {
    exitCode: S.Int.pipe(S.annotateKey({ description: "turbo's own exit code for the run" })),
    attempted: S.Int.pipe(S.annotateKey({ description: "How many tasks turbo started or replayed" })),
    failed: S.Int.pipe(S.annotateKey({ description: "How many of them failed" })),
    command: S.OptionFromOptionalKey(S.String).pipe(
      S.annotateKey({
        description:
          "The command turbo ran, as it writes it back (`turbo run <task>… --continue=always`): what tells two runs that ended side by side apart"
      })
    )
  },
  { description: "How a turbo run ended, counted" }
) {}
export declare namespace TurboRunExecution {
  /**
   * `TurboRunExecution` on the wire.
   *
   * @see {@link TurboRunExecution} for the schema that checks fields such as `exitCode` and `attempted`
   * @category models
   */
  export interface Encoded {
    readonly exitCode: number
    readonly attempted: number
    readonly failed: number
    readonly command?: string
  }
}

/**
 * Turbo's record of one run, as `--summarize` writes it
 *
 * **Details**
 *
 * Reads the task results and log locations from the summary Turbo writes for one run.
 *
 * @see {@link TurboRun.Encoded} for the `execution` and `tasks` fields
 * @category models
 */
export class TurboRun extends S.Class<TurboRun, { readonly brand: unique symbol }>($I.id("TurboRun"))(
  {
    execution: TurboRunExecution.pipe(S.annotateKey({ description: "How the run ended" })),
    tasks: S.Array(TurboTask).pipe(S.annotateKey({ description: "Every task of the run" }))
  },
  { description: "Turbo's record of one run, as `--summarize` writes it" }
) {
  static readonly FromJson = S.fromJsonString(TurboRun).pipe(
    withStatics((codec) => ({
      decodeEffect: S.decodeEffect(codec),
      encodeResult: S.encodeResult(codec)
    }))
  )
}
export declare namespace TurboRun {
  /**
   * `TurboRun` on the wire.
   *
   * @see {@link TurboRun} for the schema that checks the `execution` and `tasks` fields
   * @category models
   */
  export interface Encoded {
    readonly execution: TurboRunExecution.Encoded
    readonly tasks: ReadonlyArray<TurboTask.Encoded>
  }
}

/**
 * A line of a failed task's log that says what to fix
 *
 * **Details**
 *
 * One line of a failed task's log that tells a person what to fix, with the file and line it names when it names
 * one. Package-relative diagnostics gain their workspace prefix so the file can be opened from the repository root.
 *
 * @see {@link FixLine.Encoded} for fields such as `file` and `line`
 * @category models
 */
export class FixLine extends S.Class<FixLine, { readonly brand: unique symbol }>($I.id("FixLine"))(
  {
    file: S.OptionFromOptionalKey(S.String).pipe(
      S.annotateKey({ description: "The file the line names, relative to the repository's root" })
    ),
    line: S.OptionFromOptionalKey(S.Int).pipe(S.annotateKey({ description: "The line in that file, when named" })),
    text: S.String.pipe(S.annotateKey({ description: "The log's line, without turbo's task prefix or colour codes" }))
  },
  { description: "A line of a failed task's log that says what to fix" }
) {}
export declare namespace FixLine {
  /**
   * `FixLine` on the wire.
   *
   * @see {@link FixLine} for the schema that checks fields such as `file` and `line`
   * @category models
   */
  export interface Encoded {
    readonly file?: string
    readonly line?: number
    readonly text: string
  }
}

/**
 * What the summary of a check finds: no run to read, a failed task with what to fix, or the count
 *
 * **Details**
 *
 * What the summary finds.
 *
 * - `NoRun`: there is no run summary to read (turbo was not run with `--summarize`, or the summary directory is empty).
 * - `TaskFailed`: one failed task, its log, and the lines of that log that say what to fix. When no line of the log
 *   matches what a finding looks like, the log's last lines stand in, so a failed task is never shown empty.
 * - `Counted`: how many tasks ran and how many failed: the summary's last line.
 *
 * @see {@link CheckFinding.Encoded} for the input alternatives including `NoRun.Encoded` and `TaskFailed.Encoded`
 * @see {@link FixLine} for the log lines that explain what to fix
 * @category models
 */
export const CheckFinding = S.TaggedUnion({
  NoRun: {
    runs: S.String.pipe(S.annotateKey({ description: "The folder that held no run summary" }))
  },
  TaskFailed: {
    task: S.String.pipe(S.annotateKey({ description: "Turbo's id of the task" })),
    exitCode: S.Option(S.Int).pipe(S.annotateKey({ description: "Its exit code; none when it never started" })),
    error: S.Option(S.String).pipe(S.annotateKey({ description: "Why turbo could not run it, when it says" })),
    log: S.String.pipe(S.annotateKey({ description: "Its log, relative to the repository's root" })),
    lines: S.Array(FixLine).pipe(S.annotateKey({ description: "The lines of the log that say what to fix" })),
    shown: S.Int.pipe(S.annotateKey({ description: "How many lines of the log matched, before any cut" }))
  },
  Counted: {
    attempted: S.Int.pipe(S.annotateKey({ description: "How many tasks ran or were replayed" })),
    failed: S.Int.pipe(S.annotateKey({ description: "How many of them failed" }))
  }
}).pipe(
  $I.annotate("CheckFinding", {
    description: "What the summary of a check finds: no run to read, a failed task with what to fix, or the count"
  })
)

export type CheckFinding = typeof CheckFinding.Type
export declare namespace CheckFinding {
  /**
   * Narrows `CheckFinding` to records whose `_tag` is `"NoRun"`. Read the decoded payload from `runs`.
   *
   * @category models
   */
  export type NoRun = Extract<CheckFinding, { readonly _tag: "NoRun" }>
  /**
   * The wire representation of the `NoRun` case of `CheckFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace NoRun {
    /**
     * The `NoRun` case of `CheckFinding` in its serialized form, with `runs`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "NoRun"
      readonly runs: string
    }
  }
  /**
   * Narrows `CheckFinding` to records whose `_tag` is `"TaskFailed"`.
   *
   * @category models
   */
  export type TaskFailed = Extract<CheckFinding, { readonly _tag: "TaskFailed" }>
  /**
   * The wire representation of the `TaskFailed` case of `CheckFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace TaskFailed {
    /**
     * The `TaskFailed` case of `CheckFinding` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "TaskFailed"
      readonly task: string
      readonly exitCode: O.Option<number>
      readonly error: O.Option<string>
      readonly log: string
      readonly lines: ReadonlyArray<FixLine.Encoded>
      readonly shown: number
    }
  }
  /**
   * Narrows `CheckFinding` to records whose `_tag` is `"Counted"`.
   *
   * @category models
   */
  export type Counted = Extract<CheckFinding, { readonly _tag: "Counted" }>
  /**
   * The wire representation of the `Counted` case of `CheckFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Counted {
    /**
     * The `Counted` case of `CheckFinding` in its serialized form, with `attempted`, `failed`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Counted"
      readonly attempted: number
      readonly failed: number
    }
  }
  /**
   * The encoded form accepted by the `CheckFinding` schema.
   *
   * @see {@link CheckFinding} for how the schema distinguishes NoRun, TaskFailed and Counted findings
   * @category models
   */
  export type Encoded = NoRun.Encoded | TaskFailed.Encoded | Counted.Encoded
}

/**
 * Turbo failed; preserve its exit code
 *
 * **Details**
 *
 * Carries turbo's exit code through the CLI runtime without printing a second error.
 *
 * @see {@link CheckRunFailed.Encoded} for the `_tag` and `code` fields
 * @category errors
 */
export class CheckRunFailed extends S.TaggedError<CheckRunFailed, { readonly brand: unique symbol }>(
  $I.id("CheckRunFailed")
)(
  "CheckRunFailed",
  { code: S.Int.pipe(S.annotateKey({ description: "The child process exit code" })) },
  { description: "Turbo failed; preserve its exit code" }
) {
  override readonly [Runtime.errorExitCode] = this.code

  static readonly is = S.is(CheckRunFailed)
}
export declare namespace CheckRunFailed {
  /**
   * `CheckRunFailed` on the wire.
   *
   * @see {@link CheckRunFailed} for the schema that checks the `_tag` and `code` fields
   * @category models
   */
  export interface Encoded {
    readonly _tag: "CheckRunFailed"
    readonly code: number
  }
}

/**
 * A task's output line in turbo's structured log
 *
 * **Details**
 *
 * One task output line from turbo's structured log, including tasks whose cache is disabled.
 *
 * @see {@link TurboLogLine.Encoded} for the `source` and `text` fields
 * @category models
 */
export class TurboLogLine extends S.Opaque<TurboLogLine, { readonly brand: unique symbol }>()(
  S.Struct({
    source: S.String.pipe(S.annotateKey({ description: "Turbo task id, or turbo for the runner's own output" })),
    text: S.String.pipe(S.annotateKey({ description: "One output line, without a task prefix" }))
  }).pipe($I.annotate("TurboLogLine", { description: "A task's output line in turbo's structured log" }))
) {
  static readonly is = S.is(TurboLogLine)

  static readonly Collection = jsonCollection(TurboLogLine)
}
export declare namespace TurboLogLine {
  /**
   * `TurboLogLine` on the wire.
   *
   * @see {@link TurboLogLine} for the schema that checks the `source` and `text` fields
   * @category models
   */
  export interface Encoded {
    readonly source: string
    readonly text: string
  }
}
