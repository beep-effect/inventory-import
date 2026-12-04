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
import type * as Statement from "effect/sql/Statement"

import { D1 } from "@beep/d1/D1"
import type { D1Error } from "@beep/d1/D1Error"

import { failedAction } from "@inventory/catalog-domain/Import/values/FailedKind.value"
import { FailedWrite } from "@inventory/catalog-domain/Import/values/FailedWrite.value"

import { ActivityLine, Line } from "./auditLine.ts"
import type { ImportStoreKit } from "./importKit.ts"
import { storageRefused } from "./storage.ts"

/** The member that writes a failed attempt's line. */
export const failedOf = (deps: Pick<ImportStoreKit, "sql" | "run" | "Ids">) => {
  const { sql, run, Ids } = deps

  // The line, with the import's file name as its detail, read in the same statement: none when the import is not the
  // organization's. `landed` is the attempt's own write as it would be stored.
  const insertLine = (input: {
    readonly line: Line.Encoded
    readonly draft: string
    readonly tag: "ConfirmFailed" | "TakeBackFailed"
    readonly landed: Statement.Fragment
  }) => {
    const { line, draft, tag, landed } = input
    return sql`INSERT INTO activity (id, organizationId, actorId, actorName, action, detail, agent, reference, createdAt, fact)
        SELECT ${line.id}, ${line.org}, ${line.actor}, ${line.name}, ${tag}, '', ${line.agent},
          ${line.reference}, ${line.at}, json_object('_tag', ${tag}, 'fileName', d.fileName)
        FROM importDraft d
        WHERE d.organizationId = ${line.org} AND d.id = ${draft} AND NOT EXISTS (${landed})
        RETURNING id`
  }

  // A confirm landed when one of the confirms it sent is stored: each confirm's batch writes its own row first.
  const confirmLine = D1.statement({
    Request: S.Struct({ line: ActivityLine, draft: S.String, confirms: S.String.pipe(S.Array, S.fromJsonString) }),
    Result: Ids,
    execute: (r) =>
      insertLine({
        line: r.line,
        draft: r.draft,
        tag: "ConfirmFailed",
        landed: sql`SELECT 1 FROM importBatch WHERE organizationId = ${r.line.org}
          AND id IN (SELECT value FROM json_each(${r.confirms}))`
      })
  })
  // A take-back landed when a confirm is marked with its id: its batch marks them first, and acts only on those.
  const takeBackLine = D1.statement({
    Request: S.Struct({ line: ActivityLine, draft: S.String, takeBack: S.String }),
    Result: Ids,
    execute: (r) =>
      insertLine({
        line: r.line,
        draft: r.draft,
        tag: "TakeBackFailed",
        landed: sql`SELECT 1 FROM importBatch WHERE organizationId = ${r.line.org} AND takeBackId = ${r.takeBack}`
      })
  })

  const failed = Effect.fn("Imports.failed")(
    function* (write: FailedWrite): Effect.fn.Return<boolean, D1Error> {
      const line = write.line
      const written = yield* FailedWrite.match(write, {
        Confirm: (tried) => run(confirmLine({ line, draft: tried.draft, confirms: tried.confirms })),
        TakeBack: (tried) => run(takeBackLine({ line, draft: tried.draft, takeBack: tried.takeBack }))
      })
      return A.isReadonlyArrayNonEmpty(written)
    },
    storageRefused({ step: "Imports.failed", during: "Write" })
  )

  // A failed confirm's line carries the press's id as its own (`Imports.handler.ts`, `commit`).
  const failedConfirmLine = D1.statement({
    Request: S.Struct({ org: S.String, confirm: S.String }),
    Result: Ids,
    execute: (r) => sql`SELECT id FROM activity WHERE organizationId = ${r.org} AND id = ${r.confirm}
        AND ((fact IS NULL AND action = ${failedAction.Confirm}) OR (fact IS NOT NULL AND action = 'ConfirmFailed'))`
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
}
