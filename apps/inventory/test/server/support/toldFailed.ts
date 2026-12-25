/**
 * The failure line of a confirm the catalog's model had taken, as the app once wrote it when the confirm's own write
 * then failed: "Import failed, nothing was written", under the press's id. A press like that is finished for the person
 * now, so no request makes one, and a test of an import that still holds one starts here. The one thing not to break:
 * the line's id is the press's, which is how the model knows the press failed and lets the next one through.
 *
 * @packageDocumentation
 */

import { assertTrue } from "@effect/vitest/utils"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"

import type { ConfirmId } from "@inventory/catalog-contract/values/ConfirmId.id"
import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { ImportStore } from "@inventory/catalog-domain/Import/ImportStore.port"
import { failedAction } from "@inventory/catalog-domain/Import/values/FailedKind.value"
import { FailedWrite } from "@inventory/catalog-domain/Import/values/FailedWrite.value"
import { Activity } from "@inventory/kernel/Activity"
import { ActivityId } from "@inventory/kernel/Ids"
import type { Member } from "@inventory/kernel/Member"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

/** Writes the line saying that `member`'s press `confirm` on the import `id` failed, with nothing of it stored. */
export const toldFailed = Effect.fn("test.toldFailed")(function* (input: {
  readonly id: ImportId
  readonly confirm: ConfirmId
  readonly member: Member
}): Effect.fn.Return<void, StorageUnavailable, ImportStore> {
  const { id, confirm, member } = input
  const store = yield* ImportStore
  const createdAt = yield* DateTime.now
  const written = yield* store.failed(
    FailedWrite.cases.Confirm.make({
      draft: id,
      confirms: [confirm],
      line: Activity.make({
        id: ActivityId.make(confirm),
        organizationId: member.organizationId,
        actorId: member.id,
        actorName: member.name,
        action: failedAction.Confirm,
        detail: "",
        agent: O.none(),
        createdAt
      })
    })
  )
  assertTrue(written, "expected the failure line to be written, with nothing of the press stored")
})
