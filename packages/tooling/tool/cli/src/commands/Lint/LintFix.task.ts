/**
 * Reads the files from git, then runs the plan's fixers one after another with their output live. Every step runs even
 * when one before it fails, so a problem oxlint cannot fix still leaves the rest fixed and formatted.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as Formatter from "effect/Formatter"
import { pipe } from "effect/Function"
import type * as PlatformError from "effect/PlatformError"
import type * as Scope from "effect/Scope"
import * as ChildProcess from "effect/process/ChildProcess"
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { CheckFailed, RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import { readEntries } from "../../Text.schema.ts"
import { toolThreadArgs } from "../../internal/toolThreads.ts"
import type { LintFixStep } from "./LintFix.schema.ts"
import { LintFixInput, lintFixPlan } from "./LintFix.schema.ts"

/** Added, copied, modified, renamed, type-changed, unmerged, unknown or broken: every change that leaves a file. */
const leavesAFile = "--diff-filter=ACMRTUXB"

/** The files to fix: those changed since HEAD, staged or not, and the untracked ones; or every file git knows. */
const filesToFix = Effect.fn("LintFix.files")(function* (
  full: boolean
): Effect.fn.Return<ReadonlyArray<string>, RepoError, Repo> {
  const repo = yield* Repo
  const reads = full
    ? [["ls-files", "--cached", "--others", "--exclude-standard", "-z"]]
    : [
        ["diff", "--name-only", "-z", leavesAFile, "HEAD", "--"],
        ["ls-files", "--others", "--exclude-standard", "-z"]
      ]
  const answers = yield* Effect.forEach(reads, (args) => repo.run("git", args), { concurrency: 1 })
  const failed = A.filter(answers, (answer) => answer.code !== 0)
  if (A.isReadonlyArrayNonEmpty(failed))
    return yield* RepoError.make({
      path: "git",
      message: `Cannot read the files to fix: ${A.join(
        A.map(failed, (answer) => answer.stderr),
        ""
      )}`
    })
  const listed = yield* readEntries(
    A.join(
      A.map(answers, (answer) => answer.stdout),
      ""
    )
  )
  return yield* Effect.filter(listed, (file) => repo.exists(repo.join(repo.root, file)))
})

/** Runs one step from the root with the tool's own output on the terminal, and answers its exit code. */
const runStep = Effect.fn("LintFix.step")(function* (
  step: LintFixStep
): Effect.fn.Return<number, RepoError, Repo | ChildProcessSpawner.ChildProcessSpawner | Scope.Scope> {
  const repo = yield* Repo
  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
  const tool = repo.join(repo.root, "node_modules", ".bin", step.tool)
  if (!(yield* repo.exists(tool)))
    return yield* RepoError.make({ path: tool, message: `${step.tool} is not installed. Run \`bun install\`.` })
  const threadArgs = yield* toolThreadArgs(step)
  const handle = yield* spawner
    .spawn(
      ChildProcess.make(tool, threadArgs, {
        cwd: repo.root,
        stdin: "ignore",
        stdout: "inherit",
        stderr: "inherit",
        extendEnv: true
      })
    )
    .pipe(
      Effect.mapError((cause) =>
        RepoError.make({ path: step.tool, message: `${step.tool} could not be run: ${Formatter.format(cause)}` })
      )
    )
  return yield* handle.exitCode.pipe(
    Effect.mapError((cause) =>
      RepoError.make({ path: step.tool, message: `${step.tool} could not be run: ${Formatter.format(cause)}` })
    )
  )
}, Effect.scoped)

/** Overlapping suggestions need fresh diagnostics. Stop if a failing pass leaves the inputs unchanged. */
const fixStep = Effect.fn("LintFix.fixStep")(function* (
  step: LintFixStep
): Effect.fn.Return<number, RepoError, Repo | ChildProcessSpawner.ChildProcessSpawner> {
  if (!A.contains(step.args, "--fix-suggestions")) return yield* runStep(step)
  const repo = yield* Repo
  const files = pipe(
    step.args,
    A.dropWhile((arg) => arg !== "--"),
    A.drop(1)
  )
  const fingerprint = Effect.fn("LintFix.fingerprint")(function* (): Effect.fn.Return<string, RepoError> {
    const result = yield* repo.run("git", ["hash-object", "--", ...files])
    if (result.code !== 0) return yield* RepoError.make({ path: "git hash-object", message: result.stderr })
    return result.stdout
  })
  let previous = yield* fingerprint()
  while (true) {
    const code = yield* runStep(step)
    if (code !== 1) return code
    const current = yield* fingerprint()
    if (current === previous) return code
    previous = current
  }
})

/**
 * `lint:fix`: the changed files' oxlint fixes and format, or every file's with `--full`; exits 1 when any step failed.
 *
 * @category programs
 */
export const lintFix = Effect.fn("Lint.fix")(function* (
  full: boolean
): Effect.fn.Return<
  void,
  RepoError | CheckFailed | PlatformError.PlatformError,
  Repo | ChildProcessSpawner.ChildProcessSpawner
> {
  const files = yield* filesToFix(full)
  if (A.isReadonlyArrayEmpty(files)) return yield* Console.log("lint:fix: no changed files")
  const plan = lintFixPlan(LintFixInput.make({ files, full }))
  yield* Console.log(plan.sentence)
  const codes = yield* Effect.forEach(
    plan.steps,
    (step) => Console.log(`lint:fix: ${step.label}`).pipe(Effect.andThen(fixStep(step))),
    { concurrency: 1 }
  )
  const failed = A.filter(A.zip(plan.steps, codes), ([, code]) => code !== 0)
  if (A.isReadonlyArrayEmpty(failed)) return yield* Console.log("lint:fix: done")
  yield* Console.error(
    `lint:fix: ${A.join(
      A.dedupe(A.map(failed, ([step]) => step.label)),
      ", "
    )} left problems it cannot fix, printed above; everything it could fix is fixed and formatted.`
  )
  return yield* CheckFailed.make()
})
