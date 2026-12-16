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
    O.filter(O.some(held.value), (value): value is AbortSignal => value instanceof AbortSignal)
  )

describe("Box", () => {
  it.effect(
    "turns what the SDK throws into a redacted error with Box's status, code and request id",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const signal = seenSignal()
      const client = {
        users: {
          getUserMe: (_query, _headers, cancellationToken) => {
            keepSignal({ ref: signal, value: cancellationToken })
            return throwInTest(notFound())
          }
        } satisfies Pick<UsersManager, "getUserMe">
      }

      const error = yield* Box.use((box) => box.users.getUserMe({})).pipe(
        Effect.flip,
        Effect.provide(Box.makeLayerFromClient(client))
      )

      strictEqual(error.reason, "ResponseStatus")
      assertSome(error.status, 404)
      assertSome(error.code, "not_found")
      assertSome(error.requestId, "req-404")
      assertSome(error.method, "users.getUserMe")
      assertSome(error.cause, "BoxApiError")
      assertTrue(!Str.includes("Jane Doe")(error.message))
      assertTrue(O.exists(MutableRef.get(signal), (given) => given.aborted))
    })
  )

  it.effect(
    "fails as SdkShape when the client has no such operation",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const error = yield* Box.use((box) => box.users.getUserMe({})).pipe(
        Effect.flip,
        Effect.provide(Box.makeLayerFromClient({}))
      )

      strictEqual(error.reason, "SdkShape")
      assertSome(error.method, "users.getUserMe")
    })
  )

  it.effect(
    "refuses a payload that does not decode before the SDK is called",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const client = {
        zipDownloads: { getZipDownloadContent: () => throwInTest(new Error("the SDK was called")) }
      }

      const error = yield* Box.use((box) =>
        Stream.runDrain(box.zipDownloads.getZipDownloadContent({ downloadUrl: "http://example.com/zip" }))
      ).pipe(Effect.flip, Effect.provide(Box.makeLayerFromClient(client)))

      strictEqual(error.reason, "RequestEncoding")
    })
  )

  it.effect(
    "refuses a download URL in internal network space before the SDK is called",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const client = {
        zipDownloads: { getZipDownloadContent: () => throwInTest(new Error("the SDK was called")) }
      }

      const error = yield* Box.use((box) =>
        Stream.runDrain(box.zipDownloads.getZipDownloadContent({ downloadUrl: "https://127.0.0.1/zip" }))
      ).pipe(Effect.flip, Effect.provide(Box.makeLayerFromClient(client)))

      strictEqual(error.reason, "Transport")
      assertSome(error.cause, "BlockedHostError")
    })
  )

  it.effect(
    "fails the event stream with what the SDK throws, and aborts the driver's cancellation",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const signal = seenSignal()
      const client = {
        events: {
          getEventStream: (_query, _headers, cancellationToken) => {
            keepSignal({ ref: signal, value: cancellationToken })
            return throwInTest(notFound())
          }
        } satisfies Pick<EventsManager, "getEventStream">
      }

      const error = yield* Box.use((box) => Stream.runDrain(box.events.getEventStream({}))).pipe(
        Effect.flip,
        Effect.provide(Box.makeLayerFromClient(client))
      )

      strictEqual(error.reason, "ResponseStatus")
      assertSome(error.method, "events.getEventStream")
      assertTrue(O.exists(MutableRef.get(signal), (given) => given.aborted))
    })
  )

  it.effect(
    "passes a caller's cancellation joined to the driver's",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const signal = seenSignal()
      const caller = new AbortController()
      const client = {
        files: {
          getFileById: (_fileId, optionalsInput) => {
            keepSignal({ ref: signal, value: optionalsInput?.cancellationToken })
            return throwInTest(notFound())
          }
        } satisfies Pick<FilesManager, "getFileById">
      }

      yield* Box.use((box) =>
        box.files.getFileById({ fileId: "12345", optionalsInput: { cancellationToken: caller.signal } })
      ).pipe(Effect.flip, Effect.provide(Box.makeLayerFromClient(client)))

      assertTrue(O.exists(MutableRef.get(signal), (given) => given !== caller.signal && given.aborted))
      assertTrue(!caller.signal.aborted)
    })
  )
})

describe("BoxConfig", () => {
  it.effect(
    "reads the developer token from CLOUD_BOX_TOKEN",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const token = yield* BoxConfig.use((config) => Effect.succeed(Redacted.value(config.token))).pipe(
        Effect.provide(BoxConfig.layer),
        Effect.provide(ConfigProvider.layer(ConfigProvider.fromUnknown({ CLOUD_BOX_TOKEN: "a token" })))
      )

      strictEqual(token, "a token")
    })
  )

  it.effect(
    "fails as Config when CLOUD_BOX_TOKEN is missing",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const error = yield* BoxConfig.use(() => Effect.void).pipe(
        Effect.provide(BoxConfig.layer),
        Effect.provide(ConfigProvider.layer(ConfigProvider.fromUnknown({}))),
        Effect.flip
      )

      strictEqual(error.reason, "Config")
    })
  )

  it.effect(
    "refuses a grant with both subjects or neither",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const secret = Redacted.make("a secret")
      const decode = S.decodeUnknownEffect(BoxCcgConfig)

      assertTrue(yield* Effect.isFailure(decode({ clientId: "a client", clientSecret: secret })))
      assertTrue(
        yield* Effect.isFailure(decode({ clientId: "a client", clientSecret: secret, enterpriseId: "1", userId: "2" }))
      )
      assertTrue(!(yield* Effect.isFailure(decode({ clientId: "a client", clientSecret: secret, userId: "2" }))))
    })
  )
})
