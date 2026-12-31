/**
 * A screen can seed a read with a staged file or draft and show it immediately without a request.
 * Refreshing asks the server. Returning to immutable staged rows reuses the held answer. If the screen seeds a read
 * during a request, the request finishes and the client refreshes once more because the seed may be newer.
 *
 * **Details**
 *
 * The test advances request timing, answer age and read retention with `TestClock.adjust`. The registry's idle
 * sweep uses wall-clock timers, and `Atom.swr` compares wall time with the answer's `AsyncResult` timestamp.
 * Tests that cross either boundary advance the fake wall clock separately with `libraryClockFaked`.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertDefined, assertNone, assertSome } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import type * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as Filter from "effect/Filter"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import * as Atom from "effect/reactivity/Atom"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"
import * as TestClock from "effect/testing/TestClock"

import type { Query } from "@inventory/client/Api.runtime"
import { makeApiAtoms, provideApi } from "@inventory/client/Api.runtime"

import {
  answersAfter,
  libraryClockFaked,
  libraryTimePasses,
  onTestClock,
  registryOnTestClock,
  settle
} from "./TestWorld.fixture"
import { assertedValue } from "./support"

interface RowServerShape {
  /** The rows, as the server answers them. */
  readonly rows: Effect.Effect<string>
}
class RowServer extends Context.Service<RowServer, RowServerShape>()(
  "@inventory/client/test/Seed.atoms.test/RowServer"
) {}

/** Moves the test's clock by `by`, then lets what the answers woke run (`later`'s writes, the refreshes they start). */
const pass = (by: Duration.Input): Effect.Effect<void> => Effect.andThen(TestClock.adjust(by), settle)

const worldStart: {
  readonly takes: Duration.Input | Effect.Effect<void>
  readonly idle: number
  readonly holdsRuntime: boolean
} = {
  takes: "10 millis",
  idle: 50,
  holdsRuntime: true
}
/** Two reads of one server, one kept while unwatched and one for the page, in a registry on the test's clock. */
interface World {
  readonly registry: AtomRegistry.AtomRegistry
  readonly layer: Layer.Layer<RowServer>
  readonly rows: Query<string, never>
  readonly forever: Query<string, never>
  /** The answer `atom` shows, which the test requires. */
  readonly seen: (atom: Query<string, never>) => string
  /** The requests the server answered. */
  readonly reads: () => number
  /** The requests that reached the server. */
  readonly starts: () => number
}
const world = Effect.fnUntraced(function* (
  overrides: Partial<typeof worldStart>
): Effect.fn.Return<World, never, Scope.Scope> {
  const { takes, idle, holdsRuntime } = { ...worldStart, ...overrides }
  let reads = 0
  let starts = 0
  const layer = Layer.sync(RowServer, () => {
    const rows: RowServerShape["rows"] = Effect.sync(() => {
      starts += 1
    }).pipe(
      Effect.andThen(Effect.isEffect(takes) ? takes : answersAfter(takes)(Effect.void)),
      Effect.andThen(Effect.sync(() => `server's rows ${++reads}`))
    )
    return RowServer.of({ rows })
  })
  const api = makeApiAtoms(RowServer)
  const rows = api.query((server) => server.rows, { keep: "Unwatched", reactivityKeys: O.none() })
  const forever = api.query((server) => server.rows, { keep: "Page", reactivityKeys: O.none() })
  // The idle sweep is on the library's wall clock: `idle` is its millis, faked where a test crosses it. A test that
  // counts what the registry still holds once the screen has gone takes a registry that does not hold the API's
  // runtime for the test, so the runtime is swept with the rest, as `registryOnTestClock` would not let it be.
  const registry = holdsRuntime
    ? yield* registryOnTestClock({ api: layer, initialValues: [], idleTTL: O.some(idle) })
    : yield* layer.pipe(
        onTestClock,
        Effect.flatMap((api) =>
          Effect.acquireRelease(
            Effect.sync(() => AtomRegistry.make({ initialValues: [provideApi(api)], defaultIdleTTL: idle })),
            (registry) => Effect.sync(() => registry.dispose())
          )
        )
      )
  const seen = (atom: Query<string, never>) => registry.get(atom).pipe(AsyncResult.value, assertedValue)
  return { registry, layer, rows, forever, seen, reads: () => reads, starts: () => starts }
})

describe("a read the screen gives its answer", () => {
  it.effect(
    "shows the given answer with no request, and asks the server on the next refresh",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* world({})
      t.registry.set(t.rows, "the staged view")
      t.registry.mount(t.rows)
      yield* pass("50 millis")
      expect(t.seen(t.rows)).toBe("the staged view")
      expect(t.reads()).toBe(0)
      t.registry.refresh(t.rows)
      yield* pass("50 millis")
      expect(t.seen(t.rows)).toBe("server's rows 1")
    })
  )

  it.effect(
    "kept for the page: a return shows it and does not ask again",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      yield* libraryClockFaked
      const t = yield* world({})
      const leave = t.registry.mount(t.forever)
      yield* pass("50 millis")
      expect(t.seen(t.forever)).toBe("server's rows 1")
      leave()
      // The library's clock: past the idle sweep, and past the second after which `Atom.swr` would ask a read again,
      // both read from the wall clock. A read kept for the page has no `Atom.swr`, which only this wait can show.
      yield* libraryTimePasses("1200 millis")
      t.registry.mount(t.forever)
      yield* pass("50 millis")
      expect(t.seen(t.forever)).toBe("server's rows 1")
      expect(t.reads()).toBe(1)
    })
  )

  it.effect(
    "given a while before it is first shown: shown at once, and asked again behind it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* world({})
      // An upload lands while the person is on another page; they open it later.
      t.registry.set(t.rows, "the staged view")
      yield* TestClock.adjust("1100 millis")
      t.registry.mount(t.rows)
      expect(t.seen(t.rows)).toBe("the staged view")
      yield* pass("80 millis")
      expect(t.seen(t.rows)).toBe("server's rows 1")
      expect(t.reads()).toBe(1)
    })
  )

  it.effect(
    "let go: the answer it held and the answer it was given are gone, and the next look asks the server",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* world({})
      const leave = t.registry.mount(t.forever)
      yield* pass("50 millis")
      expect(t.seen(t.forever)).toBe("server's rows 1")
      leave()
      // The import was removed: nothing of it stays in this tab, not even what a screen put in place for it.
      t.registry.set(t.forever, "rows given by a screen")
      t.forever.letGo(t.registry)
      yield* pass("80 millis")
      t.registry.mount(t.forever)
      yield* pass("50 millis")
      expect(t.seen(t.forever)).toBe("server's rows 2")
    })
  )
})

describe("an answer given while the read is being asked again", () => {
  it.effect(
    "shows at once, and the request that was out lands: it is not ended, and the server is asked once more",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* world({})
      t.registry.mount(t.rows)
      yield* pass("50 millis")
      expect(t.seen(t.rows)).toBe("server's rows 1")
      // Asked again (a save said somebody else changed it); before the answer, another answer is put in place.
      t.registry.refresh(t.rows)
      yield* pass("2 millis")
      t.registry.set(t.rows, "a save's own answer")
      yield* pass("3 millis")
      expect([t.seen(t.rows), t.starts()]).toEqual(["a save's own answer", 2])
      // The request that was on its way answers, and because an answer was given while it was out, once more.
      yield* pass("5 millis")
      yield* pass("10 millis")
      expect([t.seen(t.rows), t.starts(), t.reads()]).toEqual(["server's rows 3", 3, 3])
      // The given answer is gone with the request's: a look without asking finds the server's word.
      expect(t.rows.peek(t.registry)).toEqual(O.some("server's rows 3"))
    })
  )

  it.effect(
    "three saves behind a read that is out: the read is asked once, lands, and is asked once more",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      // The server answers a read when the test says, so nothing here rests on how long anything takes.
      const waiting: Array<() => void> = []
      const t = yield* world({ takes: Effect.callback<void>((resume) => void waiting.push(() => resume(Effect.void))) })
      const answer = Effect.sync(() => {
        const next = waiting.shift()
        assertDefined(next)
        next()
      }).pipe(Effect.andThen(settle))
      t.registry.mount(t.rows)
      yield* settle
      yield* answer
      expect([t.seen(t.rows), t.starts()]).toEqual(["server's rows 1", 1])
      // The read is asked again, and while it is out three saves answer, each putting its own answer in place.
      t.registry.refresh(t.rows)
      const shown = yield* Effect.forEach(
        ["save 1", "save 2", "save 3"],
        (save) =>
          pass("2 millis").pipe(
            Effect.andThen(
              Effect.sync(() => {
                t.registry.set(t.rows, save)
                return t.seen(t.rows)
              })
            )
          ),
        { concurrency: 1 }
      )
      expect(shown).toEqual(["save 1", "save 2", "save 3"])
      yield* settle
      // No save ended the request or started another: one is out, the one asked before the saves.
      expect([t.seen(t.rows), t.starts(), t.reads()]).toEqual(["save 3", 2, 1])
      // It lands, and the server is asked once more for what the saves left: once, not once per save. Until that
      // answer, the last save's answer stays on screen, not the older one the server gave when the request left.
      yield* answer
      expect([t.seen(t.rows), t.starts(), t.reads()]).toEqual(["save 3", 3, 2])
      yield* answer
      expect([t.seen(t.rows), t.starts(), t.reads()]).toEqual(["server's rows 3", 3, 3])
    })
  )

  it.effect(
    "an answer given after the request has landed stays, and nothing more is asked",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* world({})
      t.registry.mount(t.rows)
      yield* pass("50 millis")
      t.registry.set(t.rows, "a save's own answer")
      yield* pass("60 millis")
      expect([t.seen(t.rows), t.starts()]).toEqual(["a save's own answer", 1])
    })
  )

  it.effect(
    "a look without asking: what is held, an answer given and not yet taken, or nothing, and no request",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* world({})
      assertNone(t.rows.peek(t.registry))
      t.registry.set(t.rows, "the staged view")
      expect(t.rows.peek(t.registry)).toEqual(O.some("the staged view"))
      yield* pass("30 millis")
      expect(t.reads()).toBe(0)
      t.registry.mount(t.rows)
      yield* pass("30 millis")
      expect(t.rows.peek(t.registry)).toEqual(O.some("the staged view"))
      expect(t.reads()).toBe(0)
    })
  )
})

describe("a read let go while a screen still shows it", () => {
  it.effect(
    "asks the server at once, and is asked again by a later refresh: it is not cut off",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* world({})
      t.registry.mount(t.rows)
      yield* pass("50 millis")
      expect(t.seen(t.rows)).toBe("server's rows 1")
      t.rows.letGo(t.registry)
      yield* pass("50 millis")
      expect([t.seen(t.rows), t.reads()]).toEqual(["server's rows 2", 2])
      t.registry.refresh(t.rows)
      yield* pass("50 millis")
      expect([t.seen(t.rows), t.reads()]).toEqual(["server's rows 3", 3])
    })
  )
})

/** The server refused: the import is gone, or the person may no longer read it. */
class Gone extends S.TaggedError<Gone, { readonly brand: unique symbol }>()("Gone", {}) {}
interface GoneServerShape {
  /** The rows, or the refusal of an import that is gone. */
  readonly rows: Effect.Effect<string, Gone>
}
class GoneServer extends Context.Service<GoneServer, GoneServerShape>()(
  "@inventory/client/test/Seed.atoms.test/GoneServer"
) {}

describe("what a read shows besides the answer a screen gave", () => {
  it.effect(
    "a request that fails after an answer was given shows the failure, not the given answer",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      let asked = 0
      const layer = Layer.sync(GoneServer, () => {
        const rows: GoneServerShape["rows"] = Effect.suspend(() =>
          ++asked === 1 ? Effect.succeed("server's rows 1") : Effect.fail(Gone.make({}))
        )
        return GoneServer.of({ rows })
      })
      const api = makeApiAtoms(GoneServer)
      const rows = api.query((server) => server.rows, { keep: "Unwatched", reactivityKeys: O.none() })
      const registry = yield* registryOnTestClock({ api: layer, initialValues: [], idleTTL: O.some(50) })
      registry.mount(rows)
      yield* settle
      registry.set(rows, "a save's own answer")
      expect(registry.get(rows).pipe(AsyncResult.value, assertedValue)).toBe("a save's own answer")
      // The import was removed elsewhere: the next look is refused, and the screen is told so.
      registry.refresh(rows)
      yield* settle
      const now = registry.get(rows)
      expect([AsyncResult.isFailure(now), now.waiting, asked]).toEqual([true, false, 2])
      // Breaks when the failure falls back on the request's own last answer, which is older than the one shown.
      const behind = () => [registry.get(rows).pipe(AsyncResult.value), rows.peek(registry)]
      expect(behind()).toEqual([O.some("a save's own answer"), O.some("a save's own answer")])
      registry.refresh(rows)
      yield* settle
      expect([...behind(), asked]).toEqual([O.some("a save's own answer"), O.some("a save's own answer"), 3])
    })
  )

  it.effect(
    "a failure has the server's own answer behind it once a request answered after the given one",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      let asked = 0
      const layer = Layer.sync(GoneServer, () => {
        const rows: GoneServerShape["rows"] = Effect.suspend(() =>
          ++asked % 2 === 1 ? Effect.succeed(`server's rows ${asked}`) : Effect.fail(Gone.make({}))
        )
        return GoneServer.of({ rows })
      })
      const api = makeApiAtoms(GoneServer)
      const rows = api.query((server) => server.rows, { keep: "Unwatched", reactivityKeys: O.none() })
      const registry = yield* registryOnTestClock({ api: layer, initialValues: [], idleTTL: O.some(50) })
      registry.mount(rows)
      yield* settle
      registry.set(rows, "a save's own answer")
      const askedAgain = Effect.gen(function* () {
        registry.refresh(rows)
        yield* settle
        return registry.get(rows).pipe(AsyncResult.value, assertedValue)
      })
      const seen = [yield* askedAgain, yield* askedAgain, yield* askedAgain]
      // Breaks when a request that answers does not let go of the answer the failure before it kept.
      expect([...seen, asked]).toEqual(["a save's own answer", "server's rows 3", "server's rows 3", 4])
    })
  )

  it.effect(
    "an answer given just after a request failed stays shown, and is said once",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      let asked = 0
      const layer = Layer.sync(GoneServer, () => {
        const rows: GoneServerShape["rows"] = Effect.suspend(() =>
          ++asked === 1 ? Effect.succeed("server's rows 1") : Effect.fail(Gone.make({}))
        )
        return GoneServer.of({ rows })
      })
      const api = makeApiAtoms(GoneServer)
      const rows = api.query((server) => server.rows, { keep: "Unwatched", reactivityKeys: O.none() })
      const registry = yield* registryOnTestClock({ api: layer, initialValues: [], idleTTL: O.some(50) })
      registry.mount(rows)
      yield* settle
      const said: Array<string> = []
      const stop = registry.subscribe(rows, (now) => {
        said.push(
          `${now._tag}${now.waiting ? ", waiting" : ""}: ${registry.get(rows).pipe(AsyncResult.value, assertedValue)}`
        )
        // A save answers in the moment the request fails, before the failure is settled.
        if (AsyncResult.isFailure(now) && !now.waiting && said.length < 3) registry.set(rows, "a save's own answer")
      })
      registry.refresh(rows)
      yield* settle
      stop()
      // Breaks when the failure is put over whatever answer is there once it is settled: the save's is hidden by it.
      expect(said).toEqual(["Failure: server's rows 1", "Success: a save's own answer"])
      expect([AsyncResult.isSuccess(registry.get(rows)), rows.peek(registry), asked]).toEqual([
        true,
        O.some("a save's own answer"),
        2
      ])
    })
  )

  it.effect(
    "a new answer given lets go of the one a failure had kept",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      let asked = 0
      const layer = Layer.sync(GoneServer, () => {
        const rows: GoneServerShape["rows"] = Effect.suspend(() =>
          ++asked === 1 ? Effect.succeed("server's rows 1") : Effect.fail(Gone.make({}))
        )
        return GoneServer.of({ rows })
      })
      const api = makeApiAtoms(GoneServer)
      const rows = api.query((server) => server.rows, { keep: "Unwatched", reactivityKeys: O.none() })
      const registry = yield* registryOnTestClock({ api: layer, initialValues: [], idleTTL: O.some(50) })
      registry.mount(rows)
      yield* settle
      const kept = () =>
        A.filterMap(
          A.fromIterable(registry.getNodes().values()),
          Filter.fromPredicateOption((node) => O.filter(node.valueOption(), P.hasProperty("failedOver")))
        )
      registry.set(rows, "the first save's")
      const said: Array<string> = []
      const stop = registry.subscribe(rows, (now) => {
        said.push(`${now._tag}: ${registry.get(rows).pipe(AsyncResult.value, assertedValue)}`)
      })
      registry.refresh(rows)
      yield* settle
      stop()
      // Once as the request ends and once as the failure is settled. Breaks when the answer is kept in one write and let
      // go of in another: followers are told of the save's answer once more in between.
      expect(said).toEqual(["Success: the first save's", "Failure: the first save's"])
      expect(kept()).toMatchObject([{ given: O.none(), failedOver: { value: { answer: "the first save's" } } }])
      registry.set(rows, "the second save's")
      // Breaks when a new answer leaves the older one where a failure kept it: a large one is then held for nothing.
      expect(kept()).toMatchObject([{ given: { value: { answer: "the second save's" } }, failedOver: O.none() }])
    })
  )

  it.effect(
    "a request of a read let go that lands late leaves the answer given to the read made since",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      yield* libraryClockFaked
      const t = yield* world({ takes: "200 millis", idle: 400 })
      const leave = t.registry.mount(t.rows)
      yield* pass("200 millis")
      t.registry.set(t.rows, "given to the first")
      t.registry.refresh(t.rows)
      yield* pass("20 millis")
      expect([t.starts(), t.reads()]).toEqual([2, 1])
      leave()
      t.rows.letGo(t.registry)
      // Given to the read made since, which no screen shows: it stays until a screen takes it.
      t.registry.set(t.rows, "given to the second")
      // The first read's request lands late.
      expect(t.reads()).toBe(1)
      yield* pass("180 millis")
      expect([t.starts(), t.reads()]).toEqual([2, 2])
      // The library's clock: past the idle sweep (400 ms), which takes whatever nothing holds any more.
      yield* libraryTimePasses("1500 millis")
      expect(t.rows.peek(t.registry)).toEqual(O.some("given to the second"))
    })
  )

  it.effect(
    "an ask after a request lands and before its once more is not ended by it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* world({ takes: "20 millis" })
      t.registry.mount(t.rows)
      yield* pass("20 millis")
      t.registry.refresh(t.rows)
      yield* pass("5 millis")
      t.registry.set(t.rows, "a save's own answer")
      // The moment the request lands, a save's answer asks again: nothing is out then, so a request leaves now.
      let asked = false
      t.registry.subscribe(t.rows, (now) => {
        if (asked || now.waiting) return
        asked = true
        t.rows.askAgain(O.none())(t.registry)
      })
      yield* pass("15 millis")
      yield* pass("20 millis")
      // That request left after the save's answer was given: it is the once more, and nothing ends it.
      expect([t.seen(t.rows), t.starts(), t.reads()]).toEqual(["server's rows 3", 3, 3])
    })
  )
})

describe("a read let go after the screen left it", () => {
  it.effect(
    "is not kept again: nothing of it stays in this tab but what lives for the page",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      yield* libraryClockFaked
      const t = yield* world({ holdsRuntime: false })
      const leave = t.registry.mount(t.rows)
      yield* pass("10 millis")
      expect(t.seen(t.rows)).toBe("server's rows 1")
      // The screen leaves, and within the idle time the read is let go (the import was removed).
      leave()
      yield* pass("10 millis")
      t.rows.letGo(t.registry)
      // The library's clock, past the idle sweep (50 ms): what it showed and what asked for it are gone. Kept again,
      // they would stay for minutes.
      yield* libraryTimePasses("300 millis")
      expect(
        A.filter(A.fromIterable(t.registry.getNodes().keys()), (key) => Atom.isAtom(key) && !key.keepAlive)
      ).toEqual([])
      assertNone(t.rows.peek(t.registry))
      expect(t.reads()).toBe(1)
    })
  )
})

describe("a read two registries show for the same member", () => {
  it.effect(
    "stays readable and can be asked again in the one still showing it when the other is disposed",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* world({})
      const second = yield* registryOnTestClock({ api: t.layer, initialValues: [], idleTTL: O.some(50) })
      second.mount(t.rows)
      t.registry.mount(t.rows)
      yield* pass("50 millis")
      assertSome(t.rows.peek(second), "server's rows 1")
      t.registry.dispose()
      yield* settle
      const asked = t.reads()
      assertSome(t.rows.peek(second), "server's rows 1")
      t.rows.askAgain(second, O.none())
      yield* pass("50 millis")
      expect(t.reads()).toBe(asked + 1)
    })
  )

  it.effect(
    "keeps each registry's hold when the other's screen leaves after it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      yield* libraryClockFaked
      const t = yield* world({})
      const second = yield* registryOnTestClock({ api: t.layer, initialValues: [], idleTTL: O.some(50) })
      const leaveFirst = t.registry.mount(t.rows)
      const leaveSecond = second.mount(t.rows)
      yield* pass("10 millis")
      leaveFirst()
      leaveSecond()
      // The library's clock, past the idle sweep (50 ms) twice: once for the screens' atoms, whose leave takes each
      // registry's five-minute hold, and once for anything a hold let go of. Each hold keeps its own registry's read.
      yield* libraryTimePasses("300 millis")
      yield* libraryTimePasses("300 millis")
      assertSome(t.rows.peek(t.registry), "server's rows 1")
      assertSome(t.rows.peek(second), "server's rows 2")
      expect(t.reads()).toBe(2)
    })
  )
})

describe("asking again for an answer no older than a write", () => {
  it.effect(
    "with no request out, the server is asked now",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* world({ takes: "30 millis" })
      t.registry.mount(t.rows)
      yield* pass("30 millis")
      const sent = yield* DateTime.now
      t.rows.askAgain(t.registry, O.some(sent))
      yield* settle
      expect(t.starts()).toBe(2)
      yield* pass("30 millis")
      expect([t.seen(t.rows), t.starts()]).toEqual(["server's rows 2", 2])
    })
  )

  it.effect(
    "a request that started after the write was sent is the answer wanted: nothing more is asked",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* world({ takes: "30 millis" })
      t.registry.mount(t.rows)
      yield* pass("30 millis")
      const sent = yield* DateTime.now
      yield* pass("3 millis")
      t.registry.refresh(t.rows)
      yield* pass("3 millis")
      t.rows.askAgain(t.registry, O.some(sent))
      yield* pass("27 millis")
      yield* pass("30 millis")
      expect([t.seen(t.rows), t.starts()]).toEqual(["server's rows 2", 2])
    })
  )

  it.effect(
    "a request that started before the write was sent is left to land, then asked once more",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* world({ takes: "200 millis" })
      t.registry.mount(t.rows)
      yield* pass("200 millis")
      t.registry.refresh(t.rows)
      yield* pass("3 millis")
      const sent = yield* DateTime.now
      yield* pass("3 millis")
      t.rows.askAgain(t.registry, O.some(sent))
      t.rows.askAgain(t.registry, O.some(sent))
      yield* pass("10 millis")
      // Not ended and not started again: the one request is still out.
      expect([t.starts(), t.reads()]).toEqual([2, 1])
      yield* pass("184 millis")
      expect([t.seen(t.rows), t.starts()]).toEqual(["server's rows 2", 3])
      yield* pass("200 millis")
      expect([t.seen(t.rows), t.starts()]).toEqual(["server's rows 3", 3])
    })
  )
})

describe("an answer given on two pages at once", () => {
  it.effect(
    "is held by each page's own registry: one page giving its answer never lets the other's go",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      yield* libraryClockFaked
      const t = yield* world({})
      // Another page of the same app, beside the first (a test's second registry, or a second root).
      const other = yield* registryOnTestClock({ api: t.layer, initialValues: [], idleTTL: O.some(50) })
      t.registry.set(t.rows, "page one's view")
      other.set(t.rows, "page two's view")
      // The library's clock: nobody shows either for longer than the idle sweep (50 ms); each given answer is still
      // held where it was given.
      yield* libraryTimePasses("200 millis")
      other.mount(t.rows)
      t.registry.mount(t.rows)
      yield* settle
      expect([other.get(t.rows).pipe(AsyncResult.value, assertedValue), t.seen(t.rows), t.reads()]).toEqual([
        "page two's view",
        "page one's view",
        0
      ])
    })
  )
})

it.effect(
  "reclaims request markers when reads are repeatedly let go",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    yield* libraryClockFaked
    const t = yield* world({})
    for (const completed of A.range(1, 5)) {
      const leave = t.registry.mount(t.rows)
      yield* pass("10 millis")
      expect(t.reads()).toBe(completed)
      leave()
      t.rows.letGo(t.registry)
      yield* libraryTimePasses("200 millis")
      // What stays for the registry's life, whatever the count of reads let go: among them each query's held
      // answers given to it and its holds for reads nobody looks at (`givenHeld`, `keptIn`).
      expect(t.registry.getNodes().size).toBeLessThanOrEqual(6)
    }
  })
)
