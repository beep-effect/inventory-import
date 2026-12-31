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
import { deviceWaitingOf } from "./DeviceChoices.atoms.ts"
import { actOnItsWayOf, liveReviewReadyOf, liveReviewUnsavedOf, liveReviewWaitingOf } from "./LiveReview.atoms.ts"
import { holdUntilRead } from "./ReviewConfirm.atoms.ts"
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
 * Whether Import is held back because a decision of this tab is not saved yet, or is saved and not in the review on
 * screen yet. When it is, the person reads why, and is taken to the first notice above the review that settles one; one
 * still being saved has none.
 *
 * @category programs
 */
export const importBlocked = (input: {
  readonly registry: AtomRegistry.AtomRegistry
  readonly id: ImportId
}): boolean => {
  const { registry, id } = input
  const count = registry.get(deviceWaitingOf(id))
  const undecided = registry.get(liveReviewWaitingOf(id)) > 0
  if (!undecided && count === 0) return false
  const words = registry.get(readerWording)
  const c = ReviewScreen.cases
  const own = () => {
    // Every decision is saved: what Import waits for is the review that shows them.
    if (!registry.get(liveReviewUnsavedOf(id))) return c.HeldBehind.make({})
    return (registry.get(actOnItsWayOf(id)) ? c.ImportWaitsForSaving : c.ImportWaitsForUnsaved).make({})
  }
  void toast.error(words.say(ReviewNotice.cases.NoneImported.make({}), reviewNotices), {
    description: words.say(undecided ? own() : c.ImportWaitsForDevice.make({ count }), reviewScreen)
  })
  const line = undecided ? "data-review-waiting" : "data-device-choices"
  goThere(O.fromNullOr(document.querySelector<HTMLElement>(`[${line}="${CSS.escape(id)}"]`)))
  return true
}

/**
 * Confirms the review when it is ready with nothing waiting and reads the change the import's press names. Where the
 * two read different changes nothing is sent, and the screen says so while the import is asked for again.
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
  if (registry.get(deviceWaitingOf(id)) > 0) return
  // The confirm names the read's own press. It goes only once the import's view has reached the read's place, so all the
  // page shows is of one change; the view's press is read here for nothing else.
  const aligned = O.all({
    read: importReviewOf(id).peek(registry),
    press: O.flatMap(importViewOf(id).peek(registry), (view) => view.press)
  })
  if (O.exists(aligned, ({ read, press }) => read.place.change === press.seen)) return input.pressConfirm()
  holdUntilRead({ registry, id })
}
