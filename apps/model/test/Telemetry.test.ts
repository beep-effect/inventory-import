/**
 * Where the model's Worker sends its own telemetry (host-05): the exporter it binds while it is put together, for the
 * collector the stack hands it (`ModelWorkerCollector`). Read here on a runtime context of the test's, which writes
 * down every key the Worker binds onto itself and the value bound under it, as a deploy's would, and the value is
 * resolved as a deploy resolves it. What it holds: with no collector, the stage's rule for a preview, a test stage, a
 * personal one, or staging and production with no address (`packages/infra/test/StagePlan.test.ts`), the Worker binds
 * no exporter, so nothing is sent and nothing waits; with one, it binds Alchemy's list of OTLP destinations, and only
 * that: each signal's path under the collector's base address with its header, bound as a secret when there is a
 * header, so the collector's credential is never a plain Worker variable. What it does not hold: a running Worker
 * reading them back, and a real collector.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import type * as Cause from "effect/Cause"
import type * as Config from "effect/Config"
import * as Effect from "effect/Effect"
import * as HashMap from "effect/HashMap"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as Redacted from "effect/Redacted"
import * as Ref from "effect/Ref"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as TestSchema from "effect/testing/TestSchema"

import * as Output from "alchemy/Output"
import { RuntimeContext } from "alchemy/RuntimeContext"
import * as State from "alchemy/State"

import { withStatics } from "@beep/schema/SchemaUtils/withStatics"

import { Collector, ModelWorkerCollector } from "@inventory/model-app/Worker"

import { ModelTelemetry, exporterFor } from "../src/Telemetry.layer.ts"

/** A collector as the stack hands it for staging: its base address and its header. */
const staging: Collector = Collector.make({
  url: "https://otel.example.test/otlp",
  authorization: O.some(Redacted.make("Basic abc"))
})

/** One that asks for no header. */
const open: Collector = Collector.make({ url: "https://otel.example.test/otlp", authorization: O.none() })

/** A binding as a deploy stores it, keeping credentials redacted until decode. */
const Bound = S.TaggedUnion({
  Secret: { text: S.Redacted(S.String) },
  Plain: { text: S.String }
})
type Bound = typeof Bound.Type

const BoundFromScalar = S.Union([S.String, Bound.cases.Secret.fields.text]).pipe(
  S.decodeTo(
    Bound,
    SchemaTransformation.transform({
      decode: (text) => (P.isString(text) ? Bound.cases.Plain.make({ text }) : Bound.cases.Secret.make({ text })),
      encode: Bound.match({
        Plain: ({ text }) => text,
        Secret: ({ text }) => text
      })
    })
  ),
  withStatics((schema) => ({
    decodeUnknownEffect: S.decodeUnknownEffect(schema),
    decodeEffect: S.decodeEffect(schema)
  }))
)

/** Every key `layer` binds onto the Worker while it is built, with its value resolved as a deploy resolves it. */
const boundBy = Effect.fnUntraced(
  function* <E>(
    layer: Layer.Layer<never, E, RuntimeContext>
  ): Effect.fn.Return<
    HashMap.HashMap<string, Bound>,
    E | Config.ConfigError | Output.InvalidReferenceError | Output.MissingSourceError | S.SchemaError,
    State.State
  > {
    const bound = yield* Ref.make(HashMap.empty<string, Output.Output>())
    const context = RuntimeContext.of({
      Type: "Test",
      id: "ModelWorker",
      env: {},
      get: Effect.fn("RuntimeContext.get")(function* (): Effect.fn.Return<undefined> {
        return yield* Effect.undefined
      }),
      set: Effect.fn("RuntimeContext.set")(function* (key, output): Effect.fn.Return<string> {
        yield* Ref.update(bound, HashMap.set(key, output))
        return key
      })
    })
    yield* layer.pipe(Layer.build, Effect.scoped, Effect.provideService(RuntimeContext, context))
    const outputs = yield* Ref.get(bound)
    const resolved = yield* Effect.forEach(
      HashMap.toEntries(outputs),
      ([key, output]) =>
        Output.evaluate<unknown, never>(output, {}).pipe(
          Effect.flatMap(BoundFromScalar.decodeUnknownEffect),
          Effect.map((value): readonly [string, Bound] => [key, value])
        ),
      { concurrency: 1 }
    )
    return HashMap.fromIterable(resolved)
  },
  Effect.provideService(State.State, State.InMemoryService())
)

/** Alchemy's list of OTLP destinations, as the Worker reads it back. */
const Destinations = S.Array(
  S.Struct({
    traces: S.Struct({ url: S.String, headers: S.Record(S.String, S.String) }),
    logs: S.Struct({ url: S.String, headers: S.Record(S.String, S.String) }),
    metrics: S.Struct({ url: S.String, headers: S.Record(S.String, S.String) })
  })
).pipe(
  S.fromJsonString,
  withStatics((schema) => ({ decodeEffect: S.decodeEffect(schema) }))
)

/** The decoded value of `Destinations`. */
type Destinations = typeof Destinations.Type

/** Each signal under the collector's base address, with `headers` on each. */
const toCollector = (headers: Record<string, string>) => [
  {
    traces: { url: "https://otel.example.test/otlp/v1/traces", headers },
    logs: { url: "https://otel.example.test/otlp/v1/logs", headers },
    metrics: { url: "https://otel.example.test/otlp/v1/metrics", headers }
  }
]

/** The one key the exporter binds: how it is stored, and the destinations it holds. */
const exportersOf = Effect.fnUntraced(function* (
  bound: HashMap.HashMap<string, Bound>
): Effect.fn.Return<
  { readonly kind: Bound["_tag"]; readonly destinations: Destinations },
  Cause.NoSuchElementError | S.SchemaError
> {
  expect(A.fromIterable(HashMap.keys(bound))).toEqual(["ALCHEMY_OTEL_EXPORTERS"])
  const exporters = yield* HashMap.get(bound, "ALCHEMY_OTEL_EXPORTERS").pipe(Effect.fromOption)
  return {
    kind: exporters._tag,
    destinations: yield* Destinations.decodeEffect(
      Bound.match(exporters, { Secret: ({ text }) => Redacted.value(text), Plain: ({ text }) => text })
    )
  }
})

describe("the model Worker's exporter", () => {
  const bindingAsserts = new TestSchema.Asserts(BoundFromScalar)

  it("generates valid scalar bindings", () => bindingAsserts.arbitrary().verifyGeneration())

  it.effect("round-trips scalar bindings", () => bindingAsserts.verifyRoundTripEffect())

  it.effect("encodes a plain binding as a string", () =>
    bindingAsserts.encoding().succeedEffect(Bound.cases.Plain.make({ text: "collector" }), "collector")
  )

  it.effect("encodes a secret binding as a Redacted string", () => {
    const text = Redacted.make("Basic abc")
    return bindingAsserts.encoding().succeedEffect(Bound.cases.Secret.make({ text }), text)
  })

  it.effect("decodes a secret binding without unwrapping its credential", () => {
    const text = Redacted.make("Basic abc")
    return BoundFromScalar.decodeEffect(text).pipe(
      Effect.map((bound) => expect(bound).toEqual(Bound.cases.Secret.make({ text })))
    )
  })

  it.effect(
    "refuses an array holding the same text as a valid binding",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, HashMap.HashMap<string, Bound>> {
      const invalid = Layer.effectDiscard(
        RuntimeContext.use(({ set }) => set("ALCHEMY_OTEL_EXPORTERS", Output.literal(["[]"])))
      )
      const rejected = yield* boundBy(invalid).pipe(Effect.flip)
      expect(rejected).toBeInstanceOf(S.SchemaError)
    })
  )

  it.effect(
    "is none for a stage with no collector: nothing is bound",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      Config.ConfigError | Output.InvalidReferenceError | Output.MissingSourceError | S.SchemaError
    > {
      const forNone = yield* O.none<Collector>().pipe(exporterFor, boundBy)
      // What the Worker builds when the stack hands it nothing.
      const given = yield* boundBy(ModelTelemetry)
      expect([HashMap.size(forNone), HashMap.size(given)]).toEqual([0, 0])
    })
  )

  it.effect(
    "binds Alchemy's OTLP destinations, and only them, as a secret, for the collector the stack hands it",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      | Config.ConfigError
      | Output.InvalidReferenceError
      | Output.MissingSourceError
      | Cause.NoSuchElementError
      | S.SchemaError
    > {
      const forStaging = yield* O.some(staging).pipe(exporterFor, boundBy, Effect.flatMap(exportersOf))
      const given = yield* boundBy(ModelTelemetry).pipe(
        Effect.provideService(ModelWorkerCollector, O.some(staging)),
        Effect.flatMap(exportersOf)
      )
      const expected = { kind: "Secret", destinations: toCollector({ authorization: "Basic abc" }) }
      expect([forStaging, given]).toEqual([expected, expected])
    })
  )

  it.effect(
    "binds them as plain text for a collector that asks for no header, which holds no credential",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      | Config.ConfigError
      | Output.InvalidReferenceError
      | Output.MissingSourceError
      | Cause.NoSuchElementError
      | S.SchemaError
    > {
      const forOpen = yield* O.some(open).pipe(exporterFor, boundBy, Effect.flatMap(exportersOf))
      expect(forOpen).toEqual({ kind: "Plain", destinations: toCollector({}) })
    })
  )
})
