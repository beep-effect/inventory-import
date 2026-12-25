/**
 * Runs repository laws through the shared check runner. A documentation-only change uses `beep check laws`.
 * A tier run adds that tier's package tasks to the repository laws.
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
import { emit } from "../../Report.schema.ts"
import { isDocLedgerTask, lawPackage, lawsOf, rootTaskOf } from "../../Turbo.schema.ts"
import { turboFiles } from "../../Turbo.task.ts"
import type { TurboCache } from "../Cache/TurboCache.service.ts"
import { TurboFile } from "../ConfigSync/ConfigSync.task.ts"
import { ExamplesFinding, ExamplesRun } from "../Docs/Examples.schema.ts"
import { docsExamples, examplesSentence } from "../Docs/Examples.task.ts"
import { scratchDependencies } from "../Scratch/Scratch.task.ts"
import { bunFrozenInstall } from "../Scratch/ScratchTools.task.ts"
import { checkRun, checkRunIn, memoryGate } from "./CheckRunner.task.ts"
import { CheckRunFailed } from "./CheckSummary.schema.ts"
import type { CheckTier } from "./CheckTier.schema.ts"
import { CheckTier as CheckTierSchema } from "./CheckTier.schema.ts"
import type { PartitionId } from "./CiPartition.schema.ts"
import { partitions } from "./CiPartitions.data.ts"
import { lawPhases, lawWidth, lawsHeldBy, partitionOf } from "./CiPlan.rules.ts"
import { HostBudget } from "./HostBudget.service.ts"
import { LedgerLaw, ledgerLawTask } from "./LedgerLaws.schema.ts"

/**
 * Every law of the check, each as turbo runs it: a root task of `turbo.json` (`//#name`), and a task the tooling
 * package's own `turbo.json` declares that no package shares (`@beep/repo-cli#name`; its `test`, `test:second`,
 * `test:third` and `test:slow` extend the root's and are not laws). Each check tier uses this same list.
 *
 * @category programs
 */
export const rootLaws = Effect.fn("Check.rootLaws")(function* (): Effect.fn.Return<
  ReadonlyArray<string>,
  RepoError,
  Repo
> {
  const { root, own } = yield* turboFiles(TurboFile)
  const ownTasks = O.match(own, { onNone: A.empty<string>, onSome: (file) => R.keys(file.tasks) })
  const atRoot = A.filter(R.keys(root.tasks), (key) => O.isSome(rootTaskOf(key)))
  const inPackage = A.map(lawsOf({ root: R.keys(root.tasks), own: ownTasks }), (task) => `${lawPackage}#${task}`)
  return [...atRoot, ...inPackage]
})

/**
 * Turbo runs the ledger comparisons together and the cached laws with identical inputs together.
 * Their individual tasks remain available for a direct run by name.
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
  // Smaller fixtures may declare only the individual tasks.
  const grouped = A.contains(laws, `${lawPackage}#ledger-laws:check`) ? together : []
  if (!A.contains(laws, `${lawPackage}#shared-laws:check`)) return A.filter(laws, (law) => !A.contains(grouped, law))
  const { sharedTasks } = yield* Effect.promise(() => import("./SharedLaws.task.ts"))
  const replaced = [...grouped, ...A.map(sharedTasks, (task) => `${lawPackage}#${task}`)]
  return A.filter(laws, (law) => !A.contains(replaced, law))
})

/**
 * The laws that take longest, longest first, with their times in CI's laws job (ten laws at once on four cores).
 * Turbo starts the laws it is given in an order of its own, so `promises:check` started 11 to 55 s in and ended the
 * job alone: `check laws` runs these in a turbo run of their own, beside the rest. A name that is no longer a law is
 * passed over. Keep the remaining root laws in one turbo run, so its concurrency limit covers all of them.
 *
 * @category constants
 */
export const longestLaws: ReadonlyArray<string> = [
  `${lawPackage}#promises:check`, // 182 to 192 s
  `${lawPackage}#ledger-laws:check`, // the 23 ledger laws, one after another
  `${lawPackage}#shared-laws:check`,
  `${lawPackage}#patches:prove` // two patches at a time; started last, it ended the job alone
]

/**
 * The laws the partitions given run, by the partition table (`lawsHeldBy`), each once, in the order turbo is given
 * them; every law where none is given. A partition that runs no laws is refused in words.
 *
 * @category programs
 */
export const lawsOfParts = Effect.fn("Check.lawsOfParts")(function* (input: {
  readonly laws: ReadonlyArray<string>
  readonly parts: ReadonlyArray<PartitionId>
}): Effect.fn.Return<ReadonlyArray<string>, RepoError> {
  if (!A.isReadonlyArrayNonEmpty(input.parts)) return input.laws
  const heldByPart = Effect.fnUntraced(function* (
    part: PartitionId
  ): Effect.fn.Return<ReadonlyArray<string>, RepoError> {
    const found = partitionOf({ table: partitions, partition: part }).pipe(
      O.map((partition) => lawsHeldBy({ table: partitions, laws: input.laws, partition })),
      O.filter(A.isReadonlyArrayNonEmpty)
    )
    if (O.isNone(found))
      return yield* RepoError.make({
        path: part,
        message: "The partition table gives this partition no laws to run; name a partition of the root laws"
      })
    return found.value
  })
  const held = yield* Effect.forEach(input.parts, heldByPart, { concurrency: 1 })
  return A.filter(input.laws, (law) => A.some(held, (one) => A.contains(one, law)))
})

/** The laws whose inputs hold the scratchpad's installed libraries: they resolve an experiment's imports. */
const scratchReaders: ReadonlyArray<string> = [
  `${lawPackage}#deprecated:check`,
  `${lawPackage}#imports:check`,
  `${lawPackage}#promises:check`
]

/** Whether turbo is only asked what it would do. Its own flags end at `--`; the words after go to the tasks. */
const onlyAsks = (args: ReadonlyArray<string>): boolean =>
  A.some(
    A.takeWhile(args, (arg) => arg !== "--"),
    (arg) => /^--(?:dry|dry-run|graph)(?:=|$)/.test(arg)
  )

/**
 * Installs the scratchpad's locked libraries when a law given reads them. Turbo hashes them before any task starts,
 * so a checkout without them would keep its result under a hash no other checkout computes. CI's jobs install them in
 * a step before; there this finds nothing to do.
 *
 * @category programs
 */
export const scratchInstalled = Effect.fn("Check.scratchInstalled")(function* (input: {
  readonly laws: ReadonlyArray<string>
  readonly args: ReadonlyArray<string>
}): Effect.fn.Return<void, RepoError, Repo> {
  if (onlyAsks(input.args) || !A.some(input.laws, (law) => A.contains(scratchReaders, law))) return
  const repo = yield* Repo
  if (!(yield* repo.exists(repo.join(repo.root, "scratchpad/package.json")))) return
  yield* scratchDependencies(bunFrozenInstall)
})

/**
 * Runs the root laws alone; the words after `--` go to each turbo run. With partitions given (`--part`), only the laws
 * the partition table gives them (`lawsOfParts`), as CI's laws job runs one partition a runner. The longest laws
 * (`longestLaws`) start at once in a run of their own, beside one of the rest, so the longest no longer starts last;
 * schema-operations waits for both runs to end. Join the host once before checking memory at each phase.
 * Collect failures so every selected law runs. The partitions supplying laws cap each turbo invocation.
 *
 * @category programs
 */
export const checkLaws = Effect.fn("Check.laws")(function* ({
  args,
  shard,
  parts
}: {
  readonly args: ReadonlyArray<string>
  readonly shard: "all" | "root" | "documentation"
  readonly parts: ReadonlyArray<PartitionId>
}): Effect.fn.Return<
  void,
  RepoError | CheckRunFailed | PlatformError.PlatformError,
  Repo | HostBudget | TurboCache | ChildProcessSpawner.ChildProcessSpawner | Scope.Scope
> {
  const every = yield* lawTasks()
  const all = yield* lawsOfParts({ laws: every, parts })
  const laws = shard === "all" ? all : A.filter(all, (law) => isDocLedgerTask(law) === (shard === "documentation"))
  yield* scratchInstalled({ laws, args })
  const budget = yield* HostBudget
  const readings = yield* budget.readings
  const run = yield* budget.joined
  const initial = yield* memoryGate(readings)
  const ended = yield* Effect.forEach(
    lawPhases(laws),
    (phase, index) => {
      const first = A.filter(phase, (law) => A.contains(longestLaws, law))
      const rest = A.filter(phase, (law) => !A.contains(longestLaws, law))
      const runs = A.filter([first, rest], A.isReadonlyArrayNonEmpty)
      const gate = index === 0 ? Effect.succeed(initial) : Effect.flatMap(budget.readings, memoryGate)
      return Effect.flatMap(gate, (memory) =>
        Effect.forEach(
          runs,
          (group) =>
            Effect.result(
              checkRunIn({
                args: ["turbo", "run", ...group, ...args],
                run,
                lanes: runs.length,
                memory,
                partitionWidth: lawWidth({ table: partitions, parts, laws: group })
              })
            ),
          { concurrency: "unbounded" }
        )
      )
    },
    { concurrency: 1 }
  )
  yield* Effect.forEach(A.flatten(ended), (result) => Effect.fromResult(result), { concurrency: 1, discard: true })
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
  Repo | HostBudget | TurboCache | ChildProcessSpawner.ChildProcessSpawner | Scope.Scope
> {
  const laws = yield* lawTasks()
  // A deleted fence leaves its files until the writer runs. The laws that read the examples wait for it, but a task
  // that only lists the same folders may wait for no writer, so reconcile the generated tree before starting turbo.
  if (!onlyAsks(input.args)) {
    const findings = yield* docsExamples(ExamplesRun.make({ write: true, only: O.none() }))
    yield* emit(examplesSentence)(A.filter(findings, (finding) => !ExamplesFinding.guards.Wrote(finding))).pipe(
      Effect.mapError(() => CheckRunFailed.make({ code: 1 }))
    )
  }
  yield* scratchInstalled({ laws, args: input.args })
  yield* checkRun(["turbo", "run", ...CheckTierSchema.tierTasks(input.tier), ...laws, ...input.args])
})
