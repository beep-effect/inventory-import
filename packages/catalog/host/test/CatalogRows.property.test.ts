/**
 * Each internal catalog row codec generates values that its guard accepts.
 *
 * @packageDocumentation
 */

import { it } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import { dual } from "effect/Function"
import * as S from "effect/Schema"

import { catalogRows } from "../src/internal/catalogRows.ts"
const runs = { arbitrary: { runs: 50 } }

/** `schema` generates only values it accepts. */
const generatesOnlyValid: {
  (name: string): <Schema extends S.Top>(schema: Schema) => void
  <Schema extends S.Top>(schema: Schema, name: string): void
} = dual(2, <Schema extends S.Top>(schema: Schema, name: string): void =>
  it.prop(
    name,
    [Arbitrary.schema(schema)],
    ([value]) => {
      assertTrue(S.is(schema)(value))
    },
    runs
  )
)

generatesOnlyValid(catalogRows.importUploadChunk, "importUploadChunk")
generatesOnlyValid(catalogRows.importChunk, "importChunk")
generatesOnlyValid(catalogRows.importChange, "importChange")
generatesOnlyValid(catalogRows.importWriteList, "importWriteList")
generatesOnlyValid(catalogRows.importReplaced, "importReplaced")
generatesOnlyValid(catalogRows.projectionMarker, "projectionMarker")
generatesOnlyValid(catalogRows.importDecisionHistory, "importDecisionHistory")
generatesOnlyValid(catalogRows.importDraftTakenBack, "importDraftTakenBack")
generatesOnlyValid(catalogRows.confirmPlanPiece, "confirmPlanPiece")
generatesOnlyValid(catalogRows.importFileRow, "importFileRow")
generatesOnlyValid(catalogRows.importBatchRow, "importBatchRow")
generatesOnlyValid(catalogRows.importChangeRow, "importChangeRow")
generatesOnlyValid(catalogRows.importLineRow, "importLineRow")
