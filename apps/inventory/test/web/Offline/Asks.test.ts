/**
 * The screens that stand in the place of a draft: which sheet to read, a draft the browser cleared, and a page that
 * stays closed.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as O from "effect/Option"
import * as R from "effect/Record"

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

const drawn = (input: { readonly asks: Question; readonly editable?: false; readonly noNewFiles?: true }) =>
  ReactDOMServer.renderToStaticMarkup(
    React.createElement(Asks, {
      answered: 0,
      asks: input.asks,
      busy: false,
      editable: input.editable !== false,
      noNewFiles: input.noNewFiles === true
    })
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

  // Breaks when the button promises a file choice that this browser no longer has.
  it("only removes the file where this browser takes no new one", () => {
    expect(buttons(drawn({ asks, noNewFiles: true }))).toEqual([
      "Read this sheet",
      "Read this sheet",
      "Remove this file"
    ])
  })

  // Breaks when a viewer can press what the page would ignore, or lets a workbook go that they cannot choose again.
  it("reads and leaves no workbook for a member who may not edit", () => {
    expect(buttons(drawn({ asks, editable: false }))).toEqual([])
  })
})

describe("a draft the browser cleared", () => {
  // Breaks when the page names no file, or claims that the server has work it never got. Breaks too when an import that
  // a colleague may have removed since is said to be there now: this browser has heard nothing of it.
  it("is named, with what the server has of it", () => {
    const lost = { draftId: "one", fileName: O.some("yard.csv"), removed: false }
    const unshared = drawn({ asks: Question.Lost({ ...lost, importId: O.none() }) })
    expect(unshared).toContain("The work on “yard.csv” is no longer on this device.")
    expect(unshared).toContain("The server has no copy of work that was not shared.")
    expect(unshared).not.toContain("<a ")
    const shared = drawn({ asks: Question.Lost({ ...lost, importId: O.some(sharedImport) }) })
    expect(shared).toContain("The online import had what was shared when this browser last heard of it.")
    expect(shared).toContain("It may have been removed since.")
    expect(shared).toContain("The server has no copy of a change that was not shared.")
    expect(shared).toMatch(/<a [^>]*href="[^"]*review"/u)
  })

  // Breaks when an import that is gone is still said to have the work: the person would throw the original file away.
  it("asks for the original file once its import was removed online", () => {
    const lost = { draftId: "one", fileName: O.some("yard.csv"), removed: true, importId: O.none() }
    const html = drawn({ asks: Question.Lost(lost) })
    expect(html).toContain("The shared import was removed online, so the server has no copy of it either.")
    expect(html).toContain("Choose the original file to start again.")
  })

  // Breaks when the person is asked for a file that this browser takes no more, or a viewer is told they can import.
  it("sends the person to the online import where this browser takes no new file", () => {
    const lost = { draftId: "one", fileName: O.some("yard.csv"), removed: false, importId: O.none() }
    const html = drawn({ asks: Question.Lost(lost), noNewFiles: true })
    expect(html).toContain("You can import the original file online.")
    expect(html).not.toContain("Choose the original file")
    const viewed = drawn({ asks: Question.Lost(lost), noNewFiles: true, editable: false })
    expect(viewed).toContain("Starting again needs the original file and edit access.")
  })

  // Breaks when a member without edit access is sent to a file choice they cannot use, or cannot leave the question.
  it("tells a viewer that a new start needs edit access, and lets them acknowledge", () => {
    const lost = { draftId: "one", fileName: O.none(), removed: false, importId: O.none() }
    const html = drawn({ asks: Question.Lost(lost), editable: false })
    expect(html).toContain("Starting again needs the original file and edit access.")
    expect(buttons(html)).toEqual(["I understand"])
  })
})

describe("a page that stays closed", () => {
  // Every reason is named here, so that a new one cannot be left without a way out unnoticed.
  const offers: Record<OfflineRefusal["reason"], ReadonlyArray<string>> = {
    Cleanup: ["Retry"],
    Storage: ["Retry"],
    OpenElsewhere: ["Retry"],
    NotUpgraded: ["Retry"],
    NotPrepared: ["Retry"],
    Unopened: ["Retry"],
    Full: ["Retry"],
    Save: ["Retry"],
    Busy: ["Retry"],
    Unanswered: ["Retry"],
    Locked: ["Check access online"],
    Expired: ["Check access online"],
    Clock: ["Check access online"],
    Changed: ["Check access online"],
    Renewed: ["Check access online"],
    Offline: ["Check access online"],
    Newer: [],
    Unprepared: [],
    Browser: [],
    Removed: []
  }

  // Breaks when a reason offers a button that cannot help, or none where one would.
  it("offers only what can open it again", () => {
    const drawnFor = R.map(offers, (_, reason) => buttons(locked(reason)))
    expect(drawnFor).toEqual(offers)
  })
})
