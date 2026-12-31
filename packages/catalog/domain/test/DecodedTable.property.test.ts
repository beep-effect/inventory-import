/**
 * Any table generated for `DecodedTable` is one `StagedTable` accepts too, rows and cells with it: what is generated
 * for the rows comes from `StagedTable`'s own field.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"

import { StagedTable } from "@inventory/catalog-contract/Staging/Staged.read"
import { DecodedTable } from "@inventory/catalog-domain/Staging/values/DecodedTable.value"

describe("a table of decoded rows", () => {
  // Breaks without `toCodecArbitrary` (nothing can be generated), or when it generates another array than rows.
  it.prop("generates only valid values", [Arbitrary.schema(DecodedTable)], ([table]) => {
    expect(StagedTable.is(table)).toBe(true)
  })
})
