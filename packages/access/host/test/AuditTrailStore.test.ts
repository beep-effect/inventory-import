/**
 * The audit count invariant when SQL returns no result row.
 *
 * @packageDocumentation
 */

import { layer } from "@effect/vitest"
import { assertSuccess } from "@effect/vitest/utils"
import * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Stream from "effect/Stream"
import * as Reactivity from "effect/reactivity/Reactivity"
import * as SqlClient from "effect/sql/SqlClient"
import * as Statement from "effect/sql/Statement"

import { AuditTrailStore } from "@inventory/access-domain/Activity/AuditTrailStore.port"
import { AuditTrailStoreD1 } from "@inventory/access-host/AuditTrailStoreD1"
import { OrganizationId } from "@inventory/kernel/Ids"
import { Invariant } from "@inventory/kernel/Invariant"

const emptyRows = () => Effect.succeed([])
const emptySql = Layer.effect(
  SqlClient.SqlClient,
  SqlClient.make({
    acquirer: Effect.succeed({
      execute: emptyRows,
      executeRaw: emptyRows,
      executeStream: () => Stream.empty,
      executeValues: emptyRows,
      executeValuesUnprepared: emptyRows,
      executeUnprepared: emptyRows
    }),
    compiler: Statement.makeCompilerSqlite(),
    driver: "test",
    spanAttributes: []
  })
).pipe(Layer.provide(Reactivity.layer))

layer(AuditTrailStoreD1.pipe(Layer.provide(emptySql)))("an audit count with no SQL result row", (it) => {
  it.effect(
    "dies with the missing count invariant",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, void, AuditTrailStore> {
      const activity = yield* AuditTrailStore
      const failed = yield* activity
        .count(OrganizationId.make("org_prairie"))
        .pipe(Effect.asVoid, Effect.sandbox, Effect.flip)
      assertSuccess(Cause.findDefect(failed), Invariant.make({ message: "COUNT(*) returned no activity count row" }))
    })
  )
})
