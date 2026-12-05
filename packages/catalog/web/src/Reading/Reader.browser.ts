/**
 * The reader worker, started from the page: `Reader.main.ts` beside this file, run as a module worker that the build
 * emits as a chunk of its own, and its messages read as a stream. The worker's address is the one expression Vite
 * reads, `new Worker(new URL("./Reader.main.ts", import.meta.url), …)`, so it must stay beside the entry it names.
 *
 * @packageDocumentation
 */

import * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import { identity } from "effect/Function"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as Queue from "effect/Queue"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"

import { ChunkNotLoaded } from "@inventory/client/Chunk.browser"
import { Invariant } from "@inventory/kernel/Invariant"

import { ReadMessage, isLast, stoppedSentence } from "./Reader.rules.ts"
import { ReadRequest } from "./values/ReadRequest.value.ts"
import { ReaderCause } from "./values/ReaderCause.value.ts"
import { ReaderReply } from "./values/ReaderReply.value.ts"

const decodeReply = S.decodeUnknownOption(ReaderReply)
const isProgress = S.is(S.TaggedStruct("Progress", {}))
const encodeStopped = S.encodeOption(ReaderCause)
const encodeUnloaded = S.encodeOption(ChunkNotLoaded)

/**
 * What the page says when the worker itself stopped (`worker.onerror`). An error with a message is the reader crashing
 * outside its own catch, and crosses as its cause, with the line it names. An error with none is the browser failing to
 * load the worker's code: after a deploy, its file is no longer served, so it is a chunk that did not load.
 */
const stopped = ({ event, fileName }: { readonly event: Event; readonly fileName: string }): ReadMessage => {
  const where = P.hasProperty(event, "filename") && P.isString(event.filename) ? event.filename : ""
  const message = P.hasProperty(event, "message") && P.isString(event.message) ? event.message : ""
  const line = P.hasProperty(event, "lineno") && P.isNumber(event.lineno) ? event.lineno : 0
  if (Str.isEmpty(message)) {
    const unloaded = ChunkNotLoaded.make({ cause: { message: "The reader's code did not load", where } })
    return unloaded.pipe(
      encodeUnloaded,
      O.match({
        onNone: () => ReadMessage.Crashed({ message: stoppedSentence(fileName), cause: [] }),
        onSome: (error) => ReadMessage.Outdated({ error })
      })
    )
  }
  const error = P.hasProperty(event, "error") && P.isError(event.error) ? O.some(event.error) : O.none()
  const defect = O.match(error, { onNone: () => ({ message: `${message} (${where}:${line})` }), onSome: identity })
  return ReadMessage.Crashed({
    message: stoppedSentence(fileName),
    cause: Cause.die(defect).pipe(encodeStopped, O.match({ onNone: () => [], onSome: identity }))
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
      const wire = yield* S.encodeEffect(ReadRequest)(request).pipe(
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
          const reply = decodeReply(event.data)
          const message = O.isSome(reply)
            ? reply.value
            : isProgress(event.data)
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
