/**
 * Installing the offline page from the list the build published. What would hurt if wrong: a browser that says it is
 * ready with a file missing, or one that keeps a file nobody checked.
 *
 * @packageDocumentation
 */

import { afterEach, describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as P from "effect/Predicate"
import * as Str from "effect/String"

import { vi } from "vitest"

import { ShellFile, ShellFiles } from "../../../src/web/Offline/values/ShellFiles.value.ts"

const origin = "http://127.0.0.1:4173"
const worker = `/offline-import/shell-${Str.repeat(64)("a")}.js`
const integrity = "sha256-6S2rjfxntGnI+4WJKFSfQ096oSvPLRt6cbjA+U45TA0="
const page = ShellFile.make({ path: "/offline-import/", integrity })
const script = ShellFile.make({ path: "/offline-import/assets/offline-12345678.js", integrity })

/** A browser whose site answers the list's address with `body`. What it kept and registered is in its calls. */
const browser = (body: string) => {
  const keys = vi.fn().mockResolvedValue([])
  const kept = vi.fn().mockResolvedValue(undefined)
  const addAll = vi.fn((requests: ReadonlyArray<Request>) => {
    keys.mockResolvedValue(requests)
    return kept(requests)
  })
  const names = vi.fn().mockResolvedValue([])
  const forget = vi.fn().mockResolvedValue(true)
  const open = vi.fn().mockResolvedValue({ addAll, keys })
  const register = vi.fn().mockResolvedValue({ active: { scriptURL: origin + worker, state: "activated" } })
  const fetched = vi.fn<typeof fetch>().mockResolvedValue(new Response(body))
  const location = { origin, hostname: "127.0.0.1", href: `${origin}/prepare-offline-import` }
  vi.stubEnv("MODE", "offline-rehearsal")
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
  return { addAll, open, names, forget, register, fetched }
}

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
      const list = yield* ShellFiles.FromJson.encodeEffect(ShellFiles.make({ worker, files: [page, script] }))
      const { addAll, open, register, fetched } = browser(list)
      yield* install
      expect(A.map(fetched.mock.calls, ([to]) => new Request(to).url)).toEqual([`${origin}/offline-import/files.json`])
      expect(open.mock.calls).toEqual([[worker]])
      const kept = A.flatMap(addAll.mock.calls, ([requests]) => requests)
      expect(A.map(kept, (request) => ({ path: new URL(request.url).pathname, integrity: request.integrity }))).toEqual(
        [page, script]
      )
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
