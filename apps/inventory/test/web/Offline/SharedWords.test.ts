/**
 * What the offline page says about each state of a shared draft, and when it offers Undo.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Struct from "effect/Struct"
import * as SecureRandom from "effect/crypto/SecureRandom"

import { RowDecision } from "@inventory/catalog-contract/Import/values/RowDecision.value"
import { UploadKeyReused } from "@inventory/catalog-contract/Staging/UploadAttempt.rejection"
import { FileProblem, fileProblem } from "@inventory/catalog-contract/Staging/values/FileProblem.value"
import { RowId } from "@inventory/catalog-contract/values/RowId.id"
import { UploadKey } from "@inventory/catalog-contract/values/UploadKey.id"
import { ChoiceDelivery } from "@inventory/catalog-domain/Delivery/values/ChoiceDelivery.value"
import type { HoldReason } from "@inventory/catalog-domain/Delivery/values/ChoiceHold.value"
import {
  ChoiceHold,
  HoldReason as Reason,
  ShownImport
} from "@inventory/catalog-domain/Delivery/values/ChoiceHold.value"
import { SharingState } from "@inventory/catalog-domain/Delivery/values/Sharing.value"
import { WithdrawnSince } from "@inventory/catalog-domain/Import/Import.rejection"
import { NotYourStep } from "@inventory/catalog-domain/Review/Review.rejection"
import type { OwnerAccess } from "@inventory/catalog-local/Draft"
import { Draft } from "@inventory/catalog-local/Draft"

import { howToShare, staysHere } from "../../../src/web/Offline/SharedWords.data.ts"
import {
  choiceLines,
  deviceDraftSentence,
  mayUndo,
  sharingSentence,
  staysOnline
} from "../../../src/web/Offline/SharedWords.rules.ts"
import { draftWith, frozen, matchSku, recordOf, sharedImport, typeQuantity } from "../support/offlineDraft.ts"

const shown = O.some(ShownImport.make({ matching: 0 }))
const unsent = ChoiceDelivery.cases.Unsent.make({})
const heldFor = (why: HoldReason) => O.some(ChoiceHold.make({ shown, why }))
const cellReads = Reason.cases.CellChanged.make({ mine: "3846", reads: O.some("3900"), by: O.some("Dana") })

/** Reads one typed quantity that stands like this: its label, its status and the reason, if it has one. */
const reads = Effect.fnUntraced(function* (input: {
  readonly delivery: ChoiceDelivery
  readonly says: ReadonlyArray<string>
}): Effect.fn.Return<void> {
  const draft = yield* draftWith({ reviewing: true, presses: [typeQuantity("3846")] })
  const lines = choiceLines({ draft, shared: recordOf({ draft, deliveries: [input.delivery] }) })
  const read = A.flatMap(lines, ({ label, word, reason }) => [label, word, ...O.toArray(reason)])
  expect(read).toEqual(input.says)
})
const press = "Quantity on hand, row 2: 3846"
const undo = `Undo of ${press}`

describe("where the draft is", () => {
  const says = (input: {
    readonly access?: OwnerAccess
    readonly noNewFiles?: boolean
    readonly paused?: boolean
    readonly sending?: boolean
    readonly state: SharingState
    readonly told?: boolean
  }) => sharingSentence({ access: "Writing", noNewFiles: false, paused: false, sending: true, told: true, ...input })
  const own = SharingState.cases.Private.make({})
  const uploading = SharingState.cases.Uploading.make({
    key: UploadKey.make(SecureRandom.uuidV4Unsafe()),
    uploadId: O.none()
  })
  const sharedNow = SharingState.cases.Shared.make({ importId: sharedImport })

  // Breaks when a file nobody chose as one to share is said to be shared later, a pause to hold its sending, or a
  // person who may not prepare this browser is told to.
  it("says that a file not chosen as one to share stays on this device", () => {
    expect(says({ state: own, told: false })).toBe(`${staysHere}${howToShare}`)
    expect(says({ state: own, told: false, paused: true })).toBe(
      `${staysHere} Changes are paused because your access changed.`
    )
  })

  // Breaks when a person is sent to turn offline access off and prepare this browser again, which the site refuses.
  it("names no new preparation where this browser takes no new file", () => {
    expect(says({ state: own, told: false, noNewFiles: true })).toBe(
      `${staysHere} It cannot be shared from here. You can import the original file online. Turning off offline access deletes this copy and its changes.`
    )
    expect(says({ state: own, told: false, noNewFiles: true, paused: true })).toBe(
      `${staysHere} Changes are paused because your access changed.`
    )
    const refused = says({
      state: SharingState.cases.Refused.make({ reason: UploadKeyReused.make({}) }),
      noNewFiles: true
    })
    expect(refused).toContain("deletes this copy and its changes. Then import online.")
    expect(refused).not.toContain("prepare")
    // Breaks when the reader's advice, which speaks of choosing here, stands beside the online import.
    const problem = FileProblem.make({
      kind: "Unreadable",
      fileName: "a.csv",
      problem: "The file is damaged.",
      todo: "Save it again and choose the file again."
    })
    const state = SharingState.cases.Refused.make({ reason: problem })
    expect(says({ state, noNewFiles: true })).toBe(
      "Not shared. The file is damaged. To use another file, turn off offline access, which deletes this copy and its changes. Then import online. If something in the file has to change, the online import says what."
    )
    expect(says({ state })).toContain("The file is damaged. Save it again and choose the file again. To use another")
  })

  // Breaks when the page says that something is on its way while nothing is sent.
  it("says that nothing is sent while this page may not send", () => {
    for (const state of [own, uploading, sharedNow]) {
      expect(says({ state, sending: false })).toContain("Nothing is sent until you are online")
      expect(says({ state })).not.toContain("Nothing is sent")
    }
  })

  // Breaks when the page says that something is on its way from a last save, or sends a person without a network to
  // make room first.
  it("says that nothing is sent from a last save, and that the network comes first", () => {
    const noRoom = " Nothing is sent until there is room on this device and you retry."
    for (const state of [own, uploading, sharedNow]) {
      expect(says({ state, access: "Reading" })).toBe(`${says({ state })}${noRoom}`)
      expect(says({ state, access: "Reading", sending: false })).toBe(says({ state, sending: false }))
    }
  })

  // Breaks when a draft that is not shared is said to be, or the pause goes unsaid.
  it("says when colleagues can see it, that it is paused, and why it was refused", () => {
    expect(says({ state: uploading })).toContain("once all of it has arrived")
    expect(says({ state: sharedNow, paused: true })).toContain("paused because your access changed")
    expect(says({ state: own, paused: true })).toContain("On this device only")
    // The import may be there already: its answer to the last piece can be lost.
    expect(says({ state: uploading, paused: true })).toBe(
      "Sending is paused because your access changed. Colleagues may already see the file."
    )
    const refused = SharingState.cases.Refused.make({ reason: UploadKeyReused.make({}) })
    expect(says({ state: refused })).toContain("nothing was shared")
    expect(says({ state: refused })).toContain("To use another file, turn off offline access")
    // A file saved before the limit came down: the page says its count and the way on.
    const tooLong = fileProblem.tooManyRows({ fileName: "items.csv", sheet: O.none(), rows: 3_001, limit: 3_000 })
    expect(says({ state: SharingState.cases.Refused.make({ reason: tooLong }) })).toContain(
      '"items.csv" has 3,001 rows. Up to 3,000 can be imported at a time. Split it into files of up to 3,000 rows and import them one after another.'
    )
  })
})

describe("what the removal of the offline work leaves online", () => {
  // Breaks when the person is not told that a file may be with colleagues, or is told so of one that never left.
  it("names the import, or that there may be one", () => {
    const uploading = SharingState.cases.Uploading.make({
      key: UploadKey.make(SecureRandom.uuidV4Unsafe()),
      uploadId: O.none()
    })
    expect(staysOnline({ state: uploading, removed: false })).toContain("Colleagues may already see the file.")
    const shared = SharingState.cases.Shared.make({ importId: sharedImport })
    expect(staysOnline({ state: shared, removed: false })).toContain("stays online")
    expect(staysOnline({ state: shared, removed: true })).toBe("")
    expect(staysOnline({ state: SharingState.cases.Private.make({}), removed: false })).toBe("")
  })
})

describe("how a choice stands", () => {
  // Breaks when an unknown outcome is said to be in the import, or a zero change to be a recorded one.
  it.effect(
    "never says that an unconfirmed choice is in the import",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const sent = yield* frozen()
      yield* reads({ delivery: unsent, says: [press, "Waiting to send"] })
      yield* reads({ delivery: ChoiceDelivery.cases.Sent.make({ sent }), says: [press, "Sent, not confirmed yet"] })
      yield* reads({
        delivery: ChoiceDelivery.cases.Accepted.make({ sent, change: 4 }),
        says: [press, "Reached the import"]
      })
      yield* reads({
        delivery: ChoiceDelivery.cases.Accepted.make({ sent, change: 0 }),
        says: [press, "Reached the import", "The import already read that way."]
      })
    })
  )

  // Breaks when a hold leaves out one of the two values, or an undo names the file's value.
  it.effect(
    "shows both values of a held choice, and what an undo puts back",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const sent = yield* frozen()
      yield* reads({
        delivery: ChoiceDelivery.cases.Unsent.make({ held: heldFor(cellReads) }),
        says: [
          press,
          "Needs a decision",
          "Dana changed this cell in the import. The import reads 3900. Yours reads 3846."
        ]
      })
      const back = Reason.cases.CellChanged.make({ mine: "3845", reads: O.some("3900"), by: O.none() })
      yield* reads({
        delivery: ChoiceDelivery.cases.TakeBackOwed.make({ sent, change: 4, held: heldFor(back) }),
        says: [
          undo,
          "Needs a decision",
          "Someone changed this cell in the import. The import reads 3900. Your undo puts back 3845, as before your choice."
        ]
      })
    })
  )

  // Breaks when "Use mine" reads as if it brought a row back that a colleague keeps out of the import.
  it.effect(
    "says that a row stays out of the import whatever value is typed on it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const decided = (decision: RowDecision) =>
        Reason.cases.RowDecided.make({
          mine: "3846",
          reads: O.some("3900"),
          by: O.some("Dana"),
          decision: O.some(decision)
        })
      const values = "Dana decided this row in the import. The import reads 3900. Yours reads 3846."
      const says = [
        [{ out: true }, `${values} The row is left out of the import. Your value does not change that.`],
        [{ stored: "Keep" }, `${values} The import keeps the item as Items has it. Your value does not change that.`],
        [{ stored: "Replace" }, values]
      ] as const
      for (const [flags, reason] of says)
        yield* reads({
          delivery: ChoiceDelivery.cases.Unsent.make({ held: heldFor(decided(RowDecision.fromFlags(flags))) }),
          says: [press, "Needs a decision", reason]
        })
    })
  )

  // Breaks when a refusal has no reason, or a choice that came too late is said to have met a confirm: an import that
  // was removed online refuses it in the same words, and the record does not say which it was.
  it.effect(
    "gives the reason of a refused choice, and claims nothing for one that came too late",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const sent = yield* frozen()
      yield* reads({
        delivery: ChoiceDelivery.cases.Refused.make({ sent, reason: WithdrawnSince.make({}) }),
        says: [
          press,
          "Refused",
          "This choice was undone before it arrived. Undo takes back your newest choice first. Undo until this one is gone, then make the later ones again."
        ]
      })
      yield* reads({
        delivery: ChoiceDelivery.cases.Dropped.make({ recorded: O.none() }),
        says: [press, "Came too late", "The import was confirmed or removed online before this choice arrived."]
      })
      yield* reads({
        delivery: ChoiceDelivery.cases.Dropped.make({ recorded: O.some({ sent, change: 4 }) }),
        says: [
          press,
          "Came too late",
          "Your choice reached the import. It was confirmed or removed online before your undo arrived."
        ]
      })
    })
  )

  // Breaks when a colleague's column is not named beside the person's, or a refused undo has no reason.
  it.effect(
    "names both columns of a held match, and why an undo was refused",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const matched = Reason.cases.ColumnsChanged.make({
        field: "sku",
        mine: O.some(0),
        fields: [{ field: "sku", device: O.some(0), shared: O.none(), by: O.some("Dana") }]
      })
      yield* reads({
        delivery: ChoiceDelivery.cases.Unsent.make({ held: heldFor(matched) }),
        says: [
          press,
          "Needs a decision",
          "Dana matched SKU to no column in the import. Yours matches SKU to column Bin X7."
        ]
      })
      const refused = Reason.cases.TakeBackRefused.make({ reason: NotYourStep.make({}) })
      yield* reads({
        delivery: ChoiceDelivery.cases.TakeBackOwed.make({ sent: yield* frozen(), change: 4, held: heldFor(refused) }),
        says: [
          undo,
          "Needs a decision",
          "The import refused your undo. The newest decision on this row is someone else’s."
        ]
      })
    })
  )

  // Breaks when an undo whose press the draft no longer lists reads "Undo of A column match".
  it.effect(
    "names a choice that the draft no longer lists, and its undo, as one phrase",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const sent = yield* frozen()
      const draft = yield* draftWith({ reviewing: true, presses: [typeQuantity("3846")] })
      const unlisted = Draft.make(Struct.assign(draft, { pending: [], redo: [] }))
      const labels = (delivery: ChoiceDelivery) =>
        A.map(
          choiceLines({ draft: unlisted, shared: recordOf({ draft, deliveries: [delivery] }) }),
          ({ label }) => label
        )
      expect(labels(ChoiceDelivery.cases.Accepted.make({ sent, change: 4 }))).toEqual(["A column match"])
      expect(labels(ChoiceDelivery.cases.TakeBackOwed.make({ sent, change: 4, held: O.none() }))).toEqual([
        "Undo of a column match"
      ])
    })
  )

  // Breaks when an undo that came too late is said to be a choice that never arrived, although the import has it.
  it.effect(
    "says that the choice reached a closed import when only its undo came too late",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const sent = yield* frozen()
      const says = [
        ["Imported", "Your choice reached the import. It was confirmed before your undo arrived."],
        ["TakenBack", "Your choice reached the import. It was confirmed and taken back before your undo arrived."],
        ["Removed", "Your choice reached the import. It was discarded before your undo arrived."]
      ] as const
      for (const [standing, reason] of says) {
        const held = heldFor(Reason.cases.ImportClosed.make({ standing }))
        yield* reads({
          delivery: ChoiceDelivery.cases.TakeBackOwed.make({ sent, change: 4, held }),
          says: [undo, "Needs a decision", reason]
        })
      }
      yield* reads({
        delivery: ChoiceDelivery.cases.Unsent.make({
          held: heldFor(Reason.cases.ImportClosed.make({ standing: "Imported" }))
        }),
        says: [press, "Needs a decision", "The import was confirmed before this choice arrived."]
      })
    })
  )

  // Breaks when the undo of a match reads as the match itself, so that "Use mine" says the opposite of what it does.
  it.effect(
    "says what the undo of a match puts back",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const sent = yield* frozen()
      const matched = Reason.cases.ColumnsChanged.make({
        field: "sku",
        mine: O.none(),
        fields: [{ field: "sku", device: O.some(0), shared: O.none(), by: O.some("Dana") }]
      })
      yield* reads({
        delivery: ChoiceDelivery.cases.TakeBackOwed.make({ sent, change: 4, held: heldFor(matched) }),
        says: [
          undo,
          "Needs a decision",
          "Dana matched SKU to no column in the import. Your undo puts SKU back to no column, as before your choice."
        ]
      })
      const lost = Reason.cases.DecisionsLost.make({
        field: "sku",
        mine: O.some(0),
        rows: [{ row: RowId.make("row-2"), field: "quantityOnHand", part: "Accept", by: O.some("Dana") }]
      })
      yield* reads({
        delivery: ChoiceDelivery.cases.TakeBackOwed.make({ sent, change: 4, held: heldFor(lost) }),
        says: [
          undo,
          "Needs a decision",
          "Your undo puts SKU back to column Bin X7, as before your choice. That would take back 1 decision in the import: Dana decided Quantity on hand on row 2."
        ]
      })
    })
  )

  // Breaks when an undone choice is said never to have arrived: the import may have refused it first.
  it.effect("says of an undone choice only that the import does not have it", () =>
    reads({ delivery: ChoiceDelivery.cases.Cancelled.make({}), says: [press, "Undone, not in the import"] })
  )

  // Breaks when the list keeps the order of the presses.
  it.effect(
    "lists the choice that needs the person before the settled one",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const sent = yield* frozen()
      const draft = yield* draftWith({ reviewing: true, presses: [matchSku, typeQuantity("3846")] })
      const deliveries = [
        ChoiceDelivery.cases.Accepted.make({ sent, change: 1 }),
        ChoiceDelivery.cases.Unsent.make({ held: heldFor(cellReads) })
      ]
      const lines = choiceLines({ draft, shared: recordOf({ draft, deliveries }) })
      expect(A.map(lines, ({ label }) => label)).toEqual([press, "SKU: column Bin X7"])
    })
  )
})

describe("what the online Review says of this device's choices", () => {
  // Breaks when a choice is said to be missing while only its undo or its answer is.
  it("claims no more than this device knows", () => {
    expect(deviceDraftSentence({ left: 1, omitted: 1 })).toEqual({
      title: "This import may still lack 1 choice or undo made on this device",
      text: "Colleagues may not see your work as you left it. The offline workspace names each one and what it waits for."
    })
    expect(deviceDraftSentence({ left: 2, omitted: 2 }).title).toContain("2 choices or undos")
  })

  // Breaks when the notice says that something is still on its way after the import was confirmed without it.
  it("says that the confirm came first once nothing is left to send", () => {
    expect(deviceDraftSentence({ left: 0, omitted: 2 })).toEqual({
      title: "2 choices or undos made on this device came too late for this import's confirm",
      text: "The offline workspace names each one."
    })
  })
})

describe("Undo", () => {
  const offers = Effect.fnUntraced(function* (input: {
    readonly reviewing: boolean
    readonly deliveries: ReadonlyArray<ChoiceDelivery>
    readonly undo: boolean
  }): Effect.fn.Return<void> {
    const draft = yield* draftWith({
      reviewing: input.reviewing,
      presses: A.map(input.deliveries, () => typeQuantity("3846"))
    })
    expect(mayUndo({ draft, shared: O.some(recordOf({ draft, deliveries: input.deliveries })) })).toBe(input.undo)
  })

  // Breaks when Undo is offered for a choice that only the online Review can take back.
  it.effect(
    "is offered until the import has the choice",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const sent = yield* frozen()
      yield* offers({ reviewing: true, deliveries: [unsent], undo: true })
      yield* offers({ reviewing: true, deliveries: [ChoiceDelivery.cases.Sent.make({ sent })], undo: true })
      yield* offers({
        reviewing: true,
        deliveries: [ChoiceDelivery.cases.Accepted.make({ sent, change: 2 })],
        undo: false
      })
      yield* offers({
        reviewing: true,
        deliveries: [ChoiceDelivery.cases.Dropped.make({ recorded: O.none() })],
        undo: false
      })
    })
  )

  // Breaks when a refused edit blocks Import for good, because the draft fell back to Match.
  it.effect(
    "reaches a refused edit on Match too, as its reason tells the person to undo it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const refused = ChoiceDelivery.cases.Refused.make({ sent: yield* frozen(), reason: WithdrawnSince.make({}) })
      yield* offers({ reviewing: false, deliveries: [refused], undo: true })
    })
  )

  // Breaks when only the newest press counts: the refused one under it could then never be undone.
  it.effect(
    "reaches a refused edit under a later one on Match",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const refused = ChoiceDelivery.cases.Refused.make({ sent: yield* frozen(), reason: WithdrawnSince.make({}) })
      yield* offers({ reviewing: false, deliveries: [refused, unsent], undo: true })
      yield* offers({ reviewing: false, deliveries: [unsent, unsent], undo: false })
    })
  )

  // Breaks when an edit can be undone on Match, where Redo is not offered for it.
  it.effect(
    "keeps an edit while the shared draft waits on Match",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      yield* offers({ reviewing: false, deliveries: [unsent], undo: false })
      const draft = yield* draftWith({ reviewing: false, presses: [typeQuantity("3846")] })
      expect(mayUndo({ draft, shared: O.none() })).toBe(true)
    })
  )
})
