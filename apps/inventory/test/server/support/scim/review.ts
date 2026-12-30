import { expect } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Fiber from "effect/Fiber"
import * as O from "effect/Option"
import * as Queue from "effect/Queue"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import type * as Scope from "effect/Scope"
import * as Stream from "effect/Stream"
import * as HttpClient from "effect/http/HttpClient"

import { ColumnMatch } from "@inventory/catalog-contract/Import/values/ColumnMatch.value"
import { ColumnPick } from "@inventory/catalog-contract/Import/values/ColumnPick.value"
import { fields } from "@inventory/catalog-contract/values/Field.value"
import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { CatalogMemberApi } from "@inventory/catalog-domain/CatalogMember.api"
import { CatalogServerApi } from "@inventory/catalog-domain/CatalogServer.api"
import { ImportNotFound } from "@inventory/catalog-domain/Import/Import.rejection"
import { ColumnsText, fieldColumnsOf } from "@inventory/catalog-domain/Import/values/FieldColumns.value"
import { HostedModel } from "@inventory/model-app/HostedModel"

/** Open the member's streamed HTTP read before SCIM runs. An independent editor causes its next update. */
export const openReview = Effect.fn("test.openReview")(function* (input: {
  readonly http: HttpClient.HttpClient
  readonly importId: ImportId
  readonly cookie: string
  readonly editor: string
}): Effect.fn.Return<{ readonly assertClosed: Effect.Effect<void> }, unknown, Scope.Scope> {
  const server = yield* CatalogServerApi.clientHttp("http://model" + HostedModel.serverPath("catalog")).pipe(
    Effect.provideService(HttpClient.HttpClient, input.http)
  )
  const member = yield* CatalogMemberApi.clientHttp("http://model" + HostedModel.memberPath("catalog")).pipe(
    Effect.provideService(HttpClient.HttpClient, input.http)
  )
  const { importId } = input
  const matches = A.map(fields, (field) => ColumnMatch.cases.None.make({ field }))
  const columns = yield* ColumnsText.encodeEffect(fieldColumnsOf(matches))
  const selected = yield* ColumnsText.encodeEffect(
    fieldColumnsOf([
      ...matches,
      ColumnMatch.cases.Heading.make({
        field: "sku",
        column: ColumnPick.make({ index: 0, header: "SKU", examples: [] })
      })
    ])
  )
  const editor = { headers: R.singleton("cookie", input.editor), consistency: "strong" } as const
  yield* server.BeginUpload({ uploadId: importId, rows: 1, pieces: 1 }, editor)
  const staged = yield* server.StageImport({ importId, fileName: "upgrade.csv", rows: 1, columns }, editor)
  const frames = yield* Queue.unbounded<unknown>()
  const watching = yield* member.ImportStatus.watch(importId, { headers: R.singleton("cookie", input.cookie) }).pipe(
    Stream.take(2),
    Stream.runForEach((frame) => Queue.offer(frames, frame)),
    Effect.result,
    Effect.forkScoped
  )
  const initial = yield* Effect.raceFirst(
    Queue.take(frames),
    Fiber.join(watching).pipe(
      Effect.flatMap(Effect.fromResult),
      Effect.andThen(Effect.die(new Error("The review subscription ended before its first frame.")))
    )
  )
  expect(initial).toMatchObject({ state: { status: "Open", organizationId: "org_prairie" } })
  return {
    assertClosed: Effect.gen(function* () {
      const changed = yield* member.MatchColumn(
        { importId, columns: selected, saw: 0, opening: 0, step: O.none() },
        editor
      )
      const next = yield* member.ImportStatus.get(importId, { headers: editor.headers, atLeast: [staged, changed] })
      expect(next).toMatchObject({ status: "Open", changes: 1 })
      const ended = yield* Fiber.join(watching)
      expect(Result.isFailure(ended) && ImportNotFound.is(ended.failure)).toBe(true)
      const queued = yield* Queue.size(frames)
      expect(queued).toBe(0)
    }).pipe(Effect.orDie)
  }
}, Effect.orDie)
