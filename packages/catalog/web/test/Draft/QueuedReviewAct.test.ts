/**
 * A review act keeps the exact command and id it will send again after a reload.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import { withStatics } from "@beep/schema/SchemaUtils"

import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { RowId } from "@inventory/catalog-contract/values/RowId.id"
import * as DecideRow from "@inventory/catalog-domain/Review/commands/DecideRow.command"
import * as UndoGroup from "@inventory/catalog-domain/Review/commands/UndoGroup.command"
import { QueuedReviewAct } from "@inventory/catalog-web/Draft/values/QueuedReviewAct.value"
import { RequestId } from "@inventory/kernel/Ids"

const StoredActs = QueuedReviewAct.pipe(
  S.Array,
  S.fromJsonString,
  withStatics((schema) => ({
    decodeEffect: S.decodeEffect(schema),
    encodeEffect: S.encodeEffect(schema)
  }))
)

it.effect(
  "restores ordered acts with their original command ids and the model's command input",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
    const importId = ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c60")
    const acts = [
      QueuedReviewAct.make({
        commandId: RequestId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c61"),
        command: DecideRow.Command.make({
          importId,
          row: RowId.make("row-2"),
          step: "leave-out",
          sawGroup: 1,
          covered: false,
          asItReads: false,
          opening: 0,
          saw: 0,
          sawUndone: 0,
          flags: '{"out":true}',
          madeOn: 0,
          label: "Leave out"
        })
      }),
      QueuedReviewAct.make({
        commandId: RequestId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c62"),
        command: UndoGroup.Command.make({ importId, step: "earlier-group", undo: 1, opening: 0, seen: 2 })
      })
    ]
    const encoded = yield* StoredActs.encodeEffect(acts)
    const restored = yield* StoredActs.decodeEffect(encoded)
    expect(restored).toEqual(acts)
  })
)

it.effect(
  "reads an act stored without the decisions it was made over as holding none, and one stored with them as it was",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
    const command =
      '{"_tag":"UndoGroup","importId":"0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c60","step":"earlier-group","undo":1,"opening":0,"seen":2}'
    const commandId = '"commandId":"0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c62"'
    const restored = yield* StoredActs.decodeEffect(
      `[{${commandId},"command":${command}},{${commandId},"over":["leave-out"],"command":${command}}]`
    )
    expect(A.map(restored, ({ over }) => over)).toEqual([O.none(), O.some(["leave-out"])])
  })
)
