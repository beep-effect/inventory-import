/**
 * What the browser-wide guard does with a target attached to it: the rules it judges each target by.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as O from "effect/Option"

import {
  isGuardedTarget,
  isStartupReplacement,
  outsideGivenContexts,
  ranUnheld,
  startupRefusal
} from "../src/AttachedTarget.rules.ts"

describe("a target attached to the guard", () => {
  it("is held when it loads a document or runs a worker, and Chrome's own interface is not", () => {
    const types = ["page", "iframe", "worker", "shared_worker", "service_worker", "tab", "browser", "other"]
    expect(A.map(types, isGuardedTarget)).toEqual([true, true, true, true, true, false, false, false])
  })

  it("is the startup page to replace only while it is the named one and still blank", () => {
    const blank = { targetId: "T1", url: "about:blank" }
    expect(isStartupReplacement({ target: blank, startup: O.some("T1") })).toBe(true)
    expect(isStartupReplacement({ target: { ...blank, url: "https://app.test/" }, startup: O.some("T1") })).toBe(false)
    expect(isStartupReplacement({ target: blank, startup: O.some("T2") })).toBe(false)
    expect(isStartupReplacement({ target: blank, startup: O.none() })).toBe(false)
  })

  it("ran before the guard when a held kind did not wait to be resumed, unless it is the page replaced", () => {
    expect(ranUnheld({ waitingForDebugger: false, type: "page", replaced: false })).toBe(true)
    expect(ranUnheld({ waitingForDebugger: false, type: "service_worker", replaced: false })).toBe(true)
    expect(ranUnheld({ waitingForDebugger: true, type: "page", replaced: false })).toBe(false)
    expect(ranUnheld({ waitingForDebugger: false, type: "page", replaced: true })).toBe(false)
    expect(ranUnheld({ waitingForDebugger: false, type: "tab", replaced: false })).toBe(false)
  })

  it("is closed when a held kind sits in a context the guard was not given, or in none", () => {
    const allowed = ["A"]
    expect(outsideGivenContexts({ target: { type: "page", browserContextId: "B" }, allowed })).toBe(true)
    expect(outsideGivenContexts({ target: { type: "worker" }, allowed })).toBe(true)
    expect(outsideGivenContexts({ target: { type: "page", browserContextId: "A" }, allowed })).toBe(false)
    expect(outsideGivenContexts({ target: { type: "tab", browserContextId: "B" }, allowed })).toBe(false)
  })
})

describe("the startup page", () => {
  const blank = { url: "about:blank", navigated: false, framed: false, socketsRefused: true }
  const said = (reason: string) =>
    O.some(
      "The guard installs before any page or worker, and the browser already has page about:blank" +
        reason +
        "; it was not installed, and the browser was closed"
    )

  it("is replaced while it never navigated, framed nothing and had its sockets refused", () => {
    expect(startupRefusal(blank)).toEqual(O.none())
  })

  it("refuses the install with the first thing it did", () => {
    expect(startupRefusal({ ...blank, navigated: true, framed: true })).toEqual(said(" that navigated"))
    expect(startupRefusal({ ...blank, framed: true, socketsRefused: false })).toEqual(said(" with a child frame"))
    expect(startupRefusal({ ...blank, socketsRefused: false })).toEqual(said(" whose sockets were not refused"))
  })
})
