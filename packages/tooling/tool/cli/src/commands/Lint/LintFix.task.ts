/**
 * Reads the files from git, applies the laws' safe fixes in process (`SafeFixes`), repairs their Effect and path
 * imports (`laws imports --write`), then runs the plan's fixers one after another with their output live. Every step
 * runs even when one before it fails, so a problem oxlint cannot fix still leaves the rest fixed and formatted.
 * `--staged` is the pre-commit hook's: it fixes the staged files whose working copy is the staged one, adds the fixes
 * to the commit, names the partially staged files it left alone, and never fails.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Formatter from "effect/Formatter"
import { pipe } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import type * as PlatformError from "effect/PlatformError"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as ChildProcess from "effect/process/ChildProcess"
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { CheckFailed, RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import type { Line } from "../../Report.schema.ts"
import { render } from "../../Report.schema.ts"
import { readEntries } from "../../Text.schema.ts"
import { toolThreadArgs } from "../../internal/toolThreads.ts"
import { safeFixSpecs } from "../Fix/SafeFixes.data.ts"
import { SafeFixes } from "../Fix/SafeFixes.service.ts"
import { effectImports } from "../Laws/EffectImports.check.ts"
import { EffectImportsFinding } from "../Laws/EffectImports.schema.ts"
import type { Ledger } from "../Laws/internal/ledger.ts"
import { readLedger } from "../Laws/internal/ledger.ts"
import type { ListedSpec } from "../Laws/internal/listed.ts"
import { safeFixFileOf, safeFixesLeftProblems, safeFixesLines, safeFixesRun } from "./LintFix.rules.ts"
import type { LintFixStep } from "./LintFix.schema.ts"
import { LintFixInput, SafeFixFile, isLinted, lintFixPlan } from "./LintFix.schema.ts"

/** Added, copied, modified, renamed, type-changed, unmerged, unknown or broken: every change that leaves a file. */
const leavesAFile = "--diff-filter=ACMRTUXB"

/**
 * Whether `file`, from the root, is a file a fixer may rewrite: it is there and is not a symbolic link, which a write
 * would follow to its target, wherever that is.
 */
const isAFile = Effect.fn("LintFix.isAFile")(function* (
  file: string
): Effect.fn.Return<boolean, RepoError, Repo | FileSystem.FileSystem> {
  const repo = yield* Repo
  const fs = yield* FileSystem.FileSystem
  const path = repo.join(repo.root, file)
  if (!(yield* repo.exists(path))) return false
  // Reading a path as a link succeeds only for a link.
  return yield* fs.readLink(path).pipe(
    Effect.as(false),
    Effect.orElseSucceed(() => true)
  )
})

/**
 * The files to fix: those changed since HEAD, staged or not, and the untracked ones; or every file git knows. A
 * symbolic link is never one, as in the pre-commit hook's run.
 */
const filesToFix = Effect.fn("LintFix.files")(function* (
  full: boolean
): Effect.fn.Return<ReadonlyArray<string>, RepoError, Repo | FileSystem.FileSystem> {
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
  return yield* Effect.filter(listed, (file) => isAFile(file))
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
    Effect.tap((report) => printLines(report.lines)),
    Effect.map((report) => report.failed),
    Effect.catchTag("RepoError", (error) =>
      Console.error(`lint:fix: the imports repair could not run: ${error.message}`).pipe(Effect.as(true))
    )
  )
})

/** Prints report lines as they come: standard output for `Out`, standard error for `Err`. */
const printLines = (lines: ReadonlyArray<Line>): Effect.Effect<void> =>
  Effect.forEach(lines, (line) => (line.to === "Out" ? Console.log(line.text) : Console.error(line.text)), {
    concurrency: 1,
    discard: true
  })

/** The label of the safe fixes, printed before they run and named when they left a problem. */
const safeFixesLabel = "safe fixes (the laws' own repairs)"

/** The ledgers of `specs`' laws, each read once as the listed harness reads it (`readLedger`). */
const registeredLedgers = Effect.fn("LintFix.registeredLedgers")(function* (
  specs: ReadonlyArray<ListedSpec>
): Effect.fn.Return<ReadonlyArray<Result.Result<Ledger, string>>, RepoError, Repo> {
  const paths = A.dedupe(A.flatMap(specs, (spec) => O.toArray(spec.ledger)))
  return yield* Effect.forEach(paths, (path) => readLedger(path), { concurrency: 1 })
})

/**
 * Whether one of the ledgers that could be read names a file; a ledger that could not be read names none.
 *
 * **When to use**
 *
 * For the files `lint:fix` prints as named by a ledger: an unreadable ledger holds every file (`ledgerHolds`) without
 * naming any.
 *
 * **Example** (Naming no file from an unreadable ledger)
 *
 * ```ts
 * import * as Result from "effect/Result"
 * import { ledgerNames } from "./LintFix.task.ts"
 *
 * ledgerNames([Result.succeed({ "packages/x/test/a.test.ts": 2 })])("packages/x/test/a.test.ts") // => true
 * ledgerNames([Result.fail("not JSON")])("packages/x/test/a.test.ts") // => false
 * ```
 *
 * @category predicates
 */
export const ledgerNames =
  (ledgers: ReadonlyArray<Result.Result<Ledger, string>>) =>
  (file: string): boolean =>
    A.some(A.getSuccesses(ledgers), (ledger) => R.has(ledger, file))

/**
 * Whether `lint:fix` leaves a file's safe fixes to its laws' ledgers: one of the ledgers read names it, or one could not
 * be read, so which files it names is not known.
 *
 * **Details**
 *
 * A fix written to a file a ledger holds places for lowers that file's count, and the law's run over the whole tree
 * then refuses the ledger as `Fell` until its number is lowered by hand (`standingOf`). So `lint:fix` fixes no file a
 * ledger of a law with a safe fix names. The runner's own ledger guard on the fix subject replaces this when it lands:
 * it leaves only the ledgered laws' places, and lets a sweep fix them on purpose.
 *
 * **Example** (Leaving a file a ledger names)
 *
 * ```ts
 * import * as Result from "effect/Result"
 * import { ledgerHolds } from "./LintFix.task.ts"
 *
 * const held = ledgerHolds([Result.succeed({ "packages/x/test/a.test.ts": 2 })])
 * held("packages/x/test/a.test.ts") // => true
 * held("packages/x/test/b.test.ts") // => false
 * ```
 *
 * @category predicates
 */
export const ledgerHolds =
  (ledgers: ReadonlyArray<Result.Result<Ledger, string>>) =>
  (file: string): boolean =>
    A.some(ledgers, Result.isFailure) || ledgerNames(ledgers)(file)

/**
 * One file's safe fixes: its text read, fixed to its fixed point, and written back once, only when they settled,
 * changed it, and the file on disk is still the text that was read. A file that cannot be read or written is left and
 * named with what was said, and the other files go on.
 */
const safeFixFile = Effect.fn("LintFix.safeFixFile")(
  function* (file: string): Effect.fn.Return<SafeFixFile, RepoError, Repo | SafeFixes> {
    const repo = yield* Repo
    const fixes = yield* SafeFixes
    const path = repo.join(repo.root, file)
    const before = yield* repo.text(path)
    const outcome = yield* fixes.fixFile({ file: path, source: before })
    const read = safeFixFileOf({ file, before, outcome })
    if (!SafeFixFile.guards.Fixed(read)) return read
    const now = yield* repo.text(path)
    if (now !== before)
      return SafeFixFile.cases.Left.make({
        file,
        laws: A.dedupe(read.laws),
        why: "the file changed while it was fixed"
      })
    yield* repo.write(path, outcome.text)
    return read
  },
  (fixing, file) =>
    Effect.catchTag(fixing, "RepoError", (error) =>
      Effect.succeed(
        SafeFixFile.cases.Left.make({ file, laws: [], why: `it could not be read or written: ${error.message}` })
      )
    )
)

/** The laws' safe fixes over the code files of `input` that no ledger of theirs names; whether they left a problem. */
const safeFixesOver = Effect.fn("LintFix.safeFixesOver")(function* (
  input: LintFixInput
): Effect.fn.Return<boolean, RepoError, Repo | SafeFixes> {
  yield* Console.log(`lint:fix: ${safeFixesLabel}`)
  const ledgers = yield* registeredLedgers(safeFixSpecs)
  const held = ledgerHolds(ledgers)
  const code = A.filter(A.dedupe(input.files), isLinted)
  const files = yield* Effect.forEach(
    A.filter(code, (file) => !held(file)),
    (file) => safeFixFile(file),
    { concurrency: 1 }
  )
  const run = safeFixesRun({
    files,
    ledgered: A.filter(code, ledgerNames(ledgers)),
    unreadLedgers: A.flatMap(ledgers, (ledger) => O.toArray(Result.getFailure(ledger)))
  })
  yield* printLines(safeFixesLines(run))
  return safeFixesLeftProblems(run)
})

/**
 * The laws' safe fixes with `SafeFixes` made from `safeFixes`, printed as `safeFixesLines` says; whether they left a
 * problem. A failure to make `SafeFixes`, to read or to write stops them and counts as a problem, as the imports
 * repair's does, and the fixers after them still run. The layer is built for this step alone and its services handed
 * over, since this is no entry point; its scope closes when the step ends.
 */
const runSafeFixes = (at: {
  readonly input: LintFixInput
  readonly safeFixes: Layer.Layer<SafeFixes, RepoError, Repo>
}): Effect.Effect<boolean, never, Repo> =>
  Layer.build(at.safeFixes).pipe(
    Effect.flatMap((built) => Effect.provideContext(safeFixesOver(at.input), built)),
    Effect.scoped,
    Effect.catchTag("RepoError", (error) =>
      Console.error(`lint:fix: the safe fixes could not run: ${error.message}`).pipe(Effect.as(true))
    )
  )

/**
 * Every fixer over the files, in this order: the laws' safe fixes, the imports repair, the Effect pipe suggestions,
 * oxlint's fixes (each package's lint, then type-imports and sort-imports), and oxfmt last; the labels of the steps that
 * left a problem.
 *
 * **Details**
 *
 * The safe fixes come first so that what they write, imports included, goes through the imports repair, the import
 * sort and the formatter like any other text; each runs to its own fixed point, and none of the fixers after them
 * writes a place one of the safe fixes' laws refuses, so a second run finds nothing to fix.
 */
const runFixers = Effect.fn("LintFix.run")(function* (at: {
  readonly input: LintFixInput
  readonly safeFixes: Layer.Layer<SafeFixes, RepoError, Repo>
}): Effect.fn.Return<ReadonlyArray<string>, RepoError, Repo | ChildProcessSpawner.ChildProcessSpawner> {
  const plan = lintFixPlan(at.input)
  yield* Console.log(plan.sentence)
  const safeLeft = yield* runSafeFixes(at)
  const importsLeft = yield* repairImports(at.input)
  const codes = yield* Effect.forEach(
    plan.steps,
    (step) => Console.log(`lint:fix: ${step.label}`).pipe(Effect.andThen(fixStep(step))),
    { concurrency: 1 }
  )
  const failed = A.map(
    A.filter(A.zip(plan.steps, codes), ([, code]) => code !== 0),
    ([step]) => step.label
  )
  const inProcess = A.map(
    A.filter(
      [
        { left: safeLeft, label: safeFixesLabel },
        { left: importsLeft, label: importsLabel }
      ],
      (step) => step.left
    ),
    (step) => step.label
  )
  return A.dedupe(A.appendAll(inProcess, failed))
})

/** The sentence for the steps that left problems. */
const leftProblems = (failed: ReadonlyArray<string>): string =>
  `lint:fix: ${A.join(failed, ", ")} left problems it cannot fix, printed above; everything it could fix is fixed and formatted.`

/**
 * `lint:fix`: the changed files' safe fixes, imports, oxlint fixes and format, or every file's with `--full`; exits 1
 * when any step failed, a file the safe fixes left as it was included. The safe fixes are made from `safeFixes` (the
 * command gives `SafeFixes.layer`), only around their own step: when it cannot be made, that step is a problem and the
 * other fixers still run. A symbolic link is handed to no fixer, in either scope.
 *
 * @category programs
 */
export const lintFix = Effect.fn("Lint.fix")(function* (at: {
  readonly full: boolean
  readonly safeFixes: Layer.Layer<SafeFixes, RepoError, Repo>
}): Effect.fn.Return<
  void,
  RepoError | CheckFailed | PlatformError.PlatformError,
  Repo | FileSystem.FileSystem | ChildProcessSpawner.ChildProcessSpawner
> {
  const files = yield* filesToFix(at.full)
  if (A.isReadonlyArrayEmpty(files)) return yield* Console.log("lint:fix: no changed files")
  const input = LintFixInput.make({ files, scope: at.full ? "every" : "changed" })
  const failed = yield* runFixers({ input, safeFixes: at.safeFixes })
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
 * What the pre-commit hook's run prints when a read, a write or git stops it outside the safe fixes (whose own stop,
 * `SafeFixes` that cannot be made included, is printed as a left problem): the commit goes ahead.
 *
 * @category programs
 */
export const stagedStopped = (error: RepoError): Effect.Effect<void> =>
  Console.error(
    `lint:fix --staged: stopped: ${error.message}. Fixes made before it stopped may be in the working tree or the index; \`git status\` and \`git diff\` show them, and the commit goes ahead.`
  )

/**
 * The pre-commit hook's fixer: the staged files whose working copy is the staged one get every fix, and the fixes are
 * added to the commit. A partially staged file is left alone and named, so no held-back hunk is staged; a symbolic
 * link and a submodule are never handed to a fixer; a merge being committed is left alone. Nothing it meets fails the commit: what it cannot fix, or a fixer it cannot start,
 * is printed, and hosted CI stays the check. The safe fixes are made from `safeFixes`, only around their own step.
 *
 * @category programs
 */
export const lintFixStaged = Effect.fn("Lint.fixStaged")(
  function* (
    safeFixes: Layer.Layer<SafeFixes, RepoError, Repo>
  ): Effect.fn.Return<void, RepoError, Repo | ChildProcessSpawner.ChildProcessSpawner> {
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
    const failed = yield* runFixers({ input: LintFixInput.make({ files: whole, scope: "staged" }), safeFixes })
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
  Effect.catchTag("RepoError", (error) => stagedStopped(error))
)
