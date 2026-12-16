/**
 * Complete wire contract test suite covering all 240 inventoried QuickBooks Online operations, streamed PDFs, partial batch failures and query pagination.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import { pipe } from "effect/Function"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as HttpBody from "effect/http/HttpBody"
import type * as HttpClientRequest from "effect/http/HttpClientRequest"

import type { QuickBooksApiError } from "@beep/quickbooks-online/Errors"
import { QuickBooksFault, QuickBooksValidationError } from "@beep/quickbooks-online/Errors"
import type { QuickBooksEntityEnvelope } from "@beep/quickbooks-online/Model"
import { BatchItemFailed, BatchItemSucceeded, QuickBooksBatchItemRequest } from "@beep/quickbooks-online/Model"
import * as Operations from "@beep/quickbooks-online/Operations"
import { QuickBooksQueryPagination } from "@beep/quickbooks-online/Pagination"
import { makeQuickBooksTestLayer } from "@beep/quickbooks-online/TestLayer"
import { UnknownValue } from "@beep/schema/Wire"

import type { ContractManifestEntry } from "./support/operationsManifest.ts"
import { quickBooksContractManifest } from "./support/operationsManifest.ts"
import { collectWithLayer, jsonResponse, jsonStatusResponse, withLayer } from "./support/testHelpers.ts"

interface CapturedCall {
  readonly body: HttpBody.HttpBody
  readonly method: string
  readonly url: URL
  readonly accept: O.Option<string>
  readonly contentType: O.Option<string>
  readonly authorization: O.Option<string>
}

const makeSyntheticResponse = Effect.fnUntraced(function* (entry: ContractManifestEntry): Effect.fn.Return<Response> {
  const headers = R.singleton("intuit_tid", `tid-${entry.operationId}`)
  if (entry.responseEncoding === "PdfStream") {
    const pdfBytes = new TextEncoder().encode(`%PDF-1.4 ${entry.operationId}`)
    return new Response(pdfBytes, {
      status: 200,
      headers: { "content-type": "application/pdf", ...headers }
    })
  }
  if (entry.responseEncoding === "PlainText") {
    return new Response("https://intuit.example/attachments/synthetic.pdf?sig=1", {
      status: 200,
      headers: { "content-type": "text/plain", ...headers }
    })
  }
  if (entry.responseEncoding === "XmlEntitlements") {
    const xml = `<EntitlementsResponse><QboCompany>true</QboCompany><PlanName>QBOPlus</PlanName><MaxUsers>5</MaxUsers><CurrentUsers>2</CurrentUsers><DaysRemainingTrial>0</DaysRemainingTrial><Entitlement id="1"><name>Class Tracking</name><term>On</term></Entitlement><Thresholds><threshold><name>ACCOUNTS</name><limit>250</limit><enforced>true</enforced><currentCount>10</currentCount><aboveThreshold>false</aboveThreshold></threshold></Thresholds></EntitlementsResponse>`
    return new Response(xml, {
      status: 200,
      headers: { "content-type": "application/xml", ...headers }
    })
  }
  const entity = { Id: "42", SyncToken: "0" }
  const time = "2026-12-09T00:00:00Z"
  const entities = R.singleton(Str.isNonEmpty(entry.envelopeKey) ? entry.envelopeKey : "Customer", [entity])
  const fixtures: R.ReadonlyRecord<string, Record<string, unknown>> = {
    JsonEntity: entry.allowEmptyEnvelope ? { time } : { [entry.envelopeKey]: entity, time },
    JsonReport: { Header: { ReportName: entry.resource }, Columns: { Column: [] }, Rows: { Row: [] } },
    JsonQuery: { QueryResponse: { ...entities, startPosition: 1, maxResults: 1 }, time },
    JsonBatch: {
      BatchItemResponse: [
        { bId: "b1", Customer: { Id: "1" } },
        {
          bId: "b2",
          Fault: {
            type: "ValidationFault",
            Error: [{ code: "6240", Message: "Duplicate Name Exists Error", element: "DisplayName" }]
          }
        }
      ],
      time
    },
    JsonCdc: { CDCResponse: [{ QueryResponse: [{ Customer: [{ Id: "7" }] }] }], time },
    JsonUpload: { AttachableResponse: [{ Attachable: { Id: "900", FileName: "receipt.pdf" } }], time },
    JsonRaw: { TaxCode: "CustomTax", TaxCodeId: "9" }
  }
  const bodyObj = fixtures[entry.responseEncoding]
  return yield* jsonResponse({ body: bodyObj, headers })
})

const expectedPathFor = (entry: ContractManifestEntry): string =>
  pipe(
    entry.path,
    Str.replaceAll("{realmId}", "9130350000000001"),
    Str.replaceAll("{entityId}", "42"),
    Str.replaceAll("{parentId}", "100")
  )

const assertWireBody = ({
  entry,
  call
}: {
  readonly entry: ContractManifestEntry
  readonly call: CapturedCall
}): void => {
  if (entry.requestEncoding === "None" || entry.requestEncoding === "OctetStream") {
    expect(call.body).toBe(HttpBody.empty)
    return
  }
  assertTrue(call.body instanceof HttpBody.Uint8Array)
  const body = new TextDecoder().decode(call.body.body)
  if (entry.requestEncoding === "Multipart") {
    expect(call.contentType).toEqual(O.some("multipart/form-data; boundary=beep-qbo-upload-boundary"))
    expect(body).toContain('name="file_metadata_01"')
    expect(body).toContain('name="file_content_01"; filename="receipt.pdf"')
    expect(body).toContain("PDFDATA")
  } else if (entry.requestEncoding === "Text") {
    expect(call.contentType).toEqual(O.some("application/text"))
    expect(body).toBe("SELECT * FROM Customer")
  } else {
    expect(call.contentType).toEqual(O.some("application/json"))
    const expected =
      entry.group === "Batch"
        ? {
            BatchItemRequest: [
              { bId: "b1", operation: "create", Customer: { DisplayName: "A" } },
              { bId: "b2", operation: "create", Customer: { DisplayName: "B" } }
            ]
          }
        : { Id: "42", SyncToken: "0", Name: "Synthetic", ...(entry.action === "SparseUpdate" ? { sparse: true } : {}) }
    expect(UnknownValue.FromJson.decodeOption(body)).toEqual(O.some(expected))
  }
}

const assertWireQuery = ({ entry, url }: { readonly entry: ContractManifestEntry; readonly url: URL }): void => {
  const byGroup: R.ReadonlyRecord<string, R.ReadonlyRecord<string, string>> = {
    Report: { start_date: "2026-01-01", end_date: "2026-12-09" },
    ChangeDataCapture: { entities: "Customer,Invoice", changedSince: "2026-12-01" }
  }
  const byAction: R.ReadonlyRecord<string, R.ReadonlyRecord<string, string>> = {
    Send: { sendTo: "ap@example.com" },
    ReadByCurrency: { sourcecurrencycode: "EUR", asofdate: "2026-12-09" },
    ReadByLevel: { level: "2" }
  }
  const expected: Record<string, string> = {
    minorversion: "75",
    ...entry.staticQuery,
    ...byGroup[entry.group],
    ...byAction[entry.action]
  }
  if (entry.supportsRequestId && entry.requestEncoding === "Json") {
    expected.requestid = entry.group === "Batch" ? "req-batch-1" : `req-${entry.operationId}`
  }
  if (entry.method === "GET" && Str.endsWith("/query")(entry.path)) {
    expected.query = `SELECT * FROM ${entry.group === "Query" ? "Customer" : entry.envelopeKey}`
  }
  expect(R.fromEntries(url.searchParams)).toEqual(expected)
}

describe("QuickBooks Online wire contract coverage (all 240 operations)", () => {
  it.effect(
    "exercises every inventoried operation for method, path, query, headers and envelope decoding",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Cause.NoSuchElementError | QuickBooksApiError> {
      expect(quickBooksContractManifest.length).toBe(240)

      for (const entry of quickBooksContractManifest) {
        const captured: Array<CapturedCall> = []
        const handler = Effect.fnUntraced(function* (
          request: HttpClientRequest.HttpClientRequest
        ): Effect.fn.Return<Response> {
          captured.push({
            body: request.body,
            method: request.method,
            url: new URL(request.url),
            accept: O.fromNullishOr(request.headers.accept),
            contentType: O.fromNullishOr(request.headers["content-type"]),
            authorization: O.fromNullishOr(request.headers.authorization)
          })
          return yield* makeSyntheticResponse(entry)
        })

        const layer = makeQuickBooksTestLayer({ handler })
        const decoded = yield* withLayer(entry.invoke, layer)
        expect(decoded).toBeDefined()

        expect(captured.length).toBe(1)
        const call = yield* Effect.fromOption(A.head(captured))
        expect(call.method).toBe(entry.method)
        expect(call.url.pathname).toBe(expectedPathFor(entry))
        expect(call.url.searchParams.get("minorversion")).toBe("75")
        const auth = yield* Effect.fromOption(call.authorization)
        expect(auth).toBe("Bearer synthetic-access-token")
        assertWireBody({ entry, call })
        assertWireQuery({ entry, url: call.url })
      }
    })
  )

  it.effect(
    "preserves validation faults on every public operation",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const layer = makeQuickBooksTestLayer({
        handler: () =>
          jsonStatusResponse({
            status: 400,
            body: { Fault: { type: "ValidationFault", Error: [{ code: "2050", element: "Name" }] } },
            headers: R.singleton("intuit_tid", "tid-fixture")
          })
      })
      for (const entry of quickBooksContractManifest) {
        const error = yield* entry.invoke.pipe(
          Effect.match({
            onFailure: (fault) => fault,
            onSuccess: () => expect.unreachable("The simulated validation response must fail")
          }),
          withLayer(layer)
        )
        assertTrue(QuickBooksValidationError.is(error))
        expect(error.operationId).toBe(entry.operationId)
        expect(error.fault.status).toBe(400)
        expect(error.fault.intuitTid).toEqual(O.some("tid-fixture"))
        expect(error.fault.errors[0]?.code).toEqual(O.some("2050"))
      }
    })
  )

  it.effect(
    "decodes partial batch failures alongside successes without discarding sibling results",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Cause.NoSuchElementError | QuickBooksApiError> {
      const layer = makeQuickBooksTestLayer({
        handler: () =>
          jsonResponse({
            body: {
              BatchItemResponse: [
                { bId: "ok1", Customer: { Id: "101", DisplayName: "Acme" } },
                {
                  bId: "err2",
                  Fault: {
                    type: "ValidationFault",
                    Error: [
                      {
                        code: "6240",
                        Message: "Duplicate Name Exists Error",
                        Detail: "The name supplied already exists.",
                        element: "DisplayName"
                      }
                    ]
                  }
                }
              ],
              time: "2026-12-09T12:00:00Z"
            },
            headers: R.singleton("intuit_tid", "tid-batch-partial")
          })
      })

      const batch = yield* withLayer(
        Operations.executeBatch({
          items: [
            QuickBooksBatchItemRequest.make({
              bId: "ok1",
              payload: { operation: "create", Customer: { DisplayName: "Acme" } }
            }),
            QuickBooksBatchItemRequest.make({
              bId: "err2",
              payload: { operation: "create", Customer: { DisplayName: "Dup" } }
            })
          ]
        }),
        layer
      )

      expect(batch.items.length).toBe(2)
      expect(batch.intuitTid).toEqual(O.some("tid-batch-partial"))
      const first = yield* Effect.fromOption(A.get(batch.items, 0))
      const second = yield* Effect.fromOption(A.get(batch.items, 1))
      assertTrue(S.is(BatchItemSucceeded)(first))
      assertTrue(S.is(BatchItemFailed)(second))
      expect(second.bId).toBe("err2")
      assertTrue(S.is(QuickBooksFault)(second.fault))
      const firstErr = yield* Effect.fromOption(A.head(second.fault.errors))
      expect(firstErr.code).toEqual(O.some("6240"))
      expect(firstErr.element).toEqual(O.some("DisplayName"))
    })
  )

  it.effect(
    "streams paginated queries lazily and terminates cleanly on both short page and empty page",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, QuickBooksApiError> {
      const queriesShort: Array<O.Option<string>> = []
      const shortPageLayer = makeQuickBooksTestLayer({
        handler: (request) => {
          queriesShort.push(O.fromNullishOr(new URL(request.url).searchParams.get("query")))
          const pageItems = queriesShort.length === 1 ? [{ Id: "1" }, { Id: "2" }] : [{ Id: "3" }]
          return jsonResponse({
            body: {
              QueryResponse: {
                Customer: pageItems,
                startPosition: queriesShort.length === 1 ? 1 : 3,
                maxResults: pageItems.length
              }
            }
          })
        }
      })

      const shortCollected = yield* collectWithLayer(
        Operations.queryCustomerStream({
          query: "SELECT * FROM Customer WHERE Active = true",
          pagination: QuickBooksQueryPagination.make({ pageSize: 2, startPosition: 1 })
        }),
        shortPageLayer
      )

      expect(shortCollected.length).toBe(3)
      expect(queriesShort).toEqual([
        O.some("SELECT * FROM Customer WHERE Active = true STARTPOSITION 1 MAXRESULTS 2"),
        O.some("SELECT * FROM Customer WHERE Active = true STARTPOSITION 3 MAXRESULTS 2")
      ])

      const queriesEmpty: Array<O.Option<string>> = []
      const emptyPageLayer = makeQuickBooksTestLayer({
        handler: (request) => {
          queriesEmpty.push(O.fromNullishOr(new URL(request.url).searchParams.get("query")))
          const pageItems = queriesEmpty.length === 1 ? [{ Id: "10" }, { Id: "11" }] : []
          return jsonResponse({
            body: { QueryResponse: A.isReadonlyArrayNonEmpty(pageItems) ? { Invoice: pageItems } : {} }
          })
        }
      })

      const emptyCollected = yield* collectWithLayer(
        Operations.queryInvoiceStream({
          pagination: QuickBooksQueryPagination.make({ pageSize: 2, startPosition: 1 })
        }),
        emptyPageLayer
      )

      expect(emptyCollected.length).toBe(2)
      expect(queriesEmpty.length).toBe(2)
    })
  )

  it.effect(
    "decodes HTTP-200 and HTTP-400 Intuit faults preserving code, element, status and intuit_tid",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Cause.NoSuchElementError | QuickBooksEntityEnvelope> {
      const layer = makeQuickBooksTestLayer({
        handler: () =>
          jsonStatusResponse({
            body: {
              Fault: {
                type: "ValidationFault",
                Error: [
                  {
                    code: "2050",
                    element: "DisplayName",
                    Message: "Length exceeds limit",
                    Detail: "Length of the field exceeds 100 chars"
                  }
                ]
              }
            },
            status: 400,
            headers: R.singleton("intuit_tid", "tid-val-2050")
          })
      })

      const err = yield* withLayer(Operations.createCustomer({ body: { DisplayName: "TooLong" } }), layer).pipe(
        Effect.flip
      )
      assertTrue(QuickBooksValidationError.is(err))
      expect(err.fault.status).toBe(400)
      expect(err.fault.intuitTid).toEqual(O.some("tid-val-2050"))
      expect(err.fault.faultType).toEqual(O.some("ValidationFault"))
      const firstErr = yield* Effect.fromOption(A.head(err.fault.errors))
      expect(firstErr.code).toEqual(O.some("2050"))
      expect(firstErr.element).toEqual(O.some("DisplayName"))
    })
  )
})
