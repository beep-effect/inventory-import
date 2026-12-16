/**
 * The Box service over a stand-in SDK client: what the SDK throws becomes a redacted `BoxError`, a client without the
 * operation fails as `SdkShape`, a refused payload never reaches the SDK, an internal URL is refused before any call,
 * and the driver's cancellation reaches the SDK and is aborted when the call ends. The configuration layers read the
 * developer token, and a grant needs exactly one subject.
 *
 * @packageDocumentation
 */

import { describe, it } from "@effect/vitest"
import { assertSome, assertTrue, strictEqual } from "@effect/vitest/utils"
import * as ConfigProvider from "effect/ConfigProvider"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"

import type { EventsManager } from "box-node-sdk/lib/managers/events"
import type { FilesManager } from "box-node-sdk/lib/managers/files"
import type { UsersManager } from "box-node-sdk/lib/managers/users"

import { Box } from "@beep/box/Box"
import { BoxCcgConfig, BoxConfig } from "@beep/box/BoxConfig"
import type { BoxError } from "@beep/box/BoxError"
import { throwInTest } from "@beep/test-throw"

/** What box-node-sdk throws when Box answers 404: an error whose response info carries the status and ids. */
const notFound = (): Error =>
  Object.assign(new Error("404 Not Found: the confidential name 'Jane Doe.pdf'"), {
    name: "BoxApiError",
    responseInfo: { code: "not_found", requestId: "req-404", statusCode: 404 }
  })

/** The signal the stand-in client was given, kept to look at after the call. */
const seenSignal = (): MutableRef.MutableRef<O.Option<AbortSignal>> => MutableRef.make(O.none())

const keepSignal = (held: { readonly ref: MutableRef.MutableRef<O.Option<AbortSignal>>; readonly value: unknown }) =>
  MutableRef.set(
    held.ref,
    O.some(held.value).pipe(O.filter((value): value is AbortSignal => value instanceof AbortSignal))
  )

/** Whether the kept signal is set and passes `check`. */
const signalHolds = (held: {
  readonly ref: MutableRef.MutableRef<O.Option<AbortSignal>>
  readonly check: (signal: AbortSignal) => boolean
}): boolean => MutableRef.get(held.ref).pipe(O.exists(held.check))

/** The error a call failed with; a call that succeeds fails the test. */
const failureOf = <A, E, R>(self: Effect.Effect<A, E, R>): Effect.Effect<E, never, R> =>
  self.pipe(Effect.flip, Effect.orDie)

describe("Box", () => {
  const thrownSignal = seenSignal()
  /** The error of reading the signed-in user. */
  const userMeFailure = failureOf(Box.use((box) => box.users.getUserMe({})))

  it.layer(
    Box.makeLayerFromClient({
      users: {
        getUserMe: (_query, _headers, cancellationToken) => {
          keepSignal({ ref: thrownSignal, value: cancellationToken })
          return throwInTest(notFound())
        }
      } satisfies Pick<UsersManager, "getUserMe">
    })
  )((it) => {
    it.effect(
      "turns what the SDK throws into a redacted error with Box's status, code and request id",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Box> {
        const error = yield* userMeFailure

        strictEqual(error.reason, "ResponseStatus")
        assertSome(error.status, 404)
        assertSome(error.code, "not_found")
        assertSome(error.requestId, "req-404")
        assertSome(error.method, "users.getUserMe")
        assertSome(error.cause, "BoxApiError")
        assertTrue(!Str.includes("Jane Doe")(error.message))
        assertTrue(signalHolds({ ref: thrownSignal, check: (given) => given.aborted }))
      })
    )
  })

  it.layer(Box.makeLayerFromClient({}))((it) => {
    it.effect(
      "fails as SdkShape when the client has no such operation",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Box> {
        const error = yield* userMeFailure

        strictEqual(error.reason, "SdkShape")
        assertSome(error.method, "users.getUserMe")
      })
    )
  })

  it.layer(
    Box.makeLayerFromClient({
      zipDownloads: { getZipDownloadContent: () => throwInTest(new Error("the SDK was called")) }
    })
  )((it) => {
    /** The error of reading a zip download's content from `downloadUrl`. */
    const zipFailure = (downloadUrl: string) =>
      failureOf(Box.use((box) => Stream.runDrain(box.zipDownloads.getZipDownloadContent({ downloadUrl }))))

    it.effect(
      "refuses a payload that does not decode before the SDK is called",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Box> {
        const error = yield* zipFailure("http://example.com/zip")

        strictEqual(error.reason, "RequestEncoding")
      })
    )

    it.effect(
      "refuses a download URL in internal network space before the SDK is called",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Box> {
        const error = yield* zipFailure("https://127.0.0.1/zip")

        strictEqual(error.reason, "Transport")
        assertSome(error.cause, "BlockedHostError")
      })
    )
  })

  const eventSignal = seenSignal()

  it.layer(
    Box.makeLayerFromClient({
      events: {
        getEventStream: (_query, _headers, cancellationToken) => {
          keepSignal({ ref: eventSignal, value: cancellationToken })
          return throwInTest(notFound())
        }
      } satisfies Pick<EventsManager, "getEventStream">
    })
  )((it) => {
    it.effect(
      "fails the event stream with what the SDK throws, and aborts the driver's cancellation",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Box> {
        const error = yield* failureOf(Box.use((box) => Stream.runDrain(box.events.getEventStream({}))))

        strictEqual(error.reason, "ResponseStatus")
        assertSome(error.method, "events.getEventStream")
        assertTrue(signalHolds({ ref: eventSignal, check: (given) => given.aborted }))
      })
    )
  })

  const joinedSignal = seenSignal()
  const caller = new AbortController()

  it.layer(
    Box.makeLayerFromClient({
      files: {
        getFileById: (_fileId, optionalsInput) => {
          keepSignal({ ref: joinedSignal, value: optionalsInput?.cancellationToken })
          return throwInTest(notFound())
        }
      } satisfies Pick<FilesManager, "getFileById">
    })
  )((it) => {
    it.effect(
      "passes a caller's cancellation joined to the driver's",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Box> {
        yield* failureOf(
          Box.use((box) =>
            box.files.getFileById({ fileId: "12345", optionalsInput: { cancellationToken: caller.signal } })
          )
        )

        assertTrue(signalHolds({ ref: joinedSignal, check: (given) => given !== caller.signal && given.aborted }))
        assertTrue(!caller.signal.aborted)
      })
    )
  })
})

describe("BoxConfig", () => {
  /** The configuration layer over a stand-in environment. */
  const configOver = (environment: unknown): Layer.Layer<BoxConfig, BoxError> =>
    BoxConfig.layer.pipe(Layer.provide(ConfigProvider.layer(ConfigProvider.fromUnknown(environment))))

  it.layer(configOver({ CLOUD_BOX_TOKEN: "a token" }))((it) => {
    it.effect(
      "reads the developer token from CLOUD_BOX_TOKEN",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, never, BoxConfig> {
        const config = yield* BoxConfig

        strictEqual(config.token.pipe(Redacted.value), "a token")
      })
    )
  })

  it.effect(
    "fails as Config when CLOUD_BOX_TOKEN is missing",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const error = yield* configOver({}).pipe(Layer.build, Effect.scoped, failureOf)

      strictEqual(error.reason, "Config")
    })
  )

  it.effect(
    "refuses a grant with both subjects or neither",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const secret = Redacted.make("a secret")
      const decode = S.decodeUnknownEffect(BoxCcgConfig)

      const neither = yield* Effect.isFailure(decode({ clientId: "a client", clientSecret: secret }))
      const both = yield* Effect.isFailure(
        decode({ clientId: "a client", clientSecret: secret, enterpriseId: "1", userId: "2" })
      )
      const one = yield* Effect.isFailure(decode({ clientId: "a client", clientSecret: secret, userId: "2" }))

      assertTrue(neither)
      assertTrue(both)
      assertTrue(!one)
    })
  )
})
