import { expect } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Fiber from "effect/Fiber"
import * as Queue from "effect/Queue"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Stream from "effect/Stream"
import * as HttpClient from "effect/http/HttpClient"

import { ColumnMatch } from "@inventory/catalog-contract/Import/values/ColumnMatch.value"
import { ColumnPick } from "@inventory/catalog-contract/Import/values/ColumnPick.value"
import { fields } from "@inventory/catalog-contract/values/Field.value"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { CatalogMemberApi } from "@inventory/catalog-domain/CatalogMember.api"
import { CatalogServerApi } from "@inventory/catalog-domain/CatalogServer.api"
import { ImportNotFound } from "@inventory/catalog-domain/Import/Import.rejection"
import { ColumnsText, fieldColumnsOf } from "@inventory/catalog-domain/Import/values/FieldColumns.value"
import { memberPathOf, serverPathOf } from "@inventory/model-app/HostedModel"

/** Open the member's streamed HTTP read before SCIM runs. An independent editor causes its next update. */
export const openReview = Effect.fn("test.openReview")(function* (input: {
  readonly http: HttpClient.HttpClient
  readonly cookie: string
  readonly editor: string
}): Effect.fn.Return<{ readonly assertClosed: Effect.Effect<void> }, unknown, Scope.Scope> {
  const server = yield* CatalogServerApi.clientHttp("http://model" + serverPathOf("catalog")).pipe(
    Effect.provideService(HttpClient.HttpClient, input.http)
  )
  const member = yield* CatalogMemberApi.clientHttp("http://model" + memberPathOf("catalog")).pipe(
    Effect.provideService(HttpClient.HttpClient, input.http)
  )
  const importId = ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c78")
  const matches = A.map(fields, (field) => ColumnMatch.cases.None.make({ field }))
  const encode = S.encodeEffect(ColumnsText)
  const columns = yield* encode(fieldColumnsOf(matches))
  const selected = yield* encode(
    fieldColumnsOf([
      ...matches,
      ColumnMatch.cases.Heading.make({
        field: "sku",
        column: ColumnPick.make({ index: 0, header: "SKU", examples: [] })
      })
    ])
  )
  const editor = { headers: { cookie: input.editor }, consistency: "strong" } as const
  const staged = yield* server.StageImport({ importId, fileName: "review.csv", rows: 1, columns }, editor)
  const frames = yield* Queue.unbounded<unknown>()
  const watching = yield* member.ImportStatus.watch(importId, { headers: { cookie: input.cookie } }).pipe(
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
      const changed = yield* member.MatchColumn({ importId, columns: selected, saw: 0, opening: 0 }, editor)
      const next = yield* member.ImportStatus.get(importId, { headers: editor.headers, atLeast: [staged, changed] })
      expect(next).toMatchObject({ status: "Open", changes: 1 })
      const ended = yield* Fiber.join(watching)
      expect(Result.isFailure(ended) && S.is(ImportNotFound)(ended.failure)).toBe(true)
      const queued = yield* Queue.size(frames)
      expect(queued).toBe(0)
    }).pipe(Effect.orDie)
  }
}, Effect.orDie)
