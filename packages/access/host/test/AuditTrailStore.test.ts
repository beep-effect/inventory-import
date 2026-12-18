/**
 * The {@link Invariant} raised by {@link AuditTrailStoreD1} when the audit count query returns no result row.
 *
 * @packageDocumentation
 */

import { layer } from "@effect/vitest"
import { assertSuccess } from "@effect/vitest/utils"
import * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"

import { AuditTrailStore } from "@inventory/access-domain/Activity/AuditTrailStore.port"
import { AuditTrailStoreD1 } from "@inventory/access-host/AuditTrailStoreD1"
import { OrganizationId } from "@inventory/kernel/Ids"
import { Invariant } from "@inventory/kernel/Invariant"

import { emptyClient } from "./support/binding.ts"

layer(AuditTrailStoreD1.pipe(Layer.provide(emptyClient)))("an audit count with no SQL result row", (it) => {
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
