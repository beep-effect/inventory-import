/**
 * Installing the offline page from the list the build published. What would hurt if wrong: a browser that says it is
 * ready with a file missing, or one that keeps a file nobody checked.
 *
 * @packageDocumentation
 */

import { afterEach, describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Clock from "effect/Clock"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as Fiber from "effect/Fiber"
import * as MutableRef from "effect/MutableRef"
import * as P from "effect/Predicate"
import * as Result from "effect/Result"
import * as Str from "effect/String"
import * as TestClock from "effect/testing/TestClock"

import { vi } from "vitest"

import { ShellFile, ShellFiles } from "../../../src/web/Offline/values/ShellFiles.value.ts"
import { until } from "../support/root.ts"

const origin = "http://127.0.0.1:4173"
const worker = `/offline-import/shell-${Str.repeat(64)("a")}.js`
const integrity = "sha256-6S2rjfxntGnI+4WJKFSfQ096oSvPLRt6cbjA+U45TA0="
const page = ShellFile.make({ path: "/offline-import/", integrity })
const script = ShellFile.make({ path: "/offline-import/assets/offline-12345678.js", integrity })

interface Worker {
  readonly scriptURL: string
  readonly state: string
}

/** What the browser has of the offline page's workers. A test moves them on, as the browser would. */
interface Registration {
  readonly active: Worker | null
  readonly waiting: Worker | null
  readonly installing: null
}

/** A browser whose site answers the list's address with `body`. What it kept and registered is in its calls. */
const browser = (body: string) => {
  const held = MutableRef.make<ReadonlyArray<Request>>([])
  const keys = vi.fn<Cache["keys"]>().mockResolvedValue([])
  const hold = (requests: ReadonlyArray<Request>) => {
    MutableRef.update(held, A.appendAll(requests))
    keys.mockResolvedValue(MutableRef.get(held))
  }
  const kept = vi.fn<() => ReturnType<Cache["add"]>>().mockResolvedValue(undefined)
  const cutOff = vi.fn<() => ReturnType<Cache["add"]>>().mockRejectedValue(new TypeError("the network"))
  /** The files whose download the network cuts off. */
  const lost = MutableRef.make<ReadonlyArray<string>>([])
  const add = vi.fn((request: Request): ReturnType<Cache["add"]> => {
    if (A.contains(MutableRef.get(lost), new URL(request.url).pathname)) return cutOff()
    hold([request])
    return kept()
  })
  const names = vi.fn().mockResolvedValue([])
  const forget = vi.fn().mockResolvedValue(true)
  const open = vi.fn().mockResolvedValue({ add, keys })
  const registration: Registration = {
    active: { scriptURL: origin + worker, state: "activated" },
    waiting: null,
    installing: null
  }
  const register = vi.fn().mockResolvedValue(registration)
  // An answer's body is read once, and a test installs at most twice.
  const fetched = vi
    .fn<typeof fetch>()
    .mockResolvedValueOnce(new Response(body))
    .mockResolvedValueOnce(new Response(body))
  const location = { origin, href: `${origin}/prepare-offline-import` }
  vi.stubGlobal("location", location)
  vi.stubGlobal(
    "window",
    Object.assign(new EventTarget(), {
      location,
      caches: { open, keys: names, delete: forget },
      navigator: { serviceWorker: { register } }
    })
  )
  // The browser reads a path against its page. Node's own Request takes whole addresses only.
  vi.stubGlobal(
    "Request",
    class extends Request {
      constructor(input: RequestInfo | URL, init?: RequestInit) {
        super(P.isString(input) ? new URL(input, origin) : input, init)
      }
    }
  )
  vi.stubGlobal("fetch", fetched)
  return { add, forget, fetched, hold, kept, lost, names, open, register, registration }
}

/** The list as a build with one page and one script publishes it. */
const published = ShellFiles.FromJson.encodeEffect(ShellFiles.make({ worker, files: [page, script] }))

const shell = Effect.suspend(() => {
  vi.resetModules()
  return Effect.promise(() => import("../../../src/web/Offline/Shell.browser.ts"))
})

const install = shell.pipe(Effect.flatMap(({ prepareShell }) => prepareShell))

afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

describe("prepareShell", () => {
  it.live(
    "keeps each published file with its digest, then registers that build's worker",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
      const list = yield* published
      const { add, open, register, fetched } = browser(list)
      yield* install
      expect(A.map(fetched.mock.calls, ([to]) => new Request(to).url)).toEqual([`${origin}/offline-import/files.json`])
      expect(open.mock.calls).toEqual([[worker]])
      const kept = A.map(add.mock.calls, ([request]) => request)
      expect(A.map(kept, (request) => ({ path: new URL(request.url).pathname, integrity: request.integrity }))).toEqual(
        [page, script]
      )
      // A copy from the browser's own cache or from another address would not be what the site publishes now.
      expect(A.map(kept, ({ cache, redirect }) => [cache, redirect])).toEqual([
        ["no-store", "error"],
        ["no-store", "error"]
      ])
      expect(A.map(register.mock.calls, ([name]) => name)).toEqual([worker])
    })
  )

  it.live(
    "keeps and registers nothing where the site answers with its own page",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
      const { add, open, register } = browser("<!doctype html><title>Inventory</title>")
      const refusal = yield* Effect.flip(install)
      expect(refusal).toMatchObject({ reason: "Storage" })
      expect(open).not.toHaveBeenCalled()
      expect(add).not.toHaveBeenCalled()
      expect(register).not.toHaveBeenCalled()
    })
  )

  // Breaks when a retry downloads the whole page again: on a slow line it might never arrive.
  it.live(
    "asks for no file that this build's cache holds already",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
      const list = yield* published
      const { add, hold, register } = browser(list)
      hold([new Request(origin + page.path)])
      yield* install
      expect(A.map(add.mock.calls, ([{ url }]) => url)).toEqual([origin + script.path])
      yield* install
      expect(add).toHaveBeenCalledTimes(1)
      expect(register).toHaveBeenCalledTimes(2)
    })
  )

  // Breaks when the files enter the cache all at once or not at all: each lost connection would cost the whole download.
  it.live(
    "keeps what arrived before the connection was lost, and asks only for the rest",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
      const list = yield* published
      const { add, lost, register } = browser(list)
      MutableRef.set(lost, [script.path])
      const refusal = yield* Effect.flip(install)
      expect(refusal).toMatchObject({ reason: "Storage" })
      expect(register).not.toHaveBeenCalled()
      MutableRef.set(lost, [])
      add.mockClear()
      yield* install
      expect(A.map(add.mock.calls, ([{ url }]) => url)).toEqual([origin + script.path])
      expect(register).toHaveBeenCalledTimes(1)
    })
  )

  // Breaks when the download shares the short limit of the other steps: a slow line could never prepare this browser.
  it.effect(
    "gives the download longer than a minute, and not for ever",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
      const list = yield* published
      const slow = browser(list)
      const download = new WritableStream().getWriter()
      slow.kept.mockImplementation(() => download.closed)
      const waiting = yield* Effect.forkChild(install)
      yield* until(() => slow.add.mock.calls.length === 2)
      yield* TestClock.adjust("5 minutes")
      yield* Effect.promise(() => download.close())
      yield* Fiber.join(waiting)
      expect(slow.register).toHaveBeenCalledTimes(1)
      const stuck = browser(list)
      stuck.kept.mockImplementation(() => new WritableStream().getWriter().closed)
      const refused = yield* install.pipe(Effect.flip, Effect.forkChild)
      yield* until(() => stuck.add.mock.calls.length === 2)
      yield* TestClock.adjust("10 minutes")
      const refusal = yield* Fiber.join(refused)
      expect(refusal).toMatchObject({ reason: "Storage" })
      expect(stuck.register).not.toHaveBeenCalled()
    })
  )
})

describe("a new worker that an open page of the older one holds back", () => {
  const next: Worker = { scriptURL: origin + worker, state: "installed" }
  const before: Worker = { scriptURL: `${origin}/offline-import/shell-${Str.repeat(64)("b")}.js`, state: "activated" }

  /** An installation that has come as far as its worker, which waits. */
  const heldBack = Effect.gen(function* () {
    const list = yield* published
    const opened = browser(list)
    Object.assign(opened.registration, { active: before, waiting: next })
    const ended = yield* install.pipe(Effect.result, Effect.forkChild)
    yield* until(() => opened.register.mock.calls.length === 1)
    yield* TestClock.adjust("1 second")
    return { ended, registration: opened.registration }
  })

  // Breaks when the page speaks of storage: nothing the person could do about that would help.
  it.effect(
    "names the open page once it has waited for a few seconds",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
      const { ended } = yield* heldBack
      yield* TestClock.adjust("4 seconds")
      const result = yield* Fiber.join(ended)
      expect(result).toMatchObject(Result.fail({ reason: "OpenElsewhere" }))
    })
  )

  /** A tab in the background: the browser stretches each short pause of the page. */
  const inBackground = Effect.fnUntraced(function* <A, E>(program: Effect.Effect<A, E>): Effect.fn.Return<A, E> {
    const clock = yield* Clock.Clock
    const sleep: typeof clock.sleep = (pause) =>
      clock.sleep(Duration.isLessThan(pause, Duration.seconds(1)) ? Duration.seconds(61) : pause)
    return yield* Effect.provideService(program, Clock.Clock, {
      currentTimeMillisUnsafe: () => clock.currentTimeMillisUnsafe(),
      currentTimeMillis: clock.currentTimeMillis,
      currentTimeNanosUnsafe: () => clock.currentTimeNanosUnsafe(),
      currentTimeNanos: clock.currentTimeNanos,
      monotonicTimeNanosUnsafe: () => clock.monotonicTimeNanosUnsafe(),
      monotonicTimeNanos: clock.monotonicTimeNanos,
      sleep
    })
  })

  // Breaks when the limit is said to be a fault of the storage, or the looks are counted instead of the time.
  it.effect.each([
    { found: "still waits", then: {}, ends: Result.fail({ reason: "OpenElsewhere" }) },
    {
      found: "has taken over",
      then: { active: { ...next, state: "activated" }, waiting: null },
      ends: Result.succeed(worker)
    },
    {
      found: "is only being installed",
      then: { installing: next, waiting: null },
      ends: Result.fail({ reason: "Storage" })
    }
  ])(
    "is looked at once more when the time is up in a background tab: it $found",
    Effect.fnUntraced(function* ({ ends, then }): Effect.fn.Return<void, unknown> {
      const list = yield* published
      const opened = browser(list)
      Object.assign(opened.registration, { active: before, waiting: next })
      const ended = yield* inBackground(install).pipe(Effect.result, Effect.forkChild)
      yield* until(() => opened.register.mock.calls.length === 1)
      yield* TestClock.adjust("30 seconds")
      Object.assign(opened.registration, then)
      yield* TestClock.adjust("30 seconds")
      const result = yield* Fiber.join(ended)
      expect(result).toMatchObject(ends)
    })
  )

  // Breaks when the first look at a waiting worker counts: a page that is just closing would fail the update.
  it.effect(
    "goes on when the older page closes in time",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
      const { ended, registration } = yield* heldBack
      Object.assign(registration, { active: { ...next, state: "activated" }, waiting: null })
      yield* TestClock.adjust("10 seconds")
      const result = yield* Fiber.join(ended)
      expect(result).toEqual(Result.succeed(worker))
    })
  )
})

describe("forgetOlderShells", () => {
  const older = `/offline-import/shell-${Str.repeat(64)("b")}.js`

  it.live(
    "removes the copies of earlier builds and leaves this one and every other cache",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const { forget, names } = browser("")
      names.mockResolvedValue([older, worker, "another-feature"])
      const { forgetOlderShells } = yield* shell
      yield* forgetOlderShells(worker)
      expect(forget.mock.calls).toEqual([[older]])
    })
  )

  it.live(
    "does not fail the preparation when a copy cannot be removed",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const { forget, names } = browser("")
      names.mockResolvedValue([older])
      forget.mockRejectedValue(new TypeError("the storage"))
      const { forgetOlderShells } = yield* shell
      yield* forgetOlderShells(worker)
      expect(forget).toHaveBeenCalledTimes(1)
    })
  )
})
