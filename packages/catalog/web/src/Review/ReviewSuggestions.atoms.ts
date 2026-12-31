/**
 * What the Review step holds of an import's suggestion passes: that this page asked for one and has not seen it end,
 * and the follower that, when the import's status shows a pass has ended, keeps what it did and asks again for what
 * it stored. The rule this file protects: the suggestions are read only after the import says their pass ended, so the
 * screen never shows "done" over a list that is still being written.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"
import * as Struct from "effect/Struct"
import * as Atom from "effect/reactivity/Atom"

import { perKey } from "@beep/browser/PerKey"

import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { invalidate } from "@inventory/client/Api.runtime"

import { catalogKeys } from "../Catalog.data.ts"
import { suggestionPassOf } from "../Import/Imports.atoms.ts"
import { reviewLocalOf } from "./ReviewDraft.atoms.ts"
import { ReviewLocal } from "./values/ReviewLocal.value.ts"

/**
 * Whether this page pressed Suggest fixes and has not yet seen that pass end: the button stays busy from the press,
 * before the import's status has shown the pass running.
 *
 * @category constructors
 */
export const passAskedOf = perKey((_id: ImportId) => Atom.make(false))

/**
 * Follows one import's suggestion passes while the Review step is shown. When a pass ends, whoever asked for it, what
 * it did is kept for the line under the buttons, the model's read of the import and the import's view are asked
 * again (the suggestions are stored before the pass ends), and the audit trail with them.
 *
 * **Details**
 *
 * A pass is told ended by the count of passes asked for, not by seeing it run: a watch that shows only the state after
 * a quick pass still shows one more pass asked for than before, and none running.
 *
 * @category constructors
 */
export const followSuggestionPassOf = perKey((id: ImportId) =>
  Atom.setIdleTTL(
    Atom.readable((get) => {
      let ended = O.none<number>()
      get.subscribe(
        suggestionPassOf(id),
        (shown) => {
          O.map(shown, (pass) => {
            const before = ended
            const now = pass.running ? pass.asked - 1 : pass.asked
            ended = O.some(now)
            if (!O.exists(before, (count) => count < now)) return
            get.registry.set(passAskedOf(id), false)
            get.registry.set(
              reviewLocalOf(id),
              ReviewLocal.make(Struct.assign(get.registry.get(reviewLocalOf(id)), { suggested: pass.last }))
            )
            // The review is registered under the import's keys: this asks for it, once.
            invalidate([...catalogKeys.import(id), ...catalogKeys.activity])
          })
        },
        { immediate: true }
      )
    }),
    0
  )
)
