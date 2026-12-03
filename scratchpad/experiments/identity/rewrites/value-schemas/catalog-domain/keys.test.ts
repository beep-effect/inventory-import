import { describe, expect, it } from "@effect/vitest"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { bothWays, decodedCount, descriptionOf, idOf, jsonSchemaOf } from "../same.ts"
import { ImportKey } from "./ImportKey.id.ts"
import { RowKey } from "./RowKey.id.ts"

// The originals, written out as `packages/catalog/domain/src/values/*.id.ts` has them: the package exports no `*.id`
// path, so they cannot be imported from a test outside it.
const OriginalRowKey = S.String.check(S.isMinLength(1), S.isMaxLength(64))
  .pipe(S.brand("RowId"))
  .annotate({ description: "A row's id, as the model's commands take it" })
const OriginalImportKey = S.String.check(S.isMinLength(1), S.isMaxLength(64))
  .pipe(S.brand("ImportId"))
  .annotate({ description: "An import's id, as the model's commands take it" })

describe("catalog-domain: two branded schemas with checks", () => {
  it("are named <package>/<Name>, where the original had no identifier", () => {
    expect(idOf(RowKey)).toBe("@inventory/catalog-domain/RowKey")
    expect(idOf(ImportKey)).toBe("@inventory/catalog-domain/ImportKey")
    expect(idOf(OriginalRowKey)).toBeUndefined()
    expect(descriptionOf(RowKey)).toBe(descriptionOf(OriginalRowKey))
    expect(descriptionOf(ImportKey)).toBe(descriptionOf(OriginalImportKey))
  })

  it("keep the brand: the static `identifier` is the BRAND's name, not the annotation's", () => {
    // `S.brand` puts the brand on the schema as a static named `identifier`, and `annotate` keeps it: so the static
    // reads "RowId" while the schema's identifier is `@inventory/catalog-domain/RowKey`. Two different things share a
    // word; a caller that reads `RowKey.identifier` for the name is wrong, today and after.
    expect(RowKey.identifier).toBe("RowId")
    expect(ImportKey.identifier).toBe("ImportId")
    expect(RowKey.make("row-12")).toBe("row-12")
  })

  it("read and write what the originals do: the checks stay on the schema", () => {
    const inputs = ["row-12", "", Str.repeat("a", 64), Str.repeat("a", 65), 12, null]
    const [rowBefore, rowAfter] = bothWays([OriginalRowKey, RowKey], inputs)
    expect(rowAfter).toEqual(rowBefore)
    expect(decodedCount(rowAfter)).toBe(2)
    const [importBefore, importAfter] = bothWays([OriginalImportKey, ImportKey], inputs)
    expect(importAfter).toEqual(importBefore)
  })

  it("become a $defs entry each, where the original was inlined", () => {
    expect(jsonSchemaOf(RowKey)).toEqual({
      ref: "#/$defs/@inventory~1catalog-domain~1RowKey",
      defs: ["@inventory/catalog-domain/RowKey"]
    })
    expect(jsonSchemaOf(OriginalRowKey)).toEqual({ ref: undefined, defs: [] })
  })
})
