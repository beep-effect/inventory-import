/**
 * A take-back cut off between the catalog's model and D1: the model's own command, sent with no D1 write after it. The
 * one thing not to break: it waits until the model has walked the items, so the next read of the import is the one that
 * finishes D1's take-back late.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as R from "effect/Record"
import type * as Scope from "effect/Scope"

import { actingAsHeader } from "@inventory/access-contract/Access.contract"
import type { ImportView } from "@inventory/catalog-contract/Import/Import.read"
import { pressOf } from "@inventory/catalog-contract/Import/Press.payload"
import * as TakeBackImport from "@inventory/catalog-domain/Import/commands/TakeBackImport.command"

import { Models } from "../../../src/server/Models.service.ts"
import { itemsTakenBack } from "./model.ts"

/**
 * The take-back recorded in the catalog's model only, as Marcus, and its walk waited for: what a take-back whose
 * request died after the model's write and before D1's leaves behind.
 */
export const cutOffTakeBack = Effect.fn("test.cutOffTakeBack")(function* (
  view: Pick<ImportView, "id" | "press">
): Effect.fn.Return<void, never, Models | Scope.Scope> {
  const models = yield* Models
  const server = yield* models.catalogServer
  yield* server
    .TakeBackImport(
      TakeBackImport.Command.make({ importId: view.id, seen: pressOf(view.press).seen, kept: 0, keptReplaced: 0 }),
      { commandId: "cut-off-take-back", headers: R.singleton(actingAsHeader, "mem_marcus") }
    )
    .pipe(Effect.orDie)
  yield* itemsTakenBack({ importId: view.id, memberId: "mem_marcus" })
}, Effect.scoped)
