/**
 * Exercise the local collector with the real reader's encoded sample and interrupted deliveries.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import type * as S from "effect/Schema"

import { afterEach, vi } from "vitest"

import type { FileProblem } from "@inventory/catalog-contract/Staging/values/FileProblem.value"
import { StagedHead } from "@inventory/catalog-contract/Staging/values/StagedHead.value"
import { readLocalCsv } from "@inventory/catalog-web/Reading/LocalCsv.rules"
import { ReadMessage } from "@inventory/catalog-web/Reading/Reader.rules"
import { StagedRows } from "@inventory/catalog-web/Reading/values/StagedRows.value"

import { sample } from "../support/files.ts"
import { stage } from "../support/stage.ts"

const deliver = (messages: ReadonlyArray<ReadMessage>) =>
  vi.stubGlobal(
    "Worker",
    class {
      readonly onmessage = (event: { readonly data: unknown }) => {
        void event
      }
      postMessage() {
        A.forEach(messages, (data) => this.onmessage({ data }))
      }
      terminate() {}
    }
  )
afterEach(() => vi.unstubAllGlobals())

it.effect(
  "checks every worker piece and refuses missing, out-of-order and workbook data",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | FileProblem> {
    const file = sample("items_clean.csv")
    const { rows, ...fields } = yield* stage(file)
    const head = yield* StagedHead.encodeEffect(StagedHead.make(fields))
    const encoded = yield* StagedRows.encodeEffect(rows)
    const progress: Array<number> = []
    const read = readLocalCsv({ file, key: "local", onProgress: (p) => progress.push(p.rowsRead) })
    const refused = read.pipe(Effect.flip, Effect.orDie)
    const begin = ReadMessage.Head({ head, chunkSizes: [10, 15], workbook: null })
    const first = ReadMessage.Chunk({ seq: 0, rows: A.take(encoded, 10) })
    const second = ReadMessage.Chunk({ seq: 1, rows: A.drop(encoded, 10) })
    const done = ReadMessage.Done()
    deliver([ReadMessage.Progress({ rowsRead: 25, rowsAbout: 25, exact: true }), begin, first, second, done])
    const result = yield* read
    expect(result.start.rowCount).toBe(25)
    expect(result.start.chunkCount).toBe(2)
    expect(A.flatMap(result.chunks, (chunk) => chunk.rows)).toEqual(rows)
    expect(progress).toEqual([25])
    deliver([begin, first, done])
    expect((yield* refused).kind).toBe("Incomplete")
    deliver([begin, second, first, done])
    expect((yield* refused).kind).toBe("Incomplete")
    deliver([
      ReadMessage.Head({
        head,
        chunkSizes: [25],
        workbook: {
          sheets: [{ name: "Stock", position: 1, visibility: "visible", rowCount: 25 }],
          chosen: {
            name: "Stock",
            position: 1,
            sheetCount: 1,
            reason: "OnlySheetWithData",
            explanation: "Stock has data."
          }
        }
      }),
      done
    ])
    expect((yield* refused).kind).toBe("WrongType")
  })
)
