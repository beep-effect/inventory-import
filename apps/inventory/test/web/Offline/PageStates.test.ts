/**
 * The offline page as it is drawn before there is a draft, after one is gone, and on a device without room.
 *
 * @packageDocumentation
 */

import { RegistryContext } from "@effect/atom-react"
import { describe, expect, it } from "@effect/vitest"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"

import * as React from "react"
import * as ReactDOMServer from "react-dom/server"
import { afterAll, vi } from "vitest"

import { SheetSummary } from "@inventory/catalog-domain/Reading/values/SheetSummary.value"

import { View, ownerAccess, questionLeft, removedOnline } from "../../../src/web/Offline/Offline.runtime.ts"
import type { Access } from "../../../src/web/Offline/Permission.browser.ts"
import { Question } from "../../../src/web/Offline/Recovery.rules.ts"
import { WorkspacePage } from "../../../src/web/Offline/WorkspacePage.component.tsx"
import { preparedRow, typed } from "../support/device.ts"
import { buttons } from "../support/markup.ts"
import { draftWith } from "../support/offlineDraft.ts"

vi.hoisted(() => {
  vi.stubGlobal("HTMLElement", class {})
  vi.stubGlobal("document", Object.assign(new EventTarget(), { cookie: "" }))
  vi.stubGlobal(
    "window",
    Object.assign(new EventTarget(), { innerWidth: 1440, location: { pathname: "/", search: "" } })
  )
})
afterAll(() => vi.unstubAllGlobals())

const page = Effect.fnUntraced(function* (input: {
  readonly state?: Partial<Pick<Extract<View, { readonly _tag: "Workspace" }>, "asks" | "draft" | "message" | "retry">>
  readonly access?: Partial<Pick<Access, "editable" | "paused" | "noNewFiles">>
  readonly removed?: true
  readonly left?: true
  /** Whether the worker could open only the last save. */
  readonly noRoom?: true
}): Effect.fn.Return<string> {
  const { row } = yield* preparedRow({ draftId: "", empty: true })
  const deadline = yield* DateTime.now
  const access = { row, deadline, editable: true, paused: false, feed: false, noNewFiles: false, ...input.access }
  const registry = AtomRegistry.make()
  registry.set(removedOnline, input.removed === true)
  registry.set(questionLeft, input.left === true)
  registry.set(ownerAccess, input.noRoom === true ? "Reading" : "Writing")
  const blank = {
    asks: O.none(),
    draft: O.none(),
    busy: false,
    message: O.none(),
    retry: O.none()
  }
  const state = View.Workspace({ access, ...blank, ...input.state })
  const element = React.createElement(WorkspacePage, { state })
  const html = ReactDOMServer.renderToStaticMarkup(React.createElement(RegistryContext, { value: registry }, element))
  registry.dispose()
  return html
})

const off = "Turn off offline access"
const cleared = (removed: boolean) =>
  O.some(Question.Lost({ draftId: "one", fileName: O.some("yard.csv"), importId: O.none(), removed }))

describe("the page of a draft the browser cleared", () => {
  // Breaks when the header says that a copy stays on this device, or speaks of sharing it, where there is none.
  it.effect(
    "says nothing of sharing or of a copy above it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const gone = yield* page({ state: { asks: cleared(true) }, removed: true })
      const unshared = yield* page({ state: { asks: cleared(false) } })
      const paused = yield* page({ state: { asks: cleared(false) }, access: { paused: true } })
      expect(gone).not.toContain("This copy stays on this device")
      expect(unshared + paused).not.toMatch(/stays on this device|[Ss]haring/u)
      expect([buttons(gone), buttons(unshared), buttons(paused)]).toEqual([
        [off, "I understand"],
        [off, "I understand"],
        [off, "I understand"]
      ])
    })
  )

  // Breaks when a screen reader is told nothing: the page changed without a press.
  it.effect(
    "is announced where the page says how a save went",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const html = yield* page({ state: { asks: cleared(false) } })
      expect(html).toMatch(/role="status"[^>]*>(?:(?!<\/div>).)*Your browser cleared this draft/u)
    })
  )
})

describe("the page before a file is chosen", () => {
  // Breaks when a pause without a draft has no way out: the file choice would stay closed until the next sign-out.
  it.effect(
    "can end a pause",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const html = yield* page({ access: { paused: true, editable: false } })
      expect(html).toContain("Changes are paused because your access changed.")
      expect(buttons(html)).toContain("Resume changes")
      const running = yield* page({})
      expect(buttons(running)).not.toContain("Resume changes")
    })
  )

  // Breaks when the keyboard is left on a button that is gone, or is moved for a person who only opened the page.
  it.effect(
    "takes the keyboard's focus only after a question was left",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const left = yield* page({ left: true })
      const opened = yield* page({})
      expect([/autofocus/iu.test(left), /autofocus/iu.test(opened)]).toEqual([true, false])
    })
  )
})

describe("the page once the site offers offline import no more", () => {
  // Breaks when a person can still choose a file that this browser takes no more, or is not told where to import it.
  it.effect(
    "has no file choice, says to import online and still lets the person turn offline access off",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const closed = yield* page({ access: { noNewFiles: true } })
      const open = yield* page({})
      expect([/type="file"/u.test(closed), /type="file"/u.test(open)]).toEqual([false, true])
      expect(closed).toContain("With edit access, you can import your file online.")
      expect(buttons(closed)).toEqual([off])
    })
  )

  // Breaks when a viewer is told that they can import, or an editor who paused is told less than another editor.
  it.effect.each([
    { who: "a viewer", access: { editable: false, paused: true } },
    { who: "an editor whose changes are paused", access: { editable: true, paused: true } }
  ])(
    "says to $who what importing online needs",
    Effect.fnUntraced(function* ({ access }): Effect.fn.Return<void> {
      const html = yield* page({ access: { ...access, noNewFiles: true } })
      expect(html).toContain("With edit access, you can import your file online.")
      expect(html).not.toMatch(/(?<!With edit access, )you can import/iu)
      expect(html).toContain("Import online")
    })
  )

  // Breaks when the page of no new files hides a workbook that was here before: nobody could finish or remove it.
  it.effect(
    "still asks which sheet of a file it already has to read",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const sheets = [SheetSummary.make({ name: "Items", position: 1, visibility: "visible", rowCount: 12 })]
      const asks = O.some(Question.Sheet({ draftId: "one", fileName: "yard.xlsx", sheets, suggested: O.none() }))
      const html = yield* page({ state: { asks }, access: { noNewFiles: true } })
      expect(buttons(html)).toEqual([off, "Read this sheet", "Remove this file"])
      expect(html).not.toContain("you can import your file online.")
    })
  )
})

describe("the page of a device without room for the last save", () => {
  // Breaks when the last save is shown as if changes could be saved, or without a way to try again.
  it.effect(
    "says that it is the last save and offers to try again",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const saved = yield* draftWith({ reviewing: false, presses: [] })
      const draft = O.some(saved)
      const html = yield* page({ noRoom: true, state: { draft } })
      expect(html).toContain("This device has no room to save. This is your last save. Free some space, then retry.")
      expect(buttons(html)).toContain("Retry")
      // Breaks when a message that stayed on the page hides it: a bare Retry would stand beside the message.
      const message = O.some("“late.csv” was not kept, because “shelf.csv” was saved first.")
      const noted = yield* page({ noRoom: true, state: { draft, message } })
      expect(noted).toContain("was saved first. This device has no room to save. This is your last save.")
      // Breaks when a browser that takes no new files has no way to try again: the sentence tells the person to.
      const closed = yield* page({ noRoom: true, state: { draft }, access: { noNewFiles: true } })
      expect(closed).toContain("This is your last save. Free some space, then retry.")
      expect(buttons(closed)).toContain("Retry")
      const roomy = yield* page({ state: { draft } })
      expect(buttons(roomy)).not.toContain("Retry")
    })
  )

  // Breaks when the draft on screen is called the last save: the cell shows a change that is not saved.
  it.effect(
    "does not call it the last save while a change waits for its retry",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const saved = yield* draftWith({ reviewing: false, presses: [] })
      const message = O.some("Not saved. Your last change is still in this tab.")
      const retry = O.some(typed({ draftId: saved.source.id }))
      const html = yield* page({ noRoom: true, state: { draft: O.some(saved), message, retry } })
      expect(html).toContain("in this tab. This device has no room to save. Free some space, then retry.")
      expect(html).not.toContain("This is your last save")
      expect(buttons(html)).toContain("Retry save")
    })
  )
})
