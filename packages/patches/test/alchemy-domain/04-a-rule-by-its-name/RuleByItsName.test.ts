/**
 * The test of `alchemy-domain/04-a-rule-by-its-name.patch`. Without the patch the lock keeps, for a rule an aggregate
 * lists by name, the name: the first tally fails with "ACountNeverFalls changed from the rule locked", though the rule
 * is the one that was locked, and a lock written again would hold `ACountNeverFalls` and never notice its text change.
 *
 * @packageDocumentation
 */
import * as Verify from "@alchemy.run/domain/Verify"
import * as NodeServices from "@effect/platform-node/NodeServices"
import { expect, layer } from "@effect/vitest"
import * as ConfigProvider from "effect/ConfigProvider"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as FileSystem from "effect/FileSystem"
import * as Path from "effect/Path"
import { CounterApi, Counters, RelaxedCounterApi, RelaxedCounters } from "./Counter.model.ts"
import { LocalTally } from "./LocalTally.aggregate.ts"
import { Loosened } from "./Loosened.aggregate.ts"
import { Slipping } from "./Slipping.aggregate.ts"
import { Tally } from "./Tally.aggregate.ts"

const refusal = Effect.fnUntraced(function* ({
  target,
  name
}: {
  readonly target: Parameters<typeof Verify.aggregate>[0]
  readonly name: string
}): Effect.fn.Return<string, Verify.VerifyError, FileSystem.FileSystem | Path.Path> {
  return yield* Verify.aggregate(target, {
    source: new URL(`./${name}.aggregate.ts`, import.meta.url),
    lock: new URL(`./${name}.lock.json`, import.meta.url)
  }).pipe(
    Effect.flatMap(() => Effect.die(`Expected verification to refuse ${name}, but it succeeded`)),
    Effect.catchTag("NotVerified", (error) => Effect.succeed(error.message))
  )
})

const services = Layer.merge(NodeServices.layer, ConfigProvider.layer(ConfigProvider.fromUnknown({ CI: "true" })))

layer(services)("a rule an aggregate lists by name, held to a lock", (it) => {
  it.effect(
    "is the rule that was locked, when its text where it is declared is the locked text",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      Verify.VerifyError | Verify.AggregateNotVerified,
      FileSystem.FileSystem | Path.Path
    > {
      const report = yield* Verify.aggregate(Tally, {
        source: new URL("./Tally.aggregate.ts", import.meta.url),
        lock: new URL("./Tally.lock.json", import.meta.url)
      })
      expect(report.relocked).toEqual([])
    }),
    120_000
  )

  it.effect(
    "holds a shorthand transition to its declaration in the aggregate's own module",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      Verify.VerifyError | Verify.AggregateNotVerified,
      FileSystem.FileSystem | Path.Path
    > {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      const lock = new URL("./LocalTally.lock.json", import.meta.url)
      const lockPath = yield* path.fromFileUrl(lock).pipe(Effect.orDie)
      const kept = `{
        "version": 1,
        "rules": {
          "LocalTally": {
            "CountNeverFalls": {
              "kind": "transition",
              "source": "({ before, after }) => after.count >= before.count"
            }
          }
        }
      }`
      const report = yield* Verify.aggregate(LocalTally, {
        source: new URL("./LocalTally.aggregate.ts", import.meta.url),
        lock
      }).pipe(
        Effect.provideService(FileSystem.FileSystem, {
          ...fs,
          exists: (file) => (file === lockPath ? Effect.succeed(true) : fs.exists(file)),
          readFileString: (file, encoding) =>
            file === lockPath ? Effect.succeed(kept) : fs.readFileString(file, encoding)
        })
      )
      expect(report.relocked).toEqual([])
    }),
    120_000
  )

  it.effect(
    "is refused when a transition's text changed where it is declared",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Verify.VerifyError, FileSystem.FileSystem | Path.Path> {
      const said = yield* refusal({ target: Slipping, name: "Slipping" })
      expect(said).toContain("ACountNeverFalls changed from the rule locked")
    }),
    120_000
  )

  it.effect(
    "is refused when an invariant read through a namespace says less than the locked one",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Verify.VerifyError, FileSystem.FileSystem | Path.Path> {
      const said = yield* refusal({ target: Loosened, name: "Loosened" })
      expect(said).toContain("ACountIsNeverNegative says less than the rule locked")
    }),
    120_000
  )
})

layer(services)("rules a decision and model list by name, held to a lock", (it) => {
  it.effect(
    "keeps the matching declarations and names the relation whose declaration changed",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Verify.VerifyError, FileSystem.FileSystem | Path.Path> {
      const source = new URL("./Counter.model.ts", import.meta.url)
      const lock = new URL("./Counters.lock.json", import.meta.url)
      const matching = yield* Verify.report(Counters, {
        source,
        lock,
        apis: [CounterApi],
        depth: 1,
        walks: { count: 0 }
      })
      expect(matching.undone, Verify.render(matching)).toEqual([])
      expect(matching.relocked).toEqual([])

      const changed = yield* Verify.report(RelaxedCounters, {
        source,
        lock,
        apis: [RelaxedCounterApi],
        depth: 1,
        walks: { count: 0 }
      })
      expect(changed.undone, Verify.render(changed)).toEqual([
        "RelaxedCounters.CountIsNonnegative changed from the rule locked in Counters.lock.json: only an invariant of an aggregate is compared with the one it was"
      ])
      expect(changed.relocked).toEqual([])
    }),
    120_000
  )
})
