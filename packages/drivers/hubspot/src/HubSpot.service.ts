/**
 * Submitting HubSpot forms and upserting HubSpot contacts: the service and its live layers.
 *
 * **Details**
 *
 * The private-app token is `Redacted` from end to end: read from config, sent only as the bearer header, never logged
 * and never put in an error. A failure names the address and form it was for, never a submitted value.
 *
 * @packageDocumentation
 */

import * as Config from "effect/Config"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as FetchHttpClient from "effect/http/FetchHttpClient"
import * as Headers from "effect/http/Headers"
import * as HttpClient from "effect/http/HttpClient"
import * as HttpClientRequest from "effect/http/HttpClientRequest"
import type * as HttpClientResponse from "effect/http/HttpClientResponse"

import { EmailString } from "@beep/schema/Email"
import { withStatics } from "@beep/schema/SchemaUtils"

import { HUBSPOT_CRM_API_URL, HUBSPOT_FORMS_API_URL, HubSpotConfigInput } from "./HubSpot.config.ts"
import type { HubSpotErrorReason } from "./HubSpot.errors.ts"
import { HubSpotError } from "./HubSpot.errors.ts"
import {
  HubSpotFormField,
  HubSpotSubmitFormRequest,
  HubSpotSubmitFormResponse,
  HubSpotUpsertContactRequest,
  HubSpotUpsertContactResponse
} from "./HubSpotModels.schema.ts"
import { $I } from "./internal/identity.ts"

/**
 * What the HubSpot service does: submit a form, and create or update a contact.
 *
 * @category services
 */
export interface HubSpotShape {
  /** Submit one form through HubSpot's secure Forms API, under the configured account. */
  readonly submitForm: (request: HubSpotSubmitFormRequest) => Effect.Effect<HubSpotSubmitFormResponse, HubSpotError>
  /** Create or update one contact through HubSpot's CRM batch upsert, found by its email address. */
  readonly upsertContact: (
    request: HubSpotUpsertContactRequest
  ) => Effect.Effect<HubSpotUpsertContactResponse, HubSpotError>
}

/** The Forms API's submission body: the fields in order, and the page and time when they are known. */
class SubmitFormBody extends S.Opaque<SubmitFormBody, { readonly brand: unique symbol }>()(
  S.Struct({
    fields: S.Array(HubSpotFormField),
    context: HubSpotSubmitFormRequest.fields.context,
    submittedAt: HubSpotSubmitFormRequest.fields.submittedAt
  }).pipe($I.annotate("SubmitFormBody", { description: "The Forms API's submission body." }))
) {
  static readonly FromJson = S.fromJsonString(this).pipe(
    withStatics((schema) => ({ encodeEffect: S.encodeEffect(schema) }))
  )
}

/** One contact of the CRM batch upsert body, found by its email address. */
class UpsertContactInput extends S.Opaque<UpsertContactInput, { readonly brand: unique symbol }>()(
  S.Struct({
    id: EmailString,
    // literal-case: HubSpot's CRM API names the property a batch upsert finds a contact by
    idProperty: S.Literal("email"),
    objectWriteTraceId: HubSpotUpsertContactRequest.fields.objectWriteTraceId,
    properties: HubSpotUpsertContactRequest.fields.properties
  }).pipe($I.annotate("UpsertContactInput", { description: "One contact of the CRM batch upsert body." }))
) {}

/** The CRM batch upsert body. */
class UpsertContactBody extends S.Opaque<UpsertContactBody, { readonly brand: unique symbol }>()(
  S.Struct({
    inputs: S.Array(UpsertContactInput)
  }).pipe($I.annotate("UpsertContactBody", { description: "The CRM batch upsert body." }))
) {
  static readonly FromJson = S.fromJsonString(this).pipe(
    withStatics((schema) => ({ encodeEffect: S.encodeEffect(schema) }))
  )
}

/** Where one request is sent, and the form it is for when it is a submission: named by every failure it meets. */
interface Target {
  readonly url: string
  readonly formGuid: O.Option<string>
}

/** A failure of one request, naming its address and form. */
const failure = (input: {
  readonly target: Target
  readonly reason: HubSpotErrorReason
  readonly message: string
  readonly status: O.Option<number>
}): HubSpotError =>
  HubSpotError.make({
    reason: input.reason,
    message: input.message,
    status: input.status,
    formGuid: input.target.formGuid,
    url: O.some(input.target.url)
  })

/** Whether a status is a success. */
const isSuccess = Num.between({ minimum: 200, maximum: 299 })

/** What a running service holds: the HTTP client, the configuration, and the account forms are submitted under. */
interface Running {
  readonly client: HttpClient.HttpClient
  readonly config: HubSpotConfigInput
  readonly accountId: string
}

/** A JSON body sent to one address with the configured headers and token, its answer refused outside 2xx. */
const send = Effect.fnUntraced(function* (input: {
  readonly running: Running
  readonly target: Target
  readonly body: string
}): Effect.fn.Return<HttpClientResponse.HttpClientResponse, HubSpotError> {
  const { running, target } = input
  const request = HttpClientRequest.post(target.url).pipe(
    HttpClientRequest.acceptJson,
    HttpClientRequest.setHeaders(running.config.headers),
    (base) =>
      O.match(running.config.accessToken, {
        onNone: () => base,
        onSome: (token) => HttpClientRequest.bearerToken(base, token)
      }),
    HttpClientRequest.bodyText(input.body, "application/json")
  )
  const response = yield* running.client
    .execute(request)
    .pipe(
      Effect.mapError(() =>
        failure({ target, reason: "Transport", message: "HubSpot request failed in transport.", status: O.none() })
      )
    )
  if (!isSuccess(response.status)) {
    return yield* failure({
      target,
      reason: "ResponseStatus",
      message: `HubSpot returned HTTP ${response.status}.`,
      status: O.some(response.status)
    })
  }
  return response
})

/** An answer's JSON body read with the given decoder, any failure a `ResponseDecoding` error. */
const readBody = Effect.fnUntraced(function* <A>(input: {
  readonly response: HttpClientResponse.HttpClientResponse
  readonly target: Target
  readonly decode: (body: unknown) => Effect.Effect<A, S.SchemaError>
}): Effect.fn.Return<A, HubSpotError> {
  const decodingFailure = failure({
    target: input.target,
    reason: "ResponseDecoding",
    message: "HubSpot answered with a body the driver cannot read.",
    status: O.some(input.response.status)
  })
  const body = yield* input.response.json.pipe(Effect.mapError(() => decodingFailure))
  return yield* input.decode(body).pipe(Effect.mapError(() => decodingFailure))
})

/** The service's members over a running client, configuration and account. */
const members = (running: Running): HubSpotShape => {
  const submitForm: HubSpotShape["submitForm"] = Effect.fn("HubSpot.submitForm")(function* (
    request: HubSpotSubmitFormRequest
  ): Effect.fn.Return<HubSpotSubmitFormResponse, HubSpotError> {
    const target: Target = {
      url: `${running.config.formsApiUrl}/submissions/v3/integration/secure/submit/${running.accountId}/${request.formGuid}`,
      formGuid: O.some(request.formGuid)
    }
    const body = yield* SubmitFormBody.FromJson.encodeEffect(
      SubmitFormBody.make({ fields: request.fields, context: request.context, submittedAt: request.submittedAt })
    ).pipe(
      Effect.mapError(() =>
        failure({
          target,
          reason: "RequestEncoding",
          message: "Cannot encode the HubSpot form submission.",
          status: O.none()
        })
      )
    )
    const response = yield* send({ running, target, body })
    const answeredJson = Headers.get(response.headers, "content-type").pipe(O.exists(Str.includes("application/json")))
    if (!answeredJson) {
      return HubSpotSubmitFormResponse.make({})
    }
    return yield* readBody({ response, target, decode: HubSpotSubmitFormResponse.decodeUnknownEffect })
  })

  const upsertContact: HubSpotShape["upsertContact"] = Effect.fn("HubSpot.upsertContact")(function* (
    request: HubSpotUpsertContactRequest
  ): Effect.fn.Return<HubSpotUpsertContactResponse, HubSpotError> {
    const target: Target = {
      url: `${running.config.crmApiUrl}/crm/v3/objects/contacts/batch/upsert`,
      formGuid: O.none()
    }
    const body = yield* UpsertContactBody.FromJson.encodeEffect(
      UpsertContactBody.make({
        inputs: [
          UpsertContactInput.make({
            id: request.email,
            idProperty: "email",
            objectWriteTraceId: request.objectWriteTraceId,
            properties: request.properties
          })
        ]
      })
    ).pipe(
      Effect.mapError(() =>
        failure({
          target,
          reason: "RequestEncoding",
          message: "Cannot encode the HubSpot contact upsert.",
          status: O.none()
        })
      )
    )
    const response = yield* send({ running, target, body })
    return yield* readBody({ response, target, decode: HubSpotUpsertContactResponse.decodeUnknownEffect })
  })

  return { submitForm, upsertContact }
}

/** The service over the HTTP client in context, refused with a `Config` error when no account is configured. */
const service = Effect.fnUntraced(function* (
  config: HubSpotConfigInput
): Effect.fn.Return<HubSpotShape, HubSpotError, HttpClient.HttpClient> {
  const client = yield* HttpClient.HttpClient
  const accountId = yield* Effect.fromOption(config.accountId).pipe(
    Effect.mapError(() => HubSpotError.make({ reason: "Config", message: "HUBSPOT_ACCOUNT_ID is not configured." }))
  )
  return members({ client, config, accountId })
})

/** The failure every unreadable setting of the live layer becomes. */
const configError = HubSpotError.make({
  reason: "Config",
  message: "The HubSpot settings could not be read or are not valid."
})

/** The live layer's configuration, read from the environment, its origins defaulting to HubSpot's own. */
const configuredLayer = Effect.fnUntraced(function* (): Effect.fn.Return<
  Layer.Layer<HubSpot, HubSpotError, HttpClient.HttpClient>,
  HubSpotError
> {
  const accountId = yield* Config.option(Config.String("HUBSPOT_ACCOUNT_ID")).pipe(Effect.mapError(() => configError))
  const accessToken = yield* Config.option(Config.String("HUBSPOT_SERVICE_KEY")).pipe(
    Effect.mapError(() => configError)
  )
  const crmApiUrl = yield* Config.String("HUBSPOT_CRM_API_URL").pipe(
    Config.withDefault(HUBSPOT_CRM_API_URL),
    Effect.mapError(() => configError)
  )
  const formsApiUrl = yield* Config.String("HUBSPOT_FORMS_API_URL").pipe(
    Config.withDefault(HUBSPOT_FORMS_API_URL),
    Effect.mapError(() => configError)
  )
  const config = yield* HubSpotConfigInput.decodeEffect({
    crmApiUrl,
    formsApiUrl,
    ...O.match(accountId, { onNone: () => ({}), onSome: (value) => ({ accountId: value }) }),
    ...O.match(accessToken, { onNone: () => ({}), onSome: (value) => ({ accessToken: value }) })
  }).pipe(Effect.mapError(() => configError))
  return HubSpot.makeLayer(config)
})

/**
 * Submits HubSpot forms and creates or updates HubSpot contacts.
 *
 * **Details**
 *
 * Every failure is a `HubSpotError` whose reason says what went wrong. Use `layer` in a program and `makeLayer` when
 * the caller holds the configuration.
 *
 * @category services
 */
export class HubSpot extends Context.Service<HubSpot, HubSpotShape>()($I.id("HubSpot")) {
  /**
   * The live service with a configuration the caller holds, over the HTTP client in context.
   *
   * **Details**
   *
   * The layer fails with a `Config` error when the configuration has no account.
   *
   * **Example** (A layer from a held configuration)
   *
   * ```ts
   * import * as Layer from "effect/Layer"
   * import * as O from "effect/Option"
   * import { HubSpot } from "@beep/hubspot/HubSpot"
   * import { HubSpotConfigInput } from "@beep/hubspot/HubSpotConfig"
   *
   * const layer = HubSpot.makeLayer(HubSpotConfigInput.make({ accountId: O.some("12345") }))
   * Layer.isLayer(layer) // => true
   * ```
   *
   * @category layers
   */
  static readonly makeLayer = (config: HubSpotConfigInput): Layer.Layer<HubSpot, HubSpotError, HttpClient.HttpClient> =>
    Layer.effect(HubSpot, service(config))

  /**
   * The live service, configured from the environment, sending with Fetch.
   *
   * **Details**
   *
   * It reads `HUBSPOT_ACCOUNT_ID`, `HUBSPOT_SERVICE_KEY` (the private-app token), and `HUBSPOT_CRM_API_URL` and
   * `HUBSPOT_FORMS_API_URL`, which default to HubSpot's own origins. A
   * missing account, or a setting that is not valid, fails the build with a `Config` error.
   *
   * @category layers
   */
  static readonly layer: Layer.Layer<HubSpot, HubSpotError> = Layer.unwrap(configuredLayer()).pipe(
    Layer.provide(FetchHttpClient.layer)
  )
}
