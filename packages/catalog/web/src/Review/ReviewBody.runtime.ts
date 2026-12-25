/**
 * The review's Import press through the registry: held back while a line waits (the person is taken to it), asked
 * again when the review and the import read different changes, and confirmed otherwise.
 *
 * @packageDocumentation
 */

import * as Duration from "effect/Duration"
import * as O from "effect/Option"
import type * as AtomRegistry from "effect/reactivity/AtomRegistry"

import { focusReturned } from "@beep/browser/Focus"

import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"

import { catalogRuntime } from "../Catalog.runtime.ts"
import { importViewOf } from "../Import/ImportView.atoms.ts"
import { importReviewOf } from "../Import/Imports.atoms.ts"
import { liveReviewReadyOf, liveReviewWaitingOf } from "./LiveReview.atoms.ts"

/** Takes the person to a line: where a press of Import stopped, or the next one once that is settled. */
const goThere = (found: O.Option<HTMLElement>): void => {
  if (O.isNone(found)) return
  const line = found.value
  const go = () => {
    line.focus({ preventScroll: true })
    line.scrollIntoView({ block: "nearest" })
  }
  go()
  // Pressed in the import's own confirm step, which gives the Import button its focus back once it has closed (after
  // this is drawn): that one move is taken back, so the person lands on the line.
  catalogRuntime().runFork(focusReturned({ marked: "data-import-button", move: go, within: Duration.seconds(1) }))
}

/**
 * Whether Import is held back because a line still waits; when it is, the person is taken to that line.
 *
 * @category programs
 */
export const importBlocked = (input: {
  readonly registry: AtomRegistry.AtomRegistry
  readonly id: ImportId
}): boolean => {
  if (input.registry.get(liveReviewWaitingOf(input.id)) === 0) return false
  goThere(O.fromNullOr(document.querySelector<HTMLElement>(`[data-review-waiting="${CSS.escape(input.id)}"]`)))
  return true
}

/**
 * Confirms the review when it is ready with nothing waiting and reads the change the import's press names; otherwise
 * asks for the import again.
 *
 * @category programs
 */
export const commitReview = (input: {
  readonly registry: AtomRegistry.AtomRegistry
  readonly id: ImportId
  readonly pressConfirm: () => void
}): void => {
  const { registry, id } = input
  if (!registry.get(liveReviewReadyOf(id)) || registry.get(liveReviewWaitingOf(id)) > 0) return
  // The confirm names the read's own press. A refusal is placed by change, then revision (what the held-back press waits
  // for): the change is the read's and the revision the import's view's, so it goes only once that view has reached the
  // read's place; the view's press is read here for nothing else.
  const aligned = O.all({
    read: importReviewOf(id).peek(registry),
    press: O.flatMap(importViewOf(id).peek(registry), (view) => view.press)
  })
  if (O.exists(aligned, ({ read, press }) => read.place.change === press.seen)) return input.pressConfirm()
  importViewOf(id).askAgain(registry, O.none())
}
