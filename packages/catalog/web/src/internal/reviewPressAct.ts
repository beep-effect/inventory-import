/**
 * Translate the region's press to the catalog model's command, holding what the person had read at that press.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { RowId } from "@inventory/catalog-contract/values/RowId.id"
import * as DecideGroup from "@inventory/catalog-domain/Review/commands/DecideGroup.command"
import * as DecideRow from "@inventory/catalog-domain/Review/commands/DecideRow.command"
import { GroupPatches } from "@inventory/catalog-domain/Review/values/GroupPatches.value"
import { GroupRows } from "@inventory/catalog-domain/Review/values/GroupRows.value"
import { Patch as ModelPatch } from "@inventory/catalog-domain/Review/values/Patch.value"
import { FlagsText } from "@inventory/catalog-domain/values/FlagsText.value"
import type { RequestId } from "@inventory/kernel/Ids"
import type { Patch } from "@inventory/review/ReviewTypes"
import { Act } from "@inventory/review/ReviewTypes"

import { storedChoice, toServerDecision } from "../ImportReview.rules.ts"
import { QueuedReviewAct } from "./QueuedReviewAct.schema.ts"

const modelPatch = (patch: Patch): ModelPatch =>
  patch.kind === "edit" && patch.column === storedChoice && (patch.value === "keep" || patch.value === "replace")
    ? ModelPatch.cases.stored.make({ kind: "stored", choice: patch.value })
    : patch

/** A press and the exact model place and row the screen had received when the person made it. */
export const queueReviewPress = (input: {
  readonly press: Act
  readonly importId: ImportId
  readonly commandId: RequestId
  readonly opening: number
  readonly madeOn: number
  readonly seen: number
  readonly sawGroup: number
  readonly saw: number
  readonly sawUndone: number
  readonly covered: boolean
  readonly asItReads: boolean
}): Effect.Effect<QueuedReviewAct, S.SchemaError> =>
  Act.match(input.press, {
    row: Effect.fn("ReviewPress.row")(function* ({
      step,
      row,
      label,
      decision
    }): Effect.fn.Return<QueuedReviewAct, S.SchemaError> {
      const rowId = yield* S.decodeEffect(RowId)(row)
      const flags = yield* S.encodeEffect(FlagsText)(toServerDecision(decision))
      const command = yield* DecideRow.Command.makeEffect({
        importId: input.importId,
        row: rowId,
        step,
        label,
        opening: input.opening,
        madeOn: input.madeOn,
        sawGroup: input.sawGroup,
        saw: input.saw,
        sawUndone: input.sawUndone,
        covered: input.covered,
        asItReads: input.asItReads,
        flags
      }).pipe(Effect.mapError((issue) => new S.SchemaError(issue)))
      return QueuedReviewAct.make({ commandId: input.commandId, command })
    }),
    group: Effect.fn("ReviewPress.group")(function* ({
      step,
      label,
      parts,
      count
    }): Effect.fn.Return<QueuedReviewAct, S.SchemaError> {
      const patch = yield* S.encodeEffect(GroupPatches)(A.map(parts, ({ patch }) => modelPatch(patch)))
      const rows = yield* S.encodeEffect(GroupRows)(A.map(parts, ({ rows }) => rows))
      const command = yield* DecideGroup.Command.makeEffect({
        importId: input.importId,
        step,
        label,
        opening: input.opening,
        madeOn: input.madeOn,
        seen: input.seen,
        patch,
        rows,
        count
      }).pipe(Effect.mapError((issue) => new S.SchemaError(issue)))
      return QueuedReviewAct.make({ commandId: input.commandId, command })
    })
  })
