import { assert, describe, it } from "@effect/vitest"
import { assertFalse, assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import type * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as Fiber from "effect/Fiber"
import { dual } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as Logger from "effect/Logger"
import * as MutableRef from "effect/MutableRef"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as Ref from "effect/Ref"
import * as Result from "effect/Result"
import type * as S from "effect/Schema"
import * as Str from "effect/String"
import * as TestClock from "effect/testing/TestClock"

import {
  CheckDocument,
  CheckDocumentError,
  CheckDocumentSnapshot,
  CheckDocumentStamp,
  CheckFlushOutcome,
  CheckReport
} from "@beep/github-reporting/CheckDocument"
import { ManagedDocument } from "@beep/github-reporting/ManagedDocument"
import { deliberatelyInvalid } from "@beep/schema-tests/DeliberatelyInvalid"

import { withLayer } from "./support/withLayer.ts"

const NS = "savvy-web"
const KEY = "release-validation"

const perCheck = ({ checks, order }: CheckDocumentSnapshot): ReadonlyArray<readonly [string, string]> =>
  A.map(order, (check) => {
    const entry = HashMap.getUnsafe(checks, check)
    return [`check-${check}`, `${entry.state}${P.isUndefined(entry.outcome) ? "" : ` — ${entry.outcome}`}`]
  })

interface HarnessOptions {
  readonly initial?: string
  readonly maxWait?: Duration.Input
  readonly quiet?: Duration.Input
  readonly render?: (snapshot: CheckDocumentSnapshot) => ReadonlyArray<readonly [string, string]>
  readonly sink?: (rendered: string) => Effect.Effect<unknown, unknown>
  readonly sinkTimeout?: Duration.Input
}

const harnessWith = Effect.fn("harnessWith")(function* (options: HarnessOptions): Effect.fn.Return<{
  readonly writes: Ref.Ref<ReadonlyArray<string>>
  readonly layer: ReturnType<typeof CheckDocument.layer>
}> {
  const writes = yield* Ref.make<ReadonlyArray<string>>([])
  const layer = CheckDocument.layer({
    namespace: NS,
    key: KEY,
    ...(P.isUndefined(options.initial) ? {} : { initial: options.initial }),
    render: P.isUndefined(options.render) ? perCheck : options.render,
    sink: P.isUndefined(options.sink) ? (rendered) => Ref.update(writes, (all) => [...all, rendered]) : options.sink,
    debounce: {
      quiet: P.isUndefined(options.quiet) ? "500 millis" : options.quiet,
      maxWait: P.isUndefined(options.maxWait) ? "3 seconds" : options.maxWait
    },
    ...(P.isUndefined(options.sinkTimeout) ? {} : { sinkTimeout: options.sinkTimeout })
  })
  return { writes, layer }
})

const defaultHarness = () => harnessWith({})

const stamp: {
  (runId: string): (at: string) => CheckDocumentStamp.Encoded
  (at: string, runId: string): CheckDocumentStamp.Encoded
} = dual(2, (at: string, runId: string): CheckDocumentStamp.Encoded => ({ at, runId }))

describe("CheckDocument", () => {
  describe("the debounced reconcile", () => {
    it.effect(
      "a Pass-then-Fail burst inside the debounce window leaves the document showing Fail",
      Effect.fnUntraced(function* (): Effect.fn.Return<void> {
        const { writes, layer } = yield* defaultHarness()
        yield* Effect.gen(function* () {
          const doc = yield* CheckDocument
          yield* doc.report("build", CheckReport.make({ state: "Pass" }))
          yield* doc.report("build", CheckReport.make({ state: "Fail" }))
          yield* TestClock.adjust("500 millis")
          const all = yield* Ref.get(writes)
          assert.strictEqual(
            all.length,
            1,
            "one write for the burst, carrying its final state; a leading-edge debounce would publish Pass and leave it"
          )
          const text = O.getOrThrow(A.head(all))
          assert.include(text, "Fail")
          assert.notInclude(text, "Pass")
        }).pipe(withLayer(layer))
      })
    )

    it.effect(
      "an invalid entry dies at the report call and leaves the registry usable",
      Effect.fnUntraced(function* (): Effect.fn.Return<void> {
        const { writes, layer } = yield* defaultHarness()
        yield* Effect.gen(function* () {
          const doc = yield* CheckDocument
          const exit = yield* Effect.exit(
            doc.report("build", deliberatelyInvalid<CheckReport>({ state: "not-a-state" }))
          )
          exit.pipe(Exit.hasDies, assertTrue)
          yield* doc.report("lint", CheckReport.make({ state: "Pass" }))
          assert.deepStrictEqual(
            (yield* doc.checks).order,
            ["lint"],
            "the rejected entry never reached the registry, so later reports, reads and passes still work"
          )
          yield* TestClock.adjust("500 millis")
          assert.strictEqual((yield* Ref.get(writes)).length, 1)
        }).pipe(withLayer(layer))
      })
    )

    it.effect(
      "nothing is written before the quiet window elapses",
      Effect.fnUntraced(function* (): Effect.fn.Return<void> {
        const { writes, layer } = yield* defaultHarness()
        yield* Effect.gen(function* () {
          const doc = yield* CheckDocument
          yield* doc.report("build", CheckReport.make({ state: "Running" }))
          yield* TestClock.adjust("499 millis")
          const got = yield* Ref.get(writes)
          assert.deepStrictEqual(got, [])
          yield* TestClock.adjust("1 millis")
          assert.strictEqual((yield* Ref.get(writes)).length, 1)
        }).pipe(withLayer(layer))
      })
    )

    it.effect(
      "reconciling unchanged state issues no write",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, CheckDocumentError> {
        const { writes, layer } = yield* defaultHarness()
        yield* Effect.gen(function* () {
          const doc = yield* CheckDocument
          yield* doc.report("build", CheckReport.make({ state: "Pass", outcome: "clean" }))
          yield* TestClock.adjust("500 millis")
          assert.strictEqual((yield* Ref.get(writes)).length, 1)
          yield* doc.report("build", CheckReport.make({ state: "Pass", outcome: "clean" }))
          yield* TestClock.adjust("500 millis")
          yield* doc.flush
          assert.strictEqual(
            (yield* Ref.get(writes)).length,
            1,
            "the same state renders a byte-identical document, so neither the debounced pass nor flush may write"
          )
        }).pipe(withLayer(layer))
      })
    )

    it.effect(
      "a steady stream of reports still writes by maxWait — the staleness bound",
      Effect.fnUntraced(function* (): Effect.fn.Return<void> {
        const { writes, layer } = yield* harnessWith({ quiet: "500 millis", maxWait: "2 seconds" })
        yield* Effect.gen(function* () {
          const doc = yield* CheckDocument
          for (let step = 0; step < 5; step += 1) {
            yield* doc.report("build", CheckReport.make({ state: "Running", outcome: `step ${step}` }))
            yield* TestClock.adjust("400 millis")
          }
          const all = yield* Ref.get(writes)
          assert.strictEqual(
            all.length,
            1,
            "reports every 400ms never let the quiet window elapse: exactly one write, at the staleness bound"
          )
          assert.include(O.getOrThrow(A.head(all)), "step 4", "and it carries the latest state, not the first")
        }).pipe(withLayer(layer))
      })
    )

    it.effect(
      "a maxWait between quiet-window multiples flushes at its exact deadline",
      Effect.fnUntraced(function* (): Effect.fn.Return<void> {
        const { writes, layer } = yield* harnessWith({ quiet: "500 millis", maxWait: "750 millis" })
        yield* Effect.gen(function* () {
          const doc = yield* CheckDocument
          yield* doc.report("build", CheckReport.make({ state: "Pass" }))
          yield* TestClock.adjust("400 millis")
          yield* doc.report("build", CheckReport.make({ state: "Fail" }))
          yield* TestClock.adjust("100 millis")
          const got1 = yield* Ref.get(writes)
          assert.deepStrictEqual(got1, [], "the report at 400ms prevents settling at 500ms")
          yield* TestClock.adjust("249 millis")
          const got2 = yield* Ref.get(writes)
          assert.deepStrictEqual(got2, [], "no write before the 750ms deadline")
          yield* TestClock.adjust("1 millis")
          const all = yield* Ref.get(writes)
          assert.strictEqual(all.length, 1, "exactly one write at 750ms, before the next full quiet interval")
          const first = O.getOrThrow(A.head(all))
          assert.include(first, "Fail", "the deadline flush carries the latest report")
          assert.notInclude(first, "Pass")
        }).pipe(withLayer(layer))
        assert.strictEqual((yield* Ref.get(writes)).length, 1, "scope finalization does not duplicate the write")
      })
    )
  })

  describe("replacement, never appending", () => {
    it.effect(
      "a second resolution updates its region in place rather than appending",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, CheckDocumentError> {
        const { writes, layer } = yield* defaultHarness()
        yield* Effect.gen(function* () {
          const doc = yield* CheckDocument
          yield* doc.report("build", CheckReport.make({ state: "Pass" }))
          yield* doc.flush
          yield* doc.report("build", CheckReport.make({ state: "Fail" }))
          yield* doc.flush
          const all = yield* Ref.get(writes)
          assert.strictEqual(all.length, 2, "resolution is not terminal: the check resolves again")
          const final = O.getOrThrow(A.get(all, 1))
          assert.strictEqual(
            Str.split(final, `BEGIN ${NS}.${KEY}.check-build`).length - 1,
            1,
            "one region for the check, not one per resolution"
          )
          const parsed = Result.getOrThrow(ManagedDocument.parseResult({ namespace: NS, key: KEY, text: final }))
          assert.deepStrictEqual(parsed.region("check-build"), O.some("Fail"))
        }).pipe(withLayer(layer))
      })
    )

    it.effect(
      "human content seeded through initial survives every reconcile",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, CheckDocumentError> {
        const human = "A human wrote this PR description."
        const { writes, layer } = yield* harnessWith({ initial: human })
        yield* Effect.gen(function* () {
          const doc = yield* CheckDocument
          yield* doc.report("build", CheckReport.make({ state: "Running" }))
          yield* doc.flush
          yield* doc.report("build", CheckReport.make({ state: "Pass" }))
          yield* doc.flush
          const all = yield* Ref.get(writes)
          for (const text of all) {
            assert.include(text, human)
          }
        }).pipe(withLayer(layer))
      })
    )
  })

  describe("lifecycle", () => {
    it.effect(
      "the scope closing inside the quiet window still lands the final state",
      Effect.fnUntraced(function* (): Effect.fn.Return<void> {
        const { writes, layer } = yield* defaultHarness()
        yield* Effect.gen(function* () {
          const doc = yield* CheckDocument
          yield* doc.report("build", CheckReport.make({ state: "Pass" }))
        }).pipe(withLayer(layer))
        const all = yield* Ref.get(writes)
        assert.strictEqual(all.length, 1, "the finalizer flushed the last burst")
        assert.include(O.getOrThrow(A.head(all)), "Pass")
      })
    )

    it.effect(
      "a failing background pass is retried, not fatal",
      Effect.fnUntraced(function* (): Effect.fn.Return<void> {
        const broken = yield* Ref.make(true)
        const writes = yield* Ref.make<ReadonlyArray<string>>([])
        const layer = CheckDocument.layer({
          namespace: NS,
          key: KEY,
          render: perCheck,
          sink: Effect.fn("sink")(function* (rendered: string): Effect.fn.Return<void, string> {
            if (yield* Ref.get(broken)) {
              return yield* Effect.fail("the API said no")
            }
            yield* Ref.update(writes, (all) => [...all, rendered])
          }),
          debounce: { quiet: "500 millis", maxWait: "3 seconds" }
        })
        yield* Effect.gen(function* () {
          const doc = yield* CheckDocument
          yield* doc.report("build", CheckReport.make({ state: "Running" }))
          yield* TestClock.adjust("500 millis")
          const got3 = yield* Ref.get(writes)
          assert.deepStrictEqual(got3, [], "the write failed and was logged")
          yield* Ref.set(broken, false)
          yield* doc.report("build", CheckReport.make({ state: "Pass" }))
          yield* TestClock.adjust("500 millis")
          const all = yield* Ref.get(writes)
          assert.strictEqual(all.length, 1, "the daemon survived the failure and wrote the next state")
          assert.include(O.getOrThrow(A.head(all)), "Pass")
        }).pipe(withLayer(layer))
      })
    )

    it.effect(
      "checks reads back the registry in first-report order, last write winning",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, CheckDocumentError> {
        const { writes, layer } = yield* defaultHarness()
        yield* Effect.gen(function* () {
          const doc = yield* CheckDocument
          yield* doc.report("alpha", CheckReport.make({ state: "Running" }))
          yield* doc.report("beta", CheckReport.make({ state: "Running" }))
          const before = yield* doc.checks
          yield* doc.report("alpha", CheckReport.make({ state: "Fail", outcome: "boom" }))
          const { checks, order } = yield* doc.checks
          assertTrue(HashMap.isHashMap(checks))
          assert.deepStrictEqual(order, ["alpha", "beta"])
          assert.deepStrictEqual(
            checks.pipe(
              HashMap.get("alpha"),
              O.map((entry) => entry.state)
            ),
            O.some("Fail")
          )
          assert.deepStrictEqual(
            checks.pipe(
              HashMap.get("alpha"),
              O.map((entry) => entry.outcome)
            ),
            O.some("boom")
          )
          assert.deepStrictEqual(
            before.checks.pipe(
              HashMap.get("alpha"),
              O.map((entry) => entry.state)
            ),
            O.some("Running")
          )
          assert.deepStrictEqual(before.order, ["alpha", "beta"])
          yield* doc.flush
          const written = yield* Ref.get(writes)
          const document = Result.getOrThrow(
            ManagedDocument.parseResult({ namespace: NS, key: KEY, text: O.getOrThrow(A.head(written)) })
          )
          assert.deepStrictEqual(
            A.map(document.regions, (region) => region.key),
            ["check-alpha", "check-beta"]
          )
        }).pipe(withLayer(layer))
      })
    )
  })

  describe("typed failures — every kind fires", () => {
    it.effect(
      "kind Render: a reported detail carrying a region marker is refused",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, CheckFlushOutcome> {
        const { layer } = yield* harnessWith({
          render: () => [["body", `<!-- --- END ${NS}.${KEY}.body MANAGED REGION --- -->`]]
        })
        yield* Effect.gen(function* () {
          const doc = yield* CheckDocument
          yield* doc.report("build", CheckReport.make({ state: "Pass" }))
          const failure = yield* Effect.flip(doc.flush)
          assert.instanceOf(failure, CheckDocumentError)
          assert.strictEqual(failure.kind, "Render")
        }).pipe(withLayer(layer))
      })
    )

    it.effect(
      "kind Sink: the write path's failure surfaces from flush",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, CheckFlushOutcome> {
        const { layer } = yield* harnessWith({ sink: () => Effect.fail("403: resource not accessible") })
        yield* Effect.gen(function* () {
          const doc = yield* CheckDocument
          yield* doc.report("build", CheckReport.make({ state: "Pass" }))
          const failure = yield* Effect.flip(doc.flush)
          assert.strictEqual(failure.kind, "Sink")
        }).pipe(withLayer(layer))
      })
    )

    it.effect(
      "kind Sink: a HUNG sink fails at the timeout bound instead of stalling the reconciler",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, CheckFlushOutcome> {
        const calls = yield* Ref.make(0)
        const sinkHangingOnFirstCall = () =>
          calls.pipe(
            Ref.updateAndGet(Num.increment),
            Effect.flatMap((n) => (n === 1 ? Effect.never : Effect.void))
          )
        const { layer } = yield* harnessWith({
          sink: sinkHangingOnFirstCall,
          sinkTimeout: "1 second"
        })
        yield* Effect.gen(function* () {
          const doc = yield* CheckDocument
          yield* doc.report("build", CheckReport.make({ state: "Pass" }))
          const flipped = yield* doc.flush.pipe(Effect.flip, Effect.forkChild)
          yield* TestClock.adjust("1 second")
          const failure = yield* Fiber.join(flipped)
          assert.instanceOf(failure, CheckDocumentError)
          assert.strictEqual(
            failure.kind,
            "Sink",
            "the pass holds the permit the final flush waits on, so an unbounded hung sink would stall every pass and teardown"
          )
        }).pipe(withLayer(layer))
      })
    )
  })

  describe("the stamp ordering", () => {
    it("compares at as epoch when both sides parse — format differences do not order", () => {
      assertTrue(
        CheckDocumentStamp.isAtLeastAsRecent(
          stamp("2024-01-01T00:00:00.000Z", "2"),
          stamp("2024-01-01T00:00:00Z", "1")
        ),
        "the same instant spelled two ways is a tie decided by runId, not a lexical order"
      )
      assertFalse(
        CheckDocumentStamp.isAtLeastAsRecent(stamp("2024-01-01T00:00:00.000Z", "1"), stamp("2024-01-01T00:00:00Z", "2"))
      )
      assertTrue(
        CheckDocumentStamp.isAtLeastAsRecent(stamp("2024-01-02T00:00:00Z", "1"), stamp("2024-01-01T00:00:00Z", "999")),
        "a genuinely later instant wins regardless of runId"
      )
    })

    it("equal stamps compare at-least-as-recent — a run may refine its own regions", () => {
      assertTrue(
        CheckDocumentStamp.isAtLeastAsRecent(stamp("2024-01-01T00:00:00Z", "42"), stamp("2024-01-01T00:00:00Z", "42"))
      )
    })

    it("breaks at-ties on runId numerically when both parse — 10 beats 9", () => {
      const at = "2024-01-01T00:00:00Z"
      assertTrue(
        CheckDocumentStamp.isAtLeastAsRecent(stamp(at, "10"), stamp(at, "9")),
        'lexically "10" < "9"; the numeric order must win'
      )
      assertFalse(CheckDocumentStamp.isAtLeastAsRecent(stamp(at, "9"), stamp(at, "10")))
    })

    it("orders adjacent decimal runIds beyond the safe-integer range in both directions", () => {
      const at = "2024-01-01T00:00:00Z"
      assertFalse(CheckDocumentStamp.isAtLeastAsRecent(stamp(at, "9007199254740992"), stamp(at, "9007199254740993")))
      assertTrue(CheckDocumentStamp.isAtLeastAsRecent(stamp(at, "9007199254740993"), stamp(at, "9007199254740992")))
      assertFalse(
        CheckDocumentStamp.isAtLeastAsRecent(
          stamp(at, "999999999999999999999999999999"),
          stamp(at, "1000000000000000000000000000000")
        )
      )
      assertTrue(
        CheckDocumentStamp.isAtLeastAsRecent(
          stamp(at, "1000000000000000000000000000000"),
          stamp(at, "999999999999999999999999999999")
        )
      )
    })

    it("preserves decimal signs, leading zeros and whitespace without rounding", () => {
      const at = "2024-01-01T00:00:00Z"
      assertFalse(CheckDocumentStamp.isAtLeastAsRecent(stamp(at, "-9007199254740993"), stamp(at, "-9007199254740992")))
      assertTrue(CheckDocumentStamp.isAtLeastAsRecent(stamp(at, "-9007199254740992"), stamp(at, "-9007199254740993")))
      assertTrue(
        CheckDocumentStamp.isAtLeastAsRecent(stamp(at, " +0009007199254740993 "), stamp(at, "9007199254740993"))
      )
      assertTrue(CheckDocumentStamp.isAtLeastAsRecent(stamp(at, "-0"), stamp(at, "+000")))
    })

    it("preserves numeric fallback for non-decimal spellings and lexical fallback for non-finite values", () => {
      const at = "2024-01-01T00:00:00Z"
      assertTrue(CheckDocumentStamp.isAtLeastAsRecent(stamp(at, "1e1"), stamp(at, "9")))
      assertFalse(CheckDocumentStamp.isAtLeastAsRecent(stamp(at, "9"), stamp(at, "1e1")))
      assertTrue(CheckDocumentStamp.isAtLeastAsRecent(stamp(at, "0x10"), stamp(at, "15")))
      assertFalse(CheckDocumentStamp.isAtLeastAsRecent(stamp(at, "15"), stamp(at, "0x10")))
      assertTrue(CheckDocumentStamp.isAtLeastAsRecent(stamp(at, "9.5"), stamp(at, "9")))
      assertFalse(CheckDocumentStamp.isAtLeastAsRecent(stamp(at, "9"), stamp(at, "9.5")))
      assertTrue(CheckDocumentStamp.isAtLeastAsRecent(stamp(at, "Infinity"), stamp(at, "10")))
      assertFalse(CheckDocumentStamp.isAtLeastAsRecent(stamp(at, "10"), stamp(at, "Infinity")))
    })

    it("interprets zone-less stamps as UTC and compares explicit offsets by instant", () => {
      assertTrue(
        CheckDocumentStamp.isAtLeastAsRecent(stamp("2024-01-01T00:00:00", "2"), stamp("2024-01-01T00:00:00Z", "1"))
      )
      assertFalse(
        CheckDocumentStamp.isAtLeastAsRecent(stamp("2024-01-01T00:00:00", "1"), stamp("2024-01-01T00:00:00Z", "2"))
      )
      assertTrue(
        CheckDocumentStamp.isAtLeastAsRecent(
          stamp("2024-01-01T01:00:00+01:00", "2"),
          stamp("2024-01-01T00:00:00Z", "1")
        )
      )
      assertFalse(
        CheckDocumentStamp.isAtLeastAsRecent(
          stamp("2024-01-01T01:00:00+01:00", "1"),
          stamp("2024-01-01T00:00:00Z", "2")
        )
      )
    })

    it("uses lexical at order when exactly one stamp is invalid, ignoring runId", () => {
      assertTrue(CheckDocumentStamp.isAtLeastAsRecent(stamp("invalid", "1"), stamp("2024-01-01T00:00:00Z", "999")))
      assertFalse(CheckDocumentStamp.isAtLeastAsRecent(stamp("2024-01-01T00:00:00Z", "999"), stamp("invalid", "1")))
      assertTrue(CheckDocumentStamp.isAtLeastAsRecent(stamp("invalid", "2"), stamp("invalid", "1")))
      assertFalse(CheckDocumentStamp.isAtLeastAsRecent(stamp("invalid", "1"), stamp("invalid", "2")))
    })

    it("falls back to lexical runId order when either side is not a number", () => {
      const at = "2024-01-01T00:00:00Z"
      assertTrue(CheckDocumentStamp.isAtLeastAsRecent(stamp(at, "run-b"), stamp(at, "run-a")))
      assertFalse(CheckDocumentStamp.isAtLeastAsRecent(stamp(at, "run-a"), stamp(at, "run-b")))
    })

    it("falls back to lexical at order when either side does not parse as a date", () => {
      assertTrue(CheckDocumentStamp.isAtLeastAsRecent(stamp("beta", "1"), stamp("alpha", "2")))
      assertFalse(CheckDocumentStamp.isAtLeastAsRecent(stamp("alpha", "2"), stamp("beta", "1")))
    })

    it("treats a blank runId lexically, never as the number zero", () => {
      const at = "2024-01-01T00:00:00Z"
      assertFalse(
        CheckDocumentStamp.isAtLeastAsRecent(stamp(at, ""), stamp(at, "0")),
        'Number("") is a finite 0, so a numeric blank would tie "0" and outrank "-1"'
      )
      assertTrue(CheckDocumentStamp.isAtLeastAsRecent(stamp(at, "0"), stamp(at, "")))
      assertTrue(CheckDocumentStamp.isAtLeastAsRecent(stamp(at, "-1"), stamp(at, "")))
      assertTrue(CheckDocumentStamp.isAtLeastAsRecent(stamp(at, ""), stamp(at, "")))
      assertFalse(CheckDocumentStamp.isAtLeastAsRecent(stamp(at, " "), stamp(at, "0")))
    })
  })

  describe("the staleness guard", () => {
    const NEWER = { at: "2024-01-02T00:00:00Z", runId: "200" }
    const OLDER = { at: "2024-01-01T00:00:00Z", runId: "100" }

    const sharedLiveDocumentHarness = Effect.fn("sharedLiveDocumentHarness")(function* (input: {
      readonly remote: Ref.Ref<string | undefined>
      readonly stamp?: CheckDocumentStamp.Encoded
    }): Effect.fn.Return<{
      readonly writes: Ref.Ref<ReadonlyArray<string>>
      readonly layer: ReturnType<typeof CheckDocument.layer>
    }> {
      const writes = yield* Ref.make<ReadonlyArray<string>>([])
      const layer = CheckDocument.layer({
        namespace: NS,
        key: KEY,
        render: perCheck,
        sink: {
          write: (rendered) =>
            Ref.set(input.remote, rendered).pipe(Effect.andThen(Ref.update(writes, (all) => [...all, rendered]))),
          read: Ref.get(input.remote)
        },
        ...(P.isUndefined(input.stamp) ? {} : { stamp: input.stamp }),
        debounce: { quiet: "500 millis", maxWait: "3 seconds" }
      })
      return { writes, layer }
    })

    it.effect(
      "an older run's pass against a newer document is dropped",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, CheckDocumentError> {
        const remote = yield* Ref.make<string | undefined>(undefined)
        const newer = yield* sharedLiveDocumentHarness({ remote, stamp: NEWER })
        const older = yield* sharedLiveDocumentHarness({ remote, stamp: OLDER })

        yield* Effect.gen(function* () {
          const doc = yield* CheckDocument
          yield* doc.report("build", CheckReport.make({ state: "Pass", outcome: "newer run" }))
          const newerRunFlush = yield* doc.flush
          assert.strictEqual(newerRunFlush, "Written")
        }).pipe(withLayer(newer.layer))
        const afterNewer = yield* Ref.get(remote)

        yield* Effect.gen(function* () {
          const doc = yield* CheckDocument
          yield* doc.report("build", CheckReport.make({ state: "Fail", outcome: "stale rerun" }))
          const delayedOlderRunFlush = yield* doc.flush
          assert.strictEqual(delayedOlderRunFlush, "Stale")
        }).pipe(withLayer(older.layer))

        const got6 = yield* Ref.get(older.writes)
        assert.deepStrictEqual(got6, [], "the stale run must not write")
        const got7 = yield* Ref.get(remote)
        assert.strictEqual(got7, afterNewer, "the newer run's document is intact")
        const parsed = Result.getOrThrow(
          ManagedDocument.parseResult({ namespace: NS, key: KEY, text: O.getOrThrow(O.fromUndefinedOr(afterNewer)) })
        )
        assert.deepStrictEqual(parsed.region("check-build"), O.some("Pass — newer run"))
      })
    )

    it.effect(
      "a run that stays stale announces the drop once — repeats fall to debug",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, CheckDocumentError> {
        const lines = yield* Ref.make<ReadonlyArray<string>>([])
        const collector = Logger.make((entry) => MutableRef.update(lines.ref, (all) => [...all, String(entry.message)]))
        const remote = yield* Ref.make<string | undefined>(undefined)
        const newer = yield* sharedLiveDocumentHarness({ remote, stamp: NEWER })
        const older = yield* sharedLiveDocumentHarness({ remote, stamp: OLDER })

        yield* Effect.gen(function* () {
          const doc = yield* CheckDocument
          yield* doc.report("build", CheckReport.make({ state: "Pass", outcome: "newer run" }))
          const flush8 = yield* doc.flush
          assert.strictEqual(flush8, "Written")
        }).pipe(withLayer(newer.layer))

        yield* Effect.gen(function* () {
          const doc = yield* CheckDocument
          yield* doc.report("build", CheckReport.make({ state: "Fail", outcome: "stale rerun" }))
          const flush9 = yield* doc.flush
          assert.strictEqual(flush9, "Stale")
          const flush10 = yield* doc.flush
          assert.strictEqual(flush10, "Stale")
        }).pipe(withLayer(older.layer), withLayer(Logger.layer([collector])))

        const got11 = yield* Ref.get(lines)
        const dropped = A.filter(got11, Str.includes("pass dropped"))
        assert.strictEqual(
          dropped.length,
          1,
          "the debug-level repeat is below the default minimum level: one INFO drop line across two stale passes"
        )
      })
    )

    it.effect(
      "a newer run's pass against an older document writes and replaces",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, CheckDocumentError> {
        const remote = yield* Ref.make<string | undefined>(undefined)
        const older = yield* sharedLiveDocumentHarness({ remote, stamp: OLDER })
        const newer = yield* sharedLiveDocumentHarness({ remote, stamp: NEWER })

        yield* Effect.gen(function* () {
          const doc = yield* CheckDocument
          yield* doc.report("build", CheckReport.make({ state: "Running", outcome: "older run" }))
          const flush12 = yield* doc.flush
          assert.strictEqual(flush12, "Written")
        }).pipe(withLayer(older.layer))

        yield* Effect.gen(function* () {
          const doc = yield* CheckDocument
          yield* doc.report("build", CheckReport.make({ state: "Pass", outcome: "newer run" }))
          const flush13 = yield* doc.flush
          assert.strictEqual(flush13, "Written")
        }).pipe(withLayer(newer.layer))

        const rawFinal = yield* Ref.get(remote)
        const final = O.getOrThrow(O.fromUndefinedOr(rawFinal))
        const parsed = Result.getOrThrow(ManagedDocument.parseResult({ namespace: NS, key: KEY, text: final }))
        assert.deepStrictEqual(parsed.region("check-build"), O.some("Pass — newer run"))
        assert.deepStrictEqual(
          parsed.entry("check-build"),
          O.some({ content: "Pass — newer run", meta: { at: NEWER.at, runId: NEWER.runId } })
        )
      })
    )

    it.effect(
      "an equal stamp passes — a run refines its own regions",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, CheckDocumentError> {
        const remote = yield* Ref.make<string | undefined>(undefined)
        const first = yield* sharedLiveDocumentHarness({ remote, stamp: NEWER })
        const second = yield* sharedLiveDocumentHarness({ remote, stamp: NEWER })

        yield* Effect.gen(function* () {
          const doc = yield* CheckDocument
          yield* doc.report("build", CheckReport.make({ state: "Running" }))
          const flush14 = yield* doc.flush
          assert.strictEqual(flush14, "Written")
        }).pipe(withLayer(first.layer))

        yield* Effect.gen(function* () {
          const doc = yield* CheckDocument
          yield* doc.report("build", CheckReport.make({ state: "Pass" }))
          const flush15 = yield* doc.flush
          assert.strictEqual(flush15, "Written")
        }).pipe(withLayer(second.layer))

        const rawFinal = yield* Ref.get(remote)
        const final = O.getOrThrow(O.fromUndefinedOr(rawFinal))
        assert.include(final, "Pass")
      })
    )

    it.effect(
      "regions carrying no stamp are not evidence of a newer run",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, CheckDocumentError> {
        const remote = yield* Ref.make<string | undefined>(undefined)
        const unstamped = yield* sharedLiveDocumentHarness({ remote })
        const stamped = yield* sharedLiveDocumentHarness({ remote, stamp: OLDER })

        yield* Effect.gen(function* () {
          const doc = yield* CheckDocument
          yield* doc.report("build", CheckReport.make({ state: "Running" }))
          const flush16 = yield* doc.flush
          assert.strictEqual(flush16, "Written", "an unstamped layer writes first, as before stamps existed")
        }).pipe(withLayer(unstamped.layer))

        yield* Effect.gen(function* () {
          const doc = yield* CheckDocument
          yield* doc.report("build", CheckReport.make({ state: "Pass" }))
          const flush17 = yield* doc.flush
          assert.strictEqual(flush17, "Written", "no stamp on the document, so any stamped pass may write")
        }).pipe(withLayer(stamped.layer))
      })
    )

    it.effect(
      "a byte-identical pass reports Unchanged — the stamp does not defeat suppression",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, CheckDocumentError> {
        const remote = yield* Ref.make<string | undefined>(undefined)
        const { writes, layer } = yield* sharedLiveDocumentHarness({ remote, stamp: NEWER })
        yield* Effect.gen(function* () {
          const doc = yield* CheckDocument
          yield* doc.report("build", CheckReport.make({ state: "Pass" }))
          const flush18 = yield* doc.flush
          assert.strictEqual(flush18, "Written")
          const flush19 = yield* doc.flush
          assert.strictEqual(flush19, "Unchanged", "the same state and per-run stamp render byte-identical text")
          assert.strictEqual((yield* Ref.get(writes)).length, 1)
        }).pipe(withLayer(layer))
      })
    )

    it.effect(
      "kind Read: a failing read-back surfaces from flush",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, CheckFlushOutcome> {
        const layer = CheckDocument.layer({
          namespace: NS,
          key: KEY,
          render: perCheck,
          sink: { write: () => Effect.void, read: Effect.fail("404: comment vanished") },
          debounce: { quiet: "500 millis", maxWait: "3 seconds" }
        })
        yield* Effect.gen(function* () {
          const doc = yield* CheckDocument
          yield* doc.report("build", CheckReport.make({ state: "Pass" }))
          const failure = yield* Effect.flip(doc.flush)
          assert.instanceOf(failure, CheckDocumentError)
          assert.strictEqual(failure.kind, "Read")
        }).pipe(withLayer(layer))
      })
    )

    it.effect(
      "the function-form sink still reports Written and Unchanged outcomes",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, CheckDocumentError> {
        const { writes, layer } = yield* defaultHarness()
        yield* Effect.gen(function* () {
          const doc = yield* CheckDocument
          yield* doc.report("build", CheckReport.make({ state: "Pass" }))
          const flush20 = yield* doc.flush
          assert.strictEqual(flush20, "Written")
          const flush21 = yield* doc.flush
          assert.strictEqual(flush21, "Unchanged")
          assert.strictEqual((yield* Ref.get(writes)).length, 1)
        }).pipe(withLayer(layer))
      })
    )
  })

  describe("test double", () => {
    it.effect(
      "an unstubbed member dies loudly, naming itself",
      Effect.fnUntraced(function* (): Effect.fn.Return<void> {
        yield* Effect.gen(function* () {
          const doc = yield* CheckDocument
          const exit = yield* Effect.exit(doc.report("build", CheckReport.make({ state: "Pass" })))
          exit.pipe(Exit.hasDies, assertTrue)
        }).pipe(withLayer(CheckDocument.layerTest()))
      })
    )

    it.effect(
      "layerTest serves a stubbed member",
      Effect.fnUntraced(function* (): Effect.fn.Return<void> {
        yield* Effect.gen(function* () {
          const doc = yield* CheckDocument
          yield* doc.report("build", CheckReport.make({ state: "Pass" }))
        }).pipe(
          withLayer(CheckDocument.layerTest({ report: dual(2, (_self: string, _report: CheckReport) => Effect.void) }))
        )
      })
    )

    it.effect(
      "a stubbed flush carries the outcome type",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, CheckDocumentError> {
        yield* Effect.gen(function* () {
          const doc = yield* CheckDocument
          const flush22 = yield* doc.flush
          assert.strictEqual(flush22, "Unchanged")
        }).pipe(withLayer(CheckDocument.layerTest({ flush: Effect.succeed(CheckFlushOutcome.Enum.Unchanged) })))
      })
    )
  })
})

describe("CheckFlushOutcome schema contract", () => {
  it.effect(
    "accepts exactly the three reconciliation outcomes",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      for (const outcome of ["Written", "Unchanged", "Stale"]) {
        const value = yield* CheckFlushOutcome.decodeUnknownEffect(outcome)
        assert.strictEqual(value, outcome)
      }
      assert.strictEqual(CheckFlushOutcome.literals.length, 3)
      assertFalse(CheckFlushOutcome.is("Failed"))
      assertFalse(CheckFlushOutcome.is(undefined))
    })
  )
})

describe("Opaque conformance", () => {
  it("make copies plain records and schema guards accept them structurally", () => {
    const input = { state: "Pass", outcome: "clean" } as const
    const report = CheckReport.make(input)
    assert.notStrictEqual<object>(report, input)
    assert.deepStrictEqual<object>(report, input)
    assertTrue(CheckReport.is({ state: "Pass" }))
    assertTrue(CheckDocumentStamp.is({ at: "2026-01-01T00:00:00Z", runId: "1" }))
    assertTrue(CheckDocumentSnapshot.is({ checks: HashMap.make(["build", { state: "Pass" }]), order: ["build"] }))
    assertFalse(CheckReport.is({ state: "Cancelled" }))
  })

  it.effect(
    "each checks read admits a fresh snapshot from plain registry state",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const { layer } = yield* defaultHarness()
      yield* Effect.gen(function* () {
        const doc = yield* CheckDocument
        yield* doc.report("build", CheckReport.make({ state: "Pass" }))
        const first = yield* doc.checks
        const second = yield* doc.checks
        assert.notStrictEqual(first, second)
        assert.deepStrictEqual(first.order, second.order)
        assertTrue(CheckDocumentSnapshot.is(first))
      }).pipe(withLayer(layer))
    })
  )
})
