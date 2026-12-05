/**
 * The definition of done for moving CSV reading onto @beep/csv: the reader gives exactly the table (cells, row
 * numbers, Notes, format) or exactly the problem the papaparse reader gave, for every CSV fixture, both samples and
 * generated text with stray quotes, quoted line breaks and an unclosed quote, read whole and in pieces of any size.
 * The papaparse reader's results were recorded in test/fixtures/csv-expected/ while it was still installed;
 * `bun cli/src/bin.main.ts parity record csv` (from apps/inventory) writes current-reader snapshots for an
 * intentional wire-shape change.
 * The comparison only reads the recorded snapshots.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { UnknownValue } from "@beep/schema/Wire"

import { readCsv } from "@inventory/catalog-web/Reading/Csv.rules"

import { csvCorpus } from "../csvCorpus.ts"
import { asRecorded, readBytes, readText } from "../support/fixture.ts"

const pieces = [5, 37, 64, 255, 1000, 4096, 256 * 1024]
const expectedUrl = (name: string) => new URL(`../fixtures/csv-expected/${name}.json`, import.meta.url)

describe("@beep/csv reads every CSV as the papaparse reader did", () => {
  for (const { name, bytes } of csvCorpus(readBytes)) {
    it.effect(
      name,
      Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
        const expected = yield* UnknownValue.FromJson.decodeEffect(readText(expectedUrl(name)))
        for (const pieceChars of pieces) {
          const next = yield* readCsv({ fileName: name, bytes, notes: [], pieceChars, onProgress: () => {} }).pipe(
            Effect.result
          )
          const nextJson = yield* asRecorded(next)
          expect(nextJson, `${name} in pieces of ${pieceChars}`).toEqual(expected)
        }
      })
    )
  }
})
