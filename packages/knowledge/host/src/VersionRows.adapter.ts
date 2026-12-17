/**
 * `VersionRows` on D1: each work item's publication history, as the `VersionRows` projection folds it, kept in
 * `knowledgeRow` under the projection's name and the item's organization. An event handed twice applies once, and a
 * batch whose row moved since it was read fails whole.
 *
 * @packageDocumentation
 */

import type * as D1Client from "@effect/sql-d1/D1Client"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as S from "effect/Schema"

import type { D1 } from "@beep/d1/D1"
import { Drizzle } from "@beep/d1/Drizzle"

import type { VersionRowsShape } from "@inventory/knowledge-domain/WorkItem/VersionRows.port"
import { VersionRows } from "@inventory/knowledge-domain/WorkItem/VersionRows.port"
import { WorkItemState } from "@inventory/knowledge-domain/WorkItem/WorkItem.state"

import { projectionRows } from "./internal/projectionRows.ts"

/**
 * `VersionRows` over the D1 client in context.
 *
 * **Details**
 *
 * Each row is a work item's state as the projection folds it, stored as JSON under the organization owning the item.
 * `rows` reads one organization's items only, filtered in SQL.
 *
 * @category layers
 */
export const VersionRowsD1: Layer.Layer<VersionRows, never, D1 | D1Client.D1Client> = Layer.effect(
  VersionRows,
  Effect.gen(function* () {
    const { store } = yield* projectionRows({
      projection: "VersionRows",
      state: WorkItemState.pipe(S.toCodecJson, S.fromJsonString)
    })
    const write: VersionRowsShape["write"] = store.write
    const rows: VersionRowsShape["rows"] = store.rows
    return VersionRows.of({ write, rows })
  })
).pipe(Layer.provide(Drizzle.layer))
