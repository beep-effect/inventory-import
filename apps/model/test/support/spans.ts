/** The spans a test records, the library's count of commands, and attribute inspection for the model Worker tests. */

import { assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Formatter from "effect/Formatter"
import { dual } from "effect/Function"
import * as Metric from "effect/Metric"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Tracer from "effect/Tracer"
import * as OtlpResource from "effect/observability/OtlpResource"

import * as Domain from "@alchemy.run/domain"

/** A tracer that keeps every span it starts in `spans`. */
export const recordInto = (spans: Array<Tracer.NativeSpan>) =>
  Tracer.make({
    span: (options) => {
      const span = new Tracer.NativeSpan(options)
      spans.push(span)
      return span
    }
  })

/**
 * The library's count of `command` with `outcome`, read from the metric registry. `decider` is the aggregate or the
 * decision that decides the command, by its name.
 */
export const commandCount = ({
  decider,
  command,
  outcome
}: {
  readonly decider: string
  readonly command: string
  readonly outcome: string
}) =>
  Domain.Telemetry.commands.pipe(
    Metric.withAttributes({ "domain.aggregate": decider, "domain.command": command, "domain.outcome": outcome }),
    Metric.value,
    Effect.map((state) => state.count)
  )

/** A span as the test compares it: its name, its trace, and its original attributes. */
class Seen extends S.Opaque<Seen, { readonly brand: unique symbol }>()(
  S.Struct({
    name: S.String.pipe(S.annotateKey({ description: "The recorded span name" })),
    traceId: S.String.pipe(S.annotateKey({ description: "The trace this span belongs to" })),
    attributes: S.Record(S.String, S.Unknown).pipe(S.annotateKey({ description: "The span's original attributes" }))
  }).annotate({ description: "A span projected for assertions" })
) {}

export const seenOf = (span: Tracer.NativeSpan): Seen =>
  Seen.make({
    name: span.name,
    traceId: span.traceId,
    attributes: R.fromEntries(span.attributes)
  })

class Recorded extends S.Opaque<Recorded, { readonly brand: unique symbol }>()(
  S.Struct({
    spans: S.Array(Seen).pipe(S.annotateKey({ description: "Spans ended during the calls" })),
    counted: S.Struct({
      accepted: S.Finite.pipe(S.annotateKey({ description: "Increase in accepted calls" })),
      refused: S.Finite.pipe(S.annotateKey({ description: "Increase in refused calls" }))
    }).pipe(S.annotateKey({ description: "Change in call counters during the test" }))
  }).annotate({ description: "Spans and metric changes recorded by the test" })
) {}

/** The recorded span with this name; the test fails when none was recorded. */
const named: {
  (name: string): (recorded: Recorded) => Seen
  (recorded: Recorded, name: string): Seen
} = dual(2, (recorded: Recorded, name: string): Seen => {
  const found = A.findFirst(recorded.spans, (span) => span.name === name)
  assertTrue(O.isSome(found), `Expected recorded span "${name}"`)
  return found.value
})

export const personalAttributes = (personal: string) => (attributes: ReadonlyArray<unknown>) =>
  A.filter(attributes, (value) =>
    Str.includes(personal)(Formatter.formatJson(OtlpResource.unknownToAttributeValue(value)))
  )

/** Schema and type for the trace snapshot used by both suites, and the lookup of one recorded span by name. */
export const spanFixture = { Recorded, named }
export type { Recorded }
