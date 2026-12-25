/**
 * What the Review step follows of a confirm it did not press, or pressed before a reload. The one thing not to break: an
 * import the model holds confirmed is read again, so the person is taken to its Result and not left reviewing it.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"
import * as Atom from "effect/reactivity/Atom"

import { perKey } from "@beep/browser/PerKey"

import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { State } from "@inventory/catalog-domain/Import/Import.state"

import { importViewOf } from "../Import/ImportView.atoms.ts"
import { followStatus } from "../Import/Imports.atoms.ts"
import { confirmingOf } from "./ReviewConfirm.atoms.ts"

/**
 * Mounted by the Review step: once the import's status says it is confirmed, its view is asked again, and the answer
 * draws the Result step. A confirm this tab has out is left to its own answer.
 *
 * @category constructors
 */
export const followConfirmedOf = perKey((id: ImportId) =>
  Atom.setIdleTTL(
    Atom.readable((get) => {
      const registry = get.registry
      followStatus({
        get,
        id,
        seen: (state) => {
          if (!State.guards.Imported(state) || registry.get(confirmingOf(id))) return
          importViewOf(id).askAgain(registry, O.none())
        }
      })
    }),
    0
  )
)
