/**
 * The app's slow tests as `test:slow` runs them: the "slow" project of vitest.config.ts, with its longest files
 * started first. The other projects keep Vitest's own order.
 *
 * On CI Vitest has no record of a file's time, so it starts the largest files first, and `WriteLimits.slow.test.ts`
 * started sixth and ran on alone at the end: the task took 606 s for 869 s of files on two workers (run
 * 47096877887). Started first, it and `Stack.slow.test.ts` each hold a worker while the other files share the rest
 * (goals/ci-speed, step 19). What runs is unchanged: the same files, the same limits.
 *
 * `SLOW_SHARD` (`1/2` or `2/2`) runs one half of the files: CI gives each half a runner of its own. The halves are
 * dealt from the same order, one file to each in turn, so the longest files land on different runners and the two
 * halves are every file once. CI runs the first half, which holds WriteLimits, alone. The second shares a runner
 * with the live test, the other slow suites and the browser grid. Unset, every file runs.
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
  "test/stack/Stack.slow.test.ts", // 169 to 183 s
  "test/server/WaitedRows.slow.test.ts", // 61 to 105 s
  "test/server/Rematch.slow.test.ts" // 46 to 60 s
] as const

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
 * those that failed, then the longest. A file with no record keeps its place. A shard is dealt from that order, one
 * file to each shard in turn, so the longest files land on different shards.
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
        : A.filter(this.ordered(files), (_, index) => index % shard.count === shard.index - 1)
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
