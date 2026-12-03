/**
 * Where the browser will not keep the chosen file, saving fails quietly as `FileNotKept`, never a crash or a wait
 * without end (answer 14): an open refused at once (a private window), an upgrade that cannot make its store, an open
 * blocked by another tab, a transaction that will not start. A save given up (a Cancel) is aborted, never committed,
 * and a database handed over after the open was given up is closed. Only the current save's failure is said.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertFalse, assertTrue } from "@effect/vitest/utils"
import * as Effect from "effect/Effect"
import * as Fiber from "effect/Fiber"
import * as O from "effect/Option"

import { vi } from "vitest"

import { throwInTest } from "@beep/test-throw"

import { FileNotKept, loadFile, saveFile } from "@inventory/review/SavedProgress/SavedFile.browser"
import type { ProgressScope } from "@inventory/review/SavedProgress/SavedProgress.rules"
import { keepFailed, keeping, notKeeping } from "@inventory/review/SavedProgress/SavedProgress.rules"

const scope: ProgressScope = { organizationId: "org_prairie", memberId: "mem_dana", screen: "import" }

/** A stand-in for the browser's IndexedDB that refuses as `how` says; `seen` counts what the code did to it. */
const browserFiles = (how: {
  readonly open: "answers" | "throws" | "upgradeThrows"
  readonly transaction: "starts" | "throws"
}) => {
  const seen = { closed: 0, aborted: 0, committed: 0, upgradeAborted: 0 }
  const transaction = {
    oncomplete: (): void => undefined,
    onerror: (): void => undefined,
    onabort: (): void => undefined,
    abort: () => {
      seen.aborted += 1
    },
    objectStore: () => ({
      put: (_value: unknown, key: string) => ({ result: key }),
      get: () => ({ result: undefined })
    })
  }
  const db = {
    close: () => {
      seen.closed += 1
    },
    createObjectStore: () =>
      how.open === "upgradeThrows" ? throwInTest(new DOMException("Disk is full", "QuotaExceededError")) : undefined,
    transaction: () =>
      how.transaction === "throws"
        ? throwInTest(new DOMException("The database is closing", "InvalidStateError"))
        : transaction
  }
  const request = {
    result: db,
    transaction: {
      abort: () => {
        seen.upgradeAborted += 1
      }
    },
    onupgradeneeded: (): void => undefined,
    onblocked: (): void => undefined,
    onsuccess: (): void => undefined,
    onerror: (): void => undefined
  }
  const factory = {
    open: () =>
      how.open === "throws" ? throwInTest(new DOMException("Storage is turned off", "SecurityError")) : request
  }
  // Committing a transaction runs what the code listens to, as the browser would.
  const commit = () => {
    seen.committed += 1
    transaction.oncomplete()
  }
  return { factory, request, transaction, seen, commit }
}

describe("saving where the browser will not keep the file (answer 14)", () => {
  it.effect(
    "an open the browser refuses at once is FileNotKept, not a crash",
    Effect.fnUntraced(
      function* (): Effect.fn.Return<void, O.Option<File>> {
        const files = browserFiles({ open: "throws", transaction: "starts" })
        vi.stubGlobal("indexedDB", files.factory)
        const failure = yield* Effect.flip(loadFile(scope))
        expect(failure).toEqual(FileNotKept.make())
      },
      Effect.ensuring(Effect.sync(() => vi.unstubAllGlobals()))
    )
  )

  it.effect(
    "an upgrade that cannot make its store is aborted and FileNotKept",
    Effect.fnUntraced(
      function* (): Effect.fn.Return<void, O.Option<File>> {
        const files = browserFiles({ open: "upgradeThrows", transaction: "starts" })
        vi.stubGlobal("indexedDB", files.factory)
        const fiber = yield* Effect.forkChild(loadFile(scope), { startImmediately: true })
        files.request.onupgradeneeded()
        const failure = yield* fiber.pipe(Fiber.join, Effect.flip)
        expect(failure).toEqual(FileNotKept.make())
        expect(files.seen.upgradeAborted).toBe(1)
      },
      Effect.ensuring(Effect.sync(() => vi.unstubAllGlobals()))
    )
  )

  it.effect(
    "a transaction the browser will not start is FileNotKept, and the database is closed",
    Effect.fnUntraced(
      function* (): Effect.fn.Return<void, O.Option<File>> {
        const files = browserFiles({ open: "answers", transaction: "throws" })
        vi.stubGlobal("indexedDB", files.factory)
        const fiber = yield* Effect.forkChild(loadFile(scope), { startImmediately: true })
        files.request.onsuccess()
        const failure = yield* fiber.pipe(Fiber.join, Effect.flip)
        expect(failure).toEqual(FileNotKept.make())
        expect(files.seen.closed).toBe(1)
      },
      Effect.ensuring(Effect.sync(() => vi.unstubAllGlobals()))
    )
  )

  it.effect(
    "an open blocked by another tab is FileNotKept at once, and a database handed over later is closed",
    Effect.fnUntraced(
      function* (): Effect.fn.Return<void, O.Option<File>> {
        const files = browserFiles({ open: "answers", transaction: "starts" })
        vi.stubGlobal("indexedDB", files.factory)
        const fiber = yield* Effect.forkChild(loadFile(scope), { startImmediately: true })
        files.request.onblocked()
        const failure = yield* fiber.pipe(Fiber.join, Effect.flip)
        expect(failure).toEqual(FileNotKept.make())
        expect(files.seen.closed).toBe(0)
        files.request.onsuccess()
        expect(files.seen.closed).toBe(1)
      },
      Effect.ensuring(Effect.sync(() => vi.unstubAllGlobals()))
    )
  )

  it.effect(
    "an open given up while it waits ends at once, and a database handed over later is closed",
    Effect.fnUntraced(
      function* (): Effect.fn.Return<void> {
        const files = browserFiles({ open: "answers", transaction: "starts" })
        vi.stubGlobal("indexedDB", files.factory)
        const fiber = yield* Effect.forkChild(loadFile(scope), { startImmediately: true })
        yield* Fiber.interrupt(fiber)
        files.request.onsuccess()
        expect(files.seen.closed).toBe(1)
      },
      Effect.ensuring(Effect.sync(() => vi.unstubAllGlobals()))
    )
  )

  it.effect(
    "a save given up before its transaction completes is aborted, never committed",
    Effect.fnUntraced(
      function* (): Effect.fn.Return<void> {
        const files = browserFiles({ open: "answers", transaction: "starts" })
        vi.stubGlobal("indexedDB", files.factory)
        const fiber = yield* Effect.forkChild(saveFile(scope, new File(["held"], "items.csv")), {
          startImmediately: true
        })
        files.request.onsuccess()
        yield* Fiber.interrupt(fiber)
        expect(files.seen.aborted).toBe(1)
        expect(files.seen.closed).toBe(1)
        // The browser no longer reaches the code: a completion after the abort is not listened to.
        expect(files.transaction.oncomplete).toBeNull()
      },
      Effect.ensuring(Effect.sync(() => vi.unstubAllGlobals()))
    )
  )

  it.effect(
    "a save that completes is not aborted",
    Effect.fnUntraced(
      function* (): Effect.fn.Return<void, FileNotKept> {
        const files = browserFiles({ open: "answers", transaction: "starts" })
        vi.stubGlobal("indexedDB", files.factory)
        const fiber = yield* Effect.forkChild(saveFile(scope, new File(["kept"], "items.csv")), {
          startImmediately: true
        })
        files.request.onsuccess()
        files.commit()
        yield* Fiber.join(fiber)
        expect(files.seen).toEqual({ closed: 1, aborted: 0, committed: 1, upgradeAborted: 0 })
      },
      Effect.ensuring(Effect.sync(() => vi.unstubAllGlobals()))
    )
  )
})

describe("only the current save's failure is said (answer 14)", () => {
  it("a failure of a save replaced by another, or let go, says nothing", () => {
    const first = Symbol("first")
    const second = Symbol("second")
    const replaced = keeping(second)
    expect(keepFailed(first)(replaced)).toBe(replaced)
    assertFalse(keepFailed(first)(notKeeping).notKept)
    assertTrue(keepFailed(second)(replaced).notKept)
  })
})
