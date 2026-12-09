/**
 * The law for real waits: each refused form at its file and line with its exact sentence, the allowed forms (vi's fake
 * timers, `TestClock.adjust`, `Effect.sleep` in source, a word in a comment or a string), what is not read, the
 * exceptions, and the ledger that only shrinks.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { describe, expect, it, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Str from "effect/String"
import * as Digest from "effect/crypto/Digest"

import type { RepoError } from "../src/Cli.errors.ts"
import { Repo } from "../src/Repo.service.ts"
import type { Report } from "../src/Report.schema.ts"
import { render } from "../src/Report.schema.ts"
import type { WaitsException } from "../src/commands/Laws/Waits.check.ts"
import { waits, waitsExceptions, waitsLedger, waitsSentence } from "../src/commands/Laws/Waits.check.ts"
import { foundIn } from "../src/commands/Laws/internal/budget.ts"
import { readWaits } from "../src/commands/Laws/internal/waitsCode.ts"
import { exceptedWaitSources } from "./support/rootSources.ts"
import type { Tree } from "./support/tree.ts"
import { inTree, json, onMain, printed } from "./support/tree.ts"

// The repository itself, for the test that reads the excepted files.
const realCheckout = Repo.layer().pipe(Layer.provide(Digest.layerWebCrypto), Layer.provide(NodeServices.layer))

// git answers "every file git would commit", and the ledger is compared with main: main holds what `inTree` wrote
// (an empty ledger unless the tree has one), and `after` is the branch's change.
const inRepositoryWith = Effect.fn("inRepositoryWith")(function* (change: {
  readonly after: Tree
  readonly exceptions: ReadonlyArray<WaitsException>
}): Effect.fn.Return<Report, RepoError, Repo> {
  const { after, exceptions } = change
  const repo = yield* Repo
  const here = (path: string) => repo.join(repo.root, path)
  if (!(yield* repo.exists(here(waitsLedger)))) yield* repo.write(here(waitsLedger), json({}))
  yield* onMain()
  yield* Effect.forEach(R.toEntries(after), ([file, text]) => repo.write(here(file), text), {
    concurrency: 1,
    discard: true
  })
  const found = yield* waits(exceptions)
  return render(waitsSentence(exceptions))(found)
})

const inRepositoryAfter = (after: Tree) => inRepositoryWith({ after, exceptions: [] })

const inRepository = inRepositoryAfter({})

/** Each printed line up to its place: the stream and the file, with its line where there is one. */
const places = (report: Report) =>
  A.map(printed(report), (line) => O.getOrElse(A.head(Str.split("  ")(line)), () => line))

const notRead =
  "apps/ and packages/ and scratchpad/ are read but the kit's hashed files; no path is excepted; the files in ledgers/waits.json are listed"

const clean = `out: waits:check OK  no test waits in real time and no source reads the wall clock (${notRead})`

const refused = "err: waits:check FAIL"

const sleepWords =
  "a real wait in a test (Effect.sleep): put the test on TestClock instead. Fork the work (Effect.forkChild), move the clock with TestClock.adjust, then Fiber.join it; see docs/standards/engineering.md"

const timerWords =
  "a real timer in a test (setTimeout): let the code under test wait on Effect's clock and move it with TestClock.adjust (fork, adjust, join); where a library reads the real clock, scope vi.useFakeTimers to the test and say which library in a comment; see docs/standards/engineering.md"

const wallClockWords =
  "a read of the wall clock in source (DateTime.nowUnsafe), which TestClock cannot move: yield* DateTime.now or Clock.currentTimeMillis in an Effect, so a test can set the time; see docs/standards/engineering.md"

const unparsedWords = "the file could not be parsed (Unexpected token): the law reads it once it parses"

/** A test that waits in real time, twice, and once on a timer. */
const waitingTest = `import * as Effect from "effect/Effect"
export const a = Effect.sleep("1 millis")
export const b = Effect.gen(function* () {
  yield* Effect.sleep("10 millis")
})
setTimeout(() => {}, 5)
`

/** A test on TestClock and on vi's fake timers, which mentions the refused forms only in words. */
const allowedTest = `import * as Effect from "effect/Effect"
import * as Fiber from "effect/Fiber"
import * as TestClock from "effect/testing/TestClock"
import { vi } from "vitest"
// Effect.sleep("1 second") and setTimeout(f, 5) in a comment are no place.
/** DateTime.nowUnsafe() in a doc comment is none either. */
export const words = "Effect.sleep(1); setTimeout(f, 1); DateTime.nowUnsafe()"
export const on = Effect.gen(function* () {
  const fiber = yield* Effect.forkChild(Effect.void)
  yield* TestClock.adjust("1 second")
  yield* Fiber.join(fiber)
})
vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] })
vi.advanceTimersByTime(1000)
`

/** Source that waits and reads the clock through Effect, which passes. */
const allowedSource = `import * as Clock from "effect/Clock"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
export const later = Effect.sleep("1 second")
export const now = DateTime.now
export const millis = Clock.currentTimeMillis
`

describe("laws waits", () => {
  it("reads each place from the syntax tree, never from a comment or a string", () => {
    const at: {
      (source: string): (file: string) => ReadonlyArray<string>
      (file: string, source: string): ReadonlyArray<string>
    } = dual(2, (file: string, source: string) =>
      A.map(foundIn(readWaits({ file, source })), ({ kind, line }) => `${line} ${kind}`)
    )
    expect(at("packages/x/test/a.test.ts", waitingTest)).toEqual(["2 Sleep", "4 Sleep", "6 Timer"])
    expect(at("packages/x/test/a.test.ts", allowedTest)).toEqual([])
    expect(at("packages/x/src/a.ts", allowedSource)).toEqual([])
    // A test may read the wall clock, and source may wait: each rule is for its own kind of file.
    expect(at("packages/x/test/a.test.ts", "DateTime.nowUnsafe()\n")).toEqual([])
    expect(at("packages/x/src/a.ts", "export const n = DateTime.nowUnsafe()\nsetTimeout(f, 1)\n")).toEqual([
      "1 WallClock"
    ])
  })

  it("refuses setTimeout in each spelling, and nothing else of the global object's", () => {
    const source = A.join(
      [
        "setTimeout(f, 1)",
        "window.setTimeout(f, 1)",
        "globalThis.setTimeout(f, 1)",
        "self.setTimeout(f, 1)",
        'globalThis["setTimeout"](f, 1)',
        "globalThis?.setTimeout(f, 1)",
        "clearTimeout(t)",
        "window.setInterval(f, 1)",
        "other.setTimeout(f, 1)",
        'vi.spyOn(globalThis, "setTimeout")',
        ""
      ],
      "\n"
    )
    expect(
      A.map(foundIn(readWaits({ file: "apps/a/test/t.test.ts", source })), ({ kind, line }) => `${line} ${kind}`)
    ).toEqual(["1 Timer", "2 Timer", "3 Timer", "4 Timer", "5 Timer", "6 Timer"])
  })

  it.effect(
    "passes a tree on TestClock and vi's fake timers, with Effect.sleep in source",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = yield* inTree(
        {
          "packages/x/test/a.test.ts": allowedTest,
          "packages/x/src/a.ts": allowedSource,
          "packages/x/src/b.tsx": "export const B = () => null\n"
        },
        inRepository
      )
      expect(report.failed).toBe(false)
      expect(printed(report)).toEqual([clean])
    })
  )

  it.effect(
    "refuses a real wait in a test, its support and its fixtures, and a wall-clock read in source",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = yield* inTree(
        {
          "packages/x/test/a.test.ts": waitingTest,
          "packages/x/test/b.slow.test.ts": 'Effect.sleep("1 second")\n',
          "packages/x/test/support/wait.ts": "window.setTimeout(f, 1)\n",
          "packages/x/test/Counting.fixture.ts": "globalThis.setTimeout(f, 1)\n",
          "apps/y/src/c.spec.tsx": "setTimeout(f, 1)\n",
          "packages/x/src/clock.ts": "export const n = DateTime.nowUnsafe()\n",
          "apps/y/src/Screen.screen.tsx": "export const id = `${DateTime.toEpochMillis(DateTime.nowUnsafe())}`\n"
        },
        inRepository
      )
      expect(report.failed).toBe(true)
      expect(printed(report)).toEqual([
        `err: waits:check FAIL  a test waits in real time, or source reads the wall clock. Write what each line says instead (${notRead}):`,
        `err: apps/y/src/Screen.screen.tsx:1  ${wallClockWords}`,
        `err: apps/y/src/c.spec.tsx:1  ${timerWords}`,
        `err: packages/x/src/clock.ts:1  ${wallClockWords}`,
        `err: packages/x/test/Counting.fixture.ts:1  ${timerWords}`,
        `err: packages/x/test/a.test.ts:2  ${sleepWords}`,
        `err: packages/x/test/a.test.ts:4  ${sleepWords}`,
        `err: packages/x/test/a.test.ts:6  ${timerWords}`,
        `err: packages/x/test/b.slow.test.ts:1  ${sleepWords}`,
        `err: packages/x/test/support/wait.ts:1  ${timerWords}`
      ])
    })
  )

  it.effect(
    "reads only apps/ and packages/, and leaves out the kit's hashed files",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = yield* inTree(
        {
          // Each of these three is refused where the law reads: only the folders keep them out.
          "tools/test/a.test.ts": 'Effect.sleep("1 second")\n',
          "test/root.test.ts": "setTimeout(f, 1)\n",
          "vitest.shared.ts": "export const n = DateTime.nowUnsafe()\n",
          "packages/foundation/x/vendor.json": json({ files: [{ path: "test/kit.test.ts", sha256: "0" }] }),
          "packages/foundation/x/test/kit.test.ts": 'Effect.sleep("1 second")\n',
          "packages/foundation/x/test/own.test.ts": 'Effect.sleep("1 second")\n'
        },
        inRepository
      )
      expect(places(report)).toEqual([refused, "err: packages/foundation/x/test/own.test.ts:1"])
    })
  )

  it.effect(
    "passes an exception's file or folder, and refuses one that names no file",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const exceptions: ReadonlyArray<WaitsException> = [
        { path: "packages/x/test/Swr.test.ts", why: "Atom.swr's freshness reads Date.now()" },
        { path: "packages/y/test/", why: "the registry's idle sweep runs on setTimeout" }
      ]
      const kept = yield* inTree(
        {
          "packages/x/test/Swr.test.ts": 'Effect.sleep("1 second")\n',
          "packages/y/test/Sweep.test.ts": "setTimeout(f, 1)\n"
        },
        inRepositoryWith({ after: {}, exceptions })
      )
      expect(printed(kept)).toEqual([
        "out: waits:check OK  no test waits in real time and no source reads the wall clock (apps/ and packages/ and scratchpad/ are read but the kit's hashed files; packages/x/test/Swr.test.ts, packages/y/test/ are excepted; the files in ledgers/waits.json are listed)"
      ])
      const stale = yield* inTree(
        { "packages/x/test/Swr.test.ts": 'Effect.sleep("1 second")\n' },
        inRepositoryWith({ after: {}, exceptions })
      )
      expect(stale.failed).toBe(true)
      expect(A.drop(printed(stale), 1)).toEqual([
        "err: packages/y/test/  is an exception of the law, but no file it reads is there: take it off"
      ])
    })
  )

  it.effect(
    "refuses a file it cannot read at the place it stopped, and finds none of its places",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const report = yield* inTree({ "packages/x/test/a.test.ts": "setTimeout(f, 1)\nconst = ;\n" }, inRepository)
      expect(report.failed).toBe(true)
      expect(printed(report)).toEqual([
        `err: waits:check FAIL  its ledger, or what it reads, does not hold (${notRead}):`,
        `err: packages/x/test/a.test.ts:2  ${unparsedWords}`
      ])
    })
  )

  it("ships with only the exceptions Benjamin gave: the two files that wait on a real browser", () => {
    expect(waitsExceptions).toEqual([
      { path: "packages/tooling/tool/app-map/test/SignInBrowser.slow.test.ts", why: "waits on a real browser" },
      { path: "packages/tooling/tool/app-map/test/fixtures/WallClock.fixture.ts", why: "waits on a real browser" }
    ])
  })

  describe("the ledger", () => {
    const held: Tree = {
      [waitsLedger]: json({ "packages/x/test/a.test.ts": 3, "packages/x/src/clock.ts": 1 }),
      "packages/x/test/a.test.ts": waitingTest,
      "packages/x/src/clock.ts": "export const n = DateTime.nowUnsafe()\n"
    }

    it.effect(
      "passes a listed file that holds its number, and says how many files the ledger still lists",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
        const report = yield* inTree(held, inRepository)
        expect(printed(report)).toEqual([
          `out: waits:check OK  no new real wait in a test and no new read of the wall clock in source: ${waitsLedger} still lists 2 files that hold one, each at its number (${notRead})`
        ])
      })
    )

    it.effect(
      "says only that a listed file could not be read, never to take its line off",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
        const report = yield* inTree(
          held,
          inRepositoryAfter({ "packages/x/test/a.test.ts": `${waitingTest}const = ;\n` })
        )
        expect(report.failed).toBe(true)
        expect(printed(report)).toEqual([
          `err: waits:check FAIL  its ledger, or what it reads, does not hold (${notRead}):`,
          `err: packages/x/test/a.test.ts:7  ${unparsedWords}`
        ])
      })
    )

    it.effect(
      "refuses a listed file that gains a place, and shows its places",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
        const report = yield* inTree(
          held,
          inRepositoryAfter({ "packages/x/test/a.test.ts": `${waitingTest}setTimeout(g, 1)\n` })
        )
        expect(report.failed).toBe(true)
        expect(places(report)).toEqual([
          refused,
          "err: packages/x/test/a.test.ts",
          "err: packages/x/test/a.test.ts:2",
          "err: packages/x/test/a.test.ts:4",
          "err: packages/x/test/a.test.ts:6",
          "err: packages/x/test/a.test.ts:7"
        ])
        expect(printed(report)).toContain(
          `err: packages/x/test/a.test.ts  breaks the rule in 4 places, more than the 3 ${waitsLedger} holds it to: a listed file may only lose places. Fix the new ones`
        )
      })
    )

    it.effect(
      "asks for a number lowered when a listed file loses a place, and its line off when it has none",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
        const report = yield* inTree(
          held,
          inRepositoryAfter({
            "packages/x/test/a.test.ts": 'Effect.sleep("1 millis")\n',
            "packages/x/src/clock.ts": "export const n = DateTime.now\n"
          })
        )
        expect(printed(report)).toEqual([
          `err: waits:check FAIL  its ledger, or what it reads, does not hold (${notRead}):`,
          `err: packages/x/src/clock.ts  is listed in ${waitsLedger} but breaks the rule no more: take its line off`,
          `err: packages/x/test/a.test.ts  breaks the rule in 1 places, fewer than the 3 ${waitsLedger} holds it to: lower its number to 1`
        ])
      })
    )

    it.effect(
      "refuses a new file, which the ledger does not list",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
        const report = yield* inTree(held, inRepositoryAfter({ "packages/x/test/new.test.ts": "setTimeout(f, 1)\n" }))
        expect(places(report)).toEqual([refused, "err: packages/x/test/new.test.ts:1"])
      })
    )

    it.effect(
      "refuses a line added to the ledger, and a number raised above main's",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
        const report = yield* inTree(
          held,
          inRepositoryAfter({
            "packages/x/test/new.test.ts": "setTimeout(f, 1)\n",
            "packages/x/src/clock.ts": "export const n = DateTime.nowUnsafe()\nexport const m = DateTime.nowUnsafe()\n",
            [waitsLedger]: json({
              "packages/x/test/a.test.ts": 3,
              "packages/x/src/clock.ts": 2,
              "packages/x/test/new.test.ts": 1
            })
          })
        )
        expect(report.failed).toBe(true)
        expect(printed(report)).toEqual([
          `err: waits:check FAIL  its ledger, or what it reads, does not hold (${notRead}):`,
          `err: packages/x/src/clock.ts  is held at 2 in ${waitsLedger}, above the 1 main holds it to: a number only falls`,
          `err: packages/x/test/new.test.ts  is in ${waitsLedger} but not on main: a ledger only loses files. Fix the file instead, or, if its places came from files main lists (a split, or a move git does not see), write its line as { "places": 1, "from": [those files] }`
        ])
      })
    )
  })
})

layer(realCheckout)("the excepted files", (it) => {
  it.effect(
    "finds exactly the three excepted places: two in the slow sign-in test, one in the wall clock fixture",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, Repo> {
      const repo = yield* Repo
      const counts = yield* Effect.forEach(
        exceptedWaitSources,
        (file) =>
          repo
            .text(repo.join(repo.root, file))
            .pipe(Effect.map((source) => [file, foundIn(readWaits({ file, source })).length] as const)),
        { concurrency: 1 }
      )
      expect(counts).toEqual([
        [exceptedWaitSources[0], 2],
        [exceptedWaitSources[1], 1]
      ])
      expect(A.map(waitsExceptions, ({ path }) => path)).toEqual([...exceptedWaitSources])
    })
  )
})
