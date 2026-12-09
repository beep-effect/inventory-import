import { expect, it } from "@effect/vitest"

import { DimensionsDraft } from "@inventory/catalog-web/Review/values/DimensionsDraft.value"
import { VendorDraft } from "@inventory/catalog-web/Review/values/VendorDraft.value"

it("opens missing measurements in cm and vendor boxes empty with no preference", () => {
  expect({ dimensions: DimensionsDraft.make({}), vendor: VendorDraft.empty }).toStrictEqual({
    dimensions: { length: "", width: "", height: "", unit: "cm" },
    vendor: { name: "", sku: "", cost: "", lead: "", preferred: false }
  })
})
