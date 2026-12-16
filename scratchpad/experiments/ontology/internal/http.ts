/**
 * The one HTTP call the catalog adapters make (DataHub, Unity Catalog): a request sent with the server's token when
 * it has one, answered with its status and its text.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import type * as Redacted from "effect/Redacted"
import type * as HttpClient from "effect/http/HttpClient"
import * as HttpClientRequest from "effect/http/HttpClientRequest"

/**
 * The status and text a server answered `request` with, sent with `token` as a bearer token when there is one. A
 * request that was not sent, or an answer that was not read, fails with what `refused` makes of its cause.
 *
 * @category programs
 */
export const answerOf = <E>(input: {
  readonly client: HttpClient.HttpClient
  readonly request: HttpClientRequest.HttpClientRequest
  readonly token: O.Option<Redacted.Redacted<string>>
  readonly refused: (cause: unknown) => E
}): Effect.Effect<{ readonly status: number; readonly text: string }, E> =>
  input.client
    .execute(
      O.match(input.token, {
        onNone: () => input.request,
        onSome: (token) => HttpClientRequest.bearerToken(input.request, token)
      })
    )
    .pipe(
      Effect.flatMap((response) => Effect.map(response.text, (text) => ({ status: response.status, text }))),
      Effect.mapError(input.refused)
    )
