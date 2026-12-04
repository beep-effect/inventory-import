/**
 * The sealed history for undoing an individual row decision.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import type * as O from "effect/Option"
import * as S from "effect/Schema"

import * as Domain from "@alchemy.run/domain"

import { StorageUnavailable } from "@inventory/kernel/Storage"

import type { CurrentActor } from "../Actor/Actor.context.ts"
import { Session } from "../Actor/Session.middleware.ts"
import { ImportNotFound, NotPermitted } from "../Import/Import.rejection.ts"
import { $I } from "../internal/identity.ts"
import { Change } from "../values/Change.value.ts"
import { ImportKey } from "../values/ImportKey.id.ts"
import { accessToDraft } from "./DraftAccess.rules.ts"
import { DraftRows } from "./DraftRows.projection.ts"
import { UndoLevel } from "./values/UndoLevel.value.ts"

/**
 * The sealed history to bring to an undo of the member's current row decision
 *
 * **Details**
 *
 * The sealed input for undoing a current row decision, identified by its change.
 *
 * @category models
 */
export class MyStepUnder extends Domain.Query(
  "MyStepUnder",
  {
    input: {
      importId: ImportKey.annotateKey({ description: "The import whose review is being read" }),
      change: Change.annotateKey({ description: "The change of the member's row decision to undo" })
    },
    success: S.OptionFromNullOr(UndoLevel),
    waitsFor: [DraftRows],
    middleware: [Session],
    rejects: [ImportNotFound, NotPermitted, StorageUnavailable]
  },
  $I.named("MyStepUnder", {
    description: "The sealed history to bring to an undo of the member's current row decision"
  })
) {}

/**
 * Read the history to bring to the current member's undo.
 *
 * @category layers
 */
export const MyStepUnderLive = MyStepUnder.toLayer(
  Effect.map(accessToDraft, ({ store, memberOf }) =>
    Effect.fn("MyStepUnder.read")(function* ({
      importId,
      change
    }): Effect.fn.Return<O.Option<UndoLevel>, ImportNotFound | StorageUnavailable, CurrentActor> {
      const by = yield* memberOf(importId)
      return yield* store.undoLevel(importId, by, change)
    })
  )
)
