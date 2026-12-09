/**
 * Reads the files from git, repairs their Effect and path imports (`laws imports --write`), then runs the plan's fixers
 * one after another with their output live. Every step runs even when one before it fails, so a problem oxlint cannot
 * fix still leaves the rest fixed and formatted. `--staged` is the pre-commit hook's: it fixes the staged files whose
 * working copy is the staged one, adds the fixes to the commit, names the partially staged files it left alone, and
 * never fails.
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
import * as Str from "effect/String"
import * as ChildProcess from "effect/process/ChildProcess"
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { CheckFailed, RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import { render } from "../../Report.schema.ts"
import { readEntries } from "../../Text.schema.ts"
import { toolThreadArgs } from "../../internal/toolThreads.ts"
import { effectImports } from "../Laws/EffectImports.check.ts"
import { EffectImportsFinding } from "../Laws/EffectImports.schema.ts"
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

/** The label of the imports repair, printed before it runs and named when it left a problem. */
const importsLabel = "laws imports --write (Effect and path imports)"

/** The repair of the files' Effect and path imports, printed as the law prints it; whether it left a problem. */
const repairImports = Effect.fn("LintFix.imports")(function* (
  input: LintFixInput
): Effect.fn.Return<boolean, never, Repo> {
  const repo = yield* Repo
  yield* Console.log(`lint:fix: ${importsLabel}`)
  // With no file named the law reads every file, which is what `--full` asks.
  const named = input.scope === "every" ? A.empty<string>() : A.map(input.files, (file) => repo.join(repo.root, file))
  return yield* effectImports(named, true).pipe(
    Effect.map(render(EffectImportsFinding.effectImportsSentence)),
    Effect.tap((report) =>
      Effect.forEach(report.lines, (line) => (line.to === "Out" ? Console.log(line.text) : Console.error(line.text)), {
        concurrency: 1,
        discard: true
      })
    ),
    Effect.map((report) => report.failed),
    Effect.catchTag("RepoError", (error) =>
      Console.error(`lint:fix: the imports repair could not run: ${error.message}`).pipe(Effect.as(true))
    )
  )
})

/** Every fixer over the files, the imports first and oxfmt last; the labels of the steps that left a problem. */
const runFixers = Effect.fn("LintFix.run")(function* (
  input: LintFixInput
): Effect.fn.Return<ReadonlyArray<string>, RepoError, Repo | ChildProcessSpawner.ChildProcessSpawner> {
  const plan = lintFixPlan(input)
  yield* Console.log(plan.sentence)
  const importsLeft = yield* repairImports(input)
  const codes = yield* Effect.forEach(
    plan.steps,
    (step) => Console.log(`lint:fix: ${step.label}`).pipe(Effect.andThen(fixStep(step))),
    { concurrency: 1 }
  )
  const failed = A.map(
    A.filter(A.zip(plan.steps, codes), ([, code]) => code !== 0),
    ([step]) => step.label
  )
  return A.dedupe(importsLeft ? A.prepend(failed, importsLabel) : failed)
})

/** The sentence for the steps that left problems. */
const leftProblems = (failed: ReadonlyArray<string>): string =>
  `lint:fix: ${A.join(failed, ", ")} left problems it cannot fix, printed above; everything it could fix is fixed and formatted.`

/**
 * `lint:fix`: the changed files' imports, oxlint fixes and format, or every file's with `--full`; exits 1 when any
 * step failed.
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
  const failed = yield* runFixers(LintFixInput.make({ files, scope: full ? "every" : "changed" }))
  if (A.isReadonlyArrayEmpty(failed)) return yield* Console.log("lint:fix: done")
  yield* Console.error(leftProblems(failed))
  return yield* CheckFailed.make()
})

/**
 * The entries of a git answer that lists paths with `-z`, or a `RepoError` naming what git said. Every path given is
 * read literally (`--literal-pathspecs`), so a file named like a glob never matches another file.
 */
const gitPaths = Effect.fn("LintFix.gitPaths")(function* (
  args: ReadonlyArray<string>
): Effect.fn.Return<ReadonlyArray<string>, RepoError, Repo> {
  const repo = yield* Repo
  const answer = yield* repo.run("git", ["--literal-pathspecs", ...args])
  if (answer.code !== 0)
    return yield* RepoError.make({ path: "git", message: `git ${A.join(args, " ")} failed: ${answer.stderr}` })
  return yield* readEntries(answer.stdout)
})

/** The modes git stores a symbolic link and a submodule under: neither is a file a fixer may rewrite. */
const notAFile = ["120000 ", "160000 "] as const

/** The paths of `git ls-files --stage -z` entries (`<mode> <object> <stage>\t<path>`) that are a link or a submodule. */
const linksIn = (entries: ReadonlyArray<string>): ReadonlyArray<string> =>
  A.map(
    A.filter(entries, (entry) => A.some(notAFile, (mode) => Str.startsWith(mode)(entry))),
    (entry) => A.join(A.drop(Str.split("\t")(entry), 1), "\t")
  )

/** Files per `git add`, as the plan batches its tools' files. */
const addBatch = 400

/**
 * The pre-commit hook's fixer: the staged files whose working copy is the staged one get every fix, and the fixes are
 * added to the commit. A partially staged file is left alone and named, so no held-back hunk is staged; a symbolic
 * link and a submodule are never handed to a fixer; a merge being committed is left alone. Nothing it meets fails the commit: what it cannot fix, or a fixer it cannot start,
 * is printed, and hosted CI stays the check.
 *
 * @category programs
 */
export const lintFixStaged = Effect.fn("Lint.fixStaged")(
  function* (): Effect.fn.Return<void, RepoError, Repo | ChildProcessSpawner.ChildProcessSpawner> {
    const repo = yield* Repo
    const merging = yield* repo.run("git", ["rev-parse", "-q", "--verify", "MERGE_HEAD"])
    if (merging.code === 0) return yield* Console.log("lint:fix --staged: a merge is being committed; nothing fixed")
    const staged = yield* gitPaths(["diff", "--cached", "--name-only", "-z", leavesAFile, "--"])
    const unstaged = yield* gitPaths(["diff", "--name-only", "-z", "--"])
    const partial = A.intersection(staged, unstaged)
    const present = yield* Effect.filter(A.difference(staged, unstaged), (file) =>
      repo.exists(repo.join(repo.root, file))
    )
    const listed = A.isReadonlyArrayEmpty(present)
      ? A.empty<string>()
      : yield* gitPaths(["ls-files", "--stage", "-z", "--", ...present])
    const links = linksIn(listed)
    const whole = A.difference(present, links)
    yield* Effect.forEach(
      partial,
      (file) => Console.log(`lint:fix --staged: ${file} is partially staged; left as it is`),
      { concurrency: 1, discard: true }
    )
    if (A.isReadonlyArrayEmpty(whole)) return yield* Console.log("lint:fix --staged: no wholly staged file to fix")
    const failed = yield* runFixers(LintFixInput.make({ files: whole, scope: "staged" }))
    // Only a path of the selection is added again, whatever git lists.
    const changed = yield* gitPaths(["diff", "--name-only", "-z", "--", ...whole])
    const fixed = A.intersection(changed, whole)
    yield* Effect.forEach(A.chunksOf(fixed, addBatch), (batch) => gitPaths(["add", "--", ...batch]), {
      concurrency: 1,
      discard: true
    })
    yield* Console.log(
      A.isReadonlyArrayEmpty(fixed)
        ? "lint:fix --staged: nothing to fix"
        : `lint:fix --staged: fixed and added to the commit: ${A.join(fixed, ", ")}`
    )
    if (A.isReadonlyArrayNonEmpty(failed)) yield* Console.error(leftProblems(failed))
  },
  Effect.catchTag("RepoError", (error) =>
    Console.error(
      `lint:fix --staged: stopped: ${error.message}. Fixes made before it stopped may be in the working tree or the index; \`git status\` and \`git diff\` show them, and the commit goes ahead.`
    )
  )
)
