/**
 * Transport tests with TestClock proving bounded throttling retries, interruption during pagination, stale SyncToken conflict handling and lost write response idempotency protection.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as Fiber from "effect/Fiber"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Ref from "effect/Ref"
import * as Stream from "effect/Stream"
import * as HttpClientError from "effect/http/HttpClientError"
import * as TestClock from "effect/testing/TestClock"

import type { QuickBooksApiError } from "@beep/quickbooks-online/Errors"
import {
  QuickBooksIdempotencyError,
  QuickBooksRateLimitError,
  QuickBooksStaleSyncTokenError,
  QuickBooksTransientError
} from "@beep/quickbooks-online/Errors"
import type { QuickBooksEntityEnvelope } from "@beep/quickbooks-online/Model"
import { QuickBooksRequestOptions } from "@beep/quickbooks-online/Model"
import {
  createInvoice,
  queryCustomerStream,
  readCompanyInfo,
  sendInvoice,
  updateInvoice
} from "@beep/quickbooks-online/Operations"
import { QuickBooksQueryPagination } from "@beep/quickbooks-online/Pagination"
import { QuickBooksRetryConfig, QuickBooksRetryFromConfig } from "@beep/quickbooks-online/Retry"
import { makeQuickBooksTestLayer } from "@beep/quickbooks-online/TestLayer"

import { collectWithLayer, jsonResponse, jsonStatusResponse, withLayer } from "./support/testHelpers.ts"

describe("QuickBooks Online transport, retries, interruption and idempotency", () => {
  it.effect(
    "bounds retries under HTTP 429 throttling and honors Retry-After using TestClock",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, QuickBooksApiError | QuickBooksEntityEnvelope> {
      const attempts = yield* Ref.make(0)
      const layer = makeQuickBooksTestLayer({
        handler: () =>
          Ref.updateAndGet(attempts, Num.increment).pipe(
            Effect.flatMap((count) =>
              count <= 2
                ? jsonStatusResponse({
                    body: { Fault: { type: "SystemFault", Error: [{ code: "3001", Message: "Throttled" }] } },
                    status: 429,
                    headers: { "retry-after": "5", intuit_tid: "tid-429" }
                  })
                : jsonResponse({
                    body: { CompanyInfo: { Id: "1", SyncToken: "0", CompanyName: "After Retry" } },
                    headers: R.singleton("intuit_tid", "tid-ok")
                  })
            )
          ),
        retryLayer: QuickBooksRetryFromConfig(
          QuickBooksRetryConfig.make({
            maxRetries: 2,
            baseDelay: Duration.millis(100),
            maxDelay: Duration.seconds(60),
            throttleFallbackDelay: Duration.seconds(60)
          })
        )
      })

      const fiber = yield* withLayer(readCompanyInfo(), layer).pipe(Effect.forkChild)
      yield* TestClock.adjust(Duration.seconds(5))
      yield* TestClock.adjust(Duration.seconds(5))
      const result = yield* Fiber.join(fiber)
      const attemptCount = yield* Ref.get(attempts)
      expect(result.envelopeKey).toBe("CompanyInfo")
      expect(attemptCount).toBe(3)

      const exhaustedAttempts = yield* Ref.make(0)
      const exhaustedLayer = makeQuickBooksTestLayer({
        handler: () =>
          Ref.update(exhaustedAttempts, Num.increment).pipe(
            Effect.flatMap(() =>
              jsonStatusResponse({
                body: { Fault: { type: "SystemFault", Error: [{ code: "3001", Message: "Throttled" }] } },
                status: 429,
                headers: R.singleton("intuit_tid", "tid-429-exhausted")
              })
            )
          ),
        retryLayer: QuickBooksRetryFromConfig(
          QuickBooksRetryConfig.make({
            maxRetries: 2,
            throttleFallbackDelay: Duration.seconds(60),
            maxDelay: Duration.seconds(60)
          })
        )
      })

      const exhaustedFiber = yield* withLayer(readCompanyInfo(), exhaustedLayer).pipe(Effect.flip, Effect.forkChild)
      yield* TestClock.adjust(Duration.seconds(60))
      yield* TestClock.adjust(Duration.seconds(60))
      const err = yield* Fiber.join(exhaustedFiber)
      const exhaustedCount = yield* Ref.get(exhaustedAttempts)
      assertTrue(QuickBooksRateLimitError.is(err))
      expect(exhaustedCount).toBe(3)
    })
  )

  it.effect(
    "stops fetching subsequent pages when pagination stream is interrupted",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, QuickBooksApiError> {
      const fetchedPages = yield* Ref.make(0)
      const layer = makeQuickBooksTestLayer({
        handler: () =>
          Ref.updateAndGet(fetchedPages, Num.increment).pipe(
            Effect.flatMap((page) =>
              jsonResponse({
                body: {
                  QueryResponse: {
                    Customer: [{ Id: `${page}-a` }, { Id: `${page}-b` }],
                    startPosition: (page - 1) * 2 + 1,
                    maxResults: 2
                  }
                }
              })
            )
          )
      })

      const firstTwo = yield* collectWithLayer(
        queryCustomerStream({
          pagination: QuickBooksQueryPagination.make({ pageSize: 2, startPosition: 1 })
        }).pipe(Stream.take(2)),
        layer
      )
      const pageCount = yield* Ref.get(fetchedPages)

      expect(firstTwo.length).toBe(2)
      expect(pageCount).toBe(1)
    })
  )

  it.effect(
    "maps Intuit fault code 5010 to QuickBooksStaleSyncTokenError without retrying",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, QuickBooksEntityEnvelope> {
      const attempts = yield* Ref.make(0)
      const layer = makeQuickBooksTestLayer({
        handler: () =>
          Ref.update(attempts, Num.increment).pipe(
            Effect.flatMap(() =>
              jsonStatusResponse({
                body: {
                  Fault: {
                    type: "ValidationFault",
                    Error: [
                      {
                        code: "5010",
                        Message: "Stale Object Error",
                        Detail: "Stale Object Error : You and another user were working on this at the same time."
                      }
                    ]
                  }
                },
                status: 400,
                headers: R.singleton("intuit_tid", "tid-stale-5010")
              })
            )
          ),
        retryLayer: QuickBooksRetryFromConfig(QuickBooksRetryConfig.make({ maxRetries: 3 }))
      })

      const err = yield* withLayer(
        updateInvoice({
          body: { Id: "77", SyncToken: "2", CustomerRef: { value: "1" } },
          options: QuickBooksRequestOptions.make({ requestId: O.some("req-update-77") })
        }),
        layer
      ).pipe(Effect.flip)
      const attemptCount = yield* Ref.get(attempts)

      assertTrue(QuickBooksStaleSyncTokenError.is(err))
      expect(attemptCount).toBe(1)
      expect(err.entityId).toEqual(O.some("77"))
      expect(err.syncToken).toEqual(O.some("2"))
      expect(err.fault.intuitTid).toEqual(O.some("tid-stale-5010"))
    })
  )

  it.effect(
    "prevents duplicate postings on lost write responses without requestId and safely replays with requestId",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, QuickBooksApiError | QuickBooksEntityEnvelope> {
      const retryLayer = QuickBooksRetryFromConfig(
        QuickBooksRetryConfig.make({ maxRetries: 2, baseDelay: Duration.millis(200), maxDelay: Duration.seconds(5) })
      )

      const unsafeAttempts = yield* Ref.make(0)
      const unsafeLayer = makeQuickBooksTestLayer({
        handler: (request) =>
          Ref.update(unsafeAttempts, Num.increment).pipe(
            Effect.flatMap(() =>
              Effect.fail(
                new HttpClientError.HttpClientError({
                  reason: new HttpClientError.TransportError({
                    request,
                    description: "Connection reset before response"
                  })
                })
              )
            )
          ),
        retryLayer
      })

      const unsafeErr = yield* withLayer(
        createInvoice({ body: { CustomerRef: { value: "1" }, Line: [] } }),
        unsafeLayer
      ).pipe(Effect.flip)
      const unsafeCount = yield* Ref.get(unsafeAttempts)
      assertTrue(QuickBooksTransientError.is(unsafeErr))
      expect(unsafeErr.responseLost).toBe(true)
      expect(unsafeCount).toBe(1)

      const safeRequestIds: Array<O.Option<string>> = []
      const safeLayer = makeQuickBooksTestLayer({
        handler: (request) => {
          safeRequestIds.push(O.fromNullishOr(new URL(request.url).searchParams.get("requestid")))
          if (safeRequestIds.length === 1) {
            return Effect.fail(
              new HttpClientError.HttpClientError({
                reason: new HttpClientError.TransportError({ request, description: "Dropped response after post" })
              })
            )
          }
          return jsonResponse({
            body: { Invoice: { Id: "501", SyncToken: "0" }, time: "2026-12-09T00:00:00Z" },
            headers: R.singleton("intuit_tid", "tid-idempotent")
          })
        },
        retryLayer
      })

      const replayFiber = yield* withLayer(
        createInvoice({
          body: { CustomerRef: { value: "1" }, Line: [] },
          options: QuickBooksRequestOptions.make({ requestId: O.some("idem-inv-501") })
        }),
        safeLayer
      ).pipe(Effect.forkChild)
      yield* TestClock.adjust(Duration.millis(200))
      const created = yield* Fiber.join(replayFiber)
      expect(created.entity.Id).toBe("501")
      expect(safeRequestIds).toEqual([O.some("idem-inv-501"), O.some("idem-inv-501")])

      const refusedCalls = yield* Ref.make(0)
      const refusedLayer = makeQuickBooksTestLayer({
        handler: () => Ref.update(refusedCalls, Num.increment).pipe(Effect.as(new Response("{}", { status: 200 }))),
        retryLayer
      })
      const idempErr = yield* withLayer(
        sendInvoice({
          entityId: "501",
          options: QuickBooksRequestOptions.make({ requestId: O.some("not-supported-here") })
        }),
        refusedLayer
      ).pipe(Effect.flip)
      const refusedCount = yield* Ref.get(refusedCalls)
      assertTrue(QuickBooksIdempotencyError.is(idempErr))
      expect(refusedCount).toBe(0)
    })
  )
})
