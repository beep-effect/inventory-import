/**
 * The audit line of a confirm or take-back that died on our side: a part of `ImportStore.adapter.ts`. The one thing
 * not to break: it is written on its own, after the failed batch, and only while nothing that batch would have
 * written is stored, checked in the same statement. A batch is all or nothing, but its answer is decoded after it
 * ran (`D1Shape.batch`), so a write can die after it landed: then its own line is stored and this one is not.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import type { SQLWrapper } from "drizzle-orm"
import { and, eq, isNotNull, isNull, notExists, or, sql } from "drizzle-orm"

import type { D1Error } from "@beep/d1/D1Error"
import type { DrizzleBuilders } from "@beep/d1/Drizzle"
import { Drizzle } from "@beep/d1/Drizzle"

import { activity } from "@inventory/access-host/Activity.table"
import type { ImportStoreShape } from "@inventory/catalog-domain/Import/ImportStore.port"
import { failedAction } from "@inventory/catalog-domain/Import/values/FailedKind.value"
import { FailedWrite } from "@inventory/catalog-domain/Import/values/FailedWrite.value"
import { withActingOperator } from "@inventory/kernel/Activity"

import { importBatch } from "../ImportBatch.table.ts"
import { importDraft } from "../ImportDraft.table.ts"
import { ActivityLine, Line } from "./auditLine.ts"
import type { ImportStoreKit } from "./importKit.ts"
import { storageRefused } from "./storage.ts"

// The line, with the import's file name as its detail, read in the same statement: none when the import is not the
// organization's. `landed` is the attempt's own write as it would be stored.
const insertLine = (input: {
  readonly db: DrizzleBuilders
  readonly line: Line.Encoded
  readonly draft: string
  readonly tag: "ConfirmFailed" | "TakeBackFailed"
  readonly landed: SQLWrapper
}) => {
  const { db, line, draft, tag, landed } = input
  return db
    .insert(activity)
    .select(
      db
        .select({
          id: sql`${line.id}`.as("id"),
          organizationId: sql`${line.org}`.as("organizationId"),
          actorId: sql`${line.actor}`.as("actorId"),
          actorName: sql`${line.name}`.as("actorName"),
          action: sql`${tag}`.as("action"),
          detail: sql`''`.as("detail"),
          agent: sql`${line.agent}`.as("agent"),
          operator: sql`${line.operator}`.as("operator"),
          reference: sql`${line.reference}`.as("reference"),
          createdAt: sql`${line.at}`.as("createdAt"),
          fact: sql`json_object('_tag', ${tag}, 'fileName', ${importDraft.fileName})`.as("fact")
        })
        .from(importDraft)
        .where(and(eq(importDraft.organizationId, line.org), eq(importDraft.id, draft), notExists(landed)))
    )
    .returning({ id: activity.id })
}

/**
 * The members that write and find a failed attempt's line, their statements resolved once.
 *
 * @category programs
 */
export const failedOf = Effect.fnUntraced(function* (
  deps: Pick<ImportStoreKit, "run" | "Ids">
): Effect.fn.Return<Pick<ImportStoreShape, "failed" | "confirmFailed">, never, Drizzle> {
  const { run, Ids } = deps

  // A confirm landed when one of the confirms it sent is stored: each confirm's batch writes its own row first.
  const confirmLine = yield* Drizzle.statement({
    Request: S.Struct({ line: ActivityLine, draft: S.String, confirms: S.String.pipe(S.Array, S.fromJsonString) }),
    Result: Ids,
    build: ({ request: r, db }) =>
      insertLine({
        db,
        line: r.line,
        draft: r.draft,
        tag: "ConfirmFailed",
        landed: db
          .select({ one: sql`1` })
          .from(importBatch)
          .where(
            and(
              eq(importBatch.organizationId, r.line.org),
              sql`${importBatch.id} IN (SELECT value FROM json_each(${r.confirms}))`
            )
          )
      })
  })
  // A take-back landed when a confirm is marked with its id: its batch marks them first, and acts only on those.
  const takeBackLine = yield* Drizzle.statement({
    Request: S.Struct({ line: ActivityLine, draft: S.String, takeBack: S.String }),
    Result: Ids,
    build: ({ request: r, db }) =>
      insertLine({
        db,
        line: r.line,
        draft: r.draft,
        tag: "TakeBackFailed",
        landed: db
          .select({ one: sql`1` })
          .from(importBatch)
          .where(and(eq(importBatch.organizationId, r.line.org), eq(importBatch.takeBackId, r.takeBack)))
      })
  })

  const failed = Effect.fn("Imports.failed")(
    function* (write: FailedWrite): Effect.fn.Return<boolean, D1Error> {
      const line = yield* withActingOperator(write.line)
      const written = yield* FailedWrite.match(write, {
        Confirm: (tried) => run(confirmLine({ line, draft: tried.draft, confirms: tried.confirms })),
        TakeBack: (tried) => run(takeBackLine({ line, draft: tried.draft, takeBack: tried.takeBack }))
      })
      return A.isReadonlyArrayNonEmpty(written)
    },
    storageRefused({ step: "Imports.failed", during: "Write" })
  )

  // A failed confirm's line carries the press's id as its own (`Imports.handler.ts`, `commit`).
  const failedConfirmLine = yield* Drizzle.statement({
    Request: S.Struct({ org: S.String, confirm: S.String }),
    Result: Ids,
    build: ({ request: r, db }) =>
      db
        .select({ id: activity.id })
        .from(activity)
        .where(
          and(
            eq(activity.organizationId, r.org),
            eq(activity.id, r.confirm),
            or(
              and(isNull(activity.fact), eq(activity.action, failedAction.Confirm)),
              and(isNotNull(activity.fact), eq(activity.action, "ConfirmFailed"))
            )
          )
        )
  })

  const confirmFailed = Effect.fn("Imports.confirmFailed")(
    function* (input: {
      readonly confirm: string
      readonly organizationId: string
    }): Effect.fn.Return<boolean, D1Error> {
      const found = yield* run(failedConfirmLine({ org: input.organizationId, confirm: input.confirm }))
      return A.isReadonlyArrayNonEmpty(found)
    },
    storageRefused({ step: "Imports.confirmFailed", during: "Read" })
  )

  return { failed, confirmFailed }
})
