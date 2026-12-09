/**
 * The requests of the API's one client as requests of this page: whose they are, and what their answers say of the
 * page. The one thing not to break: what one person pressed is never sent as another, and what is read for one person
 * is never taken for another's. One browser has one session cookie for all its tabs, so every request names the member
 * its page is for (`pageMemberHeader`), and the server refuses it when the cookie is somebody else's by then.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Headers from "effect/http/Headers"
import * as HttpClient from "effect/http/HttpClient"
import * as HttpClientRequest from "effect/http/HttpClientRequest"
import type * as HttpClientResponse from "effect/http/HttpClientResponse"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"

import { readerTags } from "@beep/locale/LocaleTag"
import { browserZoneHeaders } from "@beep/locale/ReaderRequest"

import { pageMemberHeader } from "@inventory/access-contract/Access.contract"
import { readerLanguage } from "@inventory/access-web/Session/Session.atoms"
import { serverAnswered } from "@inventory/client/Connection.browser"
import { memberKey, whoIsSignedInAsked } from "@inventory/client/Member.atoms"
import { askWhoIsSignedIn, onceBackAs, onceSignedInKnown } from "@inventory/client/Member.runtime"
import { MemberKey } from "@inventory/kernel/Member"

/**
 * The member this page is for, as every call names it in `pageMemberHeader`: none where the page has no registry or
 * is for nobody (the sign-in page). The API client and the model clients both use this lookup.
 *
 * @category programs
 */
export const pageMemberNow: Effect.Effect<O.Option<MemberKey>> = AtomRegistry.AtomRegistry.pipe(
  Effect.serviceOption,
  Effect.map((registry) => O.flatMap(registry, (one) => one.get(memberKey)))
)

/**
 * The member a request was sent for, read back from its `pageMemberHeader` as the key it was written from: none when
 * it names nobody, and none for a text that is no member's key (this page writes only keys there).
 */
const sentForOf = (request: HttpClientRequest.HttpClientRequest): Effect.Effect<O.Option<MemberKey>> =>
  O.match(Headers.get(request.headers, pageMemberHeader), {
    onNone: () => Effect.succeedNone,
    onSome: (text) => Effect.option(MemberKey.decodeEffect(text))
  })

/**
 * Adds the device zone and this registry's development preview to an outgoing HTTP request.
 *
 * @category combinators
 */
export const withReaderHeaders = (request: HttpClientRequest.HttpClientRequest) =>
  AtomRegistry.AtomRegistry.pipe(
    Effect.serviceOption,
    Effect.map((registry) =>
      HttpClientRequest.setHeaders(
        request,
        browserZoneHeaders(
          import.meta.env.DEV && O.exists(registry, (one) => one.get(readerLanguage) === readerTags.preview)
        )
      )
    )
  )

/**
 * The headers with `pageMemberHeader` set to the member this page is for, when it has one; unchanged when it has none.
 * The API client names its requests with it, and the model clients' session middleware their calls.
 *
 * @category programs
 */
export const withPageMember = (headers: Headers.Headers): Effect.Effect<Headers.Headers> =>
  Effect.map(
    pageMemberNow,
    O.match({
      onNone: () => headers,
      onSome: (key) => Headers.set(headers, pageMemberHeader, key)
    })
  )

/** The request named for the member this page is for, when it has one. */
const named = (request: HttpClientRequest.HttpClientRequest) =>
  Effect.map(withPageMember(request.headers), (headers) => HttpClientRequest.setHeaders(request, headers))

/**
 * What every request of the API's client does for the page it is made on. It names the member the page is for (a
 * write's atom sends it as the member who pressed it or not at all: `asPressed`). An answer says the server can be
 * reached, to whatever could not be read. "Nobody is signed in" means the page's idea of who is signed in is out of
 * date: it is asked again, once, and the request waits for the answer. The same member: it is sent once more. Somebody
 * else or nobody: the page is left and the request never ends. The person's own switch of organization: a read for
 * the organization they left is never taken there, and is read again when they are back in it; a write's refusal is
 * handed on, and its atom fails it as `NotSentElsewhere`, a typed refusal (this client's failures are its own: it
 * cannot fail with another).
 *
 * @category combinators
 */
export const ofThisPage = (client: HttpClient.HttpClient): HttpClient.HttpClient =>
  client.pipe(
    HttpClient.mapRequestEffect(named),
    HttpClient.mapRequestEffect(withReaderHeaders),
    HttpClient.transform((response, request) => {
      const send = Effect.tap(response, (answer) => Effect.sync(() => serverAnswered(answer.status)))
      return Effect.flatMap(send, (answer) =>
        AtomRegistry.AtomRegistry.pipe(
          Effect.serviceOption,
          Effect.flatMap(
            O.match({
              onNone: () => Effect.succeed(answer),
              onSome: (registry) => answeredFor({ registry, answer, request, send })
            })
          )
        )
      )
    })
  )

/** An answer as this page takes it: one refused for want of a member waits until who is signed in is known. */
const answeredFor = <E>(input: {
  readonly registry: AtomRegistry.AtomRegistry
  readonly answer: HttpClientResponse.HttpClientResponse
  readonly request: HttpClientRequest.HttpClientRequest
  readonly send: Effect.Effect<HttpClientResponse.HttpClientResponse, E>
}): Effect.Effect<HttpClientResponse.HttpClientResponse, E> => {
  const { registry, answer, request } = input
  if (answer.status !== 401) return Effect.succeed(answer)
  if (!registry.get(whoIsSignedInAsked)) askWhoIsSignedIn(registry)
  // Sent for nobody (the sign-in page): its answer is the page's to say.
  return request.pipe(
    sentForOf,
    Effect.flatMap(
      O.match({
        onNone: (): Effect.Effect<HttpClientResponse.HttpClientResponse, E> => Effect.succeed(answer),
        onSome: (sentFor): Effect.Effect<HttpClientResponse.HttpClientResponse, E> =>
          // After what is running now: an ask made while the registry is between two states is taken up first.
          Effect.yieldNow.pipe(
            Effect.andThen(onceSignedInKnown(registry)),
            Effect.andThen(() => {
              // Still that member (the cookie changed back meanwhile): nothing was done, and it is sent once more.
              if (O.contains(registry.get(memberKey), sentFor)) return input.send
              // The person switched organization: a read for the one they left is not taken here, and is sent again once
              // the page is that member's again (never, if it is left); a write was refused before it did anything, and
              // its refusal goes on to the write's atom, which says it as not sent (`asPressed`).
              return request.method === "GET"
                ? Effect.andThen(onceBackAs({ registry, key: sentFor }), input.send)
                : Effect.succeed(answer)
            })
          )
      })
    )
  )
}
