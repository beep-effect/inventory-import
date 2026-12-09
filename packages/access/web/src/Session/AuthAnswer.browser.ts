/**
 * A request to this site's sign-in routes from the browser, and the JSON it answers with.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"

import { BetterAuthRefused } from "@beep/better-auth/ClientSchema"
import { UnknownValue } from "@beep/schema/Wire"

import { request } from "@inventory/client/Http.browser"

/**
 * Sends `init` to `path` on this site, with its own cookies and nothing cached, and reads the answer's JSON; a request
 * that is not answered, or answered with a failure, is refused.
 *
 * **Details**
 *
 * The request never follows a redirect and sends the referrer only to this site.
 *
 * @category programs
 */
export const authAnswer = (input: { readonly path: string; readonly init: RequestInit }) =>
  request(input.path, {
    ...input.init,
    credentials: "same-origin",
    cache: "no-store",
    redirect: "error",
    referrerPolicy: "same-origin"
  }).pipe(
    Effect.mapError(BetterAuthRefused.unanswered),
    Effect.flatMap((response) =>
      response.ok
        ? Effect.tryPromise({ try: () => response.text(), catch: BetterAuthRefused.unanswered }).pipe(
            Effect.flatMap(UnknownValue.FromJson.decodeUnknownEffect)
          )
        : Effect.fail(BetterAuthRefused.unanswered())
    )
  )
