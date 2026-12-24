/**
 * Frame-first JSONL codecs. Payload validation runs only for selected lines.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual, pipe } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as SchemaAST from "effect/SchemaAST"
import type * as SchemaIssue from "effect/SchemaIssue"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as Tuple from "effect/Tuple"

import { UnknownValue } from "@beep/schema/Wire"
import * as O from "@beep/utils/Option"

import type { MalformedLine } from "./JsonlError.schema.ts"
import { InvalidData, UnknownEvent, UnserializableData } from "./JsonlError.schema.ts"
import type { DataSchema, JsonlEvent } from "./JsonlEvent.ts"
import { Line } from "./Line.ts"
import { LineSlice } from "./LineSlice.schema.ts"
import { $I } from "./internal/identity.ts"
import { isRecordLike } from "./internal/merge.ts"

/**
 * An envelope frame with an undecoded payload.
 *
 * **Example** (Read a frame without validating its payload)
 * ```ts
 * import { EnvelopeFrame } from "@beep/jsonl/Envelope";
 * import * as S from "effect/Schema";
 * import * as Result from "effect/Result";
 * const result = S.decodeResult(EnvelopeFrame)({ at: "2026-10-06T00:00:00Z", event: "started", data: null });
 * Result.isSuccess(result) // => true
 * ```
 * @see {@link EnvelopeFrame.Encoded} for fields such as `event` and `at`
 * @category models
 */
export class EnvelopeFrame extends S.Opaque<EnvelopeFrame, { readonly brand: unique symbol }>()(
  S.Struct({
    at: S.DateTimeUtcFromString,
    event: S.String,
    scope: S.optionalKey(S.String),
    data: S.Unknown
  }).pipe($I.annotate("EnvelopeFrame", { description: "An envelope frame with an undecoded payload." }))
) {}
export declare namespace EnvelopeFrame {
  /**
   * `EnvelopeFrame` as it is encoded.
   *
   * @see {@link EnvelopeFrame} for the schema that checks fields such as `event` and `at`
   * @category models
   */
  export interface Encoded {
    readonly event: string
    readonly at: string
    readonly data: unknown
    readonly scope?: string
  }
}

/**
 * The input codec {@link Envelope.input} builds for one event tag and payload.
 * @category models
 */
export type EnvelopeInputSchema<Tag extends string, Data> = S.Struct<{
  readonly at: S.DateTimeUtcFromString
  readonly event: S.tag<Tag>
  readonly scope: S.optionalKey<S.String>
  readonly data: S.Codec<Data, unknown>
}>

/**
 * The decoded-envelope codec {@link Envelope.schema} builds for one event tag and payload.
 * @category models
 */
export type EnvelopeSchema<Tag extends string, Data> = S.Struct<{
  readonly at: S.DateTimeUtc
  readonly event: S.tag<Tag>
  readonly scope: S.optionalKey<S.String>
  readonly data: S.Codec<Data, unknown>
  readonly line: typeof LineSlice
}>

const input: {
  <Tag extends string, Data>(tag: Tag, data: S.Codec<Data, unknown>): EnvelopeInputSchema<Tag, Data>
  <Data>(data: S.Codec<Data, unknown>): <Tag extends string>(tag: Tag) => EnvelopeInputSchema<Tag, Data>
} = dual(2, <Tag extends string, Data>(tag: Tag, data: S.Codec<Data, unknown>): EnvelopeInputSchema<Tag, Data> =>
  S.Struct({
    at: S.DateTimeUtcFromString,
    event: S.tag(tag),
    scope: S.optionalKey(S.String),
    data
  }).annotate({ description: "An event input with its wire timestamp and payload codecs." })
)

const schema: {
  <Tag extends string, Data>(tag: Tag, data: S.Codec<Data, unknown>): EnvelopeSchema<Tag, Data>
  <Data>(data: S.Codec<Data, unknown>): <Tag extends string>(tag: Tag) => EnvelopeSchema<Tag, Data>
} = dual(2, <Tag extends string, Data>(tag: Tag, data: S.Codec<Data, unknown>): EnvelopeSchema<Tag, Data> =>
  S.Struct({ ...input(tag, data).fields, at: S.DateTimeUtc, line: LineSlice }).annotate({
    description: "A selected event with its decoded payload and source line."
  })
)

export type Envelope<Tag extends string, Data> = EnvelopeSchema<Tag, Data>["Type"]

/**
 * An envelope without a source line, accepted by the encoder.
 * @category models
 */
export type EnvelopeInput<Tag extends string, Data> = EnvelopeInputSchema<Tag, Data>["Type"]

/**
 * The envelope produced by an event definition's codec.
 * @category models
 */
export type EnvelopeOf<E extends JsonlEvent.Any> = E["envelope"]["Type"]

/**
 * The discriminated union carried by a registry.
 * @category models
 */
export type EnvelopeUnion<R extends JsonlEvent.Registry> = EnvelopeOf<R[number]>

/**
 * Registry envelopes whose discriminant belongs to T.
 * @category models
 */
export type EnvelopeWithTag<R extends JsonlEvent.Registry, T extends string> = Extract<
  EnvelopeUnion<R>,
  { readonly event: T }
>

type DecodeError = MalformedLine | InvalidData | UnknownEvent
type EncodeError = UnknownEvent | InvalidData | UnserializableData
type InputOf<E extends JsonlEvent.Any> = E extends JsonlEvent.Any
  ? Omit<EnvelopeOf<E>, "line" | "scope"> & { readonly scope?: string | undefined }
  : never
type Encoding<R extends JsonlEvent.Registry> = InputOf<R[number]>

class Registry<R extends JsonlEvent.Registry> {
  readonly events: ReadonlyArray<R[number]>
  readonly index: HashMap.HashMap<string, number>

  constructor(events: R) {
    this.events = A.copy(events)
    this.index = HashMap.fromIterable(A.map(this.events, (event, position) => Tuple.make(event.tag, position)))
  }
}

const registry = <const R extends JsonlEvent.Registry>(events: R | Registry<R>): Registry<R> =>
  events instanceof Registry ? events : new Registry(events)

const definition: {
  <R extends JsonlEvent.Registry>(events: R | Registry<R>, tag: string): O.Option<R[number]>
  (tag: string): <R extends JsonlEvent.Registry>(events: R | Registry<R>) => O.Option<R[number]>
} = dual(2, <R extends JsonlEvent.Registry>(events: R | Registry<R>, tag: string): O.Option<R[number]> => {
  const owned = registry(events)
  return HashMap.get(owned.index, tag).pipe(O.flatMap((position) => A.get(owned.events, position)))
})
const decodeFrame = S.decodeUnknownResult(EnvelopeFrame)
const encodeAt = S.encodeUnknownResult(S.DateTimeUtcFromString)
const encodeScope = S.encodeUnknownResult(
  S.Struct({ scope: S.optionalKey(S.String) }).pipe(
    $I.annotate("EnvelopeScope", { description: "The optional scope key an encoder input writes." })
  )
)
const emptyLine = LineSlice.make({ offset: 0, end: 0, length: 0, text: "", terminated: false })

const payloadError: {
  (data: DataSchema, value: unknown): (error: S.SchemaError) => S.SchemaError
  (error: S.SchemaError, data: DataSchema, value: unknown): S.SchemaError
} = dual(3, (error: S.SchemaError, data: DataSchema, value: unknown): S.SchemaError => {
  const decoded = S.decodeUnknownResult(data)(value)
  return Result.isFailure(decoded) ? decoded.failure : error
})

const completeResult: {
  <R extends JsonlEvent.Registry>(
    frame: EnvelopeFrame,
    events: R | Registry<R>,
    line: LineSlice
  ): Result.Result<EnvelopeUnion<R>, DecodeError>
  <R extends JsonlEvent.Registry>(
    events: R | Registry<R>,
    line: LineSlice
  ): (frame: EnvelopeFrame) => Result.Result<EnvelopeUnion<R>, DecodeError>
} = dual(
  3,
  <R extends JsonlEvent.Registry>(
    frame: EnvelopeFrame,
    events: R | Registry<R>,
    line: LineSlice
  ): Result.Result<EnvelopeUnion<R>, DecodeError> => {
    const owned = registry(events)
    const found = definition(owned, frame.event)
    if (O.isNone(found)) {
      return Result.fail(
        UnknownEvent.make({ line, event: frame.event, known: A.map(owned.events, (event) => event.tag) })
      )
    }
    const codec: R[number]["envelope"] = found.value.envelope
    return S.decodeResult(codec)(Struct.assign(frame, { line })).pipe(
      Result.mapError((error) =>
        InvalidData.make({ line, event: O.some(frame.event), error: payloadError(error, found.value.data, frame.data) })
      )
    )
  }
)

const frameResult = (
  line: LineSlice
): Result.Result<EnvelopeFrame & { readonly line: LineSlice }, MalformedLine | InvalidData> =>
  Line.parseResult(line).pipe(
    Result.flatMap(({ value }) =>
      decodeFrame(value).pipe(Result.mapError((error) => InvalidData.make({ line, event: O.none(), error })))
    ),
    Result.map((frame) => Struct.assign(frame, { line }))
  )

const decodeResult: {
  <const R extends JsonlEvent.Registry>(
    line: LineSlice,
    events: R | Registry<R>
  ): Result.Result<EnvelopeUnion<R>, DecodeError>
  <const R extends JsonlEvent.Registry>(
    events: R | Registry<R>
  ): (line: LineSlice) => Result.Result<EnvelopeUnion<R>, DecodeError>
} = dual(
  2,
  <R extends JsonlEvent.Registry>(
    line: LineSlice,
    events: R | Registry<R>
  ): Result.Result<EnvelopeUnion<R>, DecodeError> =>
    frameResult(line).pipe(Result.flatMap(completeResult(events, line)))
)

const decodeSelectedResult: {
  <const R extends JsonlEvent.Registry>(
    line: LineSlice,
    events: R | Registry<R>,
    select: (frame: EnvelopeFrame) => boolean
  ): O.Option<Result.Result<EnvelopeUnion<R>, DecodeError>>
  <const R extends JsonlEvent.Registry>(
    events: R | Registry<R>,
    select: (frame: EnvelopeFrame) => boolean
  ): (line: LineSlice) => O.Option<Result.Result<EnvelopeUnion<R>, DecodeError>>
} = dual(
  3,
  <R extends JsonlEvent.Registry>(
    line: LineSlice,
    events: R | Registry<R>,
    select: (frame: EnvelopeFrame) => boolean
  ): O.Option<Result.Result<EnvelopeUnion<R>, DecodeError>> => {
    const frame = frameResult(line)
    if (Result.isFailure(frame)) return frame.failure.pipe(Result.fail, O.some)
    return select(frame.success) ? O.some(completeResult(frame.success, events, line)) : O.none()
  }
)

const decodeAllResult: {
  <const R extends JsonlEvent.Registry>(
    text: string,
    events: R | Registry<R>
  ): ReadonlyArray<Result.Result<EnvelopeUnion<R>, DecodeError>>
  <const R extends JsonlEvent.Registry>(
    events: R | Registry<R>
  ): (text: string) => ReadonlyArray<Result.Result<EnvelopeUnion<R>, DecodeError>>
} = dual(
  2,
  <R extends JsonlEvent.Registry>(
    text: string,
    events: R | Registry<R>
  ): ReadonlyArray<Result.Result<EnvelopeUnion<R>, DecodeError>> =>
    pipe(
      Line.split(text),
      A.filter((line) => !Line.isBlank(line)),
      A.map(decodeResult(registry(events)))
    )
)

const lastValidResult: {
  <const R extends JsonlEvent.Registry>(text: string, events: R | Registry<R>): O.Option<EnvelopeUnion<R>>
  <const R extends JsonlEvent.Registry>(events: R | Registry<R>): (text: string) => O.Option<EnvelopeUnion<R>>
} = dual(2, <R extends JsonlEvent.Registry>(text: string, events: R | Registry<R>): O.Option<EnvelopeUnion<R>> => {
  const owned = registry(events)
  return pipe(
    Line.split(text),
    A.findLast((line) => (Line.isBlank(line) ? O.none() : Result.getSuccess(decodeResult(line, owned))))
  )
})

const reachesWireContainerFrom: {
  (ancestors: ReadonlyArray<SchemaAST.AST>): (ast: SchemaAST.AST) => boolean
  (ast: SchemaAST.AST, ancestors: ReadonlyArray<SchemaAST.AST>): boolean
} = dual(2, (ast: SchemaAST.AST, ancestors: ReadonlyArray<SchemaAST.AST>): boolean => {
  if (A.some(ancestors, (ancestor) => ancestor === ast)) return false
  if (SchemaAST.isObjects(ast)) return true
  const next = A.append(ancestors, ast)
  if (SchemaAST.isUnion(ast)) return A.some(ast.types, reachesWireContainerFrom(next))
  if (SchemaAST.isSuspend(ast)) return reachesWireContainerFrom(ast.thunk(), next)
  return P.isNotUndefined(ast.encoding) && A.some(ast.encoding, (link) => reachesWireContainerFrom(link.to, next))
})

const reachesWireContainer = (ast: SchemaAST.AST): boolean => reachesWireContainerFrom(ast, A.empty())

type PatchAst = (ast: SchemaAST.AST) => SchemaAST.AST
type PatchedEncoding = SchemaAST.AST["encoding"]

const classProvenanceMarker = (ast: SchemaAST.Declaration): string | undefined => {
  const identifier = ast.annotations?.identifier
  return P.isFunction(ast.annotations?.["~constructor"]) && P.isString(identifier)
    ? `~effect/Schema/Class/${identifier}`
    : undefined
}

const passesThroughAsPlainRecord: {
  (
    marker: string | undefined,
    links: NonNullable<PatchedEncoding>
  ): (value: unknown) => value is Record<string, unknown>
  (value: unknown, marker: string | undefined, links: NonNullable<PatchedEncoding>): value is Record<string, unknown>
} = dual(
  3,
  (value: unknown, marker: string | undefined, links: NonNullable<PatchedEncoding>): value is Record<string, unknown> =>
    isRecordLike(value) &&
    (P.isUndefined(marker) || O.exists(R.get(value, marker), (found) => found === marker)) &&
    A.some(links, (link) => reachesWireContainer(link.to))
)

const patchDeclaration: {
  (links: NonNullable<PatchedEncoding>, encoding: PatchedEncoding): (ast: SchemaAST.Declaration) => SchemaAST.AST
  (ast: SchemaAST.Declaration, links: NonNullable<PatchedEncoding>, encoding: PatchedEncoding): SchemaAST.AST
} = dual(
  3,
  (ast: SchemaAST.Declaration, links: NonNullable<PatchedEncoding>, encoding: PatchedEncoding): SchemaAST.AST => {
    const marker = classProvenanceMarker(ast)
    return new SchemaAST.Declaration(
      ast.typeParameters,
      ast.run,
      ast.annotations,
      ast.checks,
      encoding,
      ast.context,
      ast.encodingChecks,
      () =>
        Effect.fnUntraced(function* (
          value: unknown,
          self: SchemaAST.Declaration,
          options: SchemaAST.ParseOptions
        ): Effect.fn.Return<unknown, SchemaIssue.Issue> {
          if (passesThroughAsPlainRecord(value, marker, links)) {
            return R.filter(value, (_, key) => !Str.startsWith("~effect/Schema/Class/")(key))
          }
          const run = P.isNotUndefined(ast.encodingRun) ? ast.encodingRun : ast.run
          return yield* run(ast.typeParameters)(value, self, options)
        })
    )
  }
)

const rebuildAroundPatchedEncoding: {
  (encoding: PatchedEncoding, patchAst: PatchAst): (ast: SchemaAST.AST) => SchemaAST.AST
  (ast: SchemaAST.AST, encoding: PatchedEncoding, patchAst: PatchAst): SchemaAST.AST
} = dual(3, (ast: SchemaAST.AST, encoding: PatchedEncoding, patchAst: PatchAst): SchemaAST.AST => {
  if (SchemaAST.isSuspend(ast)) {
    return new SchemaAST.Suspend(() => patchAst(ast.thunk()), ast.annotations, undefined, encoding, ast.context)
  }
  if (SchemaAST.isUnion(ast)) {
    return new SchemaAST.Union(
      A.map(ast.types, patchAst),
      ast.options,
      ast.annotations,
      ast.checks,
      encoding,
      ast.context,
      ast.encodingChecks
    )
  }
  if (SchemaAST.isObjects(ast)) {
    return new SchemaAST.Objects(
      ast.propertySignatures,
      ast.indexSignatures,
      ast.annotations,
      ast.checks,
      encoding,
      ast.context,
      ast.encodingChecks
    )
  }
  return SchemaAST.isDeclaration(ast) && P.isNotUndefined(ast.encoding)
    ? patchDeclaration(ast, ast.encoding, encoding)
    : ast
})

const patchCodec = (data: DataSchema): DataSchema => {
  let memo: ReadonlyArray<readonly [SchemaAST.AST, SchemaAST.AST]> = []
  const patchAst = (ast: SchemaAST.AST): SchemaAST.AST => {
    const cached = A.findFirst(memo, ([original]) => original === ast)
    if (O.isSome(cached)) return cached.value[1]
    const encoding = P.isUndefined(ast.encoding)
      ? undefined
      : A.map(ast.encoding, (link) => new SchemaAST.Link(patchAst(link.to), link.transformation))
    const rewritten = rebuildAroundPatchedEncoding(ast, encoding, patchAst)
    memo = A.append(memo, Tuple.make(ast, rewritten))
    return rewritten
  }
  return S.make<DataSchema>(patchAst(data.ast))
}

const encodeResultWith: {
  <R extends JsonlEvent.Registry>(
    envelope: Encoding<NoInfer<R>>,
    events: R | Registry<R>,
    patch: boolean
  ): Result.Result<string, EncodeError>
  <R extends JsonlEvent.Registry>(
    events: R | Registry<R>,
    patch: boolean
  ): (envelope: Encoding<NoInfer<R>>) => Result.Result<string, EncodeError>
} = dual(
  3,
  <R extends JsonlEvent.Registry>(
    envelope: Encoding<NoInfer<R>>,
    events: R | Registry<R>,
    patch: boolean
  ): Result.Result<string, EncodeError> => {
    const owned = registry(events)
    const found = definition(owned, envelope.event)
    if (O.isNone(found)) {
      return Result.fail(
        UnknownEvent.make({ line: emptyLine, event: envelope.event, known: A.map(owned.events, (event) => event.tag) })
      )
    }
    const encoded = Result.all({
      data: S.encodeUnknownResult(patch ? patchCodec(found.value.data) : found.value.data)(envelope.data),
      at: encodeAt(envelope.at),
      scope: encodeScope(O.getSomesStruct({ scope: O.fromUndefinedOr(envelope.scope) }))
    })
    if (Result.isFailure(encoded))
      return Result.fail(InvalidData.make({ line: emptyLine, event: O.some(envelope.event), error: encoded.failure }))
    const { at, scope, data } = encoded.success
    return UnknownValue.FromJson.encodeResult({
      at,
      event: envelope.event,
      ...scope,
      data: P.isUndefined(data) ? null : data
    }).pipe(
      Result.map((text) => `${text}\n`),
      Result.mapError((cause) => UnserializableData.make({ event: envelope.event, cause }))
    )
  }
)

type Encoder = {
  <const R extends JsonlEvent.Registry>(
    envelope: Encoding<NoInfer<R>>,
    events: R | Registry<R>
  ): Result.Result<string, EncodeError>
  <const R extends JsonlEvent.Registry>(
    events: R | Registry<R>
  ): (envelope: Encoding<NoInfer<R>>) => Result.Result<string, EncodeError>
}

const encodeResult: Encoder = dual(
  2,
  <R extends JsonlEvent.Registry>(envelope: Encoding<NoInfer<R>>, events: R | Registry<R>) =>
    encodeResultWith(envelope, events, false)
)

const encodePatchResult: Encoder = dual(
  2,
  <R extends JsonlEvent.Registry>(envelope: Encoding<NoInfer<R>>, events: R | Registry<R>) =>
    encodeResultWith(envelope, events, true)
)

const decode: {
  <const R extends JsonlEvent.Registry>(
    line: LineSlice,
    events: R | Registry<R>
  ): Effect.Effect<EnvelopeUnion<R>, DecodeError>
  <const R extends JsonlEvent.Registry>(
    events: R | Registry<R>
  ): (line: LineSlice) => Effect.Effect<EnvelopeUnion<R>, DecodeError>
} = dual(
  2,
  Effect.fn("Envelope.decode")(function* <R extends JsonlEvent.Registry>(
    line: LineSlice,
    events: R | Registry<R>
  ): Effect.fn.Return<EnvelopeUnion<R>, DecodeError> {
    return yield* Effect.fromResult(decodeResult(line, events))
  })
)

const encode: {
  <const R extends JsonlEvent.Registry>(
    envelope: Encoding<NoInfer<R>>,
    events: R | Registry<R>
  ): Effect.Effect<string, EncodeError>
  <const R extends JsonlEvent.Registry>(
    events: R | Registry<R>
  ): (envelope: Encoding<NoInfer<R>>) => Effect.Effect<string, EncodeError>
} = dual(
  2,
  Effect.fn("Envelope.encode")(function* <R extends JsonlEvent.Registry>(
    envelope: Encoding<NoInfer<R>>,
    events: R | Registry<R>
  ): Effect.fn.Return<string, EncodeError> {
    return yield* Effect.fromResult(encodeResult(envelope, events))
  })
)

/**
 * Synchronous codecs and their lazy Effect counterparts. Each binary operation
 * takes the processed line, text or envelope first; supplying only the registry
 * returns its pipeable form. Selected decoding filters the frame before data.
 *
 * **Example** (Decode in a pipeline)
 * ```ts
 * import { Envelope } from "@beep/jsonl/Envelope";
 * import { JsonlEvent } from "@beep/jsonl/JsonlEvent";
 * import { Line } from "@beep/jsonl/Line";
 * import { pipe } from "effect/Function";
 * import * as A from "effect/Array";
 * import * as O from "effect/Option";
 * import * as S from "effect/Schema";
 * const events = [JsonlEvent.make("started", { data: S.String })];
 * const decoded = pipe(Line.split('{"at":"2026-10-06T00:00:00Z","event":"started","data":"ready"}'), A.head, O.map(Envelope.decodeResult(events)));
 * O.isSome(decoded) // => true
 * ```
 * @category converting
 */
export const Envelope = {
  /**
   * Copies event membership and order into an owned readonly registry and compiles its tag index once.
   *
   * **Example** (Keep caller mutation outside the registry)
   * ```ts
   * import { Envelope } from "@beep/jsonl/Envelope";
   * import { JsonlEvent } from "@beep/jsonl/JsonlEvent";
   * import * as A from "effect/Array";
   * import * as S from "effect/Schema";
   * const events = [JsonlEvent.make("started", { data: S.String })];
   * const owned = Envelope.registry(events);
   * A.map(owned.events, (event) => event.tag) // => ["started"]
   * ```
   * @category constructors
   */
  registry,
  /**
   * Builds the registered event's input codec, validating its tag, scope and payload while encoding its timestamp.
   *
   * **Example** (Encode a validated input)
   * ```ts
   * import { Envelope } from "@beep/jsonl/Envelope";
   * import * as DateTime from "effect/DateTime";
   * import * as Result from "effect/Result";
   * import * as S from "effect/Schema";
   * const codec = Envelope.input("started", S.String);
   * Result.map(S.encodeResult(codec)({ at: DateTime.makeUnsafe(0), event: "started", data: "ready" }), (frame) => frame.at) // => Result.succeed("1970-01-01T00:00:00.000Z")
   * ```
   * @category models
   */
  input,
  /**
   * Constructs the runtime schema for one decoded envelope, including its source line. The data codec is applied to decoded input; wire frames are decoded separately.
   *
   * **Example** (Validate a decoded envelope)
   *
   * ```ts
   * import { Envelope } from "@beep/jsonl/Envelope";
   * import { Line } from "@beep/jsonl/Line";
   * import * as A from "effect/Array";
   * import * as O from "effect/Option";
   * import * as S from "effect/Schema";
   * const text = '{"at":"2026-10-06T00:00:00Z","event":"started","data":"ready"}';
   * const line = O.getOrThrow(A.head(Line.split(text)));
   * import * as DateTime from "effect/DateTime";
   * const schema = Envelope.schema("started", S.String);
   * S.is(schema)({at:DateTime.makeUnsafe(0),event:"started",data:"ready",line}) // => true
   * ```
   *
   * @category models
   */
  schema,
  /**
   * Parses JSON and validates the timestamp, tag and optional scope while leaving data unknown. A malformed frame is reported even when a later selection would exclude it.
   *
   * **Example** (Read a frame without its registry)
   *
   * ```ts
   * import { Envelope } from "@beep/jsonl/Envelope";
   * import { Line } from "@beep/jsonl/Line";
   * import * as A from "effect/Array";
   * import * as O from "effect/Option";
   * const text = '{"at":"2026-10-06T00:00:00Z","event":"started","data":"ready"}';
   * const line = O.getOrThrow(A.head(Line.split(text)));
   * import * as Result from "effect/Result";
   * Result.map(Envelope.frameResult(line), (frame) => frame.event) // => Result.succeed("started")
   * ```
   *
   * @category converting
   */
  frameResult,
  /**
   * Validates one line with its registered payload codec; a payload failure's issue path is relative to data. Supply the registry last, or curry the registry and pipe the line into the result. An owned registry reuses its compiled index without changing the caller's array.
   *
   * **Example** (Pipe a line through its registry)
   *
   * ```ts
   * import { Envelope } from "@beep/jsonl/Envelope";
   * import { JsonlEvent } from "@beep/jsonl/JsonlEvent";
   * import { Line } from "@beep/jsonl/Line";
   * import * as A from "effect/Array";
   * import * as O from "effect/Option";
   * import * as S from "effect/Schema";
   * const events = [JsonlEvent.make("started", { data: S.String })];
   * const text = '{"at":"2026-10-06T00:00:00Z","event":"started","data":"ready"}';
   * const line = O.getOrThrow(A.head(Line.split(text)));
   * import { pipe } from "effect/Function";
   * import * as Result from "effect/Result";
   * pipe(line, Envelope.decodeResult(events), Result.map((row) => row.data)) // => Result.succeed("ready")
   * ```
   *
   * @category converting
   */
  decodeResult,
  /**
   * Applies selection to the validated frame before decoding data. None means excluded; Some contains either the decoded envelope or its typed failure. Frame failures are always reported.
   *
   * **Example** (Exclude a frame before payload validation)
   *
   * ```ts
   * import { Envelope } from "@beep/jsonl/Envelope";
   * import { JsonlEvent } from "@beep/jsonl/JsonlEvent";
   * import { Line } from "@beep/jsonl/Line";
   * import * as A from "effect/Array";
   * import * as O from "effect/Option";
   * import * as S from "effect/Schema";
   * const events = [JsonlEvent.make("started", { data: S.String })];
   * const text = '{"at":"2026-10-06T00:00:00Z","event":"started","data":"ready"}';
   * const line = O.getOrThrow(A.head(Line.split(text)));
   * Envelope.decodeSelectedResult(line, events, (frame) => frame.event === "closed") // => O.none()
   * ```
   *
   * @category converting
   */
  decodeSelectedResult,
  /**
   * Decodes every nonblank line in source order. Each line has its own Result, including malformed interior lines and an incomplete final line.
   *
   * **Example** (Preserve a malformed interior line)
   *
   * ```ts
   * import { Envelope } from "@beep/jsonl/Envelope";
   * import { JsonlEvent } from "@beep/jsonl/JsonlEvent";
   * import * as A from "effect/Array";
   * import * as S from "effect/Schema";
   * const events = [JsonlEvent.make("started", { data: S.String })];
   * const text = '{"at":"2026-10-06T00:00:00Z","event":"started","data":"ready"}';
   * import * as Result from "effect/Result";
   * A.map(Envelope.decodeAllResult(text + "\nbad\n", events), Result.isSuccess) // => [true, false]
   * ```
   *
   * @category converting
   */
  decodeAllResult,
  /**
   * Walks backward to the last valid registered envelope. Malformed JSON, unknown tags and invalid payloads are skipped; None means no envelope is valid. A scalar torn tail cannot count as an envelope.
   *
   * **Example** (Walk back past a scalar torn tail)
   *
   * ```ts
   * import { Envelope } from "@beep/jsonl/Envelope";
   * import { JsonlEvent } from "@beep/jsonl/JsonlEvent";
   * import * as O from "effect/Option";
   * import * as S from "effect/Schema";
   * const events = [JsonlEvent.make("started", { data: S.String })];
   * const text = '{"at":"2026-10-06T00:00:00Z","event":"started","data":"ready"}';
   * Envelope.lastValidResult(text + "\n4", events).pipe(O.map((row) => row.data)) // => O.some("ready")
   * ```
   *
   * @category converting
   */
  lastValidResult,
  /**
   * Validates the payload with its registered codec, then the timestamp and the scope, and returns one JSON line including its newline. A payload failure's issue path is relative to data, and a timestamp failure carries no path. Void payloads encode as null, and an absent or undefined scope is omitted. Unserializable values fail in the Result channel.
   *
   * **Example** (Encode a correlated payload with a terminator)
   *
   * ```ts
   * import { Envelope } from "@beep/jsonl/Envelope";
   * import { JsonlEvent } from "@beep/jsonl/JsonlEvent";
   * import * as S from "effect/Schema";
   * const events = [JsonlEvent.make("started", { data: S.String })];
   * import * as DateTime from "effect/DateTime";
   * import * as Result from "effect/Result";
   * import * as Str from "effect/String";
   * const encoded = Envelope.encodeResult({at:DateTime.makeUnsafe(0),event:"started",data:"ready"}, events);
   * Result.map(encoded, Str.endsWith("\n")) // => Result.succeed(true)
   * ```
   *
   * @category converting
   */
  encodeResult,
  /**
   * Encodes a transient plain patch through a class payload's structural fields.
   * Decode the resulting envelope to construct its payload instance.
   *
   * **Example** (Encode patched class fields before decoding)
   * ```ts
   * import { Envelope } from "@beep/jsonl/Envelope";
   * import { JsonlEvent } from "@beep/jsonl/JsonlEvent";
   * import * as DateTime from "effect/DateTime";
   * import * as S from "effect/Schema";
   * class Payload extends S.Class<Payload, { readonly brand: unique symbol }>("Payload")({ count: S.Finite }) {}
   * const events = Envelope.registry([JsonlEvent.make("updated", { data: Payload })]);
   * Envelope.encodePatchResult({ at: DateTime.makeUnsafe(0), event: "updated", data: Payload.make({ count: 2 }) }, events);
   * ```
   * @category converting
   */
  encodePatchResult,
  /**
   * Lazily decodes a line in Effect, preserving the synchronous decoder's typed errors. Supply the registry to the curried form when piping a line.
   *
   * **Example** (Decode a line in Effect)
   *
   * ```ts
   * import { Envelope } from "@beep/jsonl/Envelope";
   * import { JsonlEvent } from "@beep/jsonl/JsonlEvent";
   * import { Line } from "@beep/jsonl/Line";
   * import * as A from "effect/Array";
   * import * as O from "effect/Option";
   * import * as S from "effect/Schema";
   * const events = [JsonlEvent.make("started", { data: S.String })];
   * const text = '{"at":"2026-10-06T00:00:00Z","event":"started","data":"ready"}';
   * const line = O.getOrThrow(A.head(Line.split(text)));
   * import * as Effect from "effect/Effect";
   * const program = Effect.gen(function* () {
   *   const envelope = yield* Envelope.decode(line, events);
   *   envelope.data // => "ready"
   * });
   * await Effect.runPromise(program);
   * ```
   *
   * @category converting
   */
  decode,
  /**
   * Lazily validates and encodes an envelope in Effect. Constructing the Effect performs no encoding; typed validation and serialization failures occur only when it runs.
   *
   * **Example** (Encode a payload lazily)
   *
   * ```ts
   * import { Envelope } from "@beep/jsonl/Envelope";
   * import { JsonlEvent } from "@beep/jsonl/JsonlEvent";
   * import * as S from "effect/Schema";
   * const events = [JsonlEvent.make("started", { data: S.String })];
   * import * as Effect from "effect/Effect";
   * import * as DateTime from "effect/DateTime";
   * import * as Str from "effect/String";
   * const program = Envelope.encode({at:DateTime.makeUnsafe(0),event:"started",data:"ready"}, events);
   * Str.endsWith("\n")(await Effect.runPromise(program)) // => true
   * ```
   *
   * @category converting
   */
  encode
}
