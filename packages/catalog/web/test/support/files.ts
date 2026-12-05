import * as Effect from "effect/Effect"
import * as O from "effect/Option"

import type { StagedTable } from "@inventory/catalog-contract/Staging/Staged.read"
import { stageTable } from "@inventory/catalog-domain/Staging/Staging.rules"
import { readSpreadsheet } from "@inventory/catalog-web/Reading/Spreadsheet.rules"

// The upload fixtures match the samples served by the app byte for byte.
import { readBytes } from "./fixture.ts"

/** A sample file, as the browser would hold it after the person chose it. */
export const sample = (name: string): File =>
  new File([readBytes(new URL(`../fixtures/samples/${name}`, import.meta.url))], name)

/** A CSV made in the test, named items.csv. */
export const textFile = (text: string): File => new File([text], "items.csv")

/** A file read and staged as the upload does it: what the server would hold. */
export const stage = (file: File): Effect.Effect<StagedTable> =>
  readSpreadsheet({ onProgress: () => {}, sheet: O.none(), file }).pipe(
    Effect.map((table) => stageTable({ table })),
    Effect.orDie
  )
