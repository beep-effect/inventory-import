/**
 * Installing the offline page from the list the build published. What would hurt if wrong: a browser that says it is
 * ready with a file missing, or one that keeps a file nobody checked.
 *
 * @packageDocumentation
 */

import { afterEach, describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Deferred from "effect/Deferred"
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

/** A browser call that ends as the effect does. */
const answers =
  <Answer>(work: Effect.Effect<Answer>) =>
  () =>
    Effect.runPromise(work)

/** A browser whose site answers the list's address with `body`. What it kept and registered is in its calls. */
const browser = (body: string) => {
  const held = MutableRef.make<ReadonlyArray<Request>>([])
  const keys = vi.fn(answers(Effect.sync(() => MutableRef.get(held))))
  const kept = vi.fn().mockResolvedValue(undefined)
  const addAll = vi.fn((requests: ReadonlyArray<Request>) => {
    MutableRef.update(held, A.appendAll(requests))
    return kept(requests)
  })
  const names = vi.fn().mockResolvedValue([])
  const forget = vi.fn().mockResolvedValue(true)
  const open = vi.fn().mockResolvedValue({ addAll, keys })
  const registration: Registration = {
    active: { scriptURL: origin + worker, state: "activated" },
    waiting: null,
    installing: null
  }
  const register = vi.fn().mockResolvedValue(registration)
  const fetched = vi.fn<typeof fetch>(answers(Effect.sync(() => new Response(body))))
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
  return { addAll, forget, fetched, held, names, open, register, registration }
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
      const { addAll, open, register, fetched } = browser(list)
      yield* install
      expect(A.map(fetched.mock.calls, ([to]) => new Request(to).url)).toEqual([`${origin}/offline-import/files.json`])
      expect(open.mock.calls).toEqual([[worker]])
      const kept = A.flatMap(addAll.mock.calls, ([requests]) => requests)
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
      const { addAll, open, register } = browser("<!doctype html><title>Inventory</title>")
      const refusal = yield* Effect.flip(install)
      expect(refusal).toMatchObject({ reason: "Storage" })
      expect(open).not.toHaveBeenCalled()
      expect(addAll).not.toHaveBeenCalled()
      expect(register).not.toHaveBeenCalled()
    })
  )

  // Breaks when a retry downloads the whole page again: on a slow line it might never arrive.
  it.live(
    "asks for no file that this build's cache holds already",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
      const list = yield* published
      const { addAll, held, register } = browser(list)
      MutableRef.set(held, [new Request(origin + page.path)])
      yield* install
      expect(A.map(addAll.mock.calls, ([requests]) => A.map(requests, ({ url }) => url))).toEqual([
        [origin + script.path]
      ])
      yield* install
      expect(addAll).toHaveBeenCalledTimes(1)
      expect(register).toHaveBeenCalledTimes(2)
    })
  )

  // Breaks when the download shares the short limit of the other steps: a slow line could never prepare this browser.
  it.effect(
    "gives the download longer than a minute, and not for ever",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
      const list = yield* published
      const slow = browser(list)
      const arrived = yield* Deferred.make<void>()
      const arrives = arrived.pipe(Deferred.await, answers)
      slow.addAll.mockImplementation((requests) => {
        MutableRef.set(slow.held, requests)
        return arrives()
      })
      const waiting = yield* Effect.forkChild(install)
      yield* until(() => slow.addAll.mock.calls.length === 1)
      yield* TestClock.adjust("5 minutes")
      yield* Deferred.succeed(arrived, undefined)
      yield* Fiber.join(waiting)
      expect(slow.register).toHaveBeenCalledTimes(1)
      const stuck = browser(list)
      stuck.addAll.mockImplementation(answers(Effect.never))
      const refused = yield* install.pipe(Effect.flip, Effect.forkChild)
      yield* until(() => stuck.addAll.mock.calls.length === 1)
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
