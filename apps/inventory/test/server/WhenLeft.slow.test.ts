/**
 * What a request does when its client leaves, on the real store: a read of the audit
 * trail stops with its span ended as interrupted, and a Confirm of the messy sample still writes every row and
 * records its result. The client leaves as a named span starts, so no timing decides the case.
 * The one thing not to break: a write is never stopped between its review, its batch and its result.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import type * as Fiber from "effect/Fiber"
import * as Layer from "effect/Layer"
import * as Match from "effect/Match"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import * as R from "effect/Record"
import type { SchemaError } from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Tracer from "effect/Tracer"
import * as HttpApiClient from "effect/http-api/HttpApiClient"
import type { BadRequestProblem, InternalServerErrorProblem } from "effect/http-api/HttpApiError"
import * as HttpClient from "effect/http/HttpClient"
import type { HttpClientError } from "effect/http/HttpClientError"
import * as HttpClientRequest from "effect/http/HttpClientRequest"
import * as HttpClientResponse from "effect/http/HttpClientResponse"

import type { RequestRejected } from "@beep/locale/RequestValidation"

import { ConfirmRequest } from "@inventory/catalog-contract/Import/Decision.payload"
import type {
  AlreadyImported,
  DraftBusy,
  DraftMoved,
  ImportNotFound,
  UploadNotFound
} from "@inventory/catalog-contract/Import/Import.rejection"
import type { FileProblem } from "@inventory/catalog-contract/Staging/values/FileProblem.value"
import type { CrossSiteRequest, Forbidden, NotSignedIn } from "@inventory/kernel/AccessError"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import messy from "../../public/samples/items_messy.csv?raw"
import { Api } from "../../src/api/v1/Api.contract.ts"
import { toTracedServe } from "../../src/server/App.layer.ts"
import type { RequestExports } from "../../src/server/RequestTelemetry.service.ts"
import { Collector, RequestTelemetry } from "../../src/server/RequestTelemetry.service.ts"
import { TestApp, afterAnswerInto, settingsLayer, settled, testOrigin, testSettings } from "./support/app.ts"
import { stage } from "./support/files.ts"
import { pressed } from "./support/press.ts"
import { endedInterrupted, recordingTracer } from "./support/spans.ts"
import { upload } from "./support/upload.ts"

/** The model's live reads a Confirm makes: of a member's own steps, once its rows are written, and of its state. */
const liveReads: ReadonlyArray<unknown> = ["MySteps", "ImportStatus.get"]

/** When a span ended with an answer, and none while it runs or when it failed or was stopped. */
const answeredAt = (span: Tracer.NativeSpan): O.Option<bigint> =>
  Match.valueTags(span.status, {
    Started: () => O.none(),
    Ended: ({ endTime, exit }) => O.as(Exit.getSuccess(exit), endTime)
  })

/**
 * Whether a span is the model's side of a live read that had answered before it was closed. Such a read stays open for
 * later values, and its caller closes it once it has the first one, so the span ends as interrupted. The caller's own
 * span of the call, its parent, tells the two apart: it ended with the answer first. A read stopped before its answer
 * has no such parent, and is not one of these.
 */
const answeredLiveRead = ({
  span,
  spans
}: {
  readonly span: Tracer.NativeSpan
  readonly spans: ReadonlyArray<Tracer.NativeSpan>
}): boolean =>
  A.contains(liveReads, span.attributes.get("rpc.method")) &&
  Match.valueTags(span.status, {
    Started: () => false,
    Ended: ({ endTime: closed }) =>
      span.parent.pipe(
        O.flatMap((parent) => A.findFirst(spans, (call) => call.spanId === parent.spanId)),
        O.filter((call) => call.kind === "client"),
        O.flatMap(answeredAt),
        O.exists((answered) => answered <= closed)
      )
  })

/** The Worker's per-request tracing, with `collector` standing in for the exporters. */
const telemetryInto = (collector: O.Option<() => Effect.Effect<RequestExports>>) =>
  RequestTelemetry.layer.pipe(
    Layer.provide(Layer.succeed(Collector, collector)),
    Layer.provide(settingsLayer(testSettings))
  )

/** A client that can leave: its `signal` goes on a request, and `abort` is the client closing the connection. */
const aClient = (): AbortController => new AbortController()

/**
 * The app on the test database, served as the Worker serves it, with a typed client whose every request carries a
 * `signal` of its own. `leaveAt` names a span: the request that starts it loses its client there, as when a person
 * closes the tab while the server works.
 */
const serving = Effect.gen(function* () {
  const pending: Array<Fiber.Fiber<void>> = []
  const leaveAt = MutableRef.make(O.none<string>())
  const client = MutableRef.make(aClient())
  const recording = recordingTracer({
    onStart: (name) => {
      if (leaveAt.pipe(MutableRef.get, O.contains(name))) MutableRef.get(client).abort()
    }
  })
  const spans = recording.spans()
  const exports: RequestExports = { tracer: recording.tracer, context: Context.empty() }
  const served = yield* Effect.acquireRelease(
    Effect.sync(() =>
      toTracedServe({
        app: TestApp,
        telemetry: telemetryInto(O.some(() => Effect.succeed(exports))),
        afterAnswer: afterAnswerInto(pending)
      })
    ),
    (served) => served.dispose
  )
  // Each request goes to the app as the platform hands it one, with a client of its own that can leave.
  const http = HttpClient.make((request) =>
    Effect.suspend(() => {
      MutableRef.set(client, aClient())
      return HttpClientRequest.toWeb(request, { signal: MutableRef.get(client).signal })
    }).pipe(
      Effect.orDie,
      Effect.flatMap(served.serve),
      Effect.map((answer) => HttpClientResponse.fromWeb(request, answer))
    )
  )
  // No header names the actor, so every request acts as the header identity's default, the admin Dana: the header
  // is not among those the site carries to the catalog's model, which would then see another member finish the upload.
  const api = yield* HttpApiClient.make(Api, { baseUrl: testOrigin }).pipe(
    Effect.provideService(HttpClient.HttpClient, http)
  )
  return { api, spans, pending, leaveAt, left: () => MutableRef.get(client).signal.aborted }
})

/** The attributes of the last span named `name`, and none when no such span was made. */
const lastOf = (read: {
  readonly spans: ReadonlyArray<Tracer.NativeSpan>
  readonly name: string
}): O.Option<Record<string, unknown>> =>
  O.map(
    A.findLast(read.spans, (span) => span.name === read.name),
    (span) => R.fromEntries(span.attributes)
  )

it.live(
  "a read whose client leaves stops, and its span ends as interrupted",
  Effect.fnUntraced(function* (): Effect.fn.Return<
    void,
    | BadRequestProblem
    | CrossSiteRequest
    | HttpClientError
    | InternalServerErrorProblem
    | NotSignedIn
    | RequestRejected
    | SchemaError
    | StorageUnavailable,
    Scope.Scope
  > {
    const { api, leaveAt, left, pending, spans } = yield* serving
    // With its client there, the read answers.
    yield* api.activity.recent()
    expect(A.filter(spans, endedInterrupted)).toEqual([])
    const before = spans.length
    MutableRef.set(leaveAt, O.some("Activities.recent"))
    const answer = yield* Effect.exit(api.activity.recent())
    expect(left()).toBe(true)
    expect(Exit.isFailure(answer)).toBe(true)
    const mine = A.drop(spans, before)
    // The store's read was stopped, and so was everything around it, up to the request's own span.
    expect(A.map(A.filter(mine, endedInterrupted), (span) => span.name)).toEqual(
      expect.arrayContaining(["Activities.recent", "activity.recent", "GET /api/v1/activity"])
    )
    yield* settled(pending)
  }, Effect.scoped)
)

it.live(
  "a Confirm whose client leaves still writes every row and records its result",
  Effect.fnUntraced(function* (): Effect.fn.Return<
    void,
    | AlreadyImported
    | BadRequestProblem
    | CrossSiteRequest
    | DraftBusy
    | DraftMoved
    | FileProblem
    | Forbidden
    | HttpClientError
    | ImportNotFound
    | InternalServerErrorProblem
    | NotSignedIn
    | RequestRejected
    | SchemaError
    | StorageUnavailable
    | UploadNotFound,
    Scope.Scope
  > {
    const { api, leaveAt, left, pending, spans } = yield* serving
    const table = yield* stage(new File([messy], "items_messy.csv"))
    const staged = yield* upload({ client: api, table })
    const params = { id: staged.id }
    const payload = ConfirmRequest.make(pressed(staged))
    // The client leaves as the press goes to the catalog's model: after the review, before the model has it.
    const before = spans.length
    MutableRef.set(leaveAt, O.some("ImportCommands.confirm"))
    yield* api.imports.commit({ params, payload })
    expect(left()).toBe(true)
    MutableRef.set(leaveAt, O.none())
    // Nothing of the Confirm was stopped. (The model's side of a live read ends as interrupted when its caller closes
    // it after the answer: the wait for the model's rows, `MySteps`, host-18, and the reads of the import's state,
    // `ImportStatus.get`, before and after the write.)
    const mine = A.drop(spans, before)
    expect(A.filter(mine, (span) => endedInterrupted(span) && !answeredLiveRead({ span, spans: mine }))).toEqual([])
    // Neither the upload's finish nor the Confirm works out a whole review only to wait for the rows.
    expect(A.filter(spans, (span) => span.attributes.get("rpc.method") === "ImportReview")).toEqual([])
    // The press, as the handler's own span says it.
    const confirmChecked = lastOf({ spans, name: "imports.confirmChecked" })
    assertTrue(O.isSome(confirmChecked), "no span named imports.confirmChecked")
    expect(confirmChecked.value).toMatchObject({
      "import.id": staged.id,
      "import.rows": 200,
      "import.rows.ready": 155,
      "app.outcome": "Ok"
    })
    // And as the store holds it: the next visit finds the import confirmed, with a confirm to take back.
    const view = yield* api.imports.get({ query: { row: [] }, params })
    expect(view.status).toBe("Imported")
    expect(view.takeBack.confirms.length).toBe(1)
    yield* settled(pending)
  }, Effect.scoped)
)
