/**
 * Vite reads fixtures before the tests run. Inline data URLs preserve non-UTF-8 CSVs and workbook bytes;
 * each read decodes a fresh array, as a file read does, so a test cannot mutate another test's input.
 *
 * @packageDocumentation
 */

import { assertDefined, assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Base64 from "effect/encoding/Base64"

import { SpreadsheetTable } from "@inventory/catalog-domain/values/SpreadsheetTable.value"

const fixtures = R.fromEntries(
  A.map(
    R.toEntries(import.meta.glob<string>("../fixtures/**/*", { query: "?url&inline", import: "default", eager: true })),
    ([path, dataUrl]) => [new URL(path, import.meta.url).href, dataUrl]
  )
)

/** A fixture's original bytes, without opening a file in the test runner. */
export const readBytes = (url: URL): Uint8Array<ArrayBuffer> => {
  const dataUrl = fixtures[url.href]
  assertDefined(dataUrl)
  const [, base64] = Str.split(",")(dataUrl)
  assertDefined(base64)
  // Effect's decoder, not `Uint8Array.fromBase64`: CI runs Node 22, which has no such function.
  const decoded = Base64.decode(base64)
  assertTrue(Result.isSuccess(decoded), `the fixture ${url.href} is not base64`)
  return new Uint8Array(decoded.success)
}

const snapshots = R.fromEntries(
  A.map(
    R.toEntries(
      import.meta.glob<string>("../fixtures/*-expected/*.json", { query: "?raw", import: "default", eager: true })
    ),
    ([path, text]) => [new URL(path, import.meta.url).href, text]
  )
)

/** Historical parity snapshots use Vite's existing text loader. */
export const readText = (url: URL): string => {
  const text = snapshots[url.href]
  assertDefined(text)
  return text
}

/** Any JSON text, read as it is: the form the parity snapshots are kept in. */
export const Json = S.fromJsonString(S.Unknown)

// The snapshots are the historical wire form: schema defaults and empty Row keys stay omitted there.
const plain = (result: Result.Result<SpreadsheetTable, unknown>) =>
  result.pipe(
    Result.match({
      onSuccess: (table) => Effect.map(S.encodeEffect(SpreadsheetTable)(table), (table) => ({ table })),
      onFailure: (problem) => Effect.succeed({ problem: problem })
    })
  )

/** A reader's table or problem as a parity snapshot records it, read back as JSON to compare with one. */
export const asRecorded = (result: Result.Result<SpreadsheetTable, unknown>): Effect.Effect<unknown, S.SchemaError> =>
  plain(result).pipe(Effect.flatMap(S.encodeEffect(Json)), Effect.flatMap(S.decodeEffect(Json)))
