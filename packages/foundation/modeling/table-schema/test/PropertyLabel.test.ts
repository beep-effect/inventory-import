import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as O from "effect/Option"
import * as TestSchema from "effect/testing/TestSchema"

import { IntegerType, StringType } from "@beep/table-schema/DataType.model"
import { PropertyApiName } from "@beep/table-schema/Identifier.model"
import { propertyLabel } from "@beep/table-schema/Property.behavior"
import { PropertyDefinition, PropertyLabel } from "@beep/table-schema/Property.model"

// What a label says, read with the union's own match.
const said = PropertyLabel.match({
  Titled: ({ title }) => `titled ${title}`,
  Named: ({ name }) => `named ${name}`
})

describe("a property's label", () => {
  it("is its field's title as written, whatever its case or its marks", () => {
    const titles = ["SKU", "UoM", "Qty on hand", "unit cost (USD)"]
    expect(
      A.map(titles, (title) =>
        said(
          propertyLabel(
            PropertyDefinition.make({ dataType: StringType.make({}), displayName: O.some(title) }),
            PropertyApiName.make("field")
          )
        )
      )
    ).toEqual(["titled SKU", "titled UoM", "titled Qty on hand", "titled unit cost (USD)"])
  })

  it("is its name when its field has no title", () => {
    const quantity = PropertyDefinition.make({ dataType: IntegerType.make({}) })
    expect(said(propertyLabel(quantity, PropertyApiName.make("quantityOnHand")))).toBe("named quantityOnHand")
  })

  it.effect("encodes and decodes back to itself", () =>
    new TestSchema.Asserts(PropertyLabel).verifyRoundTripEffect({ runs: 50 })
  )
})
