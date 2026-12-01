/**
 * The window, the navigator, the shared storage looked up once and the file database, each read as an Option. The rule
 * that would hurt if wrong: where the browser has none of them (a test, server rendering, a private window that refuses
 * its storage), the read is none and never throws into a screen.
 *
 * @packageDocumentation
 */

import { afterEach, describe, expect, it, vi } from "@effect/vitest"
import * as O from "effect/Option"

import { fileDatabase, localStore } from "@beep/browser/Storage.browser"
import { browserLocks, browserWindow, platform } from "@beep/browser/Window.browser"
import { throwInTest } from "@beep/test-throw"

afterEach(() => {
  vi.unstubAllGlobals()
})

describe("the browser's window and navigator", () => {
  it("are none where there is no browser", () => {
    vi.stubGlobal("window", undefined)
    vi.stubGlobal("navigator", undefined)
    vi.stubGlobal("indexedDB", undefined)
    expect(browserWindow()).toStrictEqual(O.none())
    expect(browserLocks()).toStrictEqual(O.none())
    expect(platform()).toStrictEqual(O.none())
    expect(fileDatabase()).toStrictEqual(O.none())
  })

  it("are what the browser gives, where it gives them", () => {
    const locks = { request: () => undefined }
    const database = { open: () => undefined }
    vi.stubGlobal("window", { name: "page" })
    vi.stubGlobal("navigator", { platform: "MacIntel", locks })
    vi.stubGlobal("indexedDB", database)
    expect(O.map(browserWindow(), (window) => window.name)).toStrictEqual(O.some("page"))
    expect(browserLocks()).toStrictEqual(O.some(locks))
    expect(platform()).toStrictEqual(O.some("MacIntel"))
    expect(fileDatabase()).toStrictEqual(O.some(database))
  })

  it("has no locks in a browser without Web Locks", () => {
    vi.stubGlobal("navigator", { platform: "Linux x86_64" })
    expect(browserLocks()).toStrictEqual(O.none())
    expect(platform()).toStrictEqual(O.some("Linux x86_64"))
  })
})

describe("the shared storage, looked up once", () => {
  it("is none where the browser refuses to hand it over, and the storage where it does", () => {
    vi.stubGlobal("window", {
      get localStorage(): Storage {
        return throwInTest(new DOMException("The operation is insecure.", "SecurityError"))
      }
    })
    expect(localStore()).toStrictEqual(O.none())
    const storage = { length: 0 }
    vi.stubGlobal("window", { localStorage: storage })
    expect(localStore()).toStrictEqual(O.some(storage))
  })
})
