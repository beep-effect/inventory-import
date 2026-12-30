/**
 * What the offline page says once the shared import was confirmed: its stored Result, the choices of this device that it
 * lacks, and what became of the copy here.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Filter from "effect/Filter"
import * as O from "effect/Option"

import type { ImportView } from "@inventory/catalog-contract/Import/Import.read"
import { ImportEvent } from "@inventory/catalog-contract/Import/values/ImportEvent.value"
import type { ImportResult } from "@inventory/catalog-contract/Import/values/ImportResult.value"
import { ImportStatus } from "@inventory/catalog-contract/Import/values/ImportStatus.value"
import { ChoiceDelivery } from "@inventory/catalog-domain/Delivery/values/ChoiceDelivery.value"
import { HoldReason } from "@inventory/catalog-domain/Delivery/values/ChoiceHold.value"
import type { SharedChoice, SharedDraft } from "@inventory/catalog-domain/Delivery/values/SharedDraft.value"
import { plural } from "@inventory/catalog-domain/Words.rules"
import type { Draft } from "@inventory/catalog-local/Draft"

import { choiceLabel, refusalSentence } from "./SharedWords.rules.ts"

/**
 * A choice of this device that the confirmed import lacks, and why.
 *
 * @category models
 */
export interface OmittedLine {
  readonly id: SharedChoice["id"]
  readonly label: string
  readonly reason: string
}

/**
 * The stored Result of the shared import as this page read it.
 *
 * @category models
 */
export interface Outcome {
  readonly view: ImportView
  readonly result: ImportResult
  readonly omitted: ReadonlyArray<OmittedLine>
  /** Whether the copy on this device is gone. */
  readonly gone: boolean
}

const undoTooLate = "This choice reached the import. Your undo did not reach it before the confirm."

const omittedBecause = ChoiceDelivery.match({
  Unsent: ({ held }) =>
    O.some(
      // Read back only after the confirm, a choice is held because the import is closed: nobody was asked about it.
      O.exists(held, ({ why }) => !HoldReason.guards.ImportClosed(why))
        ? "It was waiting for your decision when the import was confirmed."
        : "It was not sent before the import was confirmed."
    ),
  Sent: () => O.some("The import has not answered it yet."),
  Cancelling: () => O.some("The import has not answered your undo yet."),
  Accepted: O.none<string>,
  TakeBackOwed: () => O.some(undoTooLate),
  TakeBackSent: () => O.some("This choice reached the import. Your undo has no answer yet."),
  TakenBack: O.none<string>,
  Cancelled: O.none<string>,
  Refused: ({ reason }) => O.some(`The import refused it. ${refusalSentence(reason)}`),
  Dropped: ({ recorded }) => O.some(O.isSome(recorded) ? undoTooLate : "It came after the import was confirmed.")
})

/**
 * The choices of this device that the import lacks, in the order they were made.
 *
 * @category converting
 */
export const omittedLines = ({
  draft,
  shared
}: {
  readonly draft: Draft
  readonly shared: SharedDraft
}): ReadonlyArray<OmittedLine> =>
  A.filterMap(
    shared.choices,
    Filter.fromPredicateOption((choice: SharedChoice) =>
      O.map(omittedBecause(choice.delivery), (reason) => ({
        id: choice.id,
        label: choiceLabel({ draft, choice }),
        reason
      }))
    )
  )

/**
 * The stored Result of a confirmed import, or none while it is open, taken back or still being written.
 *
 * @category getters
 */
export const storedResult = (view: ImportView): O.Option<ImportResult> =>
  O.filter(view.result, () => ImportStatus.is.Imported(view.status))

/**
 * Whether the import was confirmed and its Result is not stored yet.
 *
 * @category predicates
 */
export const isBeingWritten = (view: ImportView): boolean =>
  ImportStatus.is.Imported(view.status) && O.isNone(view.result)

/**
 * How often the import has been confirmed.
 *
 * @category getters
 */
export const confirmsOf = (view: ImportView): number => A.countBy(view.history, ImportEvent.guards.Confirmed)

/**
 * The sentence above the choices the import lacks, or that there are none.
 *
 * @category formatting
 */
export const omittedSentence = (omitted: Outcome["omitted"]): string =>
  A.isReadonlyArrayEmpty(omitted)
    ? "No choice made on this device came too late."
    : `This import lacks ${plural(omitted.length, "choice or undo", "choices or undos")} made on this device:`

/**
 * What became of the copy on this device, and why it stays where it does.
 *
 * @category formatting
 */
export const copySentence = (input: {
  readonly gone: boolean
  readonly editable: boolean
  readonly uncertain: boolean
}): string => {
  if (input.gone) return "The copy on this device is gone. You can choose another file."
  if (!input.editable) return "The copy stays on this device while your access is read only."
  return input.uncertain
    ? "The copy stays on this device until the import has answered every choice."
    : "The copy on this device goes now that its Result was read here."
}
