/**
 * The offline page as it is drawn for a shared draft: the held and refused choices, the pause, and a press that did
 * nothing.
 *
 * @packageDocumentation
 */

import { RegistryContext } from "@effect/atom-react"
import { describe, expect, it } from "@effect/vitest"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"

import * as React from "react"
import * as ReactDOMServer from "react-dom/server"
import { afterAll, vi } from "vitest"

import { ChoiceDelivery } from "@inventory/catalog-domain/Delivery/values/ChoiceDelivery.value"
import { ChoiceHold, HoldReason, ShownImport } from "@inventory/catalog-domain/Delivery/values/ChoiceHold.value"
import { WithdrawnSince } from "@inventory/catalog-domain/Import/Import.rejection"
import type { KeptBecause } from "@inventory/catalog-local/Draft"

import {
  View,
  kept,
  outcome,
  ownerAccess,
  removedOnline,
  sending,
  sharing
} from "../../../src/web/Offline/Offline.runtime.ts"
import type { Access } from "../../../src/web/Offline/Permission.browser.ts"
import { omittedLines, storedResult } from "../../../src/web/Offline/SharedOutcome.rules.ts"
import { WorkspacePage } from "../../../src/web/Offline/WorkspacePage.component.tsx"
import { confirmedImport } from "../support/confirmedImport.ts"
import { preparedRow } from "../support/device.ts"
import { buttons } from "../support/markup.ts"
import { draftWith, frozen, recordOf, typeQuantity } from "../support/offlineDraft.ts"

vi.hoisted(() => {
  vi.stubGlobal("HTMLElement", class {})
  vi.stubGlobal("document", Object.assign(new EventTarget(), { cookie: "" }))
  vi.stubGlobal(
    "window",
    Object.assign(new EventTarget(), { innerWidth: 1440, location: { pathname: "/", search: "" } })
  )
})
afterAll(() => vi.unstubAllGlobals())

/** The page of a draft with one typed quantity that stands like this. */
const drawn = Effect.fnUntraced(function* (input: {
  readonly delivery: ChoiceDelivery
  readonly access?: Partial<Pick<Access, "editable" | "paused" | "noNewFiles">>
  readonly kept?: KeptBecause
  /** Whether a colleague confirmed the import, and whether the copy here is gone since. */
  readonly confirmed?: "Copy here" | "Copy gone"
  /** Whether the server said that the import is gone. */
  readonly removed?: boolean
  /** Whether the worker could open only the last save. */
  readonly noRoom?: boolean
}): Effect.fn.Return<string> {
  const draft = yield* draftWith({ reviewing: true, presses: [typeQuantity("3846")] })
  const { row } = yield* preparedRow({ draftId: draft.source.id })
  const deadline = yield* DateTime.now
  const access = { row, deadline, editable: true, paused: false, feed: false, noNewFiles: false, ...input.access }
  const registry = AtomRegistry.make()
  const shared = recordOf({ draft, deliveries: [input.delivery] })
  const gone = input.confirmed === "Copy gone"
  registry.set(
    sharing,
    O.liftPredicate(shared, () => !gone)
  )
  const view = O.liftPredicate(confirmedImport({ stored: true, status: "Imported" }), () =>
    P.isNotUndefined(input.confirmed)
  )
  registry.set(
    outcome,
    view.pipe(
      O.bindTo("view"),
      O.bind("result", ({ view }) => storedResult(view)),
      O.map((read) => ({ ...read, omitted: omittedLines({ draft, shared }), gone }))
    )
  )
  registry.set(sending, true)
  registry.set(ownerAccess, input.noRoom === true ? "Reading" : "Writing")
  registry.set(removedOnline, input.removed === true)
  registry.set(kept, O.fromUndefinedOr(input.kept))
  const state = View.Workspace({
    access,
    draft: O.liftPredicate(draft, () => !gone),
    asks: O.none(),
    lastSaveOnly: false,
    busy: false,
    message: O.none(),
    retry: O.none()
  })
  const page = React.createElement(WorkspacePage, { state })
  const html = ReactDOMServer.renderToStaticMarkup(React.createElement(RegistryContext, { value: registry }, page))
  registry.dispose()
  return html
})

const off = "Turn off offline access"
const unsent = ChoiceDelivery.cases.Unsent.make({})
const changedBy = (shown: ChoiceHold["shown"]) => {
  const why = HoldReason.cases.CellChanged.make({ mine: "3846", reads: O.some("3900"), by: O.some("Dana") })
  return O.some(ChoiceHold.make({ shown, why }))
}
const held = changedBy(O.some(ShownImport.make({ matching: 0 })))
const answerable = ChoiceDelivery.cases.Unsent.make({ held })

describe("a confirmed import whose copy is gone", () => {
  // Breaks when the page of a browser that takes no new file asks for one, above or below the Result.
  it.effect(
    "names the online import where this browser takes no new file",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const closed = yield* drawn({ delivery: unsent, confirmed: "Copy gone", access: { noNewFiles: true } })
      expect(closed).toContain("The copy on this device is gone. With edit access, you can import another file online.")
      expect(closed).not.toMatch(/choose another file/iu)
      const open = yield* drawn({ delivery: unsent, confirmed: "Copy gone" })
      expect(open).toContain("The copy on this device is gone. With edit access, you can choose another file.")
    })
  )
})

describe("a choice held against a colleague's", () => {
  // Breaks when one of the two answers is missing, or one of the two values.
  it.effect(
    "shows both values and both answers",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const html = yield* drawn({ delivery: answerable })
      expect(html).toContain("The import reads 3900. Yours reads 3846.")
      expect(buttons(html)).toEqual([off, "Use mine", "Use theirs", "Undo"])
    })
  )

  // Breaks when "Use mine" is offered where the import takes no choice at all: the press would do nothing.
  it.effect(
    "offers only theirs where the import takes no choice",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const html = yield* drawn({ delivery: ChoiceDelivery.cases.Unsent.make({ held: changedBy(O.none()) }) })
      expect(buttons(html)).toEqual([off, "Use theirs", "Undo"])
    })
  )

  // Breaks when the buttons of a held undo name the value it takes away as the one they write.
  it.effect(
    "names an undo as one on both answers",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const owed = ChoiceDelivery.cases.TakeBackOwed.make({ sent: yield* frozen(), change: 4, held })
      const html = yield* drawn({ delivery: owed })
      expect(html).toContain('aria-label="Use mine for Undo of Quantity on hand, row 2: 3846"')
      expect(html).toContain('aria-label="Use theirs for Undo of Quantity on hand, row 2: 3846"')
    })
  )

  // Breaks when a member who may not edit can still answer for the draft.
  it.effect(
    "cannot be answered while the draft is read only",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const html = yield* drawn({
        delivery: answerable,
        access: { editable: false, paused: true }
      })
      expect(html).toContain("Yours reads 3846.")
      expect(buttons(html)).toEqual(["Resume sharing", off])
    })
  )
})

describe("the page of a shared draft", () => {
  // Breaks when a person who may only read is promised a file choice that the page will not give them.
  it.effect(
    "promises another file only with edit access",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const html = yield* drawn({ delivery: unsent, access: { editable: false } })
      expect(html).toContain("With edit access, you can choose another file here once this import is confirmed")
      expect(html).not.toContain("You can choose another file here")
    })
  )

  // Breaks when the pause has no reason or no way out, or the page claims that it still sends.
  it.effect(
    "says why sending is paused and offers to resume",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const html = yield* drawn({ delivery: unsent, access: { editable: false, paused: true } })
      expect(html).toContain("Sending is paused because your access changed.")
      expect(html).toContain("Read only")
      expect(buttons(html)).toContain("Resume sharing")
    })
  )

  // Breaks when a page whose worker has no room to write still says that it sends.
  it.effect(
    "says that nothing is sent from a last save",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const sentence = "Nothing is sent until there is room on this device and you retry."
      const full = yield* drawn({ delivery: unsent, noRoom: true })
      const roomy = yield* drawn({ delivery: unsent })
      expect(full).toContain(sentence)
      expect(roomy).not.toContain(sentence)
    })
  )

  // Breaks when a refused choice has no reason, or its Undo is taken away.
  it.effect(
    "gives the reason of a refused choice, which Undo still reaches",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const refused = ChoiceDelivery.cases.Refused.make({ sent: yield* frozen(), reason: WithdrawnSince.make({}) })
      const html = yield* drawn({ delivery: refused })
      expect(html).toContain("This choice was undone before it arrived.")
      expect(html).toContain("1 choice without an answer from the import")
      expect(buttons(html)).toEqual([off, "Undo"])
    })
  )

  // Breaks when Undo stays on for a choice the import has, or the page keeps quiet about a press that did nothing.
  it.effect(
    "sends the person to the online Review for a choice the import has",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const accepted = ChoiceDelivery.cases.Accepted.make({ sent: yield* frozen(), change: 2 })
      const html = yield* drawn({ delivery: accepted, kept: "AlreadyShared" })
      expect(html).toContain("This choice is already shared. Take it back in the online Review.")
      expect(html).toMatch(/<a [^>]*href="[^"]*review"/u)
      expect(buttons(html)).toEqual([off])
    })
  )
})

describe("the page of an import that was removed online", () => {
  // Breaks when the page still says that the import is shared, links to it, or promises another file once it is confirmed.
  it.effect(
    "says so and no longer leads to it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const html = yield* drawn({ delivery: unsent, removed: true })
      expect(html).toContain(
        "The shared import was removed online. This copy stays on this device until you turn off offline access or sign out."
      )
      expect(html).not.toContain("Shared with colleagues")
      expect(html).not.toContain("Open the online Review")
      expect(html).not.toContain("once this import is confirmed")
      expect(html).toContain("Quantity on hand, row 2: 3846")
    })
  )

  // Breaks when a paused draft cannot be changed again, or its button promises to share.
  it.effect(
    "still lets the person resume their changes",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const html = yield* drawn({ delivery: unsent, removed: true, access: { editable: false, paused: true } })
      expect(html).toContain("Changes are paused because your access changed.")
      expect(buttons(html)).toEqual(["Resume changes", off])
    })
  )
})

describe("the page of an import that a colleague confirmed first", () => {
  const tooLate = ChoiceDelivery.cases.Dropped.make({ recorded: O.none() })

  // Breaks when the stored Result is not shown, or hides the choice it lacks.
  it.effect(
    "shows the stored Result and names the choice it lacks",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const html = yield* drawn({ delivery: tooLate, confirmed: "Copy here" })
      expect(html).toContain("Lee Marsh")
      expect(html).toContain("This import lacks 1 choice or undo made on this device:")
      expect(html).toMatch(/Quantity on hand, row 2: 3846<\/span>[^]*It came after the import was confirmed\./u)
      expect(html).not.toContain("The copy on this device is gone.")
    })
  )

  // Breaks when a choice nobody was asked about is said to have waited for the person's decision.
  it.effect(
    "tells a choice that was never sent from one that waited for an answer",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const closed = ChoiceHold.make({
        shown: O.none(),
        why: HoldReason.cases.ImportClosed.make({ standing: "Imported" })
      })
      const late = ChoiceDelivery.cases.Unsent.make({ held: O.some(closed) })
      const unread = yield* drawn({ delivery: late, confirmed: "Copy gone" })
      expect(unread).toContain("It was not sent before the import was confirmed.")
      const asked = yield* drawn({ delivery: answerable, confirmed: "Copy gone" })
      expect(asked).toContain("It was waiting for your decision when the import was confirmed.")
    })
  )

  // Breaks when the page says the copy goes while it stays.
  it.effect(
    "says why the copy stays for a viewer and for a choice without an answer",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const viewer = yield* drawn({ delivery: tooLate, confirmed: "Copy here", access: { editable: false } })
      expect(viewer).toContain("The copy stays on this device while your access is read only.")
      const sent = ChoiceDelivery.cases.Sent.make({ sent: yield* frozen() })
      const uncertain = yield* drawn({ delivery: sent, confirmed: "Copy here" })
      expect(uncertain).toContain("The copy stays on this device until the import has answered every choice.")
    })
  )

  // Breaks when the missing choices go with the copy, or no other file can be chosen.
  it.effect(
    "still names the choice and offers another file once the copy is gone",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const html = yield* drawn({ delivery: tooLate, confirmed: "Copy gone" })
      expect(html).toContain("The copy on this device is gone. With edit access, you can choose another file.")
      expect(html).toContain("Quantity on hand, row 2: 3846")
      expect(html).toContain('type="file"')
    })
  )
})
