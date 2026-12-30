/**
 * What the person's presses do to a draft that is shared, saved in the browser's own database: an Undo by how far the
 * choice has come, a pause, an answer to a hold and letting the draft go.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertNone, assertSome } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as HashMap from "effect/HashMap"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Digest from "effect/crypto/Digest"
import * as SecureRandom from "effect/crypto/SecureRandom"

import { sql } from "drizzle-orm"

import { Database } from "@beep/pglite/Database"

import { Draft, SharingCommand } from "@inventory/catalog-local/Draft"

import { DeliveryServer } from "../src/internal/draftDeliveryMemory.ts"
import { InventoryReplica } from "../src/internal/inventoryReplica.ts"
import { privateDraft } from "../src/internal/privateDraft.ts"
import { privatePiece } from "../src/internal/privatePiece.ts"
import { privatePress } from "../src/internal/privatePress.ts"
import { sharedChoice } from "../src/internal/sharedChoice.ts"
import { copiedSku, copies } from "./copiedInventory.ts"
import { colleagueTypes, confirmedAndReopened, lostReply, row } from "./deliveredDraft.ts"
import { draftId, runDraft } from "./savedDraft.ts"
import type { Device, Failure } from "./sharedDevice.ts"
import {
  choicesNow,
  device,
  draftNow,
  holds,
  inImport,
  letsGo,
  onDevice,
  pauses,
  reads,
  redoes,
  resumes,
  sends,
  shares,
  sharingNow,
  stages,
  types,
  undoes
} from "./sharedDevice.ts"

const settled = { kind: "Rested", why: "Settled" }
const paused = { kind: "Rested", why: "Paused" }

/** A shared draft whose file the import has. */
const shared = Effect.gen(function* (): Effect.fn.Return<void, Failure, Device> {
  yield* stages()
  yield* shares
  yield* sends([]).pipe(Effect.map(reads(settled)))
})

/** The presses in force and the ones Redo would bring back, by id. */
const history = Effect.map(draftNow, ({ pending, redo }) => ({
  pending: A.map(pending, ({ id }) => id),
  redo: A.map(redo, ({ id }) => id)
}))

describe("starting to share", () => {
  // Breaks when an undone press is shared with the others, or when sharing again starts from nothing.
  it.effect("makes a choice of every press in force, once", () =>
    onDevice(
      Effect.gen(function* () {
        yield* stages()
        const first = yield* types({ field: "name", value: "Walnut" })
        yield* types({ field: "unitCost", value: "40" })
        yield* undoes()
        assertNone((yield* device).sharing)
        yield* shares
        yield* choicesNow.pipe(Effect.map(reads([[first, "Unsent"]])))
        yield* sends([]).pipe(Effect.map(reads(settled)))
        const before = yield* sharingNow
        yield* shares
        yield* sharingNow.pipe(Effect.map(reads(before)))
        yield* inImport.pipe(Effect.map(reads([{ [row]: { name: "Walnut" } }])))
      })
    )
  )

  // Breaks when a decision that names another draft reaches the one the device holds.
  it.effect("refuses a decision about a draft that is not on the device", () =>
    onDevice(
      Effect.gen(function* () {
        yield* stages()
        const other = SharingCommand.cases.Share.make({ id: SecureRandom.uuidV4Unsafe() })
        yield* Effect.isFailure(runDraft(other)).pipe(Effect.map(reads(true)))
        assertNone((yield* device).sharing)
      })
    )
  )

  // Breaks when a press on a private draft makes a record, or a pause of one is said to have been saved.
  it.effect("leaves a private draft without a record", () =>
    onDevice(
      Effect.gen(function* () {
        yield* stages()
        yield* types({ field: "name", value: "Walnut" })
        assertSome((yield* pauses).kept, "NotShared")
        assertSome((yield* letsGo).kept, "NotShared")
        const { draft, sharing } = yield* device
        assertNone(sharing)
        assertSome(
          O.map(draft, ({ pending }) => pending.length),
          1
        )
      })
    )
  )
})

describe("Undo", () => {
  // Breaks when the Undo of a choice that never left asks the server anything, or Redo makes another choice of it. Each
  // delivery is a new worker's, which knows only what is saved. The last one finds nothing left to send.
  it.effect("takes a choice that was never sent back on the device alone, and Redo restores it", () =>
    onDevice(
      Effect.gen(function* () {
        yield* shared
        const id = yield* types({ field: "name", value: "Walnut" })
        yield* undoes()
        yield* choicesNow.pipe(Effect.map(reads([])))
        yield* sends([]).pipe(Effect.map(reads(settled)))
        const { heard, withdrawn } = yield* (yield* DeliveryServer).state
        expect(heard).toEqual([])
        expect(HashMap.size(withdrawn)).toBe(0)
        yield* redoes()
        yield* choicesNow.pipe(Effect.map(reads([[id, "Unsent"]])))
        yield* sends([]).pipe(Effect.map(reads(settled)))
        const once = yield* (yield* DeliveryServer).state
        expect(once.accepted).toEqual([id])
        yield* sends([]).pipe(Effect.map(reads(settled)))
        const later = yield* (yield* DeliveryServer).state
        expect(later.heard).toEqual(once.heard)
        yield* inImport.pipe(Effect.map(reads([{ [row]: { name: "Walnut" } }])))
      })
    )
  )

  // Breaks when the delivery is kept with the presses, or its content goes with the presses a new edit deletes.
  it.effect("still settles an uncertain choice after the person has typed something else", () =>
    onDevice(
      Effect.gen(function* () {
        yield* shared
        const first = yield* types({ field: "name", value: "Walnut" })
        yield* sends(lostReply)
        yield* choicesNow.pipe(Effect.map(reads([[first, "Sent"]])))
        yield* undoes()
        const second = yield* types({ field: "unitCost", value: "40" })
        yield* history.pipe(Effect.map(reads({ pending: [second], redo: [] })))
        yield* choicesNow.pipe(
          Effect.map(
            reads([
              [first, "Cancelling"],
              [second, "Unsent"]
            ])
          )
        )
        yield* sends([]).pipe(Effect.map(reads(settled)))
        yield* choicesNow.pipe(
          Effect.map(
            reads([
              [first, "TakenBack"],
              [second, "Accepted"]
            ])
          )
        )
        yield* inImport.pipe(Effect.map(reads([{ [row]: { unitCost: "40" } }])))
      })
    )
  )

  // Breaks when Redo brings an uncertain choice back under the id that is being withdrawn.
  it.effect("gives a withdrawn choice a new id when Redo brings it back", () =>
    onDevice(
      Effect.gen(function* () {
        yield* shared
        const first = yield* types({ field: "name", value: "Walnut" })
        yield* sends(["Answered", "LostRequest"])
        yield* undoes()
        yield* redoes()
        const { pending, redo } = yield* history
        expect(redo).toEqual([])
        expect(pending).toHaveLength(1)
        expect(pending).not.toEqual([first])
        yield* sends([]).pipe(Effect.map(reads(settled)))
        const { accepted } = yield* (yield* DeliveryServer).state
        expect(accepted).toEqual(pending)
        yield* inImport.pipe(Effect.map(reads([{ [row]: { name: "Walnut" } }])))
      })
    )
  )

  // Breaks when the device takes a choice off its screen that the import has.
  it.effect("changes nothing for a choice the import has, and says so", () =>
    onDevice(
      Effect.gen(function* () {
        yield* shared
        yield* types({ field: "name", value: "Walnut" })
        yield* sends([])
        const before = yield* device
        const { kept, ...after } = yield* undoes()
        assertSome(kept, "AlreadyShared")
        expect(after).toEqual({ draft: before.draft, sharing: before.sharing })
        yield* sends([]).pipe(Effect.map(reads(settled)))
        yield* inImport.pipe(Effect.map(reads([{ [row]: { name: "Walnut" } }])))
      })
    )
  )

  // Breaks when the person is sent to the shared review for an Undo that it does not have.
  it.effect("says that the import read that way already when it recorded nothing", () =>
    onDevice(
      Effect.gen(function* () {
        yield* shared
        yield* colleagueTypes({ field: "name", value: "Walnut" })
        yield* types({ field: "name", value: "Walnut" })
        yield* sends([]).pipe(Effect.map(reads(settled)))
        const before = yield* device
        const { kept, ...after } = yield* undoes()
        assertSome(kept, "AlreadySo")
        expect(after).toEqual({ draft: before.draft, sharing: before.sharing })
        yield* inImport.pipe(Effect.map(reads([{ [row]: { name: "Walnut" } }])))
      })
    )
  )
})

describe("a pause", () => {
  // Breaks when the pause is not saved, or a press ends it.
  it.effect("sends nothing until the person resumes", () =>
    onDevice(
      Effect.gen(function* () {
        yield* stages()
        yield* shares
        yield* pauses
        yield* types({ field: "name", value: "Walnut" })
        yield* sends([]).pipe(Effect.map(reads(paused)))
        const { attempts } = yield* (yield* DeliveryServer).state
        expect(HashMap.size(attempts)).toBe(0)
        yield* resumes
        yield* sends([]).pipe(Effect.map(reads(settled)))
        yield* inImport.pipe(Effect.map(reads([{ [row]: { name: "Walnut" } }])))
      })
    )
  )

  // Breaks when a role that is too low is asked for again by a later worker or by a new edit.
  it.effect("follows a refused role and outlives the worker that met it", () =>
    onDevice(
      Effect.gen(function* () {
        yield* shared
        yield* types({ field: "name", value: "Walnut" })
        yield* sends(["Answered", "NotPermitted"]).pipe(Effect.map(reads(paused)))
        yield* types({ field: "unitCost", value: "40" })
        yield* sends([]).pipe(Effect.map(reads(paused)))
        expect((yield* (yield* DeliveryServer).state).heard).toEqual([])
        yield* resumes
        yield* sends([]).pipe(Effect.map(reads(settled)))
      })
    )
  )
})

describe("an answer to a hold", () => {
  const held = Effect.gen(function* () {
    yield* shared
    yield* types({ field: "name", value: "Walnut" })
    yield* colleagueTypes({ field: "name", value: "Birch" })
    return yield* holds()
  })

  // Breaks when Use mine lets a choice pass a hold the person was not shown.
  it.effect("lets mine pass what was on the screen, and nothing newer", () =>
    onDevice(
      Effect.gen(function* () {
        const { choice, hold } = yield* held
        yield* colleagueTypes({ field: "name", value: "Cherry" })
        const newer = yield* holds()
        const mine = { id: draftId, choice }
        const before = yield* sharingNow
        yield* runDraft(SharingCommand.cases.UseMine.make({ ...mine, hold }))
        yield* sharingNow.pipe(Effect.map(reads(before)))
        expect((yield* holds()).hold).toEqual(newer.hold)
        yield* runDraft(SharingCommand.cases.UseMine.make({ ...mine, hold: newer.hold }))
        yield* sends([]).pipe(Effect.map(reads(settled)))
        yield* inImport.pipe(Effect.map(reads([{ [row]: { name: "Walnut" } }])))
      })
    )
  )

  // Breaks when the device goes on showing the value the person gave up, or takes the presses after it away too.
  it.effect("takes the given-up press off the device with Use theirs, and keeps the later one", () =>
    onDevice(
      Effect.gen(function* () {
        const { choice, hold } = yield* held
        const later = yield* types({ field: "unitCost", value: "40" })
        yield* runDraft(SharingCommand.cases.UseTheirs.make({ id: draftId, choice, hold }))
        yield* history.pipe(Effect.map(reads({ pending: [later], redo: [] })))
        const draft = yield* draftNow
        const decision = Draft.inputs(draft).decisions[row]
        expect(decision).toMatchObject({ edits: { unitCost: "40" } })
        yield* holds()
        yield* inImport.pipe(Effect.map(reads([{ [row]: { name: "Birch" } }])))
      })
    )
  )
})

describe("a confirm the person saw online", () => {
  const opened = SharingCommand.cases.Opened.make({ id: draftId, opening: 1 })

  // Breaks when a choice that waits is dropped without a delivery that names it, or an older review sets it back.
  it.effect("is kept while a choice waits, and leaves that choice alone", () =>
    onDevice(
      Effect.gen(function* () {
        yield* shared
        const id = yield* types({ field: "name", value: "Walnut" })
        yield* runDraft(opened)
        yield* runDraft(SharingCommand.cases.Opened.make({ id: draftId, opening: 0 }))
        expect((yield* sharingNow).opening).toBe(1)
        yield* choicesNow.pipe(Effect.map(reads([[id, "Unsent"]])))
      })
    )
  )

  // Breaks when a choice made on the reopened import counts from before the confirm, because an older one still waits.
  it.effect("drops the choice made before it and sends the one made after it", () =>
    onDevice(
      Effect.gen(function* () {
        yield* shared
        yield* pauses
        const before = yield* types({ field: "name", value: "Walnut" })
        yield* confirmedAndReopened
        yield* runDraft(opened)
        const after = yield* types({ field: "unitCost", value: "40" })
        yield* resumes
        yield* sends([]).pipe(Effect.map(reads(settled)))
        yield* choicesNow.pipe(
          Effect.map(
            reads([
              [before, "Dropped"],
              [after, "Accepted"]
            ])
          )
        )
        yield* inImport.pipe(Effect.map(reads([{ [row]: { unitCost: "40" } }])))
      })
    )
  )
})

/** The version of every stored row of the draft, which a write changes. */
const versionsOf = Effect.flatMap(Database, (db) =>
  db.transaction((tx) => {
    const version = sql<string>`xmin::text`
    return Effect.all(
      {
        draft: tx.select({ version }).from(privateDraft),
        pieces: tx.select({ version }).from(privatePiece),
        presses: tx.select({ version }).from(privatePress),
        choices: tx.select({ version }).from(sharedChoice).orderBy(sharedChoice.seq)
      },
      { concurrency: 1 }
    )
  })
)

describe("one saved step", () => {
  // Breaks when a delivery writes the file, the presses or a choice it did not move.
  it.effect("writes the choice it moved and no other row of the draft", () =>
    onDevice(
      Effect.gen(function* () {
        yield* shared
        yield* types({ field: "name", value: "Walnut" })
        yield* sends([])
        yield* types({ field: "unitCost", value: "40" })
        const before = yield* versionsOf
        yield* sends([])
        const after = yield* versionsOf
        expect({ ...after, choices: A.take(after.choices, 1) }).toEqual({
          ...before,
          choices: A.take(before.choices, 1)
        })
        expect(A.drop(after.choices, 1)).not.toEqual(A.drop(before.choices, 1))
      })
    )
  )
})

describe("letting go", () => {
  // Breaks when a file the import may not have, or a choice it may still record, leaves the device.
  it.effect("is refused until the import has the file and every choice is certain", () =>
    onDevice(
      Effect.gen(function* () {
        yield* stages()
        yield* shares
        assertSome((yield* letsGo).kept, "NotShared")
        yield* sends(["LostReply"])
        assertSome((yield* letsGo).kept, "NotShared")
        yield* types({ field: "name", value: "Walnut" })
        yield* sends(["Answered", "Answered", "Answered", "Answered", "LostReply"])
        assertSome((yield* letsGo).kept, "Uncertain")
        yield* undoes()
        assertSome((yield* letsGo).kept, "Uncertain")
        yield* sends([]).pipe(Effect.map(reads(settled)))
        const { draft, kept } = yield* letsGo
        assertNone(kept)
        assertNone(draft)
      })
    )
  )

  // Breaks when the transaction that deletes does not compare the revision: the choice typed last goes with the draft.
  it.effect("is refused once a press was saved after the revision that was read", () =>
    onDevice(
      Effect.gen(function* () {
        yield* shared
        const read = yield* draftNow
        yield* types({ field: "name", value: "Walnut" })
        const old = SharingCommand.cases.LetGo.make({ id: draftId, revision: read.revision })
        const { draft, kept, sharing } = yield* runDraft(old)
        assertSome(kept, "Changed")
        expect(O.map(draft, ({ pending }) => pending.length)).toEqual(O.some(read.pending.length + 1))
        expect(O.map(sharing, ({ choices }) => choices.length)).toEqual(O.some(read.pending.length + 1))
      })
    )
  )

  // Breaks when a part of the draft stays behind, or letting go again touches the next file.
  it.effect("removes the draft once, and leaves room for a second file", () =>
    onDevice(
      Effect.gen(function* () {
        yield* shared
        yield* types({ field: "name", value: "Walnut" })
        yield* sends([])
        yield* letsGo
        const { choices, draft, pieces, presses } = yield* versionsOf
        expect([choices, draft, pieces, presses]).toEqual([[], [], [], []])
        assertNone((yield* letsGo).kept)
        yield* stages()
        const gone = SharingCommand.cases.LetGo.make({ id: SecureRandom.uuidV4Unsafe(), revision: 0 })
        const { draft: next, sharing } = yield* runDraft(gone)
        assertNone(sharing)
        assertSome(
          O.map(next, ({ revision }) => revision),
          0
        )
      })
    )
  )

  // Breaks when letting go clears the browser instead of one draft.
  it.effect("leaves the copied inventory and another member's draft", () =>
    onDevice(
      Effect.gen(function* () {
        yield* shared
        const services = yield* InventoryReplica.layer.pipe(Layer.provideMerge(Digest.layerWebCrypto), Layer.build)
        yield* Effect.gen(function* () {
          const replica = yield* InventoryReplica
          yield* copies()
          const asked = { skus: [copiedSku], guard: Effect.void }
          const before = yield* replica.compare(asked)
          expect(before.items).toHaveLength(1)
          yield* onDevice(
            Effect.gen(function* () {
              yield* shared
              yield* letsGo
              assertNone((yield* device).draft)
            })
          )
          const { source } = yield* draftNow
          expect(source.id).toBe(draftId)
          yield* letsGo
          assertNone((yield* device).draft)
          yield* replica.compare(asked).pipe(Effect.map(reads(before)))
        }).pipe(Effect.provideContext(services))
      }).pipe(Effect.scoped)
    )
  )
})
