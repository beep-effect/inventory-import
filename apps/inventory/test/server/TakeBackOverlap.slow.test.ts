/**
 * Hold the normal D1 write after the model accepts a take-back. Read after the walk finishes, while
 * the original request still owns the write. Only genuinely abandoned writes are recovered by a read.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import type * as Cause from "effect/Cause"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import * as Fiber from "effect/Fiber"
import * as Layer from "effect/Layer"
import type * as Scope from "effect/Scope"
import * as Struct from "effect/Struct"
import * as HttpApiTest from "effect/http-api/HttpApiTest"

import { ConfirmRequest } from "@inventory/catalog-contract/Import/Decision.payload"
import { ImportEvent } from "@inventory/catalog-contract/Import/values/ImportEvent.value"
import type { ImportStoreShape } from "@inventory/catalog-domain/Import/ImportStore.port"
import { ImportStore } from "@inventory/catalog-domain/Import/ImportStore.port"

import messy from "../../public/samples/items_messy.csv?raw"
import { Api } from "../../src/api/v1/Api.contract.ts"
import type { Models } from "../../src/server/Models.service.ts"
import type { TestApiNeeds, TestClient } from "./support/app.ts"
import { as, testAppAround } from "./support/app.ts"
import { stage } from "./support/files.ts"
import { itemsTakenBack, itemsWritten } from "./support/model.ts"
import { pressed, takeBackOf } from "./support/press.ts"
import { upload } from "./support/upload.ts"

const writing = Deferred.makeUnsafe<void>()
const resume = Deferred.makeUnsafe<void>()
const Around = Layer.effect(
  ImportStore,
  Effect.gen(function* () {
    const inner = yield* ImportStore
    const takeBack: ImportStoreShape["takeBack"] = (write) =>
      write.finishedLate
        ? inner.takeBack(write)
        : Effect.gen(function* () {
            yield* Deferred.succeed(writing, undefined)
            yield* Deferred.await(resume)
            return yield* inner.takeBack(write)
          })
    return Struct.assign(inner, { takeBack })
  })
)

layer(testAppAround(Around), { timeout: "60 seconds" })("a read during a take-back", (it) => {
  it.effect(
    "leaves the normal write to record one ordinary Activity line and no interruption on Result",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      | Effect.Error<ReturnType<typeof stage>>
      | Effect.Error<ReturnType<typeof upload>>
      | Effect.Error<ReturnType<TestClient["imports"]["commit"]>>
      | Effect.Error<ReturnType<TestClient["imports"]["takeBack"]>>
      | Effect.Error<ReturnType<TestClient["imports"]["get"]>>
      | Effect.Error<ReturnType<TestClient["activity"]["recent"]>>
      | Cause.NoSuchElementError,
      // literal-case: HttpApi group names.
      TestApiNeeds<"activity" | "imports"> | Models | Scope.Scope
    > {
      const client = yield* HttpApiTest.groups(Api, ["imports", "activity"])
      const marcus = as("mem_marcus")
      const table = yield* stage(new File([messy], "items_messy.csv"))
      const staged = yield* upload({ client, table }).pipe(marcus)
      const params = { id: staged.id }
      const confirmed = yield* client.imports
        .commit({
          params,
          payload: ConfirmRequest.make({
            ...pressed(staged),
            revision: staged.revision,
            madeOn: {},
            set: {},
            clear: []
          })
        })
        .pipe(marcus)
      const importKey = { importId: staged.id, memberId: "mem_marcus" }
      yield* itemsWritten(importKey)
      const pending = yield* client.imports
        .takeBack({ params, payload: takeBackOf(confirmed) })
        .pipe(marcus, Effect.forkScoped)
      yield* Deferred.await(writing)
      yield* itemsTakenBack(importKey)
      const during = yield* client.imports
        .get({ query: { row: [] }, params })
        .pipe(marcus, Effect.ensuring(Deferred.succeed(resume, undefined)))
      const result = yield* Fiber.join(pending)
      expect(during.status).toBe("Imported")
      const last = yield* Effect.fromOption(A.last(result.history))
      assertTrue(ImportEvent.guards.TakenBack(last))
      expect(last).toMatchObject({ removed: 155, kept: 0, finishedLate: false })
      const trail = yield* client.activity.recent().pipe(marcus)
      expect(A.filter(trail, (line) => line.action === "FinishedACutOffTakeBack")).toHaveLength(0)
      expect(A.filter(trail, (line) => line.action === "TookBackAnImport")).toHaveLength(1)
    })
  )
})
