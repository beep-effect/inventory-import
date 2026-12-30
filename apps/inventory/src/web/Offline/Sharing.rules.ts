/**
 * What the page works out from the record of a shared draft.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Struct from "effect/Struct"

import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { confirmBlock } from "@inventory/catalog-domain/Delivery/ChoiceDelivery.rules"
import { ChoiceDelivery } from "@inventory/catalog-domain/Delivery/values/ChoiceDelivery.value"
import type { SharedDraft } from "@inventory/catalog-domain/Delivery/values/SharedDraft.value"
import { SharingState } from "@inventory/catalog-domain/Delivery/values/Sharing.value"

import type { Access } from "./Permission.browser.ts"
import { Handover } from "./values/Handover.value.ts"
import type { Prepared } from "./values/Prepared.value.ts"

/**
 * How many choices the shared import may still lack or hold back: the ones that wait, those with an unknown outcome and
 * the refused ones.
 *
 * @category getters
 */
export const unsettled = (shared: SharedDraft): number =>
  O.match(confirmBlock(shared), {
    onNone: () => 0,
    onSome: ({ waiting, held, uncertain, refused }) => waiting + held + uncertain + refused
  })

/**
 * Whether the import still owes an answer to a choice, so that the copy must stay to hear it.
 *
 * @category predicates
 */
export const hasUncertain = (shared: SharedDraft): boolean =>
  O.exists(confirmBlock(shared), ({ uncertain }) => uncertain > 0)

/**
 * The import a shared draft became, or none before that.
 *
 * @category getters
 */
export const importOf = ({ sharing: { state } }: SharedDraft): O.Option<ImportId> =>
  SharingState.guards.Shared(state) ? O.some(state.importId) : O.none()

/**
 * The draft's file once it is a shared import, and none while this device may hold the only copy.
 *
 * @category getters
 */
export const fileOnServer = ({ draftId, sharing }: SharedDraft): Prepared["sharedFile"] =>
  SharingState.guards.Shared(sharing.state) ? O.some(draftId) : O.none()

const isSettled = ChoiceDelivery.isAnyOf(["Accepted", "TakenBack", "Cancelled"])

/**
 * What the browser's other pages may know of a shared draft, or none while it is private.
 *
 * **Details**
 *
 * The number of confirmations never goes back, for the online Review may have read a newer one. That the Result was read
 * holds only while no choice is left to name.
 *
 * @category converting
 */
export const handoverOf = (input: {
  readonly stored: O.Option<Handover>
  readonly shared: SharedDraft
  /** Whether sharing is on under the grant of this page. */
  readonly offered: boolean
}): O.Option<Handover> => {
  const { choices, opening, sharing } = input.shared
  const { state } = sharing
  if (!SharingState.guards.Shared(state)) return O.none()
  const { importId } = state
  const stored = O.filter(input.stored, (known) => known.importId === importId)
  const omitted = A.countBy(choices, ({ delivery }) => !isSettled(delivery))
  return O.some(
    Handover.make({
      importId,
      omitted,
      offered: input.offered,
      opening: O.match(stored, { onNone: () => opening, onSome: (known) => Num.max(known.opening, opening) }),
      removed: O.exists(stored, (known) => known.removed),
      resultRead: omitted === 0 && O.exists(stored, (known) => known.resultRead)
    })
  )
}

/**
 * What this page knows of the shared import after it read the import itself: it is there, and was confirmed this often.
 *
 * @category converting
 */
export const withOpening = (input: {
  readonly stored: O.Option<Handover>
  readonly importId: ImportId
  readonly opening: number
}): O.Option<Handover> => {
  const { importId, opening } = input
  return O.filter(input.stored, (known) => known.importId === importId).pipe(
    O.orElseSome(() => Handover.make({ importId, opening, omitted: 0, resultRead: false })),
    O.map((known) => Handover.make(Struct.assign(known, { opening: Num.max(known.opening, opening), removed: false })))
  )
}

/**
 * The access of a membership whose sending is paused. The draft stays readable, and editable only where nothing can be
 * sent because sharing is not offered.
 *
 * @category converting
 */
export const withPause = (access: Access): Access => ({
  ...access,
  paused: true,
  editable: access.editable && !access.sharing
})

/**
 * The access as it is once the worker says that sending is paused, before the page's own record says so.
 *
 * @category converting
 */
export const heldBack = (input: { readonly access: Access; readonly shared: O.Option<SharedDraft> }): Access =>
  O.exists(input.shared, ({ sharing }) => sharing.paused) ? withPause(input.access) : input.access

/**
 * What this browser knows of an import once the server said that it is gone: no Result of it counts as read, and none
 * can until the offline page finds the import again.
 *
 * @category converting
 */
export const asRemoved = (known: Handover): Handover =>
  Handover.make(Struct.assign(known, { removed: true, resultRead: false }))
