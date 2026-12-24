/**
 * The part of an OTLP/JSON traces request that the local viewer needs to render.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"

import { SpanKey } from "@beep/observability/Keys"

import { $I } from "./internal/identity.ts"

class AttributeValue extends S.Opaque<AttributeValue, { readonly brand: unique symbol }>()(
  S.Struct({
    stringValue: S.optionalKey(S.String).pipe(S.annotateKey({ description: "A string attribute" })),
    intValue: S.optionalKey(S.String).pipe(S.annotateKey({ description: "A decimal integer attribute" }))
  }).pipe($I.annotate("AttributeValue", { description: "A text or integer attribute in OTLP JSON" }))
) {}

class Attribute extends S.Opaque<Attribute, { readonly brand: unique symbol }>()(
  S.Struct({
    key: SpanKey.pipe(S.annotateKey({ description: "The span attribute's key" })),
    value: AttributeValue.pipe(S.annotateKey({ description: "The span attribute's value" }))
  }).pipe($I.annotate("Attribute", { description: "An attribute sent to the local viewer" }))
) {}

// The viewer renders milliseconds. Dividing as bigint before converting bounds the number
// without rounding the original nanoseconds to a floating-point value.
const unixNanosForDisplay = S.BigIntFromString.pipe(
  S.decodeTo(S.DateTimeUtcFromMillis, {
    decode: SchemaGetter.transform((nanos) => Number(nanos / 1_000_000n)),
    encode: SchemaGetter.transform((millis) => BigInt(millis) * 1_000_000n)
  })
)

/**
 * A span as the local viewer reads it
 *
 * **Details**
 *
 * The fields the viewer reads from each span.
 *
 * @see {@link ViewerSpan.Encoded} for fields such as `spanId` and `parentSpanId`
 * @category models
 */
export class ViewerSpan extends S.Opaque<ViewerSpan, { readonly brand: unique symbol }>()(
  S.Struct({
    spanId: S.NonEmptyString.pipe(S.annotateKey({ description: "The span ID" })),
    parentSpanId: S.optionalKey(S.String).pipe(S.annotateKey({ description: "The parent span ID, if present" })),
    name: S.NonEmptyString.pipe(S.annotateKey({ description: "The operation name" })),
    startTimeUnixNano: unixNanosForDisplay.pipe(S.annotateKey({ description: "The recorded timestamp" })),
    attributes: S.Array(Attribute).pipe(S.annotateKey({ description: "The displayed attributes" }))
  }).pipe($I.annotate("ViewerSpan", { description: "A span as the local viewer reads it" }))
) {
  static readonly decodeOption = S.decodeOption(ViewerSpan)
}

export declare namespace ViewerSpan {
  /**
   * A span as written in the OTLP payload, with nanosecond time and display attributes.
   *
   * @see {@link ViewerSpan} for the schema that checks fields such as `spanId` and `parentSpanId`
   * @category models
   */
  export interface Encoded {
    readonly spanId: string
    readonly parentSpanId?: string
    readonly name: string
    readonly startTimeUnixNano: string
    readonly attributes: ReadonlyArray<{
      readonly key: SpanKey.Encoded
      readonly value: { readonly stringValue?: string; readonly intValue?: string }
    }>
  }
}

class ScopeSpans extends S.Opaque<ScopeSpans, { readonly brand: unique symbol }>()(
  S.Struct({
    spans: S.Array(ViewerSpan).pipe(S.annotateKey({ description: "The spans in this instrumentation scope" }))
  }).pipe($I.annotate("ScopeSpans", { description: "Spans under an OTLP instrumentation scope" }))
) {}

class ResourceSpans extends S.Opaque<ResourceSpans, { readonly brand: unique symbol }>()(
  S.Struct({
    scopeSpans: S.Array(ScopeSpans).pipe(S.annotateKey({ description: "Instrumentation scopes of this resource" }))
  }).pipe($I.annotate("ResourceSpans", { description: "Spans under an OTLP resource" }))
) {}

/**
 * The local viewer's OTLP trace projection
 *
 * **Details**
 *
 * The local viewer's projection of an OTLP traces request.
 *
 * @see {@link ViewerTrace.Encoded} for the `resourceSpans` field
 * @category models
 */
export class ViewerTrace extends S.Opaque<ViewerTrace, { readonly brand: unique symbol }>()(
  S.Struct({
    resourceSpans: S.Array(ResourceSpans).pipe(S.annotateKey({ description: "Resources in the traces request" }))
  }).pipe($I.annotate("ViewerTrace", { description: "The local viewer's OTLP trace projection" }))
) {}

export declare namespace ViewerTrace {
  /**
   * Spans grouped by resource and instrumentation scope on the wire.
   *
   * @see {@link ViewerTrace} for the schema that checks the `resourceSpans` field
   * @category models
   */
  export interface Encoded {
    readonly resourceSpans: ReadonlyArray<{
      readonly scopeSpans: ReadonlyArray<{ readonly spans: ReadonlyArray<ViewerSpan.Encoded> }>
    }>
  }
}
