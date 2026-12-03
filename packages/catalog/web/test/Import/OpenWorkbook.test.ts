/**
 * The workbook a tab holds for an import keeps its description and its fields when its file moves: the original
 * browser file beside the workbook's details.
 */
import { describe, expect, it } from "@effect/vitest"
import * as R from "effect/Record"
import * as S from "effect/Schema"

import { OpenWorkbook } from "@inventory/catalog-web/Import/values/OpenWorkbook.value"

/** A schema's description, as its annotations say it. */
const described = (schema: S.Top): string | undefined => S.resolveAnnotations(schema)?.description

describe("the workbook a tab holds", () => {
  it("keeps its description, and the file's, and its fields", () => {
    expect([
      described(OpenWorkbook),
      S.resolveAnnotationsKey(OpenWorkbook.fields.file)?.description,
      R.keys(OpenWorkbook.fields)[0]
    ]).toEqual(["A chosen workbook and its sheets, held in this tab", "The original browser file", "file"])
  })
})
