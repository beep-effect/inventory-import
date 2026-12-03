/**
 * What a confirm, a reopen or a take-back asks for again besides the import itself: the open imports, the past imports
 * and the audit trail, so none of the three lists is left as it was.
 */
import { describe, expect, it } from "@effect/vitest"

import { afterImportChange } from "@inventory/catalog-web/Import/Imports.data"

describe("what an import's change asks for again", () => {
  it("is the open imports, the past imports and the activity", () => {
    expect(afterImportChange).toEqual(["imports-open", "imports-past", "activity"])
  })
})
