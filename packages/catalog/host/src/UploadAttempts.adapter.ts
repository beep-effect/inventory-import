/**
 * `UploadAttempts` on D1. The one thing not to break: a bind writes and reads in one batch, so two begins at once are
 * answered one upload.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Struct from "effect/Struct"

import { and, eq } from "drizzle-orm"

import { D1, NoRows } from "@beep/d1/D1"
import { Drizzle } from "@beep/d1/Drizzle"

import { UploadKeyReused } from "@inventory/catalog-contract/Staging/UploadAttempt.rejection"
import type { UploadAttemptsShape } from "@inventory/catalog-domain/Delivery/UploadAttempts.port"
import { UploadAttempts } from "@inventory/catalog-domain/Delivery/UploadAttempts.port"
import { UploadAttempt } from "@inventory/catalog-domain/Delivery/values/UploadAttempt.value"
import { OrganizationId } from "@inventory/kernel/Ids"
import { Invariant } from "@inventory/kernel/Invariant"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { uploadAttempt } from "./UploadAttempt.table.ts"
import { storageRefused } from "./internal/storage.ts"

/**
 * Keep each upload key's binding in D1.
 *
 * @category layers
 */
export const UploadAttemptsD1 = Layer.effect(
  UploadAttempts,
  Effect.gen(function* () {
    const { batch, run } = yield* D1
    const insert = yield* Drizzle.statement({
      Request: UploadAttempt,
      Result: NoRows,
      build: ({ db, request }) =>
        db
          .insert(uploadAttempt)
          .values(request)
          .onConflictDoNothing({ target: [uploadAttempt.organizationId, uploadAttempt.memberId, uploadAttempt.key] })
    })
    const bindingOf = yield* Drizzle.statement({
      // What names a binding: whose it is, and the key.
      Request: S.Struct(Struct.pick(UploadAttempt.fields, ["organizationId", "memberId", "key"])),
      Result: S.Array(UploadAttempt),
      build: ({ db, request }) =>
        db
          .select()
          .from(uploadAttempt)
          .where(
            and(
              eq(uploadAttempt.organizationId, request.organizationId),
              eq(uploadAttempt.memberId, request.memberId),
              eq(uploadAttempt.key, request.key)
            )
          )
    })
    const remove = yield* Drizzle.statement({
      Request: OrganizationId,
      Result: NoRows,
      build: ({ db, request }) => db.delete(uploadAttempt).where(eq(uploadAttempt.organizationId, request))
    })

    const bind: UploadAttemptsShape["bind"] = Effect.fn("UploadAttempts.bind")(function* (
      attempt: UploadAttempt
    ): Effect.fn.Return<UploadAttempt, UploadKeyReused | StorageUnavailable> {
      const [, bound] = yield* batch([insert(attempt), bindingOf(attempt)]).pipe(
        storageRefused({ step: "UploadAttempts.bind", during: "Write" })
      )
      // The batch is one transaction, and its insert leaves a row for the key whichever begin wrote it.
      const first = yield* O.match(A.head(bound), {
        onNone: () => Effect.die(Invariant.make({ message: "UploadAttempts.bind: the batch read no row for its key" })),
        onSome: (row) => Effect.succeed(row)
      })
      if (first.digest !== attempt.digest) return yield* UploadKeyReused.make({})
      return first
    })

    const forget: UploadAttemptsShape["forget"] = (organizationId) =>
      run(remove(organizationId)).pipe(
        Effect.asVoid,
        storageRefused({ step: "UploadAttempts.forget", during: "Write" })
      )

    return UploadAttempts.of({ bind, forget })
  })
).pipe(Layer.provide(Drizzle.layer))
