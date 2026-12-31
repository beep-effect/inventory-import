/**
 * The screens that stand in the place of a draft: which sheet to read, a draft the browser cleared, and a page that
 * stays closed.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as O from "effect/Option"

import * as React from "react"
import * as ReactDOMServer from "react-dom/server"
import { afterAll, vi } from "vitest"

import { SheetSummary } from "@inventory/catalog-domain/Reading/values/SheetSummary.value"

import { Asks } from "../../../src/web/Offline/Asks.component.tsx"
import { LockedWorkspace } from "../../../src/web/Offline/LockedWorkspace.component.tsx"
import { Question } from "../../../src/web/Offline/Recovery.rules.ts"
import { OfflineRefusal } from "../../../src/web/Offline/values/OfflineRefusal.value.ts"
import { buttons } from "../support/markup.ts"
import { sharedImport } from "../support/offlineDraft.ts"

vi.hoisted(() => vi.stubGlobal("HTMLElement", class {}))
afterAll(() => vi.unstubAllGlobals())

const drawn = (input: { readonly asks: Question; readonly editable?: false }) =>
  ReactDOMServer.renderToStaticMarkup(
    React.createElement(Asks, { asks: input.asks, busy: false, editable: input.editable !== false })
  )
const locked = (reason: OfflineRefusal["reason"]) =>
  ReactDOMServer.renderToStaticMarkup(
    React.createElement(LockedWorkspace, { problem: OfflineRefusal.make({ reason }), onRetry: () => undefined })
  )

describe("the sheet question", () => {
  const sheets = [
    SheetSummary.make({ name: "Items", position: 1, visibility: "visible", rowCount: 1240 }),
    SheetSummary.make({ name: "Old", position: 3, visibility: "hidden", rowCount: 1 })
  ]
  const asks = Question.Sheet({ draftId: "one", fileName: "yard.xlsx", sheets, suggested: O.some("Items") })

  // Breaks when a hidden sheet, a count of rows or the suggestion is left out: the person cannot tell the sheets apart.
  it("names each sheet with its rows, and says which one the app would read", () => {
    const html = drawn({ asks })
    expect(html).toContain("“yard.xlsx” has 2 sheets with rows. Only the one you choose is read.")
    expect(html).toContain("1,240 rows · suggested")
    expect(html).toContain("(hidden) · 1 row")
    expect(buttons(html)).toEqual(["Read this sheet", "Read this sheet", "Choose another file"])
  })

  // Breaks when a viewer can press what the page would ignore.
  it("reads no sheet for a member who may not edit", () => {
    expect(buttons(drawn({ asks, editable: false }))).toEqual(["Choose another file"])
  })
})

describe("a draft the browser cleared", () => {
  // Breaks when the page names no file, or claims that the server has work it never got.
  it("is named, with what the server has of it", () => {
    const lost = { draftId: "one", fileName: O.some("yard.csv") }
    const unshared = drawn({ asks: Question.Lost({ ...lost, importId: O.none() }) })
    expect(unshared).toContain("The work on “yard.csv” is no longer on this device.")
    expect(unshared).toContain("The server has no copy of work that was not shared.")
    expect(unshared).not.toContain("<a ")
    const shared = drawn({ asks: Question.Lost({ ...lost, importId: O.some(sharedImport) }) })
    expect(shared).toContain("The server has no copy of a change that was not shared.")
    expect(shared).toMatch(/<a [^>]*href="[^"]*review"/u)
  })
})

describe("a page that stays closed", () => {
  const retry = ["Cleanup", "Storage", "NotUpgraded", "Unopened", "Full"] as const
  const check = ["Locked", "Expired", "Clock", "Changed", "Renewed", "Offline"] as const
  const neither = ["Newer", "Unprepared", "Removed"] as const

  // Breaks when a reason offers a button that cannot help.
  it("offers only what can open it again", () => {
    expect(A.map(retry, (reason) => buttons(locked(reason)))).toEqual(A.map(retry, () => ["Retry"]))
    expect(A.map(check, (reason) => buttons(locked(reason)))).toEqual(A.map(check, () => ["Check access online"]))
    expect(A.map(neither, (reason) => buttons(locked(reason)))).toEqual(A.map(neither, () => []))
  })
})
