/**
 * What the page works out from the record of a shared draft.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"

import { confirmBlock } from "@inventory/catalog-domain/Delivery/ChoiceDelivery.rules"
import type { SharedDraft } from "@inventory/catalog-domain/Delivery/values/SharedDraft.value"

import type { Access } from "./Permission.browser.ts"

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
