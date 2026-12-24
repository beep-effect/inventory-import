/**
 * What tells an open Items page that its organization's items changed under it: the count of imports and take-backs
 * that finished (`ItemsSettled`), followed live. Whoever made the import, in whichever tab, the page asks for its rows
 * and its filters' values once more for each one that finished. The rule this file protects: the page asks again only
 * when the count is another than the last one it saw, so a watch opened again after a lost connection asks once for
 * all it missed, and not at all when it missed nothing.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as Stream from "effect/Stream"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import * as Atom from "effect/reactivity/Atom"
import type * as AtomRegistry from "effect/reactivity/AtomRegistry"

import type { ImportView } from "@inventory/catalog-contract/Import/Import.read"
import { invalidate } from "@inventory/client/Api.runtime"
import { keptOfMember, member } from "@inventory/client/Member.atoms"
import type { OrganizationId } from "@inventory/kernel/Ids"

import { catalogKeys } from "../Catalog.data.ts"
import { catalogModel } from "../Catalog.runtime.ts"
import { askedWhenRefused } from "../Import/ReaderRefused.runtime.ts"

/** How many imports and take-backs have finished with an organization's items; 0 before its first. */
const settledCountOf = catalogModel.watched((client, organizationId: OrganizationId) =>
  client.ItemsSettled.watch(organizationId).pipe(
    askedWhenRefused,
    Stream.map(({ state }) => (P.isNull(state) ? 0 : state.settled))
  )
)

/** The count the page's rows were last asked for at: none until the page is told one. */
const lastSeen = keptOfMember(() => O.none<number>())

/** The organization whose items are on screen: the same one while its member's session is only asked again. */
const organizationShown = Atom.map(
  member,
  O.map((signedIn) => signedIn.organizationId)
)

/**
 * Follows the organization's finished imports and take-backs while the Items page is open, and asks for the page's
 * rows and its filters' values once more for each. The page mounts it; it holds no value.
 *
 * **Details**
 *
 * The first count a page is told is where it starts from, and asks nothing: its rows are being read already. It
 * remembers the count while the person is on another page, so an import that finished meanwhile is asked for when they
 * come back.
 *
 * **Gotchas**
 *
 * An import that finishes between a page's very first read and the first count it is told is part of that first count,
 * so nothing asks for it. `expectItemsSettled` closes that gap for an import made in this tab.
 *
 * @category constants
 */
export const itemsSettledFollowed: Atom.Atom<void> = Atom.readable((get) => {
  O.map(get(organizationShown), (organizationId) =>
    get.subscribe(
      settledCountOf(organizationId),
      (read) => {
        read.pipe(
          AsyncResult.value,
          O.map((settled) => {
            const before = get.registry.get(lastSeen)
            get.registry.set(lastSeen, O.some(settled))
            if (O.exists(before, (count) => count !== settled))
              invalidate([...catalogKeys.items, ...catalogKeys.itemFacets])
          })
        )
      },
      { immediate: true }
    )
  )
})

/**
 * After a confirm or a take-back made in this tab: an Items page that was not told a count yet asks for its rows once
 * more at the first one it is told, since that count may already hold this import.
 *
 * **Details**
 *
 * The person can open the Items page while the import's items are still being written. Its first read then shows part
 * of them, and the last may be written before the first count arrives. A page that saw a count already needs nothing:
 * the next one differs.
 *
 * **Gotchas**
 *
 * An import staged before the model is never counted, and needs nothing: its items were written with the confirm.
 *
 * @category programs
 */
export const expectItemsSettled = (input: {
  readonly registry: AtomRegistry.AtomRegistry
  readonly view: ImportView
}): void => {
  const { registry, view } = input
  if (view.legacyReview || O.isSome(registry.get(lastSeen))) return
  registry.set(lastSeen, O.some(0))
}
