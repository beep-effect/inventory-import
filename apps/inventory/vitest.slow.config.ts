/**
 * The app's slow tests as `test:slow` runs them: the "slow" project of vitest.config.ts, with its longest files
 * started first. The other projects keep Vitest's own order.
 *
 * In a fresh CI runner Vitest has no timing history. Starting WriteLimits sixth left it running alone at the
 * end of a 606-second job. Starting it early lets the remaining files run alongside it on the other workers.
 *
 * `SLOW_SET` (`first`, `second` or `third`) runs one set of the files: CI gives each set a runner of its own. The sets
 * are fixed in `slowSets` so timings cannot move files between runners. WriteLimits starts the first set, Stack the
 * second, which shares its runner with the live test, and MigrateLedger the third. Unset, every file runs.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Config from "effect/Config"
import * as ConfigProvider from "effect/ConfigProvider"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as R from "effect/Record"
import * as Str from "effect/String"

import { configDefaults, defineConfig, mergeConfig } from "vitest/config"
import type { TestSequencer, TestSequencerConstructor, TestSpecification, Vitest } from "vitest/node"

import { leftOut, slowSets } from "./test/support/SlowSets.data.ts"
import base from "./vitest.config.ts"

/**
 * The slow files that take longest, longest first, with their times on GitHub's runner (runs 51622180845 and
 * 51604250638), so each set starts with its longest. A file named here that is gone or in another set is passed over.
 */
const slowFirst = [
  "test/stack/Stack.slow.test.ts", // 274 to 275 s, its three expiry tests one after another
  "test/server/WriteLimits.slow.test.ts", // 121 to 123 s
  "cli/test/MigrateLedger.slow.test.ts", // 108 to 118 s
  "test/server/MigrationCommands.slow.test.ts", // 81 to 94 s
  "test/server/TakeBack.slow.test.ts", // 73 to 75 s
  "test/server/MemberSocket.slow.test.ts", // 49 to 50 s
  "test/server/ActivityModelLines.slow.test.ts", // 44 to 47 s
  "test/server/Imports.slow.test.ts", // 33 to 35 s
  "test/server/ConfirmRevision.slow.test.ts", // 28 to 33 s
  "test/server/ReopenOverlap.slow.test.ts", // 29 s
  "test/server/Auth.slow.test.ts", // 27 s
  "test/server/TakeBackCutOff.slow.test.ts" // 25 to 28 s
] as const

/**
 * The set of files this run takes, from `SLOW_SET` (above); unset runs every file. Any other value stops the run
 * before it starts, with the value named.
 */
const slowSet = Effect.runSync(
  Config.option(Config.Literals(R.keys(slowSets), "SLOW_SET")).parse(ConfigProvider.fromEnv())
)

/**
 * The files `first` names ahead, in its order; after them, as Vitest orders them from its record of the last run,
 * those that failed, then the longest. A file with no record keeps its place. It only orders: Vitest counts a run's
 * files before it sorts them, so a set is chosen by what the run excludes.
 */
const longestFirst = (first: ReadonlyArray<string>): TestSequencerConstructor =>
  class LongestFirst implements TestSequencer {
    readonly ctx: Vitest
    constructor(ctx: Vitest) {
      this.ctx = ctx
    }
    // Vitest calls this only under its own `--shard`, a count that names no set, so no file is dropped.
    shard(files: Array<TestSpecification>) {
      return files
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
      // An `exclude` replaces Vitest's own list, so that list is said again.
      ...O.match(slowSet, {
        onNone: () => ({}),
        onSome: (set) => ({ exclude: [...configDefaults.exclude, ...leftOut[set]] })
      })
    }
  })
)
