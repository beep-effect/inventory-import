/**
 * How the driver calls box-node-sdk: it finds the manager's method on the client, calls it with the decoded payload's
 * fields and the driver's own cancellation, turns what it throws or rejects into a `BoxError`, and decodes the answer.
 *
 * **Details**
 *
 * Every call holds an `AbortController` for its lifetime: a call interrupted, or a byte stream ended early, aborts the
 * SDK's request. The SDK's promises meet Effect in one place, `Effect.tryPromise` below.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as Match from "effect/Match"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import * as Span from "@beep/observability/Span"

import { BoxError, BoxErrorReason } from "../Box.errors.ts"
import type { BoxMethodName } from "../generated/BoxModels.schema.ts"
import type { BoxRunSdkCall } from "../generated/BoxOperations.rules.ts"

/** A property of an object, when the value is an object and the property is set. */
const propertyOf = (read: { readonly value: unknown; readonly key: string }): O.Option<unknown> =>
  P.isObject(read.value) ? O.fromUndefinedOr(Reflect.get(read.value, read.key)) : O.none()

/** A method of an SDK manager, called with its manager as `this`. */
type SdkMethod = (...args: ReadonlyArray<unknown>) => unknown

const isSdkMethod = (value: unknown): value is SdkMethod => P.isFunction(value)

/** The SDK's manager and its method for one operation, or a shape failure when the client has no such method. */
const sdkFunctionOf = (call: {
  readonly client: unknown
  readonly method: BoxMethodName
}): Effect.Effect<{ readonly receiver: unknown; readonly run: SdkMethod }, BoxError> => {
  const parts = Str.split(".")(call.method)
  const receiver = A.get(parts, 0).pipe(O.flatMap((key) => propertyOf({ value: call.client, key })))
  const run = O.all({ value: receiver, key: A.get(parts, 1) }).pipe(
    O.flatMap((found) => O.filter(propertyOf(found), isSdkMethod))
  )
  return Effect.fromOption(O.all({ receiver, run }), () =>
    BoxError.fromReason(BoxErrorReason.Enum.SdkShape, { method: call.method })
  )
}

/**
 * Calls an SDK method: what it throws, or the promise it answers with rejects, becomes a `BoxError`, and a promise is
 * awaited while an answer given at once, such as the event stream, is kept as it is.
 *
 * @category programs
 */
export const invokeSdk = (call: {
  readonly client: unknown
  readonly method: BoxMethodName
  readonly args: ReadonlyArray<unknown>
}): Effect.Effect<unknown, BoxError> => {
  const failure = (cause: unknown) => BoxError.fromUnknown({ method: call.method, cause })
  return sdkFunctionOf(call).pipe(
    Effect.flatMap(({ receiver, run }) =>
      Effect.try({ try: (): unknown => Reflect.apply(run, receiver, call.args), catch: failure })
    ),
    Effect.flatMap((answer) =>
      Match.value(answer).pipe(
        Match.when(P.isPromiseLike, (pending) => Effect.tryPromise({ try: () => pending, catch: failure })),
        Match.orElse((ready) => Effect.succeed(ready))
      )
    )
  )
}

/** The caller's cancellation joined to the driver's: either one aborts the call. */
const joinedSignal = (signals: { readonly caller: O.Option<unknown>; readonly driver: AbortSignal }): AbortSignal =>
  signals.caller.pipe(
    O.filter((caller): caller is AbortSignal => caller instanceof AbortSignal && caller !== signals.driver),
    O.match({
      onNone: () => signals.driver,
      onSome: (caller) => AbortSignal.any([caller, signals.driver])
    })
  )

/**
 * An SDK `optionalsInput` with the driver's cancellation added to the caller's.
 *
 * @category combinators
 */
export const withCancellation = (input: { readonly optionals: unknown; readonly signal: AbortSignal }): object => {
  const cancellationToken = joinedSignal({
    caller: propertyOf({ value: input.optionals, key: "cancellationToken" }),
    driver: input.signal
  })
  return P.isObject(input.optionals) ? { ...input.optionals, cancellationToken } : { cancellationToken }
}

/**
 * The SDK method's arguments: the decoded payload's fields in the order of its parameters, the driver's cancellation
 * added where the method takes one.
 *
 * @category getters
 */
export const argumentsOf = (call: {
  readonly decoded: object
  readonly parameters: ReadonlyArray<string>
  readonly signal: AbortSignal
}): ReadonlyArray<unknown> =>
  A.map(call.parameters, (parameter) => {
    const value: unknown = Reflect.get(call.decoded, parameter)
    if (parameter === "cancellationToken")
      return joinedSignal({ caller: O.fromUndefinedOr(value), driver: call.signal })
    if (parameter === "optionalsInput") return withCancellation({ optionals: value, signal: call.signal })
    return value
  })

/**
 * Decodes a value the driver sends or receives, failing with the reason that names the side it was on.
 *
 * @category converting
 */
export const decodeWith = <Out>(decoding: {
  readonly schema: S.ConstraintDecoder<Out>
  readonly value: unknown
  readonly method: BoxMethodName
  readonly reason: BoxErrorReason
}): Effect.Effect<Out, BoxError> =>
  S.decodeUnknownEffect(decoding.schema)(decoding.value).pipe(
    Effect.mapError((cause) => BoxError.fromReason(decoding.reason, { cause, method: decoding.method }))
  )

/**
 * Logs a failure of the driver at debug level, with its classification only.
 *
 * @category programs
 */
export const logDriverFailure = (error: BoxError): Effect.Effect<void> =>
  Effect.logDebug("Box driver call failed").pipe(
    Span.logAnnotations({ "error.type": "BoxError", "error.kind": error.reason })
  )

/**
 * One SDK call as the driver makes it: its method, its payload and how the SDK is called with the decoded payload.
 *
 * @category models
 */
export interface SdkCall<Payload> {
  readonly method: BoxMethodName
  readonly payloadSchema: S.ConstraintDecoder<Payload>
  readonly payload: unknown
  readonly invoke: (held: {
    readonly decoded: Payload
    readonly signal: AbortSignal
  }) => Effect.Effect<unknown, BoxError>
}

/**
 * Runs one SDK call in its span and its own `AbortController`: the payload decoded, the SDK called and its answer
 * read. The controller is aborted when the call ends or, when `keepOpen` holds, only when it fails, so a stream it
 * answered can still be read.
 *
 * @category programs
 */
export const runSdkCall = <Payload, Out>(
  call: SdkCall<Payload> & {
    readonly keepOpen: boolean
    readonly answer: (held: {
      readonly value: unknown
      readonly controller: AbortController
    }) => Effect.Effect<Out, BoxError>
  }
): Effect.Effect<Out, BoxError> =>
  Effect.acquireUseRelease(
    Effect.sync(() => new AbortController()),
    (controller) =>
      decodeWith({
        schema: call.payloadSchema,
        value: call.payload,
        method: call.method,
        reason: BoxErrorReason.Enum.RequestEncoding
      }).pipe(
        Effect.flatMap((decoded) => call.invoke({ decoded, signal: controller.signal })),
        Effect.flatMap((value) => call.answer({ value, controller })),
        Effect.tapError(logDriverFailure),
        Span.outcome(),
        Effect.withSpan(`Box.${call.method}`)
      ),
    (controller, exit) => (call.keepOpen && Exit.isSuccess(exit) ? Effect.void : Effect.sync(() => controller.abort()))
  )

/**
 * Runs one SDK call whose answer is a record, decoded by `successSchema`.
 *
 * @category programs
 */
export const runRecordCall = <Payload, Success>(
  call: SdkCall<Payload> & { readonly successSchema: S.ConstraintDecoder<Success> }
): Effect.Effect<Success, BoxError> =>
  runSdkCall({
    ...call,
    keepOpen: false,
    answer: ({ value }) =>
      decodeWith({
        schema: call.successSchema,
        value,
        method: call.method,
        reason: BoxErrorReason.Enum.ResponseDecoding
      })
  })

/**
 * The runner every generated operation goes through, bound to one SDK client.
 *
 * @category constructors
 */
export const makeRunSdkCall =
  (client: unknown): BoxRunSdkCall =>
  (call) =>
    runRecordCall({
      method: call.method,
      payloadSchema: call.payloadSchema,
      successSchema: call.successSchema,
      payload: call.payload,
      invoke: ({ decoded, signal }) =>
        invokeSdk({
          client,
          method: call.method,
          args: argumentsOf({ decoded, parameters: call.parameters, signal })
        })
    })
