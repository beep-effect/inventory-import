/**
 * The ledger laws that judge one file at a time, run on a change: each by file (the changed files against main's
 * ledger) or whole, with why; and `bun run beep check by-file`, which runs each such law both ways on every merge of
 * a span of main's history and counts the merges on which the two verdicts differ.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Console from "effect/Console"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import { pipe } from "effect/Function"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { RepoError } from "../../Cli.errors.ts"
import type { PullMerge } from "../../GitAnswer.schema.ts"
import { readPullMerges } from "../../GitAnswer.schema.ts"
import { Repo } from "../../Repo.service.ts"
import type { Line } from "../../Report.schema.ts"
import { comparedBase } from "../Laws/internal/ledger.ts"
import type { ListedSpec } from "../Laws/internal/listed.ts"
import { listedLawByFile, listedSentence } from "../Laws/internal/listed.ts"
import { touchedSince, workspacePackages } from "./CheckChange.task.ts"
import { wholeReason } from "./LawsByFile.rules.ts"
import {
  ByFileLaw,
  FileLaw,
  LawComparison,
  LawComparisons,
  LawRun,
  LedgerLawsMode,
  lawComparisonsFile
} from "./LawsByFile.schema.ts"
import type { LedgerLaw } from "./LedgerLaws.schema.ts"
import { LawOutcome, LawVerdict } from "./LedgerLaws.schema.ts"

/** The CLI's own package: a law's code, with every workspace it imports. */
const cliPackage = "@beep/repo-cli"

/** The CLI's entry, from the root: what the comparison runs in each merge's tree, as today's code. */
const cliEntry = "packages/tooling/tool/cli/src/bin.main.ts"

/** Where the comparison checks out each merge, from the root (git ignores `.scratch`). */
const comparisonTree = ".scratch/by-file/tree"

/** Where a run of the comparison writes its verdicts, from the root. */
const comparisonVerdicts = ".scratch/by-file/verdicts.json"

/** Each law's specs, loaded when it runs, as `bun run beep laws <name>` loads them. */
const specsOf: { readonly [Law in FileLaw]: Effect.Effect<A.NonEmptyReadonlyArray<ListedSpec>> } = {
  "comment-paths": Effect.map(
    Effect.promise(() => import("../Laws/Comments.check.ts")),
    (module) => A.of(module.commentPathsSpec)
  ),
  "literal-aliases": Effect.map(
    Effect.promise(() => import("../Laws/LoopLaws.check.ts")),
    (module) => A.of(module.literalAliasesSpec)
  ),
  "option-identity": Effect.map(
    Effect.promise(() => import("../Laws/LoopLaws.check.ts")),
    (module) => A.of(module.optionIdentitySpec)
  ),
  readonly: Effect.map(
    Effect.promise(() => import("../Laws/Shapes.check.ts")),
    (module) => A.of(module.readonlySpec)
  ),
  "test-asserts": Effect.map(
    Effect.promise(() => import("../Laws/LoopLaws.check.ts")),
    (module) => A.of(module.testAssertsSpec)
  ),
  "test-bodies": Effect.map(
    Effect.promise(() => import("../Laws/LoopLaws.check.ts")),
    (module) => A.of(module.testBodiesSpec)
  ),
  "unrun-examples": Effect.map(
    Effect.promise(() => import("../Laws/UnrunExamples.check.ts")),
    (module) => module.unrunExamplesSpecs
  )
}

/**
 * The lines a law with a by-file mode prints, run over the paths `changed` names against main's ledger, as it prints
 * them alone.
 *
 * @category programs
 */
export const byFileLines = Effect.fn("LawsByFile.byFileLines")(function* (input: {
  readonly law: FileLaw
  readonly changed: ReadonlyArray<string>
}): Effect.fn.Return<ReadonlyArray<Line>, RepoError, Repo> {
  const specs = yield* specsOf[input.law]
  const lines = yield* Effect.forEach(
    specs,
    (spec) => Effect.map(listedLawByFile({ spec, changed: input.changed }), A.map(listedSentence(spec))),
    { concurrency: 1 }
  )
  return A.flatten(lines)
})

/**
 * What a change is, for a law run by file: the commit main's ledger is read at, every path changed since then, and
 * the folders of the CLI and of every workspace it imports.
 */
interface ChangeScope {
  readonly base: string
  readonly changed: ReadonlyArray<string>
  readonly own: ReadonlyArray<string>
}

/** The folders, from the root, of the CLI and of every workspace it imports, however far. */
const ownFolders = Effect.fn("LawsByFile.ownFolders")(function* (): Effect.fn.Return<
  ReadonlyArray<string>,
  RepoError,
  Repo
> {
  const packages = yield* workspacePackages()
  const known = A.map(packages, (found) => found.name)
  const importedBy = (name: string): ReadonlyArray<string> =>
    pipe(
      packages,
      A.filter((found) => found.name === name),
      A.flatMap((found) => A.filter(found.dependencies, (dependency) => A.contains(known, dependency)))
    )
  const reach = (seen: ReadonlyArray<string>): ReadonlyArray<string> => {
    const next = A.dedupe(A.appendAll(seen, A.flatMap(seen, importedBy)))
    return A.length(next) === A.length(seen) ? seen : reach(next)
  }
  const names = reach(A.of(cliPackage))
  return A.map(
    A.filter(packages, (found) => A.contains(names, found.name)),
    (found) => found.dir
  )
})

/**
 * The change a law run by file is given: the commit its ledger is compared with, and every path changed since then.
 * Fails with why there is none: main is not here, the checkout is shallow, or HEAD left no main.
 *
 * @category programs
 */
export const changeScope = Effect.fn("LawsByFile.changeScope")(function* (): Effect.fn.Return<
  Result.Result<ChangeScope, string>,
  RepoError,
  Repo
> {
  const found = yield* comparedBase("its ledger")
  if (Result.isFailure(found)) return Result.fail(found.failure)
  if (O.isNone(found.success)) return Result.fail("HEAD has no main in its history to compare with")
  const base = found.success.value
  const changed = yield* touchedSince(base)
  const own = yield* ownFolders()
  return Result.succeed({ base, changed, own })
})

/**
 * How `law` is run in `mode`: by file over `scope`'s change, or whole with why.
 *
 * @category programs
 */
export const planOf = Effect.fn("LawsByFile.planOf")(function* (input: {
  readonly law: LedgerLaw
  readonly mode: LedgerLawsMode
  readonly scope: Effect.Effect<Result.Result<ChangeScope, string>, RepoError, Repo>
}): Effect.fn.Return<LawRun, RepoError, Repo> {
  const whole = (why: string) => LawRun.cases.Whole.make({ why })
  if (LedgerLawsMode.is.whole(input.mode)) return whole("every law was asked for whole")
  if (!S.is(FileLaw)(input.law)) return whole("it reads across files, or has no by-file mode")
  if (LedgerLawsMode.is.chosen(input.mode) && !S.is(ByFileLaw)(input.law)) {
    return whole("its both-ways comparison over history is not recorded clean")
  }
  const scope = yield* input.scope
  if (Result.isFailure(scope)) return whole(scope.failure)
  const specs = yield* specsOf[input.law]
  const ledgers = A.filterMap(specs, (spec) => Result.fromOption(spec.ledger, () => undefined))
  return O.match(wholeReason({ changed: scope.success.changed, ledgers, own: scope.success.own }), {
    onNone: () => LawRun.cases.ByFile.make({ base: scope.success.base, changed: scope.success.changed }),
    onSome: whole
  })
})

/** A merge as the comparison names it: its pull request and the start of its commit. */
const mergeName = (merge: PullMerge): string => `#${merge.pull} ${Str.slice(0, 9)(merge.commit)}`

/** One law's verdicts on one merge: whole at its first parent, whole on it, and by file on it. */
interface Pair {
  readonly law: FileLaw
  readonly base: LawVerdict
  readonly whole: LawVerdict
  readonly byFile: LawVerdict
}

/** One merge's verdicts: each law's, and the whole run's, which the next merge reads as its main before. */
interface Row {
  readonly merge: PullMerge
  readonly pairs: ReadonlyArray<Pair>
  readonly whole: ReadonlyArray<LawVerdict>
}

/** A commit the comparison runs the laws at, and the commit it gives them as main (`LEDGER_BASE`). */
interface RunPoint {
  readonly commit: string
  readonly main: string
  readonly name: string
}

/** The seconds a run's verdicts took between them, as the comparison says it. */
const secondsOf = (verdicts: ReadonlyArray<LawVerdict>): string =>
  `${A.reduce(verdicts, 0, (sum, verdict) => sum + Duration.toSeconds(verdict.took)).toFixed(1)} s`

/**
 * Runs each law with a by-file mode both ways on each of the `last` merges of pull requests into main, oldest first:
 * the merge is checked out in a tree of its own, and today's CLI runs `check ledger-laws` there whole and by file,
 * against the merge's first parent as main; whole at that first parent too (the run of the merge before, when it is
 * that commit), so a verdict that differs is told apart by whether main already failed the law. Prints one line a
 * merge, then each law's counts, and with `write` keeps the counts in `by-file-comparisons.json`.
 *
 * @category programs
 */
export const compareByFile = Effect.fn("LawsByFile.compareByFile")(function* (input: {
  readonly last: number
  readonly write: boolean
}): Effect.fn.Return<ReadonlyArray<LawComparison>, RepoError, Repo> {
  const repo = yield* Repo
  const git = Effect.fnUntraced(function* (call: {
    readonly args: ReadonlyArray<string>
    readonly cwd: string
  }): Effect.fn.Return<string, RepoError> {
    const answer = yield* repo.run("git", call.args, { cwd: call.cwd })
    if (answer.code !== 0) return yield* RepoError.make({ path: "git", message: answer.stderr })
    return answer.stdout
  })
  const log = yield* git({
    args: ["log", "origin/main", "--first-parent", "--merges", "--format=%H %P %s"],
    cwd: repo.root
  })
  const merged = yield* readPullMerges(log)
  const merges = A.reverse(A.take(merged, input.last))
  const first = A.head(merges)
  if (O.isNone(first))
    return yield* RepoError.make({ path: "git", message: "origin/main holds no merged pull request" })
  const tree = repo.join(repo.root, comparisonTree)
  const verdictsFile = repo.join(repo.root, comparisonVerdicts)
  const entry = repo.join(repo.root, cliEntry)
  const laws = FileLaw.literals
  // A tree left by a run that was stopped is taken off first; this one is taken off however the run ends.
  yield* repo.run("git", ["worktree", "remove", "--force", tree])
  yield* git({ args: ["worktree", "add", "--detach", "--quiet", tree, first.value.commit], cwd: repo.root })
  const runAt = Effect.fnUntraced(function* (run: {
    readonly point: RunPoint
    readonly mode: LedgerLawsMode
  }): Effect.fn.Return<ReadonlyArray<LawVerdict>, RepoError> {
    const { point, mode } = run
    yield* git({ args: ["checkout", "--quiet", "--detach", point.commit], cwd: tree })
    const answer = yield* repo.run(
      process.execPath,
      [
        entry,
        "check",
        "ledger-laws",
        "--mode",
        mode,
        ...A.flatMap(laws, (law) => ["--law", law]),
        "--verdicts-to",
        verdictsFile
      ],
      { cwd: tree, env: R.singleton("LEDGER_BASE", point.main) }
    )
    const text = yield* repo.text(verdictsFile)
    const verdicts = yield* LawVerdict.Collection.FromJson.decodeEffect(text).pipe(
      Effect.mapError((cause) =>
        RepoError.make({
          path: verdictsFile,
          message: `${point.name} ${mode}: no verdicts (exit ${answer.code}): ${cause.message}\n${answer.stderr}`
        })
      )
    )
    yield* repo.remove(verdictsFile)
    return verdicts
  })
  const rowOf = Effect.fnUntraced(function* (at: {
    readonly merge: PullMerge
    readonly before: O.Option<{ readonly commit: string; readonly whole: ReadonlyArray<LawVerdict> }>
  }): Effect.fn.Return<Row, RepoError> {
    const { merge, before } = at
    const name = mergeName(merge)
    // Main as the merge found it, whole: the merge before's run when it is that commit, else a run of its own.
    const base = yield* before.pipe(
      O.filter((earlier) => earlier.commit === merge.onto),
      O.match({
        onSome: (earlier) => Effect.succeed(earlier.whole),
        onNone: () =>
          Effect.flatMap(git({ args: ["rev-parse", `${merge.onto}^1`], cwd: repo.root }), (parent) =>
            runAt({
              point: { commit: merge.onto, main: Str.trim(parent), name: `${name} first parent` },
              mode: "whole"
            })
          )
      })
    )
    const point: RunPoint = { commit: merge.commit, main: merge.onto, name }
    const whole = yield* runAt({ point, mode: "whole" })
    const byFile = yield* runAt({ point, mode: "by-file" })
    const pairs = A.filterMap(laws, (law) => {
      const of = (verdicts: ReadonlyArray<LawVerdict>) => A.findFirst(verdicts, (verdict) => verdict.law === law)
      return Result.fromOption(
        O.all([of(base), of(whole), of(byFile)]).pipe(
          O.map(([b, w, f]): Pair => ({ law, base: b, whole: w, byFile: f }))
        ),
        () => undefined
      )
    })
    const ranByFile = A.filter(pairs, (pair) => LawRun.guards.ByFile(pair.byFile.ran))
    const differ = A.filter(pairs, (pair) => pair.whole.outcome !== pair.byFile.outcome)
    const wholeWhy = A.findFirst(pairs, (pair) => LawRun.guards.Whole(pair.byFile.ran))
    yield* Console.log(
      `${name}  ${A.length(pairs)} laws, ${A.length(ranByFile)} by file; whole ${secondsOf(whole)}, by file ${secondsOf(byFile)}${A.match(
        differ,
        {
          onEmpty: () => "; every verdict the same",
          onNonEmpty: (some) =>
            `; DIFFER: ${A.join(
              A.map(
                some,
                (pair) =>
                  `${pair.law} whole ${pair.whole.outcome}, by file ${pair.byFile.outcome}, main before ${pair.base.outcome}`
              ),
              "; "
            )}`
        }
      )}${O.match(wholeWhy, { onNone: () => "", onSome: (pair) => `; whole because ${whyOf(pair.byFile.ran)}` })}`
    )
    const row: Row = { merge, pairs, whole }
    return row
  })
  const rows = yield* Effect.reduce(merges, A.empty<Row>, (done: ReadonlyArray<Row>, merge: PullMerge) =>
    Effect.map(
      rowOf({ merge, before: A.last(done).pipe(O.map((row) => ({ commit: row.merge.commit, whole: row.whole }))) }),
      (row): ReadonlyArray<Row> => A.append(done, row)
    )
  ).pipe(
    Effect.ensuring(
      repo
        .run("git", ["worktree", "remove", "--force", tree])
        .pipe(Effect.ignore({ log: "Warn", message: "the comparison's tree could not be taken off" }))
    )
  )
  const differs = (pair: Pair) => pair.whole.outcome !== pair.byFile.outcome
  const redBefore = (pair: Pair) => LawOutcome.is.Failed(pair.base.outcome)
  const comparisons = A.map(laws, (law) => {
    const mine = pipe(
      rows,
      A.flatMap(({ merge, pairs }) =>
        pipe(
          pairs,
          A.filter((pair) => pair.law === law),
          A.map((pair) => ({ merge, pair }))
        )
      )
    )
    const names = (keep: (pair: Pair) => boolean) =>
      A.map(
        A.filter(mine, ({ pair }) => keep(pair)),
        ({ merge }) => mergeName(merge)
      )
    return LawComparison.make({
      law,
      from: A.head(merges).pipe(
        O.map(mergeName),
        O.getOrElse(() => "")
      ),
      to: A.last(merges).pipe(
        O.map(mergeName),
        O.getOrElse(() => "")
      ),
      changes: A.length(mine),
      byFile: A.length(A.filter(mine, ({ pair }) => LawRun.guards.ByFile(pair.byFile.ran))),
      redBefore: A.length(A.filter(mine, ({ pair }) => redBefore(pair))),
      byFileOnGreen: A.length(A.filter(mine, ({ pair }) => LawRun.guards.ByFile(pair.byFile.ran) && !redBefore(pair))),
      differed: names((pair) => differs(pair) && !redBefore(pair)),
      differedOnRed: names((pair) => differs(pair) && redBefore(pair))
    })
  })
  yield* Effect.forEach(
    comparisons,
    (comparison) =>
      Console.log(
        `${comparison.law}: ${comparison.changes} merges from ${comparison.from} to ${comparison.to}, ${comparison.byFile} run by file (${comparison.byFileOnGreen} where main passed it), main failed it before ${comparison.redBefore}; differing ${A.length(comparison.differed)} where main passed it${listOf(comparison.differed)}, ${A.length(comparison.differedOnRed)} where main failed it already${listOf(comparison.differedOnRed)}`
      ),
    { concurrency: 1, discard: true }
  )
  if (input.write) {
    const text = yield* S.encodeEffect(LawComparisons)(comparisons).pipe(
      Effect.mapError((cause) => RepoError.make({ path: lawComparisonsFile, message: cause.message }))
    )
    yield* repo.write(repo.join(repo.root, lawComparisonsFile), `${text}\n`)
    yield* Console.log(`wrote ${lawComparisonsFile}`)
  }
  return comparisons
})

/** Merges named in brackets after a count, or nothing when there are none. */
const listOf = (names: ReadonlyArray<string>): string =>
  A.match(names, { onEmpty: () => "", onNonEmpty: (some) => ` (${A.join(some, ", ")})` })

/** Why a law was run whole, or nothing when it was run by file. */
const whyOf = LawRun.match({ Whole: ({ why }) => why, ByFile: () => "" })
