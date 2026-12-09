/**
 * A file read through the reader the browser uses and staged the way the upload stages it, for tests here and in the
 * app.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"

import type { StagedTable } from "@inventory/catalog-contract/Staging/Staged.read"
import { stageTable } from "@inventory/catalog-domain/Staging/Staging.rules"
import { readSpreadsheet } from "@inventory/catalog-web/Reading/Spreadsheet.rules"

/** A file read and staged as the upload does it: what the server would hold. */
export const stage = (file: File): Effect.Effect<StagedTable> =>
  readSpreadsheet({ onProgress: () => {}, sheet: O.none(), file }).pipe(
    Effect.map((table) => stageTable({ table })),
    Effect.orDie
  )
