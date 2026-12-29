/**
 * The review's Import press through the registry: held back while a decision of this tab is not saved (the person is
 * told so and taken to it), asked again when the review and the import read different changes, and confirmed otherwise.
 *
 * @packageDocumentation
 */

import * as Duration from "effect/Duration"
import * as O from "effect/Option"
import type * as AtomRegistry from "effect/reactivity/AtomRegistry"

import { focusReturned } from "@beep/browser/Focus"

import { ReviewNotice, reviewNotices } from "@inventory/catalog-contract/Import/ReviewNotice.catalog"
import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { readerWording } from "@inventory/client/Reader.atoms"
import { toast } from "@inventory/ui/components/toast"

import { catalogRuntime } from "../Catalog.runtime.ts"
import { importViewOf } from "../Import/ImportView.atoms.ts"
import { importReviewOf } from "../Import/Imports.atoms.ts"
import { actOnItsWayOf, liveReviewReadyOf, liveReviewWaitingOf } from "./LiveReview.atoms.ts"
import { ReviewScreen, reviewScreen } from "./ReviewScreen.catalog.ts"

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
 * Whether Import is held back because a decision of this tab is not saved yet. When it is, the person reads why, and
 * is taken to the first notice above the review that settles one; one still being saved has none.
 *
 * @category programs
 */
export const importBlocked = (input: {
  readonly registry: AtomRegistry.AtomRegistry
  readonly id: ImportId
}): boolean => {
  if (input.registry.get(liveReviewWaitingOf(input.id)) === 0) return false
  const words = input.registry.get(readerWording)
  const c = ReviewScreen.cases
  void toast.error(words.say(ReviewNotice.cases.NoneImported.make({}), reviewNotices), {
    description: words.say(
      (input.registry.get(actOnItsWayOf(input.id)) ? c.ImportWaitsForSaving : c.ImportWaitsForUnsaved).make({}),
      reviewScreen
    )
  })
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
  // The confirm names the read's own press. It goes only once the import's view has reached the read's place, so all the
  // page shows is of one change; the view's press is read here for nothing else.
  const aligned = O.all({
    read: importReviewOf(id).peek(registry),
    press: O.flatMap(importViewOf(id).peek(registry), (view) => view.press)
  })
  if (O.exists(aligned, ({ read, press }) => read.place.change === press.seen)) return input.pressConfirm()
  importViewOf(id).askAgain(registry, O.none())
}
