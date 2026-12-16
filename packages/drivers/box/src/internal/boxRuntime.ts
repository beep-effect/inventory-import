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
import type * as Exit from "effect/Exit"
import { pipe } from "effect/Function"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { getSomesStruct } from "@beep/utils/Option"

import { BoxError, BoxErrorReason } from "../Box.errors.ts"
import type { BoxMethodName } from "../generated/BoxModels.schema.ts"
import type { BoxRunSdkCall } from "../generated/BoxOperations.rules.ts"
import { boxSdkVersion } from "./boxConstants.ts"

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
  const receiver = O.flatMap(A.get(parts, 0), (key) => propertyOf({ value: call.client, key }))
  const run = O.flatMap(O.all({ value: receiver, key: A.get(parts, 1) }), (found) =>
    O.filter(propertyOf(found), isSdkMethod)
  )
  return O.match(O.all({ receiver, run }), {
    onNone: () => Effect.fail(BoxError.fromReason(BoxErrorReason.Enum.SdkShape, { method: call.method })),
    onSome: Effect.succeed
  })
}

/**
 * Calls an SDK method that answers with a promise.
 *
 * @category programs
 */
export const invokeSdk = (call: {
  readonly client: unknown
  readonly method: BoxMethodName
  readonly args: ReadonlyArray<unknown>
}): Effect.Effect<unknown, BoxError> =>
  Effect.flatMap(sdkFunctionOf(call), ({ receiver, run }) =>
    Effect.tryPromise({
      try: () => Reflect.apply(run, receiver, call.args),
      catch: (cause) => BoxError.fromUnknown({ method: call.method, cause })
    })
  )

/**
 * Calls an SDK method that answers at once, such as the one that opens the event stream.
 *
 * @category programs
 */
export const invokeSdkSync = (call: {
  readonly client: unknown
  readonly method: BoxMethodName
  readonly args: ReadonlyArray<unknown>
}): Effect.Effect<unknown, BoxError> =>
  Effect.flatMap(sdkFunctionOf(call), ({ receiver, run }) =>
    Effect.try({
      try: (): unknown => Reflect.apply(run, receiver, call.args),
      catch: (cause) => BoxError.fromUnknown({ method: call.method, cause })
    })
  )

/** The caller's cancellation joined to the driver's: either one aborts the call. */
const joinedSignal = (signals: { readonly caller: O.Option<unknown>; readonly driver: AbortSignal }): AbortSignal =>
  O.match(
    O.filter(
      signals.caller,
      (caller): caller is AbortSignal => caller instanceof AbortSignal && caller !== signals.driver
    ),
    {
      onNone: () => signals.driver,
      onSome: (caller) => AbortSignal.any([caller, signals.driver])
    }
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
 * Runs one SDK call inside its own `AbortController`: the payload decoded first, the controller released with the
 * call's exit.
 *
 * @category programs
 */
export const withSdkCall = <Payload, Out>(call: {
  readonly method: BoxMethodName
  readonly payloadSchema: S.ConstraintDecoder<Payload>
  readonly payload: unknown
  readonly use: (held: {
    readonly decoded: Payload
    readonly controller: AbortController
  }) => Effect.Effect<Out, BoxError>
  readonly release: (held: {
    readonly controller: AbortController
    readonly exit: Exit.Exit<Out, BoxError>
  }) => Effect.Effect<void>
}): Effect.Effect<Out, BoxError> =>
  Effect.acquireUseRelease(
    Effect.sync(() => new AbortController()),
    (controller) =>
      decodeWith({
        schema: call.payloadSchema,
        value: call.payload,
        method: call.method,
        reason: BoxErrorReason.Enum.RequestEncoding
      }).pipe(Effect.flatMap((decoded) => call.use({ decoded, controller }))),
    (controller, exit) => call.release({ controller, exit })
  )

/**
 * Logs a failure of the driver at debug level, with its classifications only.
 *
 * @category programs
 */
export const logDriverFailure =
  (event: string) =>
  (error: BoxError): Effect.Effect<void> =>
    Effect.logDebug({
      event,
      provider: "box",
      reason: error.reason,
      sdkVersion: error.sdkVersion,
      ...getSomesStruct({ method: error.method, status: error.status })
    })

/**
 * The span attributes of one SDK call.
 *
 * @category getters
 */
export const spanAttributes = (method: BoxMethodName) => ({
  "box.method": method,
  "box.sdk.version": boxSdkVersion
})

/**
 * The runner every generated operation goes through, bound to one SDK client.
 *
 * @category constructors
 */
export const makeRunSdkCall =
  (client: unknown): BoxRunSdkCall =>
  (call) =>
    withSdkCall({
      method: call.method,
      payloadSchema: call.payloadSchema,
      payload: call.payload,
      use: ({ decoded, controller }) =>
        pipe(
          invokeSdk({
            client,
            method: call.method,
            args: argumentsOf({ decoded, parameters: call.parameters, signal: controller.signal })
          }),
          Effect.flatMap((value) =>
            decodeWith({
              schema: call.successSchema,
              value,
              method: call.method,
              reason: BoxErrorReason.Enum.ResponseDecoding
            })
          ),
          Effect.tapError(logDriverFailure("box.driver_failure")),
          Effect.withSpan("Box.invoke", { attributes: spanAttributes(call.method) })
        ),
      release: ({ controller }) => Effect.sync(() => controller.abort())
    })
