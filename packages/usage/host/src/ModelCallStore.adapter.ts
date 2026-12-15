/**
 * A reservation on D1. Counting and inserting in one statement protects the last call even when requests arrive
 * together. The SQL uses the existing table and its stored purpose spellings so old reservations still count.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as S from "effect/Schema"
import * as SecureRandom from "effect/crypto/SecureRandom"
import * as SqlClient from "effect/sql/SqlClient"
import * as SqlSchema from "effect/sql/SqlSchema"

import type { ModelCallPurpose } from "@outside-grade/usage-contract/Allowance/values/ModelCallPurpose.value"
import { ModelCallStore } from "@outside-grade/usage-domain/Allowance/ModelCallStore.port"
import { CallReservation } from "@outside-grade/usage-domain/Allowance/values/CallReservation.value"

const storedPurpose = {
  View: "view",
  Check: "check"
} satisfies Record<ModelCallPurpose, string>

class ReservationRow extends S.Opaque<ReservationRow, { readonly brand: unique symbol }>()(
  S.Struct({ id: S.String }).annotate({ description: "The reservation D1 wrote before the model was called." })
) {}

/** Write reservations using the same D1 binding the app already provides. */
export const ModelCallStoreD1 = Layer.effect(
  ModelCallStore,
  Effect.gen(function* () {
    const sql = yield* SqlClient.SqlClient
    const random = yield* SecureRandom.SecureRandom

    const insert = SqlSchema.findAll({
      Request: S.Struct({ id: S.String, reservation: CallReservation }),
      Result: ReservationRow,
      execute: ({ id, reservation: r }) => sql`INSERT INTO modelCall (id, organizationId, actorId, kind, createdAt)
        SELECT ${id}, ${r.organizationId}, ${r.memberId}, ${storedPurpose[r.purpose]}, ${r.at}
        WHERE (SELECT COUNT(*) FROM modelCall WHERE organizationId = ${r.organizationId} AND createdAt >= ${r.since}) < ${r.limit}
        RETURNING id`
    })

    const reserve = Effect.fn("ModelCallStore.reserve")(function* (
      reservation: CallReservation
    ): Effect.fn.Return<boolean> {
      const id = yield* random.uuidV4()
      const rows = yield* insert({ id, reservation }).pipe(Effect.catch(Effect.die))
      return A.isReadonlyArrayNonEmpty(rows)
    })

    return ModelCallStore.of({ reserve })
  })
).pipe(Layer.provide(SecureRandom.layerWebCrypto))
