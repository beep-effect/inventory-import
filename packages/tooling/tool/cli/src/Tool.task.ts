/**
 * Runs a tool as its `package.json` line did (`Tool.schema.ts`): from its folder, the terminal's input, output and
 * error its own, its exit code the command's.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as Formatter from "effect/Formatter"
import type * as Scope from "effect/Scope"
import * as ChildProcess from "effect/process/ChildProcess"
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { RepoError } from "./Cli.errors.ts"
import { Repo } from "./Repo.service.ts"
import type { ToolRun } from "./Tool.schema.ts"
import { ToolFailed } from "./Tool.schema.ts"
import { toolThreadArgs } from "./internal/toolThreads.ts"

/**
 * Runs one tool and waits for it: 0 ends well, any other code fails with `ToolFailed`, which prints nothing more. The
 * program is the one installed at the root when there is one, else the name on the path.
 *
 * **Details**
 *
 * For the formatting check, this runs `oxfmt --check` from the repository root.
 *
 * @category programs
 */
export const runTool = Effect.fn("Tool.run")(function* (
  run: ToolRun
): Effect.fn.Return<void, RepoError | ToolFailed, Repo | ChildProcessSpawner.ChildProcessSpawner | Scope.Scope> {
  const repo = yield* Repo
  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
  const installed = repo.join(repo.root, "node_modules", ".bin", run.tool)
  const program = (yield* repo.exists(installed)) ? installed : run.tool
  const threadArgs = yield* toolThreadArgs(run)
  const handle = yield* spawner
    .spawn(
      ChildProcess.make(program, threadArgs, {
        cwd: repo.join(repo.root, run.folder),
        env: { ...run.env },
        stdin: "inherit",
        stdout: "inherit",
        stderr: "inherit",
        extendEnv: true
      })
    )
    .pipe(
      Effect.mapError((cause) =>
        RepoError.make({ path: run.tool, message: `${run.tool} could not be run: ${Formatter.format(cause)}` })
      )
    )
  const code = yield* handle.exitCode.pipe(
    Effect.mapError((cause) =>
      RepoError.make({
        path: run.tool,
        message: `${run.tool} ended without an exit code, stopped by a signal: ${cause.message}`
      })
    )
  )
  if (code !== 0) return yield* ToolFailed.make({ tool: run.tool, code })
})

/**
 * Runs tools one after another, as a line's `&&` did: the first that fails stops the rest.
 *
 * **Details**
 *
 * When fixing imports before formatting, run the import fixer first. A failed fix stops the sequence before formatting.
 *
 * @category programs
 */
export const runTools = Effect.fn("Tool.runAll")(function* (
  runs: ReadonlyArray<ToolRun>
): Effect.fn.Return<void, RepoError | ToolFailed, Repo | ChildProcessSpawner.ChildProcessSpawner | Scope.Scope> {
  yield* Effect.forEach(runs, runTool, { concurrency: 1, discard: true })
})
