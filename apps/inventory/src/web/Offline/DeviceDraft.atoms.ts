/**
 * Follows this browser's offline workspace while its shared draft is open as an import in the online app.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import * as Atom from "effect/reactivity/Atom"

import { perKey } from "@beep/browser/PerKey"

import { ImportEvent } from "@inventory/catalog-contract/Import/values/ImportEvent.value"
import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { stepInAddress } from "@inventory/catalog-web/Import/ImportAddress.rules"
import { importPageViewOf } from "@inventory/catalog-web/Import/ImportView.atoms"
import { shownResultOf } from "@inventory/catalog-web/Result/ResultRead.atoms"
import { deviceChoices } from "@inventory/catalog-web/Review/DeviceChoices.atoms"
import { memberKey } from "@inventory/client/Member.atoms"
import { location } from "@inventory/ui/Route.atoms"

import { deviceDraft, noteImport } from "./Handover.browser.ts"
import { indexKey } from "./Index.data.ts"

/** Another tab wrote the index, counted. */
const indexWrites = Atom.make((get) => {
  const onStorage = (event: StorageEvent) => {
    if (event.key === indexKey || P.isNull(event.key))
      get.setSelf(O.match(get.self<number>(), { onNone: () => 1, onSome: (seen) => seen + 1 }))
  }
  window.addEventListener("storage", onStorage)
  get.addFinalizer(() => window.removeEventListener("storage", onStorage))
  return 0
})

/** How often the import was confirmed, and whether its stored Result is the step on screen. */
const importReadOf = perKey((id: ImportId) =>
  Atom.readable((get) => {
    const opening = get(importPageViewOf(id)).pipe(
      AsyncResult.value,
      O.map(({ history }) => A.countBy(history, ImportEvent.guards.Confirmed))
    )
    const onResult = O.contains(stepInAddress(get(location).params), "result")
    return { opening, resultShown: onResult && O.isSome(get(shownResultOf(id))) }
  })
)

/**
 * Tells the offline workspace what was read of the import, then reads which of its choices the import lacks. A browser
 * that cannot say so holds nothing back: the import's own review still stands.
 *
 * @category constructors
 */
export const followDeviceDraftOf = perKey((importId: ImportId) =>
  Atom.make(
    Effect.fnUntraced(function* (get: Atom.AtomContext): Effect.fn.Return<void> {
      get(indexWrites)
      const { opening, resultShown } = get(importReadOf(importId))
      const who = get(memberKey)
      if (O.isNone(who)) return get.registry.set(deviceChoices, O.none())
      const member = who.value
      const noting = O.match(opening, {
        onNone: () => Effect.void,
        onSome: (seen) => noteImport({ member, importId, opening: seen, resultShown })
      })
      const found = yield* noting.pipe(Effect.andThen(deviceDraft({ member, importId })), Effect.orElseSucceed(O.none))
      get.registry.set(deviceChoices, found)
    })
  )
)
