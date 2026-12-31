/**
 * What the stored rows give back: a workbook's draft as it was left, and a damaged draft called damaged and kept. The
 * driver's own tests close the database and open it again, also with an older build.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import { assertSome } from "@effect/vitest/utils"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import type * as S from "effect/Schema"
import * as SecureRandom from "effect/crypto/SecureRandom"

import { vi } from "vitest"

import type { DatabaseFailure } from "@beep/pglite/Database"
import { Database } from "@beep/pglite/Database"

import { RowDecision } from "@inventory/catalog-contract/Import/values/RowDecision.value"
import { Command, Draft, Request, SharingCommand, Source } from "@inventory/catalog-local/Draft"

import { execute } from "../src/internal/draftStore.ts"
import { DraftUnreadable } from "../src/internal/draftUnreadable.ts"
import { migrations } from "../src/internal/migrations.ts"
import { privateDraft } from "../src/internal/privateDraft.ts"
import { privatePiece } from "../src/internal/privatePiece.ts"
import { privatePress } from "../src/internal/privatePress.ts"
import {
  draftId,
  draftSource,
  enrollment,
  longSource,
  runDraft,
  stageDraft,
  stageEdited,
  typesQuantity,
  workbookSource
} from "./savedDraft.ts"

type Failure = DatabaseFailure | S.SchemaError

const memory = Database.layer({ dataDir: "memory://", migrations, beforeOpen: Effect.void })

const read = Effect.map(runDraft(Command.cases.Read.make({})), ({ draft }) => draft)

const quantity = (draft: O.Option<Draft>) =>
  draft.pipe(
    O.flatMap((held) => O.fromUndefinedOr(Draft.inputs(held).decisions["row-2"])),
    O.map((decision) => RowDecision.toFlags(decision).edits.quantityOnHand)
  )

/** Every row of the draft, as it is stored. */
const rows = Database.pipe(
  Effect.flatMap((db) =>
    db.transaction((tx) =>
      Effect.all([tx.select().from(privateDraft), tx.select().from(privatePiece), tx.select().from(privatePress)], {
        concurrency: 1
      })
    )
  )
)

it.layer(memory)("A workbook's draft", (it) => {
  // Breaks when the database takes no second reader, when a workbook is stored as the CSV's, when the name's ending
  // decides what a file is, or when the sheet is not kept.
  it.effect(
    "is read back with its sheet, its edit and its Undo",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Database> {
      yield* workbookSource.pipe(stageEdited)
      const { draft: left } = yield* runDraft(Command.cases.Undo.make({ id: draftId, revision: 1 }))
      const found = yield* read
      expect(found).toEqual(left)
      expect(found).toMatchObject({
        value: { source: { start: { head: { fileName: "test.csv", kind: "Xlsx" } } }, pending: [], revision: 2 }
      })
      expect(O.map(found, (draft) => draft.source.start.head.sheet)).toEqual(O.some(O.some("Stock")))
      const [[head]] = yield* rows
      expect(head).toMatchObject({ reader: 2 })
      const { draft: again } = yield* runDraft(Command.cases.Redo.make({ id: draftId, revision: 2 }))
      assertSome(quantity(again), "3999")
    })
  )
})

it.layer(memory)("A damaged draft", (it) => {
  // Breaks when a draft that cannot be read is answered as a refused save, or when a command writes over it.
  it.effect(
    "is called unreadable by every command, and its rows stay",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Database> {
      yield* stageDraft
      const db = yield* Database
      yield* db.transaction((tx) => tx.update(privatePiece).set({ body: "[" }))
      const before = yield* rows
      const source = yield* draftSource
      for (const command of [
        Command.cases.Read.make({}),
        Command.cases.Stage.make({ source }),
        Command.cases.Undo.make({ id: draftId, revision: 1 }),
        SharingCommand.cases.Share.make({ id: draftId })
      ]) {
        const [tab, owner, id] = [SecureRandom.uuidV4Unsafe(), SecureRandom.uuidV4Unsafe(), SecureRandom.uuidV4Unsafe()]
        const failure = yield* execute({
          request: Request.make({ enrollment, tab, owner, id, command }),
          guard: Effect.void
        }).pipe(Effect.flip, Effect.orDie)
        expect(failure).toBeInstanceOf(DraftUnreadable)
      }
      const after = yield* rows
      expect(after).toEqual(before)
    })
  )
})

it.layer(memory)("A draft saved before an import took 3,000 rows at most", (it) => {
  // Breaks when what is read from the device is held to the limit of a new import: the person's work would not open.
  it.effect(
    "opens with all its rows and its edit, and takes another",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Database> {
      yield* stageEdited(longSource(3_001))
      const found = yield* read
      expect(O.map(found, ({ source }) => source.start.rowCount)).toEqual(O.some(3_001))
      assertSome(quantity(found), "3999")
      const { draft: changed } = yield* runDraft(typesQuantity({ revision: 1, value: "4000" }))
      assertSome(quantity(changed), "4000")
    })
  )
})

it.layer(memory)("The rows of a file", (it) => {
  // Breaks when a change reads the file back that it has just read or stored: a save of a long file then takes twice as
  // long, close to the time after which a tab gives up.
  it.effect(
    "are read once for a change, and not at all once they are stored",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Database> {
      const source = yield* draftSource
      const pieces = vi.spyOn(Source.Piece, "decodeEffect")
      yield* runDraft(Command.cases.Stage.make({ source }))
      expect(pieces).toHaveBeenCalledTimes(0)
      const { draft: changed } = yield* runDraft(typesQuantity({ revision: 0, value: "3999" }))
      expect(pieces).toHaveBeenCalledTimes(1)
      pieces.mockRestore()
      const reopened = yield* read
      expect(changed).toEqual(reopened)
      assertSome(quantity(changed), "3999")
    })
  )
})
