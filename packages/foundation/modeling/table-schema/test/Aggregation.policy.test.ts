import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"

import { filled, median } from "@beep/table-schema/Aggregation.behavior"
import { AggregateRequest } from "@beep/table-schema/Aggregation.model"
import { checkAggregation, metricResultKind } from "@beep/table-schema/Aggregation.policy"
import { DateType, IntegerType, StringType, TimestampType } from "@beep/table-schema/DataType.model"
import { PropertyApiName } from "@beep/table-schema/Identifier.model"
import { PropertyDefinition } from "@beep/table-schema/Property.model"

const quantity = PropertyApiName.make("quantity")
const name = PropertyApiName.make("name")
const received = PropertyApiName.make("received")
const added = PropertyApiName.make("added")

const properties = {
  [quantity]: PropertyDefinition.make({ dataType: IntegerType.make({}) }),
  [name]: PropertyDefinition.make({ dataType: StringType.make({}) }),
  [received]: PropertyDefinition.make({ dataType: DateType.make({}) }),
  [added]: PropertyDefinition.make({ dataType: TimestampType.make({}) })
}

const violations = (request: AggregateRequest) =>
  A.map(checkAggregation(request, properties), (found) =>
    found.type === "MetricNotAllowed" ? found.propertyType : found.type
  )

describe("the filled count and the median in the port's policy", () => {
  it("admits Filled on any type and the median on numbers and days", () => {
    const admitted = AggregateRequest.make({
      aggregations: [filled(name), filled(added), median(quantity), median(received)]
    })
    expect(checkAggregation(admitted, properties)).toEqual([])
  })

  it("refuses the median of a text and of an instant, naming the type", () => {
    const refused = AggregateRequest.make({ aggregations: [median(name), median(added)] })
    expect(violations(refused)).toEqual(["String", "Timestamp"])
  })

  it("says what kind of value each gives: Filled a whole count, the median a number", () => {
    expect([metricResultKind.Filled, metricResultKind.Percentile]).toEqual(["Integer", "Numeric"])
  })
})
