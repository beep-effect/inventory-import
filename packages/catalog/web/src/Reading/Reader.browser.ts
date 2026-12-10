/**
 * Starts the module worker for the upload screen and streams its replies. Vite uses the worker URL relative to
 * this module to locate its entry point and emit a separate chunk.
 *
 * @packageDocumentation
 */

import * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import { identity } from "effect/Function"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as Queue from "effect/Queue"
import type * as Scope from "effect/Scope"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"

import { ChunkNotLoaded } from "@inventory/client/Chunk.browser"
import { Invariant } from "@inventory/kernel/Invariant"

import { ReadMessage, isLast, stoppedSentence } from "./Reader.rules.ts"
import { ReadRequest } from "./values/ReadRequest.value.ts"
import { ReaderCause } from "./values/ReaderCause.value.ts"
import { ReaderReply } from "./values/ReaderReply.value.ts"

/** A property of a worker's error event, when the event has it. */
const propertyOf =
  (key: string) =>
  (event: Event): O.Option<unknown> =>
    P.hasProperty(event, key) ? O.some(event[key]) : O.none()

/**
 * What the page says when the worker itself stopped (`worker.onerror`). An error with a message is the reader crashing
 * outside its own catch, and crosses as its cause, with the line it names. An error with none is the browser failing to
 * load the worker's code: after a deploy, its file is no longer served, so it is a chunk that did not load.
 */
const stopped = ({ event, fileName }: { readonly event: Event; readonly fileName: string }): ReadMessage => {
  const where = O.filter(propertyOf("filename")(event), P.isString)
  const message = O.filter(propertyOf("message")(event), P.isString)
  const line = O.filter(propertyOf("lineno")(event), P.isNumber)
  const located = (text: string): string =>
    O.match(where, {
      onNone: () =>
        O.match(line, {
          onNone: () => `${text} (:0)`,
          onSome: (lineno) => `${text} (:${lineno})`
        }),
      onSome: (filename) =>
        O.match(line, {
          onNone: () => `${text} (${filename}:0)`,
          onSome: (lineno) => `${text} (${filename}:${lineno})`
        })
    })
  if (O.isNone(message) || Str.isEmpty(message.value)) {
    const unloaded = ChunkNotLoaded.make({
      cause: O.match(where, {
        onNone: () => ({ message: "The reader's code did not load", where: "" }),
        onSome: (filename) => ({ message: "The reader's code did not load", where: filename })
      })
    })
    return unloaded.pipe(
      ChunkNotLoaded.encodeOption,
      O.match({
        onNone: () => ReadMessage.Crashed({ message: stoppedSentence(fileName), cause: [] }),
        onSome: (error) => ReadMessage.Outdated({ error })
      })
    )
  }
  const error = O.filter(propertyOf("error")(event), P.isError)
  const defect = O.match(error, {
    onNone: () => ({ message: located(message.value) }),
    onSome: identity
  })
  return ReadMessage.Crashed({
    message: stoppedSentence(fileName),
    cause: Cause.die(defect).pipe(ReaderCause.encodeOption, O.match({ onNone: () => [], onSome: identity }))
  })
}

/**
 * The reader worker as a stream of its messages. Closing the stream (done, failed or interrupted) ends the worker.
 *
 * @category constructors
 */
export const reader = (request: ReadRequest) =>
  Stream.callback<ReadMessage>(
    Effect.fnUntraced(function* (queue): Effect.fn.Return<void, never, Scope.Scope> {
      const wire = yield* ReadRequest.encodeEffect(request).pipe(
        Effect.catchTag("SchemaError", () =>
          Effect.die(Invariant.make({ message: "The request to the file reader did not encode" }))
        )
      )
      const worker = yield* Effect.acquireRelease(
        Effect.sync(
          () =>
            new Worker(new URL("./Reader.main.ts", import.meta.url), {
              type: "module",
              name: "spreadsheet-reader"
            })
        ),
        (worker) => Effect.sync(() => worker.terminate())
      )
      yield* Effect.sync(() => {
        let lastRead = 0
        worker.onmessage = (event: MessageEvent<unknown>) => {
          const reply = ReaderReply.decodeUnknownOption(event.data)
          const message = O.isSome(reply)
            ? reply.value
            : ReaderReply.hasProgressTag(event.data)
              ? ReadMessage.Progress({ rowsRead: lastRead, rowsAbout: null, exact: false })
              : ReadMessage.Crashed({
                  message: "The file reader returned an invalid response. Choose the file again.",
                  cause: []
                })
          if (ReadMessage.$is("Progress")(message)) lastRead = message.rowsRead
          Queue.offerUnsafe(queue, message)
          if (isLast(message)) Queue.endUnsafe(queue)
        }
        // The worker stopped: a sentence and one record of why.
        worker.onerror = (event) => {
          event.preventDefault()
          Queue.offerUnsafe(queue, stopped({ event, fileName: request.file.name }))
          Queue.endUnsafe(queue)
        }
        worker.postMessage(wire)
      })
    })
  )
