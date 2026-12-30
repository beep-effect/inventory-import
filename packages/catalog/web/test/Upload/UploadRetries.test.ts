/**
 * The upload's staging requests on the test clock, with a stand-in for the worker's messages.
 *
 * @packageDocumentation
 */

import { afterEach, beforeEach, describe, expect, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import type * as R from "effect/Record"
import * as Result from "effect/Result"
import type * as Scope from "effect/Scope"
import * as HttpClientError from "effect/http/HttpClientError"
import * as HttpClientRequest from "effect/http/HttpClientRequest"
import * as HttpClientResponse from "effect/http/HttpClientResponse"
import * as TestClock from "effect/testing/TestClock"

import { vi } from "vitest"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { UploadNotFound } from "@inventory/catalog-contract/Import/Import.rejection"
import { ReviewFailure } from "@inventory/catalog-contract/Import/values/ReviewFailure.value"
import { uploadDiscard } from "@inventory/catalog-contract/Staging/Upload.payload"
import { AttemptAnswer } from "@inventory/catalog-contract/Staging/UploadAttempt.read"
import { ReadMessage } from "@inventory/catalog-web/Reading/Reader.rules"
import { startUpload } from "@inventory/catalog-web/Upload/Upload.atoms"
import { UploadEnd } from "@inventory/catalog-web/Upload/values/UploadEnd.value"
import { settle } from "@inventory/client/TestWorld"

import { importId, registryOnTestClock, registryStart, viewAt } from "../support/catalog.ts"
import { memberOf, memberStart, sessionStandIn } from "../support/session.ts"

const toastModule = vi.hoisted(() => ({
  toast: Object.assign(
    vi.fn(() => "1"),
    {
      success: vi.fn(() => "1"),
      info: vi.fn(() => "1"),
      warning: vi.fn(() => "1"),
      error: vi.fn(() => "1"),
      loading: vi.fn(() => "1"),
      promise: vi.fn(() => "1"),
      update: vi.fn(() => true),
      dismiss: vi.fn()
    }
  ),
  Toaster: () => null
}))
vi.mock("@inventory/ui/components/toast", () => toastModule)
// The client's own toasts (`Toast.browser.ts`) come from ui-sdk's module: they reach the same stub.
vi.mock("@ui-sdk/react/toast", () => ({ toast: toastModule.toast }))
const loadedReview = vi.hoisted(() => vi.fn(() => ({ ReviewStep: () => null })))
vi.mock("../../src/Review/ReviewStep.screen.tsx", loadedReview)

class Reader {
  readonly onmessage: ((event: { readonly data: ReadMessage }) => void) | null = null
  readonly onerror = null

  postMessage() {
    this.onmessage?.({
      data: ReadMessage.Head({
        head: {
          fileName: "items.csv",
          kind: "Csv",
          headerRowNumber: 1,
          sheet: null,
          columns: [{ index: 0, letter: "A", label: "SKU" }],
          notes: []
        },
        chunkSizes: [1],
        workbook: null
      })
    })
    this.onmessage?.({ data: ReadMessage.Chunk({ seq: 0, rows: [{ rowNumber: 2, cells: [{ text: "SKU-1" }] }] }) })
    this.onmessage?.({ data: ReadMessage.Done() })
  }

  terminate() {}
}

beforeEach(() => {
  vi.stubGlobal("Worker", Reader)
  vi.stubGlobal("window", Object.assign(new EventTarget(), { location: { pathname: "/items" } }))
})
afterEach(() => vi.unstubAllGlobals())

const request = HttpClientRequest.post("http://localhost/api/v1/imports/uploads")
const networkFailure = new HttpClientError.HttpClientError({
  reason: new HttpClientError.TransportError({ request, cause: new TypeError("Failed to fetch") })
})
const serverFailure = new HttpClientError.HttpClientError({
  reason: new HttpClientError.StatusCodeError({
    request,
    response: HttpClientResponse.fromWeb(request, new Response(null, { status: 503 }))
  })
})
const badRequest = new HttpClientError.HttpClientError({
  reason: new HttpClientError.StatusCodeError({
    request,
    response: HttpClientResponse.fromWeb(request, new Response(null, { status: 400 }))
  })
})
const refused = UploadNotFound.make({ detail: ReviewFailure.cases.MissingUpload.make({}) })

const Stage = LiteralKit(["Begin", "Chunk", "Finish"])
type Stage = typeof Stage.Type
type Attempts = R.ReadonlyRecord<Stage, number>

/** Starts an upload with one chunk. The stand-in counts each execution of the request, including retries. */
const upload = Effect.fnUntraced(function* (
  failure: (attempt: {
    readonly stage: Stage
    readonly number: number
  }) => O.Option<HttpClientError.HttpClientError | UploadNotFound>
): Effect.fn.Return<
  {
    readonly attempts: Attempts
    readonly ended: ReadonlyArray<UploadEnd>
    readonly discards: ReadonlyArray<typeof importId>
  },
  never,
  Scope.Scope
> {
  const session = sessionStandIn(memberOf({ ...memberStart, id: "mem_dana", account: "mem_dana" }))
  const attempts = { Begin: 0, Chunk: 0, Finish: 0 }
  const ended: Array<UploadEnd> = []
  const discards: Array<typeof importId> = []
  const step = <A>({ stage, answer }: { readonly stage: Stage; readonly answer: A }) =>
    Effect.suspend(() =>
      O.match(failure({ stage, number: ++attempts[stage] }), {
        onNone: () => Effect.succeed(Result.succeed(answer)),
        onSome: Effect.fail
      })
    )
  const registry = yield* registryOnTestClock({
    ...registryStart,
    signedIn: O.some(session.signedIn),
    asked: O.some(session.asked),
    endpoints: {
      imports: {
        beginUpload: () => step({ stage: "Begin", answer: AttemptAnswer.make({ id: importId, stands: "Uploading" }) }),
        putChunk: () => step({ stage: "Chunk", answer: { seq: 0, rows: 1 } }),
        finishUpload: () => step({ stage: "Finish", answer: viewAt({ change: 1, rowCount: 1 }) }),
        discardUpload: ({ params }) =>
          Effect.sync(() => {
            discards.push(params.id)
            return uploadDiscard(true)
          })
      }
    }
  })
  registry.mount(startUpload)
  registry.set(startUpload, {
    sheet: O.none(),
    file: new File(["SKU\nSKU-1"], "items.csv"),
    onEnd: (end) => ended.push(end)
  })
  return { attempts, ended, discards }
})

/** Check both sides of the deadline so an early retry also fails the test. The upload's backoff has no jitter. */
const advanceToRetry = Effect.fnUntraced(function* (input: {
  readonly delay: number
  readonly attempts: Attempts
  readonly stage: Stage
  readonly before: number
}): Effect.fn.Return<void> {
  yield* TestClock.adjust(input.delay - 1)
  yield* settle
  expect(input.attempts[input.stage]).toBe(input.before)
  yield* TestClock.adjust(1)
  yield* settle
  expect(input.attempts[input.stage]).toBe(input.before + 1)
})

describe("staging an upload", () => {
  it.effect(
    "retries begin, chunk and finish after a network failure and a server error, then arrives",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const { attempts, ended, discards } = yield* upload(({ number }) =>
        number === 1 ? O.some(networkFailure) : number === 2 ? O.some(serverFailure) : O.none()
      )
      yield* settle
      expect(attempts).toEqual({ Begin: 1, Chunk: 0, Finish: 0 })

      yield* advanceToRetry({ delay: 400, attempts, stage: "Begin", before: 1 })
      yield* advanceToRetry({ delay: 800, attempts, stage: "Begin", before: 2 })
      expect(attempts).toEqual({ Begin: 3, Chunk: 1, Finish: 0 })

      yield* advanceToRetry({ delay: 400, attempts, stage: "Chunk", before: 1 })
      yield* advanceToRetry({ delay: 800, attempts, stage: "Chunk", before: 2 })
      expect(attempts).toEqual({ Begin: 3, Chunk: 3, Finish: 1 })

      yield* advanceToRetry({ delay: 400, attempts, stage: "Finish", before: 1 })
      yield* advanceToRetry({ delay: 800, attempts, stage: "Finish", before: 2 })
      expect(ended).toEqual([UploadEnd.cases.Arrived.make({})])
      yield* Effect.promise(() => vi.dynamicImportSettled())
      expect(loadedReview).toHaveBeenCalledOnce()
      expect(discards).toEqual([])
    })
  )

  it.effect(
    "stops after three retries if a staging request keeps failing",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const { attempts, ended, discards } = yield* upload(({ stage }) =>
        Stage.is.Finish(stage) ? O.some(serverFailure) : O.none()
      )
      yield* settle
      expect(attempts).toEqual({ Begin: 1, Chunk: 1, Finish: 1 })
      yield* advanceToRetry({ delay: 400, attempts, stage: "Finish", before: 1 })
      yield* advanceToRetry({ delay: 800, attempts, stage: "Finish", before: 2 })
      yield* advanceToRetry({ delay: 1_600, attempts, stage: "Finish", before: 3 })
      expect(ended).toEqual([UploadEnd.cases.Failed.make({ step: "Save" })])
      yield* TestClock.adjust(3_200)
      yield* settle
      expect(attempts).toEqual({ Begin: 1, Chunk: 1, Finish: 4 })
      expect(discards).toEqual([importId])
    })
  )

  it.effect(
    "a bad request ends the upload at the first response",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const { attempts, ended } = yield* upload(() => O.some(badRequest))
      yield* settle
      expect(ended).toEqual([UploadEnd.cases.Rejected.make({})])
      yield* TestClock.adjust(2_800)
      yield* settle
      expect(attempts).toEqual({ Begin: 1, Chunk: 0, Finish: 0 })
    })
  )

  it.effect(
    "ends on a final refusal without retrying the staging request",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const { attempts, ended, discards } = yield* upload(({ stage }) =>
        Stage.is.Finish(stage) ? O.some(refused) : O.none()
      )
      yield* settle
      expect(ended).toEqual([UploadEnd.cases.Rejected.make({})])
      yield* TestClock.adjust(2_800)
      yield* settle
      expect(attempts).toEqual({ Begin: 1, Chunk: 1, Finish: 1 })
      expect(discards).toEqual([importId])
    })
  )
})
