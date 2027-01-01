/**
 * How the stored pieces of a file are read. The one thing not to break: what is made of one range is finished before
 * the next range is read, so the rows of two ranges are never in memory together.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import { assertSuccess, assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import type * as S from "effect/Schema"
import * as Str from "effect/String"

import { D1 } from "@beep/d1/D1"
import type { D1Error } from "@beep/d1/D1Error"
import { Drizzle } from "@beep/d1/Drizzle"

import { StagedCell } from "@inventory/catalog-contract/Staging/values/StagedCell.value"
import { StagedRow } from "@inventory/catalog-contract/Staging/values/StagedRow.value"
import { UploadKey } from "@inventory/catalog-contract/values/UploadKey.id"
import { ImportStore } from "@inventory/catalog-domain/Import/ImportStore.port"
import { ImportStoreD1 } from "@inventory/catalog-host/ImportStoreD1"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import type { PiecesMoved } from "../src/internal/stagedPieces.ts"
import { ImportScope, stagedPieces } from "../src/internal/stagedPieces.ts"
import { databaseServices } from "./support/database.ts"
import { editor } from "./support/editor.ts"
import { head } from "./support/imports.ts"

const { organizationId } = editor
const fixture = Layer.merge(ImportStoreD1, Drizzle.layer).pipe(Layer.provideMerge(databaseServices))
const longText = Str.repeat(30_000)("a")
/** Pieces of 40 rows whose texts are so long that no two of them are read together. */
const pieces = A.makeBy(3, (piece) =>
  A.makeBy(40, (line) =>
    StagedRow.make({
      rowNumber: piece * 40 + line + 2,
      cells: [StagedCell.make({ text: longText, shown: O.none() })]
    })
  )
)

layer(fixture)("the stored pieces of a file, on D1", (it) => {
  // Breaks when `readerOf` reads the ranges with a `concurrency` above 1, or does not wait for what `of` makes of one.
  it.effect(
    "are read a range at a time, each range finished before the next is read",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      StorageUnavailable | S.SchemaError | D1Error | PiecesMoved,
      ImportStore | D1 | Drizzle
    > {
      const imports = yield* ImportStore
      const { batch } = yield* D1
      const { stored } = yield* stagedPieces
      const key = UploadKey.make("10000000-0000-4000-8000-000000000041")
      const begun = yield* imports.beginUpload(head, editor, key, { rowCount: 120, chunkCount: pieces.length })
      const id = yield* Effect.fromResult(begun).pipe(Effect.orDie)
      const found = yield* imports.findUpload(id, editor)
      const upload = yield* Effect.fromOption(found).pipe(Effect.orDie)
      yield* Effect.forEach(
        pieces,
        (rows, seq) => Effect.map(imports.putChunk(upload, editor, seq, rows), (put) => assertSuccess(put, undefined)),
        { concurrency: 1 }
      )
      const finished = yield* imports.finishUpload(upload, editor, 0)
      assertTrue(finished)

      const asked = ImportScope.make({ organizationId, importId: id })
      const [listed] = yield* batch([stored.list(asked)])
      const log = MutableRef.make<ReadonlyArray<string>>([])
      const say = (word: string) => Effect.sync(() => MutableRef.update(log, A.append(word)))
      const counts = yield* stored.read({
        asked,
        pieces: listed,
        earlier: O.none(),
        of: Effect.fnUntraced(function* (rows): Effect.fn.Return<number> {
          yield* say("begun")
          // Another reading of the database: a second range, were one asked for, is answered meanwhile.
          yield* batch([stored.list(asked)]).pipe(Effect.orDie)
          yield* say("finished")
          return rows.length
        })
      })
      expect(counts).toEqual([40, 40, 40])
      expect(MutableRef.get(log)).toEqual(A.flatten(A.makeBy(3, () => ["begun", "finished"])))
    })
  )
})
