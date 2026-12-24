/**
 * Shared QuickBooks Online wire protocol handling URL routing, minor version, requestid idempotency, envelopes, multipart, binary streams, fault classification and redacted spans.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Clock from "effect/Clock"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"
import * as HttpBody from "effect/http/HttpBody"
import * as HttpClient from "effect/http/HttpClient"
import * as HttpClientRequest from "effect/http/HttpClientRequest"
import type * as HttpClientResponse from "effect/http/HttpClientResponse"
import * as UrlParams from "effect/http/UrlParams"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { UnknownValue } from "@beep/schema/Wire"

import type { ResolvedCredentials } from "./QuickBooksConfig.config.ts"
import type { QuickBooksCredentialsShape } from "./QuickBooksCredentials.service.ts"
import { QuickBooksCredentials } from "./QuickBooksCredentials.service.ts"
import type { QuickBooksApiError } from "./QuickBooksError.errors.ts"
import {
  QuickBooksDecodeError,
  QuickBooksIdempotencyError,
  QuickBooksTransientError
} from "./QuickBooksError.errors.ts"
import {
  QuickBooksAttachableUploadPart,
  QuickBooksAttachableUploadResponse,
  QuickBooksBatchItemRequest,
  QuickBooksBatchResponse,
  QuickBooksCdcResponse,
  QuickBooksDownloadLink,
  QuickBooksEntitlementsResponse,
  QuickBooksEntityEnvelope,
  QuickBooksJsonRecord,
  QuickBooksQueryPage,
  QuickBooksReportResponse,
  QuickBooksRequestOptions
} from "./QuickBooksModel.schema.ts"
import type { QuickBooksRetryShape } from "./QuickBooksRetry.service.ts"
import { QuickBooksRetry, executeWithRetry } from "./QuickBooksRetry.service.ts"
import {
  decodeBatchResponse,
  decodeCdcResponse,
  decodeDownloadLink,
  decodeEntitlementsResponse,
  decodeEntityEnvelope,
  decodeQueryPage,
  decodeRawJsonEnvelope,
  decodeReportResponse,
  decodeUploadResponse,
  parseJsonBody
} from "./internal/envelopes.ts"
import { classifyFault, extractJsonFault, faultFromResponseText, readIntuitTid } from "./internal/faults.ts"
import { $I } from "./internal/identity.ts"
import { encodeAttachableMultipart } from "./internal/multipart.ts"

/**
 * Supported HTTP methods for QuickBooks Online Accounting API operations
 *
 * @see {@link QuickBooksHttpMethod.Encoded} for the input alternatives `"GET"` and `"POST"`
 * @category models
 */
// literal-case: HTTP methods defined by RFC 9110 and Intuit REST API
export const QuickBooksHttpMethod = LiteralKit(["GET", "POST"]).pipe(
  $I.annotate("QuickBooksHttpMethod", {
    description: "Supported HTTP methods for QuickBooks Online Accounting API operations"
  })
)

export type QuickBooksHttpMethod = typeof QuickBooksHttpMethod.Type

export declare namespace QuickBooksHttpMethod {
  /**
   * Encoded HTTP method literal.
   *
   * @see {@link QuickBooksHttpMethod} for the schema that distinguishes the cases `"GET"` and `"POST"`
   * @category models
   */
  export type Encoded = "GET" | "POST"
}

/**
 * Wire encoding for outgoing QuickBooks Online request bodies
 *
 * @see {@link QuickBooksRequestEncoding.Encoded} for the input alternatives including `"None"` and `"Json"`
 * @category models
 */
export const QuickBooksRequestEncoding = LiteralKit(["None", "Json", "Text", "Multipart", "OctetStream"]).pipe(
  $I.annotate("QuickBooksRequestEncoding", {
    description: "Wire encoding for outgoing QuickBooks Online request bodies"
  })
)

export type QuickBooksRequestEncoding = typeof QuickBooksRequestEncoding.Type

export declare namespace QuickBooksRequestEncoding {
  /**
   * Encoded request body encoding literal.
   *
   * @see {@link QuickBooksRequestEncoding} for the schema that distinguishes the cases including `"None"` and `"Json"`
   * @category models
   */
  export type Encoded = "None" | "Json" | "Text" | "Multipart" | "OctetStream"
}

/**
 * Wire encoding for incoming QuickBooks Online response envelopes
 *
 * @see {@link QuickBooksResponseEncoding.Encoded} for the input alternatives including `"JsonEntity"` and `"JsonQuery"`
 * @category models
 */
export const QuickBooksResponseEncoding = LiteralKit([
  "JsonEntity",
  "JsonQuery",
  "JsonReport",
  "JsonBatch",
  "JsonCdc",
  "JsonUpload",
  "JsonRaw",
  "PdfStream",
  "PlainText",
  "XmlEntitlements"
]).pipe(
  $I.annotate("QuickBooksResponseEncoding", {
    description: "Wire encoding for incoming QuickBooks Online response envelopes"
  })
)

export type QuickBooksResponseEncoding = typeof QuickBooksResponseEncoding.Type

export declare namespace QuickBooksResponseEncoding {
  /**
   * Encoded response envelope encoding literal.
   *
   * @see {@link QuickBooksResponseEncoding} for the schema that distinguishes the cases including `"JsonEntity"` and `"JsonQuery"`
   * @category models
   */
  export type Encoded =
    | "JsonEntity"
    | "JsonQuery"
    | "JsonReport"
    | "JsonBatch"
    | "JsonCdc"
    | "JsonUpload"
    | "JsonRaw"
    | "PdfStream"
    | "PlainText"
    | "XmlEntitlements"
}

/**
 * Protocol-level execution metadata describing one QuickBooks Online operation on the wire
 *
 * @category models
 */
export interface OperationWireSpec {
  /** Unique operation identifier such as readCompanyInfo or createInvoice. */
  readonly operationId: string
  /** Intuit resource name such as CompanyInfo or Invoice. */
  readonly resource: string
  /** Action name within the resource such as Read, Create, Void or Pdf. */
  readonly action: string
  /** HTTP method sent to Intuit. */
  readonly method: QuickBooksHttpMethod
  /** Parameterized path template such as /v3/company/{realmId}/invoice/{entityId}. */
  readonly path: string
  /** Fixed query parameters required by the action (for example operation=delete or include=void). */
  readonly staticQuery: R.ReadonlyRecord<string, string>
  /** Outgoing request body encoding. */
  readonly requestEncoding: QuickBooksRequestEncoding
  /** Expected response envelope encoding. */
  readonly responseEncoding: QuickBooksResponseEncoding
  /** JSON envelope key for entity or query unwrapping (for example CreditCardPaymentTxn). */
  readonly envelopeKey: string
  /** Whether Intuit documents requestid idempotency for this operation. */
  readonly supportsRequestId: boolean
  /** Maximum permitted length of requestid (50 for entity writes, 36 for batch, 0 if unsupported). */
  readonly requestIdMaxLength: number
  /** Whether delete responses may omit the entity key (such as Budget delete). */
  readonly allowEmptyEnvelope: boolean
}

/**
 * Outgoing wire payload options passed from a generated operation to QuickBooksProtocol
 *
 * @category models
 */
export interface WireCallInput {
  /** Operation wire specification. */
  readonly spec: OperationWireSpec
  /** Path parameter substitutions beyond realmId (for example entityId or parentId). */
  readonly pathParams?: R.ReadonlyRecord<string, string>
  /** Dynamic query parameters merged before minorversion and requestid. */
  readonly queryParams?: R.ReadonlyRecord<string, string>
  /** JSON request body when spec.requestEncoding is Json. */
  readonly jsonBody?: QuickBooksJsonRecord
  /** Plain text request body when spec.requestEncoding is Text. */
  readonly textBody?: string
  /** Multipart upload parts when spec.requestEncoding is Multipart. */
  readonly uploadParts?: ReadonlyArray<QuickBooksAttachableUploadPart>
  /** Batch items when invoking executeBatch (used for bId length validation when requestId is set). */
  readonly batchItems?: ReadonlyArray<QuickBooksBatchItemRequest>
  /** Caller-supplied per-request options (requestId, minorVersion, extraQuery). */
  readonly options?: QuickBooksRequestOptions
}

/**
 * Shared QuickBooks Online wire protocol service invoked by all generated operations.
 *
 * @category services
 */
export interface QuickBooksProtocolShape {
  /** Executes an operation returning an unwrapped QuickBooksEntityEnvelope. */
  readonly invokeEntity: (input: WireCallInput) => Effect.Effect<QuickBooksEntityEnvelope, QuickBooksApiError>
  /** Executes an operation returning a decoded QueryResponse page. */
  readonly invokeQuery: (input: WireCallInput) => Effect.Effect<QuickBooksQueryPage, QuickBooksApiError>
  /** Executes a financial report operation returning Header, Columns and Rows. */
  readonly invokeReport: (input: WireCallInput) => Effect.Effect<QuickBooksReportResponse, QuickBooksApiError>
  /** Executes a Batch operation preserving partial per-item Faults alongside successes. */
  readonly invokeBatch: (input: WireCallInput) => Effect.Effect<QuickBooksBatchResponse, QuickBooksApiError>
  /** Executes Change Data Capture returning grouped QueryResponse buckets. */
  readonly invokeCdc: (input: WireCallInput) => Effect.Effect<QuickBooksCdcResponse, QuickBooksApiError>
  /** Executes multipart attachment upload returning per-part outcomes. */
  readonly invokeUpload: (input: WireCallInput) => Effect.Effect<QuickBooksAttachableUploadResponse, QuickBooksApiError>
  /** Executes attachment download returning the temporary signed download URI. */
  readonly invokeDownloadLink: (input: WireCallInput) => Effect.Effect<QuickBooksDownloadLink, QuickBooksApiError>
  /** Executes Entitlements read returning parsed XML entitlements and thresholds. */
  readonly invokeEntitlements: (
    input: WireCallInput
  ) => Effect.Effect<QuickBooksEntitlementsResponse, QuickBooksApiError>
  /** Executes a PDF endpoint returning a lazy byte stream of PDF chunks. */
  readonly invokePdfStream: (input: WireCallInput) => Stream.Stream<Uint8Array, QuickBooksApiError>
}

/**
 * Service encapsulating Intuit wire protocol execution over an injected HttpClient.
 *
 * @category services
 */
export class QuickBooksProtocol extends Context.Service<QuickBooksProtocol, QuickBooksProtocolShape>()(
  $I.id("QuickBooksProtocol")
) {}

const resolveOptions = (options: QuickBooksRequestOptions | undefined): QuickBooksRequestOptions => {
  const opt = O.fromUndefinedOr(options)
  return O.isSome(opt) ? opt.value : QuickBooksRequestOptions.empty
}

const validateIdempotency = (input: {
  readonly spec: OperationWireSpec
  readonly options: QuickBooksRequestOptions
  readonly batchItems: O.Option<ReadonlyArray<QuickBooksBatchItemRequest>>
}): Effect.Effect<void, QuickBooksIdempotencyError> => {
  if (O.isNone(input.options.requestId)) return Effect.void
  const reqId = input.options.requestId.value
  if (!input.spec.supportsRequestId || input.spec.requestIdMaxLength <= 0) {
    return Effect.fail(
      QuickBooksIdempotencyError.make({
        operationId: input.spec.operationId,
        message: `Operation ${input.spec.operationId} does not support requestid idempotency`
      })
    )
  }
  if (reqId.length > input.spec.requestIdMaxLength) {
    return Effect.fail(
      QuickBooksIdempotencyError.make({
        operationId: input.spec.operationId,
        message: `requestid exceeds maximum length of ${input.spec.requestIdMaxLength} characters for ${input.spec.operationId}`
      })
    )
  }
  if (O.isSome(input.batchItems) && A.some(input.batchItems.value, (item) => item.bId.length > 10)) {
    return Effect.fail(
      QuickBooksIdempotencyError.make({
        operationId: input.spec.operationId,
        message: "Each batch item bId must be at most 10 characters when requestid is supplied"
      })
    )
  }
  return Effect.void
}

const substitutePath = (input: {
  readonly template: string
  readonly realmId: string
  readonly pathParams: R.ReadonlyRecord<string, string>
}): string => {
  const withRealm = Str.replace(/\{realmId\}/g, encodeURIComponent(input.realmId))(input.template)
  return A.reduce(R.toEntries(input.pathParams), withRealm, (acc, [key, value]) =>
    Str.replace(`{${key}}`, encodeURIComponent(value))(acc)
  )
}

const acceptHeaderFor = (encoding: QuickBooksResponseEncoding): string =>
  QuickBooksResponseEncoding.match(encoding, {
    JsonEntity: () => "application/json",
    JsonQuery: () => "application/json",
    JsonReport: () => "application/json",
    JsonBatch: () => "application/json",
    JsonCdc: () => "application/json",
    JsonUpload: () => "application/json",
    JsonRaw: () => "application/json",
    PdfStream: () => "application/pdf",
    PlainText: () => "text/plain",
    XmlEntitlements: () => "application/xml"
  })

const buildRequest = Effect.fnUntraced(function* (input: {
  readonly call: WireCallInput
  readonly creds: ResolvedCredentials
  readonly options: QuickBooksRequestOptions
}): Effect.fn.Return<HttpClientRequest.HttpClientRequest, QuickBooksDecodeError> {
  const { spec } = input.call
  const pathParamsOpt = O.fromUndefinedOr(input.call.pathParams)
  const pathParams = O.isSome(pathParamsOpt) ? pathParamsOpt.value : {}
  const dynamicQueryOpt = O.fromUndefinedOr(input.call.queryParams)
  const dynamicQuery = O.isSome(dynamicQueryOpt) ? dynamicQueryOpt.value : {}
  const minorVersion = O.isSome(input.options.minorVersion)
    ? input.options.minorVersion.value
    : input.creds.minorVersion

  const resolvedPath = substitutePath({
    template: spec.path,
    realmId: input.creds.realmId,
    pathParams
  })

  const mergedQuery: Record<string, string> = {
    ...spec.staticQuery,
    ...dynamicQuery,
    ...input.options.extraQuery,
    minorversion: String(minorVersion)
  }
  if (O.isSome(input.options.requestId)) {
    mergedQuery.requestid = input.options.requestId.value
  }

  const queryString = UrlParams.toString(UrlParams.fromInput(mergedQuery))
  const fullUrl = `${input.creds.apiBaseUrl}${resolvedPath}?${queryString}`

  const base = QuickBooksHttpMethod.match(spec.method, {
    GET: () => HttpClientRequest.get(fullUrl),
    POST: () => HttpClientRequest.post(fullUrl)
  }).pipe(
    HttpClientRequest.setHeader("Accept", acceptHeaderFor(spec.responseEncoding)),
    HttpClientRequest.bearerToken(input.creds.accessToken)
  )

  return yield* QuickBooksRequestEncoding.match(spec.requestEncoding, {
    None: () => Effect.succeed(base),
    Json: () => {
      const payloadOpt = O.fromUndefinedOr(input.call.jsonBody)
      const payload = O.isSome(payloadOpt) ? payloadOpt.value : {}
      return UnknownValue.FromJson.encodeEffect(payload).pipe(
        Effect.mapBoth({
          onSuccess: (jsonText) => HttpClientRequest.setBody(base, HttpBody.text(jsonText, "application/json")),
          onFailure: () =>
            QuickBooksDecodeError.make({
              operationId: spec.operationId,
              message: `Failed encoding JSON request body for ${spec.operationId}`
            })
        })
      )
    },
    Text: () => {
      const textOpt = O.fromUndefinedOr(input.call.textBody)
      const text = O.isSome(textOpt) ? textOpt.value : ""
      return base.pipe(HttpClientRequest.setBody(HttpBody.text(text, "application/text")), Effect.succeed)
    },
    OctetStream: () =>
      base.pipe(HttpClientRequest.setHeader("Content-Type", "application/octet-stream"), Effect.succeed),
    Multipart: () => {
      const partsOpt = O.fromUndefinedOr(input.call.uploadParts)
      const parts = O.isSome(partsOpt) ? partsOpt.value : []
      return encodeAttachableMultipart({
        operationId: spec.operationId,
        boundary: "beep-qbo-upload-boundary",
        parts
      }).pipe(
        Effect.map((encoded) => HttpClientRequest.setBody(base, HttpBody.uint8Array(encoded.body, encoded.contentType)))
      )
    }
  })
})

const readBodyHintField = (input: {
  readonly body: O.Option<QuickBooksJsonRecord>
  readonly key: string
}): O.Option<string> => O.flatMap(input.body, (record) => O.filter(R.get(record, input.key), P.isString))

const isReplaySafeCall = (input: {
  readonly spec: OperationWireSpec
  readonly options: QuickBooksRequestOptions
}): boolean =>
  QuickBooksHttpMethod.is.GET(input.spec.method) || (input.spec.supportsRequestId && O.isSome(input.options.requestId))

const executeHttpRequest = Effect.fnUntraced(function* (input: {
  readonly httpClient: HttpClient.HttpClient
  readonly credentials: QuickBooksCredentialsShape
  readonly retry: QuickBooksRetryShape
  readonly call: WireCallInput
}): Effect.fn.Return<
  { readonly response: HttpClientResponse.HttpClientResponse; readonly intuitTid: O.Option<string> },
  QuickBooksApiError
> {
  const options = resolveOptions(input.call.options)
  yield* validateIdempotency({
    spec: input.call.spec,
    options,
    batchItems: O.fromUndefinedOr(input.call.batchItems)
  })
  const replaySafe = isReplaySafeCall({ spec: input.call.spec, options })

  const attempt = Effect.gen(function* () {
    const creds = yield* input.credentials.resolve
    const request = yield* buildRequest({ call: input.call, creds, options })

    return yield* Effect.withSpan(
      Effect.gen(function* () {
        const response = yield* input.httpClient.execute(request).pipe(
          Effect.mapError(() =>
            QuickBooksTransientError.make({
              operationId: input.call.spec.operationId,
              message: `Transport failure while invoking ${input.call.spec.operationId}`,
              responseLost: true
            })
          )
        )
        const intuitTid = readIntuitTid(response.headers)
        if (response.status >= 200 && response.status < 300) {
          return { response, intuitTid }
        }
        const text = yield* response.text.pipe(
          Effect.mapError(() =>
            QuickBooksTransientError.make({
              operationId: input.call.spec.operationId,
              message: `Failed reading HTTP ${response.status} error body for ${input.call.spec.operationId}`,
              status: O.some(response.status),
              intuitTid,
              responseLost: response.status >= 500
            })
          )
        )
        const nowMillis = yield* Clock.currentTimeMillis
        const fault = faultFromResponseText({ text, status: response.status, intuitTid })
        const jsonBody = O.fromUndefinedOr(input.call.jsonBody)
        return yield* classifyFault({
          operationId: input.call.spec.operationId,
          fault,
          headers: response.headers,
          nowMillis,
          entityId: readBodyHintField({ body: jsonBody, key: "Id" }),
          syncToken: readBodyHintField({ body: jsonBody, key: "SyncToken" })
        })
      }),
      `QuickBooksOnline.${input.call.spec.operationId}`
    )
  })

  return yield* executeWithRetry({ replaySafe, attempt }).pipe(Effect.provideService(QuickBooksRetry, input.retry))
})

const readJsonAndCheckFault = Effect.fnUntraced(function* (input: {
  readonly call: WireCallInput
  readonly response: HttpClientResponse.HttpClientResponse
  readonly intuitTid: O.Option<string>
}): Effect.fn.Return<unknown, QuickBooksApiError> {
  const text = yield* input.response.text.pipe(
    Effect.mapError(() =>
      QuickBooksTransientError.make({
        operationId: input.call.spec.operationId,
        message: `Failed reading response body for ${input.call.spec.operationId}`,
        status: O.some(input.response.status),
        intuitTid: input.intuitTid,
        responseLost: true
      })
    )
  )
  const payload = yield* parseJsonBody({
    operationId: input.call.spec.operationId,
    text,
    intuitTid: input.intuitTid
  })
  const fault = extractJsonFault({
    payload,
    status: input.response.status,
    intuitTid: input.intuitTid
  })
  if (O.isSome(fault)) {
    const nowMillis = yield* Clock.currentTimeMillis
    const jsonBody = O.fromUndefinedOr(input.call.jsonBody)
    return yield* classifyFault({
      operationId: input.call.spec.operationId,
      fault: fault.value,
      headers: input.response.headers,
      nowMillis,
      entityId: readBodyHintField({ body: jsonBody, key: "Id" }),
      syncToken: readBodyHintField({ body: jsonBody, key: "SyncToken" })
    })
  }
  return payload
})

/**
 * Live QuickBooksProtocol layer running over injected HttpClient, QuickBooksCredentials and QuickBooksRetry services.
 *
 * @category layers
 */
export const QuickBooksProtocolLive: Layer.Layer<
  QuickBooksProtocol,
  never,
  HttpClient.HttpClient | QuickBooksCredentials | QuickBooksRetry
> = Layer.effect(
  QuickBooksProtocol,
  Effect.gen(function* () {
    const httpClient = yield* HttpClient.HttpClient
    const credentials = yield* QuickBooksCredentials
    const retry = yield* QuickBooksRetry

    const invokeEntity: QuickBooksProtocolShape["invokeEntity"] = Effect.fn("QuickBooksProtocol.invokeEntity")(
      function* (call: WireCallInput): Effect.fn.Return<QuickBooksEntityEnvelope, QuickBooksApiError> {
        const { response, intuitTid } = yield* executeHttpRequest({ httpClient, credentials, retry, call })
        const payload = yield* readJsonAndCheckFault({ call, response, intuitTid })
        if (QuickBooksResponseEncoding.is.JsonRaw(call.spec.responseEncoding)) {
          return yield* decodeRawJsonEnvelope({
            operationId: call.spec.operationId,
            envelopeKey: call.spec.envelopeKey,
            payload,
            intuitTid
          })
        }
        return yield* decodeEntityEnvelope({
          operationId: call.spec.operationId,
          envelopeKey: call.spec.envelopeKey,
          allowEmptyEnvelope: call.spec.allowEmptyEnvelope,
          payload,
          intuitTid
        })
      }
    )

    const invokeQuery: QuickBooksProtocolShape["invokeQuery"] = Effect.fn("QuickBooksProtocol.invokeQuery")(function* (
      call: WireCallInput
    ): Effect.fn.Return<QuickBooksQueryPage, QuickBooksApiError> {
      const { response, intuitTid } = yield* executeHttpRequest({ httpClient, credentials, retry, call })
      const payload = yield* readJsonAndCheckFault({ call, response, intuitTid })
      return yield* decodeQueryPage({
        operationId: call.spec.operationId,
        expectedEntityKey: call.spec.envelopeKey,
        payload,
        intuitTid
      })
    })

    const invokeReport: QuickBooksProtocolShape["invokeReport"] = Effect.fn("QuickBooksProtocol.invokeReport")(
      function* (call: WireCallInput): Effect.fn.Return<QuickBooksReportResponse, QuickBooksApiError> {
        const { response, intuitTid } = yield* executeHttpRequest({ httpClient, credentials, retry, call })
        const payload = yield* readJsonAndCheckFault({ call, response, intuitTid })
        return yield* decodeReportResponse({
          operationId: call.spec.operationId,
          payload,
          intuitTid
        })
      }
    )

    const invokeBatch: QuickBooksProtocolShape["invokeBatch"] = Effect.fn("QuickBooksProtocol.invokeBatch")(function* (
      call: WireCallInput
    ): Effect.fn.Return<QuickBooksBatchResponse, QuickBooksApiError> {
      const { response, intuitTid } = yield* executeHttpRequest({ httpClient, credentials, retry, call })
      const payload = yield* readJsonAndCheckFault({ call, response, intuitTid })
      return yield* decodeBatchResponse({
        operationId: call.spec.operationId,
        payload,
        status: response.status,
        intuitTid
      })
    })

    const invokeCdc: QuickBooksProtocolShape["invokeCdc"] = Effect.fn("QuickBooksProtocol.invokeCdc")(function* (
      call: WireCallInput
    ): Effect.fn.Return<QuickBooksCdcResponse, QuickBooksApiError> {
      const { response, intuitTid } = yield* executeHttpRequest({ httpClient, credentials, retry, call })
      const payload = yield* readJsonAndCheckFault({ call, response, intuitTid })
      return yield* decodeCdcResponse({
        operationId: call.spec.operationId,
        payload,
        intuitTid
      })
    })

    const invokeUpload: QuickBooksProtocolShape["invokeUpload"] = Effect.fn("QuickBooksProtocol.invokeUpload")(
      function* (call: WireCallInput): Effect.fn.Return<QuickBooksAttachableUploadResponse, QuickBooksApiError> {
        const { response, intuitTid } = yield* executeHttpRequest({ httpClient, credentials, retry, call })
        const payload = yield* readJsonAndCheckFault({ call, response, intuitTid })
        return yield* decodeUploadResponse({
          operationId: call.spec.operationId,
          payload,
          status: response.status,
          intuitTid
        })
      }
    )

    const readTextBody = Effect.fnUntraced(function* (input: {
      readonly call: WireCallInput
      readonly label: string
    }): Effect.fn.Return<{ readonly text: string; readonly intuitTid: O.Option<string> }, QuickBooksApiError> {
      const { response, intuitTid } = yield* executeHttpRequest({
        httpClient,
        credentials,
        retry,
        call: input.call
      })
      const text = yield* response.text.pipe(
        Effect.mapError(() =>
          QuickBooksTransientError.make({
            operationId: input.call.spec.operationId,
            message: `Failed reading ${input.label} response for ${input.call.spec.operationId}`,
            status: O.some(response.status),
            intuitTid,
            responseLost: true
          })
        )
      )
      return { text, intuitTid }
    })

    const invokeDownloadLink: QuickBooksProtocolShape["invokeDownloadLink"] = Effect.fn(
      "QuickBooksProtocol.invokeDownloadLink"
    )(function* (call: WireCallInput): Effect.fn.Return<QuickBooksDownloadLink, QuickBooksApiError> {
      const { text, intuitTid } = yield* readTextBody({ call, label: "download URL" })
      return yield* decodeDownloadLink({
        operationId: call.spec.operationId,
        text,
        intuitTid
      })
    })

    const invokeEntitlements: QuickBooksProtocolShape["invokeEntitlements"] = Effect.fn(
      "QuickBooksProtocol.invokeEntitlements"
    )(function* (call: WireCallInput): Effect.fn.Return<QuickBooksEntitlementsResponse, QuickBooksApiError> {
      const { text, intuitTid } = yield* readTextBody({ call, label: "entitlements XML" })
      return yield* decodeEntitlementsResponse({
        operationId: call.spec.operationId,
        text,
        intuitTid
      })
    })

    const invokePdfStream: QuickBooksProtocolShape["invokePdfStream"] = (call) =>
      Stream.unwrap(
        executeHttpRequest({ httpClient, credentials, retry, call }).pipe(
          Effect.map(({ response, intuitTid }) =>
            response.stream.pipe(
              Stream.mapError(() =>
                QuickBooksTransientError.make({
                  operationId: call.spec.operationId,
                  message: `Stream interrupted while reading PDF bytes for ${call.spec.operationId}`,
                  status: O.some(response.status),
                  intuitTid,
                  responseLost: true
                })
              )
            )
          )
        )
      )

    return QuickBooksProtocol.of({
      invokeEntity,
      invokeQuery,
      invokeReport,
      invokeBatch,
      invokeCdc,
      invokeUpload,
      invokeDownloadLink,
      invokeEntitlements,
      invokePdfStream
    })
  })
)
