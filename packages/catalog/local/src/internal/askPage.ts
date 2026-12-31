/**
 * The worker's question to the page that started it: may this enrollment still read, or write.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"

import { DatabaseFailure } from "@beep/pglite/Database"

// The worker shares a DOM project with the page. Its dedicated port is the only authority for a request.
declare function postMessage(message: string, transfer: ReadonlyArray<MessagePort>): void

const denied = () => DatabaseFailure.make({ during: "Transaction" })

/**
 * Asks the page once, and fails when it says no or says nothing for a minute.
 *
 * **Gotchas**
 *
 * A page that is reading a long answer cannot reply meanwhile. The answer with the largest file a browser was seen to
 * save kept it for almost ten seconds.
 *
 * @category programs
 */
export const askPage = (write: boolean): Effect.Effect<void, DatabaseFailure> =>
  Effect.callback<void, DatabaseFailure>((resume) => {
    const { port1, port2 } = new MessageChannel()
    port1.onmessage = (event: MessageEvent<unknown>) => {
      port1.close()
      resume(event.data === true ? Effect.void : Effect.fail(denied()))
    }
    postMessage(write ? "CheckWrite" : "CheckRead", [port2])
    return Effect.sync(() => port1.close())
  }).pipe(Effect.timeoutOrElse({ duration: "1 minute", orElse: () => Effect.fail(denied()) }))
