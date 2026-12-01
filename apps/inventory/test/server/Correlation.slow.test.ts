/**
 * The site's request that sends a command names the flow the command starts, in the key the domain library writes on
 * every span of it (`domain.correlation_id`): after a finish, the request and the `DraftRows` batch that staged its
 * rows carry the upload's id; after a Confirm, the request and the run of the saga that writes its items
 * (`CreateItems`) carry the press's id, though the saga starts a trace of its own. Read from the spans a test tracer
 * records, on the memory host over a fresh database. `HttpApiTest` does not open the span the Worker's router opens
 * for each request, so each request here runs under a server span of the same kind, as that router's does.
 * The one thing not to break: one search by the id a press carries finds the person's request and every write it led
 * to.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Tracer from "effect/Tracer"
import * as HttpApiTest from "effect/http-api/HttpApiTest"

import { ConfirmRequest } from "@inventory/catalog-contract/Import/Decision.payload"

import clean from "../../public/samples/items_clean.csv?raw"
import { Api } from "../../src/api/v1/Api.contract.ts"
import type { Models } from "../../src/server/Models.service.ts"
import type { TestApiNeeds } from "./support/app.ts"
import { TypedApp, as } from "./support/app.ts"
import { stage } from "./support/files.ts"
import { itemsWritten } from "./support/model.ts"
import { pressed } from "./support/press.ts"
import { beginUpload, finishUpload, sendChunk } from "./support/upload.ts"

const ended: Array<Tracer.NativeSpan> = []
const Recording = Layer.succeed(
  Tracer.Tracer,
  Tracer.make({
    span: (options) => {
      const span = new Tracer.NativeSpan(options)
      ended.push(span)
      return span
    }
  })
)

/** The flow each span named `name` carries, oldest first; a span that carries none is left out. */
const flowsOf = (name: string): ReadonlyArray<unknown> =>
  A.getSomes(
    A.map(
      A.filter(ended, (span) => span.name === name),
      (span) => R.get(R.fromEntries(span.attributes), "domain.correlation_id")
    )
  )

/** The request's span, as the Worker's router opens it: one of kind `server`, named for the route. */
const asRequest =
  (route: string) =>
  <A, E, R>(effect: Effect.Effect<A, E, R>): Effect.Effect<A, E, R> =>
    Effect.withSpan(effect, route, { kind: "server" })

const finishRoute = "POST /api/v1/imports/uploads/{id}/finish"
const confirmRoute = "POST /api/v1/imports/{id}/commit"

layer(TypedApp.pipe(Layer.provideMerge(Recording)))("a command's flow", (it) => {
  it.effect(
    "is named on the request that sent it and on what it led to in the model",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, TestApiNeeds<"imports"> | Models> {
      const client = yield* HttpApiTest.groups(Api, ["imports"])
      const marcus = as("mem_marcus")
      const table = yield* stage(new File([clean], "items_clean.csv"))
      const { id, chunks } = yield* beginUpload({ client, table, key: O.none() }).pipe(marcus)
      yield* Effect.forEach(chunks, (_, seq) => sendChunk({ client, id, chunks, seq }).pipe(marcus), {
        concurrency: 1,
        discard: true
      })
      const staged = yield* finishUpload({ client, id }).pipe(marcus, asRequest(finishRoute))

      // The finish sends `StageImport` with the upload's id: its request and the batch that staged the rows say it.
      expect(flowsOf(finishRoute)).toEqual([staged.id])
      expect(flowsOf("StageUpload.stage")).toEqual([staged.id])
      assertTrue(A.contains(flowsOf("Domain.projection DraftRows"), staged.id), "expected DraftRows to name the flow")

      const payload = ConfirmRequest.make(
        { ...pressed(staged), revision: staged.revision, madeOn: {}, set: {}, clear: [] },
        { disableChecks: true }
      )
      yield* client.imports.commit({ params: { id: staged.id }, payload }).pipe(marcus, asRequest(confirmRoute))
      yield* itemsWritten({ importId: staged.id, memberId: "mem_marcus" })

      // The Confirm's request and the saga that wrote its items, in its own trace, carry the press's id.
      expect(flowsOf(confirmRoute)).toEqual([payload.commandId])
      expect(flowsOf("ImportCommands.confirm")).toEqual([payload.commandId])
      const saga = A.filter(ended, (span) => span.name === "Domain.saga CreateItems")
      assertTrue(A.isReadonlyArrayNonEmpty(saga), "expected a run of CreateItems")
      expect(A.dedupe(flowsOf("Domain.saga CreateItems"))).toEqual([payload.commandId])
      const request = A.findLast(ended, (span) => span.name === confirmRoute)
      assertTrue(O.isSome(request), "expected the Confirm's request span")
      expect(A.some(saga, (run) => run.traceId === request.value.traceId)).toBe(false)
    })
  )
})
