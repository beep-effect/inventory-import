/**
 * The HubSpot service against an HTTP client double: the address, token and body of a form submission and of a
 * contact upsert, the answers it reads, and the failures it names. No test calls HubSpot.
 *
 * @packageDocumentation
 */

import { describe, it } from "@effect/vitest"
import { assertFalse, assertTrue, deepStrictEqual, strictEqual } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as Ref from "effect/Ref"
import type * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Headers from "effect/http/Headers"
import * as HttpBody from "effect/http/HttpBody"
import * as HttpClient from "effect/http/HttpClient"
import * as HttpClientResponse from "effect/http/HttpClientResponse"

import type { HubSpotShape } from "@beep/hubspot/HubSpot"
import { HubSpot } from "@beep/hubspot/HubSpot"
import { HubSpotConfigInput } from "@beep/hubspot/HubSpotConfig"
import { HubSpotError } from "@beep/hubspot/HubSpotError"
import {
  HubSpotFormField,
  HubSpotSubmitFormRequest,
  HubSpotSubmitFormResponse,
  HubSpotUpsertContactRequest,
  HubSpotUpsertContactResponse,
  HubSpotUpsertContactResult
} from "@beep/hubspot/HubSpotModels"

/** One request the double answered. */
interface Seen {
  readonly method: string
  readonly url: string
  readonly authorization: O.Option<string>
  readonly body: O.Option<string>
}

/** What one exchange with the double gave: the service's outcome, and the requests it sent. */
interface Exchange<A> {
  readonly exit: Exit.Exit<A, HubSpotError>
  readonly seen: ReadonlyArray<Seen>
}

/** A request body's text, when it was sent as bytes. */
const bodyText = (body: HttpBody.HttpBody): O.Option<string> =>
  body instanceof HttpBody.Uint8Array ? O.some(new TextDecoder().decode(body.body)) : O.none()

/** A JSON answer with the given status. */
const json = (input: { readonly body: string; readonly status: number }): Response =>
  new Response(input.body, { status: input.status, headers: { "content-type": "application/json" } })

/** The configuration the tests run with: an account, a token and the default origins. */
const configured = HubSpotConfigInput.make({
  accountId: O.some("12345"),
  accessToken: O.some(Redacted.make("hubspot-service-key"))
})

/** Run one use of the service, built from a configuration, against a double that gives one answer to every request. */
const exchange = Effect.fnUntraced(function* <A>(input: {
  readonly config: HubSpotConfigInput
  readonly respond: () => Response
  readonly use: (hubspot: HubSpotShape) => Effect.Effect<A, HubSpotError>
}): Effect.fn.Return<Exchange<A>> {
  const seen = yield* Ref.make(A.empty<Seen>())
  const double = HttpClient.make((request) =>
    Ref.update(
      seen,
      A.append({
        method: request.method,
        url: request.url,
        authorization: Headers.get(request.headers, "authorization"),
        body: bodyText(request.body)
      })
    ).pipe(Effect.as(HttpClientResponse.fromWeb(request, input.respond())))
  )
  const program = Effect.fnUntraced(function* (): Effect.fn.Return<A, HubSpotError, HubSpot> {
    const hubspot = yield* HubSpot
    return yield* input.use(hubspot)
  })
  const layer = HubSpot.makeLayer(input.config).pipe(Layer.provide(double.pipe(Layer.succeed(HttpClient.HttpClient))))
  const exit = yield* Layer.build(layer).pipe(
    Effect.flatMap((services) => program().pipe(Effect.provideContext(services))),
    Effect.scoped,
    Effect.exit
  )
  return { exit, seen: yield* Ref.get(seen) }
})

/** A submission of one email field to the form `form-guid`. */
const submission = HubSpotSubmitFormRequest.make({
  formGuid: "form-guid",
  fields: [HubSpotFormField.make({ name: "email", value: "tom@example.com" })]
})

/** The upsert of one contact, its address written in mixed case. */
const contact = HubSpotUpsertContactRequest.decodeEffect({
  email: "Tom@Example.com",
  properties: { firstname: "Tom" }
})

/** The failure an exchange ended with, if it ended with one. */
const failureOf = <A>(result: Exchange<A>): O.Option<HubSpotError> => Exit.findErrorOption(result.exit)

describe("HubSpot", () => {
  it.effect(
    "submits a form to the secure Forms API address with the bearer token",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, HubSpotError> {
      const result = yield* exchange({
        config: configured,
        respond: () => json({ body: '{"inlineMessage":"Thanks"}', status: 200 }),
        use: (hubspot) => hubspot.submitForm(submission)
      })
      const answer = yield* result.exit

      deepStrictEqual(answer.inlineMessage, O.some("Thanks"))
      deepStrictEqual(
        A.map(result.seen, (seen) => [seen.method, seen.url]),
        [["POST", "https://api.hsforms.com/submissions/v3/integration/secure/submit/12345/form-guid"]]
      )
      deepStrictEqual(
        A.map(result.seen, (seen) => seen.authorization),
        [O.some("Bearer hubspot-service-key")]
      )
      deepStrictEqual(
        A.map(result.seen, (seen) => seen.body),
        [O.some('{"fields":[{"name":"email","value":"tom@example.com"}]}')]
      )
    })
  )

  it.effect(
    "reads an answer with no JSON body as an empty answer",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, HubSpotError> {
      const result = yield* exchange({
        config: configured,
        respond: () => new Response(null, { status: 204 }),
        use: (hubspot) => hubspot.submitForm(submission)
      })
      const answer = yield* result.exit

      assertTrue(HubSpotSubmitFormResponse.equivalence(answer, HubSpotSubmitFormResponse.make({})))
    })
  )

  it.effect(
    "names the status, the form and the address of a refused submission",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const result = yield* exchange({
        config: configured,
        respond: () => json({ body: '{"message":"nope"}', status: 401 }),
        use: (hubspot) => hubspot.submitForm(submission)
      })
      const failure = failureOf(result)

      deepStrictEqual(
        O.map(failure, (error) => error.reason),
        O.some("ResponseStatus")
      )
      deepStrictEqual(
        O.flatMap(failure, (error) => error.status),
        O.some(401)
      )
      deepStrictEqual(
        O.flatMap(failure, (error) => error.formGuid),
        O.some("form-guid")
      )
      deepStrictEqual(
        O.flatMap(failure, (error) => error.url),
        O.some("https://api.hsforms.com/submissions/v3/integration/secure/submit/12345/form-guid")
      )
    })
  )

  it.effect(
    "refuses a JSON answer that is not the one HubSpot documents",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const result = yield* exchange({
        config: configured,
        respond: () => json({ body: '{"inlineMessage":7}', status: 200 }),
        use: (hubspot) => hubspot.submitForm(submission)
      })

      deepStrictEqual(
        O.map(failureOf(result), (error) => error.reason),
        O.some("ResponseDecoding")
      )
    })
  )

  it.effect(
    "upserts a contact through the CRM batch address, found by its lower-cased email address",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, HubSpotError | S.SchemaError> {
      const request = yield* contact
      const result = yield* exchange({
        config: configured,
        respond: () => json({ body: '{"results":[{"id":"contact-id"}],"status":"COMPLETE"}', status: 200 }),
        use: (hubspot) => hubspot.upsertContact(request)
      })
      const answer = yield* result.exit

      assertTrue(
        HubSpotUpsertContactResponse.equivalence(
          answer,
          HubSpotUpsertContactResponse.make({
            results: [HubSpotUpsertContactResult.make({ id: "contact-id" })],
            status: O.some("COMPLETE")
          })
        )
      )
      deepStrictEqual(
        A.map(result.seen, (seen) => seen.url),
        ["https://api.hubapi.com/crm/v3/objects/contacts/batch/upsert"]
      )
      const body = A.head(result.seen).pipe(O.flatMap((seen) => seen.body))
      assertTrue(body.pipe(O.exists(Str.includes('"id":"tom@example.com","idProperty":"email"'))))
      assertTrue(body.pipe(O.exists(Str.includes('"properties":{"firstname":"Tom"}'))))
    })
  )

  it.effect(
    "names the status of a refused upsert, with no form",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const request = yield* contact
      const result = yield* exchange({
        config: configured,
        respond: () => json({ body: '{"message":"rate limited"}', status: 429 }),
        use: (hubspot) => hubspot.upsertContact(request)
      })
      const failure = failureOf(result)

      deepStrictEqual(
        O.map(failure, (error) => error.reason),
        O.some("ResponseStatus")
      )
      deepStrictEqual(
        O.flatMap(failure, (error) => error.status),
        O.some(429)
      )
      deepStrictEqual(
        O.flatMap(failure, (error) => error.formGuid),
        O.none()
      )
    })
  )

  it.effect(
    "refuses to build without an account, before any request",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const result = yield* exchange({
        config: HubSpotConfigInput.make({}),
        respond: () => json({ body: "{}", status: 200 }),
        use: (hubspot) => hubspot.submitForm(submission)
      })

      deepStrictEqual(
        O.map(failureOf(result), (error) => error.reason),
        O.some("Config")
      )
      strictEqual(result.seen.length, 0)
    })
  )

  it("holds two failures with the same fields as equivalent, and two with different reasons as distinct", () => {
    const transport = HubSpotError.make({ reason: "Transport", message: "offline" })
    const again = HubSpotError.make({ reason: "Transport", message: "offline" })
    const status = HubSpotError.make({ reason: "ResponseStatus", message: "offline" })

    assertTrue(HubSpotError.equivalence(transport, again))
    assertFalse(HubSpotError.equivalence(transport, status))
  })
})
