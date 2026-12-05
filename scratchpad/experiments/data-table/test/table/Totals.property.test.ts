import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as TestSchema from "effect/testing/TestSchema"

import { AggregationKind } from "../../core/Aggregation/Aggregation.model.ts"
import {
  Calculation,
  ColumnCoverage,
  ColumnTotal,
  GroupNode,
  SummaryRequest,
  TableSummary,
  TotalRequest,
  TotalScalar,
  TotalValue
} from "../../table/Totals.ts"

describe("the totals row as schemas", () => {
  it.each([
    ["Calculation", Calculation],
    ["TotalScalar", TotalScalar],
    ["TotalValue", TotalValue],
    ["TotalRequest", TotalRequest],
    ["SummaryRequest", SummaryRequest],
    ["ColumnTotal", ColumnTotal],
    ["ColumnCoverage", ColumnCoverage],
    ["GroupNode", GroupNode],
    ["TableSummary", TableSummary]
  ] as const)("%s generates only valid values", (_name, schema) => {
    new TestSchema.Asserts(schema).arbitrary().verifyGeneration({ runs: 50 })
  })

  it.effect("encodes and decodes a summary back to itself", () =>
    new TestSchema.Asserts(TableSummary).verifyRoundTripEffect({ runs: 50 })
  )

  it.effect("encodes and decodes a tree of groups back to itself", () =>
    new TestSchema.Asserts(GroupNode).verifyRoundTripEffect({ runs: 50 })
  )

  it("reads a request and a summary written before grouping as having none", () => {
    const request = S.decodeResult(SummaryRequest)({ totals: [], coverage: [] })
    const summary = S.decodeResult(TableSummary)({ rows: 3, totals: [], coverage: [] })
    expect([Result.map(request, (found) => found.groupBy), Result.map(summary, (found) => found.groups)]).toEqual([
      Result.succeed([]),
      Result.succeed([])
    ])
  })

  it.effect("encodes and decodes a request back to itself", () =>
    new TestSchema.Asserts(SummaryRequest).verifyRoundTripEffect({ runs: 50 })
  )

  it("takes its calculations from the port's metrics, the percentile as the median", () => {
    expect(Calculation.literals).toEqual([
      ...A.filter(AggregationKind.literals, (kind) => kind !== "Percentile"),
      "Median"
    ])
  })

  it("refuses a count below zero and a calculation the port does not have", () => {
    const decode = S.decodeUnknownResult(TotalValue)
    const counted = TotalValue.cases.Counted.make({ count: 133, of: O.none() })
    const { of: _of, ...withoutCoverage } = counted
    expect([
      Result.isFailure(decode({ ...withoutCoverage, count: -1 })),
      Result.isFailure(S.decodeUnknownResult(Calculation)("Percentile")),
      Result.isSuccess(decode({ ...withoutCoverage, of: 155 }))
    ]).toEqual([true, true, true])
  })
})
