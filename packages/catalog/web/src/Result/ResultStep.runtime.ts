/**
 * The Result step's two presses through the registry: open the review again, and take the import back. A refused
 * take-back asks for the import and its live state again, so a retry reads fresh numbers.
 *
 * @packageDocumentation
 */

import type * as Cause from "effect/Cause"
import * as Exit from "effect/Exit"
import * as O from "effect/Option"
import type * as AtomRegistry from "effect/reactivity/AtomRegistry"

import type { WordsShape } from "@beep/locale/Words"

import type { ImportView } from "@inventory/catalog-contract/Import/Import.read"
import { invalidate, press } from "@inventory/client/Api.runtime"
import { toastCause } from "@inventory/client/Toast.browser"
import { navigate } from "@inventory/ui/Route.browser"
import { toast } from "@inventory/ui/components/toast"

import { catalogKeys } from "../Catalog.data.ts"
import { importAddress } from "../Import/ImportAddress.rules.ts"
import { importRefusalFor } from "../Import/ImportWords.rules.ts"
import { reopenImport, takeBackImport } from "../Import/Imports.atoms.ts"
import { chosenFilterOf, refreshTakeBackStatus, takeBackAvailabilityOf } from "./ResultStep.atoms.ts"
import { filterAfterTakeBack, tookBackSentence } from "./ResultStep.rules.ts"

/**
 * The registry the press goes through, the import it is about, and the reader's words for a refusal.
 *
 * @category models
 */
type Pressed = {
  readonly registry: AtomRegistry.AtomRegistry
  readonly view: ImportView
  readonly reader: WordsShape
}

/**
 * Opens the review of a confirmed or taken-back import again, and goes to it once the server reopened it.
 *
 * @category programs
 */
export const reopenResult = (input: Pressed): void =>
  press({
    registry: input.registry,
    write: reopenImport,
    value: input.view.id,
    ended: (exit) =>
      Exit.match(exit, {
        onSuccess: (reopened) => navigate(importAddress(reopened.id, "review"), { replace: false }),
        onFailure: (cause) =>
          toastCause(cause, { lead: O.none(), reader: input.reader, refusal: importRefusalFor(input.reader) })
      })
  })

const refused = (input: Pressed & { readonly cause: Cause.Cause<unknown> }): void => {
  const { view, reader } = input
  toastCause(input.cause, { lead: O.none(), reader, refusal: importRefusalFor(reader) })
  invalidate(catalogKeys.import(view.id))
  input.registry.set(refreshTakeBackStatus, view.id)
}

/**
 * Takes the import back when Take back is offered and ready; says what it took back and shows the rows taken
 * back, or says that it is being taken back. It says nothing where another press had already taken the import back.
 *
 * @category programs
 */
export const takeBackResult = (input: Pressed & { readonly offered: boolean }): void => {
  const { registry, view } = input
  if (!input.offered || registry.get(takeBackAvailabilityOf(view.id)) !== "Ready") return
  press({
    registry,
    write: takeBackImport,
    value: view,
    ended: (exit) =>
      Exit.match(exit, {
        onFailure: (cause) => refused({ ...input, cause }),
        onSuccess: (done) => {
          O.match(tookBackSentence(done), { onNone: () => undefined, onSome: (said) => toast.success(said) })
          registry.set(chosenFilterOf(view.id), filterAfterTakeBack(done))
        }
      })
  })
}
