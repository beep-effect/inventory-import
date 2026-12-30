/**
 * What is on the disk after a tab closed: a workbook's draft opens again as it was left, an older build leaves it
 * alone, and a damaged draft is called damaged and stays.
 *
 * @packageDocumentation
 */

import * as NodeFileSystem from "@effect/platform-node/NodeFileSystem"
import { expect, it } from "@effect/vitest"
import { assertSome } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import type * as PlatformError from "effect/PlatformError"
import type * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as SecureRandom from "effect/crypto/SecureRandom"

import type { DatabaseFailure } from "@beep/pglite/Database"
import { Database } from "@beep/pglite/Database"

import { RowDecision } from "@inventory/catalog-contract/Import/values/RowDecision.value"
import { Command, Draft, Request, SharingCommand } from "@inventory/catalog-local/Draft"

import { execute } from "../src/internal/draftStore.ts"
import { DraftUnreadable } from "../src/internal/draftUnreadable.ts"
import { migrations } from "../src/internal/migrations.ts"
import { privateDraft } from "../src/internal/privateDraft.ts"
import { privatePiece } from "../src/internal/privatePiece.ts"
import { privatePress } from "../src/internal/privatePress.ts"
import { draftId, draftSource, enrollment, runDraft, stageDraft, stageEdited, workbookSource } from "./savedDraft.ts"

type Failure = DatabaseFailure | S.SchemaError | PlatformError.PlatformError

/** Opens the folder's database as one tab does, and closes it after the body. */
const visit = <A, E>(input: {
  readonly dataDir: string
  readonly steps: typeof migrations
  readonly body: Effect.Effect<A, E, Database>
}) =>
  Layer.build(Database.layer({ dataDir: input.dataDir, migrations: input.steps, beforeOpen: Effect.void })).pipe(
    Effect.flatMap((opened) => Effect.provideContext(input.body, opened)),
    Effect.scoped
  )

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

it.layer(NodeFileSystem.layer)("A workbook's draft on the disk", (it) => {
  // Breaks when the database takes no second reader, when a workbook is stored as the CSV's, when the name's ending decides what a file is, or when the sheet
  // is not kept.
  it.effect(
    "keeps its edit and its Undo over a restart, and an older build leaves it as it is",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, FileSystem.FileSystem | Scope.Scope> {
      const files = yield* FileSystem.FileSystem
      const dataDir = yield* files.makeTempDirectoryScoped({ prefix: "saved-work-" })
      const tab = { dataDir, steps: migrations }
      const undo = runDraft(Command.cases.Undo.make({ id: draftId, revision: 1 }))
      const { draft: left } = yield* visit({ ...tab, body: workbookSource.pipe(stageEdited, Effect.andThen(undo)) })
      const older = yield* visit({ ...tab, steps: A.dropRight(migrations, 1), body: read }).pipe(
        Effect.flip,
        Effect.orDie
      )
      expect(older).toMatchObject({ during: "Newer" })
      const found = yield* visit({ ...tab, body: read })
      expect(found).toEqual(left)
      expect(found).toMatchObject({
        value: { source: { start: { head: { fileName: "test.csv", kind: "Xlsx" } } }, pending: [], revision: 2 }
      })
      expect(O.map(found, (draft) => draft.source.start.head.sheet)).toEqual(O.some(O.some("Stock")))
      const [[head]] = yield* visit({ ...tab, body: rows })
      expect(head).toMatchObject({ reader: 2 })
      const redo = runDraft(Command.cases.Redo.make({ id: draftId, revision: 2 }))
      const { draft: again } = yield* visit({ ...tab, body: redo })
      assertSome(quantity(again), "3999")
    }),
    60_000
  )
})

it.layer(Database.layer({ dataDir: "memory://", migrations, beforeOpen: Effect.void }))("A damaged draft", (it) => {
  // Breaks when a draft that cannot be read is answered as a refused save, or when a command writes over it.
  it.effect(
    "is called unreadable by every command, and its rows stay",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, DatabaseFailure | S.SchemaError, Database> {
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
