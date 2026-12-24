/**
 * The app's slow tests as `test:slow` runs them: the "slow" project of vitest.config.ts, with its longest files
 * started first. The other projects keep Vitest's own order.
 *
 * In a fresh CI runner Vitest has no timing history. Starting WriteLimits sixth left it running alone at the
 * end of a 606-second job. Starting it early lets the remaining files run alongside it on the other workers.
 *
 * `SLOW_SHARD` (`1/2` or `2/2`) runs one half of the files: CI gives each half a runner of its own. The halves are
 * named below so previous timings cannot move a file between runners. WriteLimits starts the first half and Stack
 * starts the second, which shares its runner with the live test. Unset, every file runs.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Config from "effect/Config"
import * as ConfigProvider from "effect/ConfigProvider"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as Str from "effect/String"

import { defineConfig, mergeConfig } from "vitest/config"
import type { TestSequencer, TestSequencerConstructor, TestSpecification, Vitest } from "vitest/node"

import base from "./vitest.config.ts"

/**
 * The slow files that take longest, longest first, with their times on GitHub's runner (runs 47092943797,
 * 47096197460 and 47096877887). A file named here that is gone is passed over.
 */
const slowFirst = [
  "test/server/WriteLimits.slow.test.ts", // 160 to 297 s
  "test/stack/Stack.slow.test.ts" // 169 to 183 s
] as const

/** The two disjoint lists, relative to the app. SlowSets.test.ts checks coverage against the tree. */
export const slowSets: ReadonlyArray<ReadonlyArray<string>> = [
  [
    "cli/test/AuthStoreCopy.slow.test.ts",
    "cli/test/MigrateLedger.slow.test.ts",
    "test/server/AddressLimit.slow.test.ts",
    "test/server/Auth.slow.test.ts",
    "test/server/AuthIndexes.slow.test.ts",
    "test/server/AuthSchema.slow.test.ts",
    "test/server/BrowserSignOut.slow.test.ts",
    "test/server/ConfirmPlanStore.slow.test.ts",
    "test/server/ConfirmReplaceChanged.slow.test.ts",
    "test/server/ConfirmRevision.slow.test.ts",
    "test/server/DemoMail.slow.test.ts",
    "test/server/DraftRowsTwice.slow.test.ts",
    "test/server/ExpiredUploads.slow.test.ts",
    "test/server/FoundingRoster.slow.test.ts",
    "test/server/ImportBatchStore.slow.test.ts",
    "test/server/ImportLists.slow.test.ts",
    "test/server/ItemChecks.slow.test.ts",
    "test/server/ItemQueries.slow.test.ts",
    "test/server/ItemRowsRebuilt.slow.test.ts",
    "test/server/LongReasons.slow.test.ts",
    "test/server/MemberStillIn.slow.test.ts",
    "test/server/MigrationCommands.slow.test.ts",
    "test/server/NewestFirst.slow.test.ts",
    "test/server/OperatorRecovery.slow.test.ts",
    "test/server/PeopleWritePath.slow.test.ts",
    "test/server/RichSpans.slow.test.ts",
    "test/server/ScimPostgres.slow.test.ts",
    "test/server/SeedPeople.slow.test.ts",
    "test/server/StagePassword.slow.test.ts",
    "test/server/StorageRefused.slow.test.ts",
    "test/server/TakeBackBatch.slow.test.ts",
    "test/server/TakeBackOverlap.slow.test.ts",
    "test/server/TakeBackSeeded.slow.test.ts",
    "test/server/TeamChannelSetting.slow.test.ts",
    "test/server/Tenancy.slow.test.ts",
    "test/server/TrialMcp.slow.test.ts",
    "test/server/UploadOnTheModel.slow.test.ts",
    "test/server/WorkerFaults.slow.test.ts",
    "test/server/WriteLimits.slow.test.ts"
  ],
  [
    "cli/test/PostgresAuthSchema.slow.test.ts",
    "test/server/ActivityModelLines.slow.test.ts",
    "test/server/Assistant.slow.test.ts",
    "test/server/AuthChecks.slow.test.ts",
    "test/server/AuthReference.slow.test.ts",
    "test/server/BrowserHandoff.slow.test.ts",
    "test/server/ConfirmBehind.slow.test.ts",
    "test/server/ConfirmRefusedAfterModel.slow.test.ts",
    "test/server/ConfirmResult.slow.test.ts",
    "test/server/Correlation.slow.test.ts",
    "test/server/DemoWorkspace.slow.test.ts",
    "test/server/DraftStore.slow.test.ts",
    "test/server/FailedWrites.slow.test.ts",
    "test/server/HeldItems.slow.test.ts",
    "test/server/ImportBatchesHosted.slow.test.ts",
    "test/server/Imports.slow.test.ts",
    "test/server/ItemPages.slow.test.ts",
    "test/server/ItemRowStore.slow.test.ts",
    "test/server/ItemSearch.slow.test.ts",
    "test/server/MemberSocket.slow.test.ts",
    "test/server/MigrationsRehoused.slow.test.ts",
    "test/server/ModelFallback.slow.test.ts",
    "test/server/OauthColumnChecks.slow.test.ts",
    "test/server/People.slow.test.ts",
    "test/server/QueryPlans.slow.test.ts",
    "test/server/ReopenOverlap.slow.test.ts",
    "test/server/ScimLifecycle.slow.test.ts",
    "test/server/ScimUpgrade.slow.test.ts",
    "test/server/SignUp.slow.test.ts",
    "test/server/StagedTableHeld.slow.test.ts",
    "test/server/TakeBack.slow.test.ts",
    "test/server/TakeBackCutOff.slow.test.ts",
    "test/server/TakeBackPreviewHosted.slow.test.ts",
    "test/server/TeamChannelApi.slow.test.ts",
    "test/server/Telemetry.slow.test.ts",
    "test/server/TrialGroups.slow.test.ts",
    "test/server/TrialOrganization.slow.test.ts",
    "test/server/WhenLeft.slow.test.ts",
    "test/stack/Stack.slow.test.ts"
  ]
]

/**
 * The half of the files this run takes, from `SLOW_SHARD` (above); unset runs every file. Any other value stops the
 * run before it starts, with the value named.
 */
const slowShard = Effect.runSync(
  // literal-case: SLOW_SHARD environment values.
  Config.option(Config.Literals(["1/2", "2/2"], "SLOW_SHARD")).parse(ConfigProvider.fromEnv())
)

/**
 * The files `first` names ahead, in its order; after them, as Vitest orders them from its record of the last run,
 * those that failed, then the longest. A file with no record keeps its place. The named sets decide membership before sorting.
 */
const longestFirst = (first: ReadonlyArray<string>): TestSequencerConstructor =>
  class LongestFirst implements TestSequencer {
    readonly ctx: Vitest
    constructor(ctx: Vitest) {
      this.ctx = ctx
    }
    shard(files: Array<TestSpecification>) {
      const shard = this.ctx.config.shard
      return shard === undefined
        ? files
        : A.filter(files, (file) =>
            A.some(slowSets[shard.index - 1] ?? [], (path) => file.moduleId === `${file.project.config.root}/${path}`)
          )
    }
    sort(files: Array<TestSpecification>) {
      return this.ordered(files)
    }
    ordered(files: Array<TestSpecification>) {
      const cache = this.ctx.cache
      const rank = (spec: TestSpecification) =>
        O.getOrElse(
          A.findFirstIndex(first, (path) => Str.endsWith(`/${path}`)(spec.moduleId)),
          () => first.length
        )
      const known = (spec: TestSpecification) => O.fromUndefinedOr(cache.getTestSpecificationResult(spec))
      return A.sort(
        files,
        Order.combineAll([
          Order.mapInput(Order.String, (spec: TestSpecification) => spec.project.name),
          Order.mapInput(Order.Number, rank),
          Order.mapInput(Order.Boolean, (spec: TestSpecification) =>
            O.match(known(spec), { onNone: () => true, onSome: (result) => !result.failed })
          ),
          Order.flip(
            Order.mapInput(Order.Number, (spec: TestSpecification) =>
              O.match(known(spec), { onNone: () => 0, onSome: (result) => result.duration })
            )
          )
        ])
      )
    }
  }

export default mergeConfig(
  base,
  defineConfig({
    test: {
      sequence: { sequencer: longestFirst(slowFirst) },
      ...O.match(slowShard, { onNone: () => ({}), onSome: (shard) => ({ shard }) })
    }
  })
)
