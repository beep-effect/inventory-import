/**
 * A member's review decisions and the history needed by an individual row undo.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import * as Domain from "@alchemy.run/domain"

import { withStatics } from "@beep/schema/SchemaUtils"

import { StorageUnavailable } from "@inventory/kernel/Storage"

import type { CurrentActor } from "../Actor/Actor.context.ts"
import { Session } from "../Actor/Session.middleware.ts"
import { ImportNotFound, NotPermitted } from "../Import/Import.rejection.ts"
import { $I } from "../internal/identity.ts"
import { ImportKey } from "../values/ImportKey.id.ts"
import { accessToDraft } from "./DraftAccess.rules.ts"
import { DraftRows } from "./DraftRows.projection.ts"
import { DecisionStep, latestChange } from "./values/DecisionStep.value.ts"

const importId = ImportKey.annotateKey({ description: "The import whose review is being read" })

/**
 * The member's decisions on this import, with their Undo and Redo status
 *
 * **Details**
 *
 * The signed-in member's decisions on an import, ordered by their latest decision or undo.
 *
 * @category models
 */
export class MySteps extends Domain.Query(
  "MySteps",
  {
    input: { importId },
    success: DecisionStep,
    paged: true,
    waitsFor: [DraftRows],
    middleware: [Session],
    rejects: [ImportNotFound, NotPermitted, StorageUnavailable]
  },
  $I.named("MySteps", { description: "The member's decisions on this import, with their Undo and Redo status" })
) {}

/** A cursor this query handed out: the change the next page starts below. */
const StepCursor = S.FiniteFromString.check(S.isInt(), S.isGreaterThanOrEqualTo(0)).pipe(
  withStatics((schema) => ({
    decodeUnknownOption: S.decodeUnknownOption(schema)
  }))
)

/**
 * Read a page of the current member's history. A cursor this query never handed out reads as past the end: an empty
 * last page.
 *
 * @category layers
 */
export const MyStepsLive = MySteps.toLayer(
  Effect.map(accessToDraft, ({ store, memberOf }) =>
    Effect.fn("MySteps.read")(function* (
      { importId },
      { after, take }
    ): Effect.fn.Return<Domain.Query.Page<DecisionStep>, ImportNotFound | StorageUnavailable, CurrentActor> {
      const by = yield* memberOf(importId)
      const cursor = O.match(O.fromUndefinedOr(after), {
        onNone: () => O.some(Infinity),
        onSome: StepCursor.decodeUnknownOption
      })
      if (O.isNone(cursor)) return { entries: [], cursor: null }
      const found = yield* store.mySteps(importId, by, cursor.value, take + 1)
      const entries = A.take(found, take)
      const last = A.last(entries)
      return {
        entries,
        cursor: found.length > take && O.isSome(last) ? String(latestChange(last.value)) : null
      }
    })
  ),
  { take: { default: 50, max: 500 } }
)
