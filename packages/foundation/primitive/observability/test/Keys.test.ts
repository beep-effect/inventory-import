/**
 * The registry holds what the decisions say: the five outcome words as row counts, and metric labels that are span
 * keys and never an id.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import type * as Tracer from "effect/Tracer"
import * as TestSchema from "effect/testing/TestSchema"

import type { SpanAttributes } from "@beep/observability/Keys"
import { LogKey, MetricLabel, Outcome, SpanKey, SpanKind } from "@beep/observability/Keys"
import { LogFormat } from "@beep/observability/Logging"

describe("the key registry", () => {
  it("counts rows by the five outcome words the screens use, then by what a confirm stores", () => {
    expect(A.filter(SpanKey.literals, Str.startsWith("import.rows."))).toEqual([
      "import.rows.ready",
      "import.rows.needs_a_decision",
      "import.rows.cannot_import",
      "import.rows.left_out",
      "import.rows.already_there",
      "import.rows.created",
      "import.rows.updated",
      "import.rows.not_imported"
    ])
  })

  it("names no key twice", () => {
    expect(A.dedupe(SpanKey.literals).length).toBe(SpanKey.literals.length)
    expect(A.dedupe(LogKey.literals).length).toBe(LogKey.literals.length)
    expect(A.every(SpanKey.literals, S.is(LogKey))).toBe(true)
    expect(A.filter(["ai.detail"], S.is(LogKey))).toEqual(["ai.detail"])
    expect(A.filter(["ai.detail"], S.is(SpanKey))).toEqual([])
  })

  it("allows as a metric label only a span key, and never an id", () => {
    expect(A.filter(MetricLabel.literals, (label) => !S.is(SpanKey)(label))).toEqual([])
    expect(A.filter(MetricLabel.literals, Str.endsWith(".id"))).toEqual([])
    expect(S.is(MetricLabel)("organization.id")).toBe(false)
    expect(S.is(MetricLabel)("import.id")).toBe(false)
  })

  it("ends work in one of four words", () => {
    expect(Outcome.literals).toEqual(["Ok", "Refused", "Defect", "Interrupted"])
  })

  it("refuses, by type, a key outside the registry and a value that is no string, number or boolean", () => {
    const attributes: SpanAttributes = {
      "import.id": "imp_1",
      "import.rows": 3,
      "auth.signed_in": true,
      // @ts-expect-error a key the registry does not hold
      "import.row": "SHH-9574, Hex bolt"
    }
    // @ts-expect-error an object is no attribute value
    const nested: SpanAttributes = { "import.id": { id: "imp_1" } }
    expect(S.is(SpanKey)("import.row")).toBe(false)
    expect([attributes, nested].length).toBe(2)
  })

  it.effect(
    "names a span's kind as Effect's tracer does, and a log format as the setting writes it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const kinds: ReadonlyArray<Tracer.SpanKind> = SpanKind.literals
      expect(kinds).toEqual(["internal", "server", "client", "producer", "consumer"])
      yield* new TestSchema.Asserts(SpanKind).decoding().succeedEffect("server")
      yield* new TestSchema.Asserts(LogFormat).decoding().succeedEffect("logfmt")
      yield* new TestSchema.Asserts(LogFormat)
        .decoding()
        .failEffect("xml", "Expected @beep/observability/Logging/LogFormat")
    })
  )
})
