/**
 * `bun run beep check laws`: every root law of `bun run check` and no package task, through the same runner. It is
 * what a change to documents only runs (goals/change-classification: "every root law, no package task"). And
 * `bun run beep check run --tier <tier>`, the three tiers of the check, each a tier's package tasks and every root law.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import type * as PlatformError from "effect/PlatformError"
import * as R from "effect/Record"
import type * as Scope from "effect/Scope"
import type * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import { decodeJsonc } from "../../Text.schema.ts"
import { isDocLedgerTask, lawPackage, lawPackageDir, lawsOf, rootTaskOf } from "../../Turbo.schema.ts"
import { TurboFile } from "../ConfigSync/ConfigSync.task.ts"
import { checkRun, checkRunIn, memoryGate } from "./CheckRunner.task.ts"
import type { CheckRunFailed } from "./CheckSummary.schema.ts"
import type { CheckTier } from "./CheckTier.schema.ts"
import { CheckTier as CheckTierSchema } from "./CheckTier.schema.ts"
import { HostBudget } from "./HostBudget.service.ts"
import { LedgerLaw, ledgerLawTask } from "./LedgerLaws.schema.ts"

/**
 * Every law of the check, each as turbo runs it: a root task of `turbo.json` (`//#name`), and a task the tooling
 * package's own `turbo.json` declares that no package shares (`@beep/repo-cli#name`; its `test` and `test:slow` extend
 * the root's and are not laws). The one list of laws, read where it is written, which every tier of the check runs
 * (goals/merge-conflicts, step 5; goals/root-scripts, step 1).
 *
 * @category programs
 */
export const rootLaws = Effect.fn("Check.rootLaws")(function* (): Effect.fn.Return<
  ReadonlyArray<string>,
  RepoError,
  Repo
> {
  const repo = yield* Repo
  const read = Effect.fnUntraced(function* (file: string): Effect.fn.Return<TurboFile, RepoError> {
    const text = yield* repo.text(repo.join(repo.root, file))
    return yield* decodeJsonc(TurboFile)(file, text)
  })
  const root = yield* read("turbo.json")
  const ownFile = `${lawPackageDir}/turbo.json`
  // A repository built by a test may have no such file: it then has no law of the package.
  const ownThere = yield* repo.exists(repo.join(repo.root, ownFile))
  const ownTasks = ownThere ? R.keys((yield* read(ownFile)).tasks) : A.empty<string>()
  const atRoot = A.filter(R.keys(root.tasks), (key) => O.isSome(rootTaskOf(key)))
  const inPackage = A.map(lawsOf({ root: R.keys(root.tasks), own: ownTasks }), (task) => `${lawPackage}#${task}`)
  return [...atRoot, ...inPackage]
})

/**
 * What turbo runs for the laws: every law of `rootLaws`, but the laws that compare their ledger with main, which run
 * together in the one task `ledger-laws:check` (`ledgerLaws`). Each of them
 * is still a law of `rootLaws` and a task of its own, run by hand by its name.
 *
 * @category programs
 */
export const lawTasks = Effect.fn("Check.lawTasks")(function* (): Effect.fn.Return<
  ReadonlyArray<string>,
  RepoError,
  Repo
> {
  const laws = yield* rootLaws()
  const together = A.map(LedgerLaw.literals, (law) => `${lawPackage}#${ledgerLawTask(law)}`)
  // A repository built by a test may declare no such task: its ledger laws then run each in a task of its own.
  return A.contains(laws, `${lawPackage}#ledger-laws:check`)
    ? A.filter(laws, (law) => !A.contains(together, law))
    : laws
})

/**
 * The laws that take longest, longest first, with their times in CI's laws job (ten laws at once on four cores).
 * Turbo starts the laws it is given in an order of its own, so `promises:check` started 11 to 55 s in and ended the
 * job alone: `check laws` runs these in a turbo run of their own, beside the rest. A name that is no longer a law is
 * passed over.
 *
 * @category constants
 */
export const longestLaws: ReadonlyArray<string> = [
  `${lawPackage}#promises:check`, // 182 to 192 s
  `${lawPackage}#ledger-laws:check` // the 46 ledger laws, one after another; dual alone took 105 to 164 s
]

/**
 * Runs the root laws alone; the words after `--` go to each turbo run. The longest laws (`longestLaws`) start at once
 * in a run of their own, beside one of the rest, so the longest no longer starts last; the job fails if either does.
 * It is one check run among the host's: it waits for memory once (`memoryGate`), joins the host once, and its two turbo
 * runs split its part of the widths.
 *
 * @category programs
 */
export const checkLaws = Effect.fn("Check.laws")(function* ({
  args,
  shard
}: {
  readonly args: ReadonlyArray<string>
  readonly shard: "all" | "root" | "documentation"
}): Effect.fn.Return<
  void,
  RepoError | CheckRunFailed | PlatformError.PlatformError,
  Repo | HostBudget | ChildProcessSpawner.ChildProcessSpawner | Scope.Scope
> {
  const all = yield* lawTasks()
  const laws = shard === "all" ? all : A.filter(all, (law) => isDocLedgerTask(law) === (shard === "documentation"))
  const first = A.filter(laws, (law) => A.contains(longestLaws, law))
  const rest = A.filter(laws, (law) => !A.contains(longestLaws, law))
  const runs = A.filter([first, rest], A.isReadonlyArrayNonEmpty)
  const budget = yield* HostBudget
  const readings = yield* budget.readings
  const memory = yield* memoryGate(readings)
  const run = yield* budget.joined
  const ended = yield* Effect.forEach(
    runs,
    (group) =>
      Effect.result(checkRunIn({ args: ["turbo", "run", ...group, ...args], run, lanes: runs.length, memory })),
    { concurrency: "unbounded" }
  )
  yield* Effect.forEach(ended, (result) => Effect.fromResult(result), { concurrency: 1, discard: true })
})

/**
 * Runs one tier of the check: its package tasks (`tierTasks`) and every root law, through the same runner; the words
 * after `--` go to turbo (`bun run beep check run --tier ci -- --filter=…`).
 *
 * @category programs
 */
export const checkTier = Effect.fn("Check.tier")(function* (input: {
  readonly tier: CheckTier
  readonly args: ReadonlyArray<string>
}): Effect.fn.Return<
  void,
  RepoError | CheckRunFailed | PlatformError.PlatformError,
  Repo | HostBudget | ChildProcessSpawner.ChildProcessSpawner | Scope.Scope
> {
  const laws = yield* lawTasks()
  yield* checkRun(["turbo", "run", ...CheckTierSchema.tierTasks(input.tier), ...laws, ...input.args])
})
