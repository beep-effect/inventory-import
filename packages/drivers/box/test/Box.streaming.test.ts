/**
 * The Box byte and event streams over a stand-in SDK client: a download's readable becomes an Effect stream and an
 * upload's Effect stream becomes the readable the SDK reads; a download with no readable fails as `Stream`; the event
 * readable is decoded event by event and is closed, with its listeners removed, when the stream ends, is cut short, is
 * interrupted or meets an event that does not decode; and interrupting a download aborts the SDK's request.
 *
 * @packageDocumentation
 */

import * as NodeStream from "@effect/platform-node-shared/NodeStream"
import { describe, it } from "@effect/vitest"
import { assertFalse, assertSome, assertTrue, deepStrictEqual, strictEqual } from "@effect/vitest/utils"
import * as A from "effect/Array"
import type * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as Fiber from "effect/Fiber"
import * as Latch from "effect/Latch"
import type * as Layer from "effect/Layer"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Stream from "effect/Stream"

import { Box } from "@beep/box/Box"
import type { BoxError } from "@beep/box/BoxError"
import { Files } from "@beep/box/BoxModels"

import type { StandInReadable } from "./support/boxFakes.ts"
import {
  bytesOf,
  endingReadable,
  failureOf,
  filesAnswer,
  keepSignal,
  listenersOf,
  openReadable,
  seenSignal,
  signalHolds,
  whenClosed
} from "./support/boxFakes.ts"

/** An event of a kind newer than the SDK's list, which the open union still reads. */
const futureEvent = { eventId: "event-id", eventType: "FUTURE_BOX_EVENT", type: "event" }

/** The service over a client whose event stream answers `readable`. */
const eventsFrom = (readable: StandInReadable): Layer.Layer<Box> =>
  Box.makeLayerFromClient({ events: { getEventStream: () => readable } })

/** Reading every event the stream gives. */
const readEvents = Box.use((box) => Stream.runCollect(box.events.getEventStream({})))

/**
 * No listener left on a readable the driver let go of. The platform's reader keeps one `error` listener on a readable
 * it destroys until `close`, so a late teardown error is still handled; the stand-in emits `close` as it is destroyed,
 * so that guard is gone too once `whenClosed` returns.
 */
const noListeners = { end: 0, error: 0, readable: 0 }

describe("Box byte downloads", () => {
  it.layer(Box.makeLayerFromClient({ downloads: { downloadFile: () => endingReadable([bytesOf("downloaded")]) } }))(
    (it) => {
      it.effect(
        "bridges SDK byte downloads into Effect streams",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, BoxError, Box> {
          const text = yield* Box.use((box) =>
            box.downloads.downloadFile({ fileId: "file-id" }).pipe(Stream.decodeText(), Stream.mkString)
          )

          strictEqual(text, "downloaded")
        })
      )
    }
  )

  it.layer(Box.makeLayerFromClient({ downloads: { downloadFile: () => undefined } }))((it) => {
    it.effect(
      "fails byte downloads when the SDK returns no stream",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Box> {
        const error = yield* failureOf(
          Box.use((box) => Stream.runDrain(box.downloads.downloadFile({ fileId: "file-id" })))
        )

        strictEqual(error.reason, "Stream")
        assertSome(error.method, "downloads.downloadFile")
      })
    )
  })

  const downloadSignal = seenSignal()
  const downloadAsked = Latch.makeUnsafe(false)

  it.layer(
    Box.makeLayerFromClient({
      downloads: {
        downloadFile: (_fileId: string, optionalsInput: { readonly cancellationToken?: AbortSignal }) => {
          keepSignal({ ref: downloadSignal, value: optionalsInput.cancellationToken })
          return openReadable({ items: [], asked: downloadAsked })
        }
      }
    })
  )((it) => {
    it.effect(
      "aborts a byte download when interrupted while it waits for bytes",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Box> {
        const fiber = yield* Box.use((box) => Stream.runDrain(box.downloads.downloadFile({ fileId: "file-id" }))).pipe(
          Effect.forkChild
        )
        yield* downloadAsked.await

        assertTrue(signalHolds({ ref: downloadSignal, check: (given) => !given.aborted }))
        yield* Fiber.interrupt(fiber)
        assertTrue(signalHolds({ ref: downloadSignal, check: (given) => given.aborted }))
      })
    )
  })
})

describe("Box byte uploads", () => {
  const uploadedFile = MutableRef.make<O.Option<NodeJS.ReadableStream>>(O.none())

  it.layer(
    Box.makeLayerFromClient({
      uploads: {
        uploadFile: (requestBody: { readonly file: NodeJS.ReadableStream }) => {
          MutableRef.set(uploadedFile, O.some(requestBody.file))
          return filesAnswer
        }
      }
    })
  )((it) => {
    it.effect(
      "bridges Effect byte streams into SDK upload readables",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, BoxError | Cause.UnknownError, Box> {
        const files = yield* Box.use((box) =>
          box.uploads.uploadFile({
            requestBody: {
              attributes: { name: "document.txt", parent: { id: "0" } },
              file: Stream.make(bytesOf("uploaded"))
            }
          })
        )
        const uploaded = yield* MutableRef.get(uploadedFile).pipe(
          O.map((file) => NodeStream.toString(() => file)),
          Effect.transposeOption
        )

        assertTrue(S.is(Files)(files))
        assertSome(uploaded, "uploaded")
      })
    )
  })
})

describe("Box event streams", () => {
  const finished = endingReadable([futureEvent])

  it.layer(eventsFrom(finished))((it) => {
    it.effect(
      "streams SDK event objects and closes the SDK readable",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, BoxError, Box> {
        const events = yield* readEvents

        deepStrictEqual(
          A.map(events, (event) => event.eventType),
          ["FUTURE_BOX_EVENT"]
        )
        assertTrue(finished.destroyed)
      })
    )
  })

  const stillOpen = openReadable({
    items: [{ eventId: "early-event", eventType: "FUTURE_BOX_EVENT", type: "event" }],
    asked: Latch.makeUnsafe(false)
  })

  it.layer(eventsFrom(stillOpen))((it) => {
    it.effect(
      "closes a still-open SDK event readable when the consumer takes one event",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, BoxError, Box> {
        const events = yield* Box.use((box) => box.events.getEventStream({}).pipe(Stream.take(1), Stream.runCollect))
        yield* whenClosed(stillOpen)

        deepStrictEqual(
          A.map(events, (event) => event.eventId),
          ["early-event"]
        )
        assertFalse(stillOpen.readableEnded)
        assertTrue(stillOpen.destroyed)
        deepStrictEqual(listenersOf(stillOpen), noListeners)
      })
    )
  })

  const eventsAsked = Latch.makeUnsafe(false)
  const waiting = openReadable({ items: [], asked: eventsAsked })

  it.layer(eventsFrom(waiting))((it) => {
    it.effect(
      "closes a still-open SDK event readable and removes listeners on interruption",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Box> {
        const fiber = yield* readEvents.pipe(Effect.forkChild)
        yield* eventsAsked.await

        assertFalse(waiting.destroyed)
        assertTrue(waiting.listenerCount("readable") > 0)
        yield* Fiber.interrupt(fiber)
        const exit = yield* Fiber.await(fiber)
        const interrupted = Exit.isFailure(exit)
        yield* whenClosed(waiting)

        assertTrue(interrupted)
        assertFalse(waiting.readableEnded)
        assertTrue(waiting.destroyed)
        deepStrictEqual(listenersOf(waiting), noListeners)
      })
    )
  })

  const undecodable = endingReadable([{ createdAt: 123 }, futureEvent])

  it.layer(eventsFrom(undecodable))((it) => {
    it.effect(
      "fails event streams and closes the SDK readable when payloads cannot decode",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Box> {
        const error = yield* failureOf(readEvents)

        strictEqual(error.reason, "ResponseDecoding")
        assertSome(error.method, "events.getEventStream")
        assertTrue(undecodable.destroyed)
      })
    )
  })
})
