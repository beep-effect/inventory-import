/**
 * The final counts of a written plan, worked out once for everyone who is told about them.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"

import type { ImportNoticeRecipientState, NoticedConfirmation } from "./ImportNoticeRecipient.view.ts"
import type * as ItemsWritten from "./events/ItemsWritten.event.ts"
import { ImportNotice } from "./values/ImportNotice.value.ts"

/**
 * The confirmation a completed write belongs to and the counts to report for it.
 *
 * **Details**
 *
 * A planned create that was not written was already there. A planned update that was not written is left out. The four
 * counts still add up to the rows of the plan.
 *
 * **Gotchas**
 *
 * The answer is none unless the state holds the confirmation of the plan the event names.
 *
 * **Example** (Count two rows that changed after the press)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import {
 *   ImportNoticeRecipientState,
 *   NoticedConfirmation
 * } from "@inventory/catalog-domain/Import/ImportNoticeRecipient.view"
 * import { writtenNotice } from "@inventory/catalog-domain/Import/WrittenNotice.rules"
 * import * as ItemsWritten from "@inventory/catalog-domain/Import/events/ItemsWritten.event"
 *
 * const confirmation = NoticedConfirmation.make({
 *   change: O.some(1), plan: "plan-1", by: "ana", created: 146, updated: 3, already: 0, notImported: 2
 * })
 * const state = ImportNoticeRecipientState.make({
 *   organizationId: O.some("org-1"), confirmation: O.some(confirmation), standing: [], correction: O.none()
 * })
 * const event = ItemsWritten.Event.make({ plan: "plan-1", created: 145, updated: 2, skipped: [] })
 * const { already, created, notImported, updated } = O.getOrThrow(writtenNotice({ state, event })).notice
 *
 * created // => 145
 * updated // => 2
 * already // => 1
 * notImported // => 3
 * ```
 *
 * @see {@link ImportNotice} for the notice that carries the counts
 * @category converting
 */
export const writtenNotice = ({
  state,
  event
}: {
  readonly state: ImportNoticeRecipientState | null
  readonly event: ItemsWritten.Event
}): O.Option<{
  readonly organizationId: string
  readonly pressed: NoticedConfirmation
  readonly notice: ImportNotice.ImportIn
}> =>
  O.fromNullOr(state).pipe(
    O.flatMap(({ organizationId, confirmation }) =>
      O.all({ organizationId, pressed: O.filter(confirmation, (pressed) => pressed.plan === event.plan) })
    ),
    O.map(({ organizationId, pressed }) => ({
      organizationId,
      pressed,
      notice: ImportNotice.cases.ImportIn.make({
        created: event.created,
        updated: event.updated,
        already: pressed.already + (pressed.created - event.created),
        notImported: pressed.notImported + (pressed.updated - event.updated)
      })
    }))
  )
