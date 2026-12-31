/**
 * The words for a choice that is on its way to the shared import, and for a press that did nothing.
 *
 * @packageDocumentation
 */

import type { ChoiceDelivery } from "@inventory/catalog-domain/Delivery/values/ChoiceDelivery.value"
import type { DraftStanding } from "@inventory/catalog-domain/Draft/values/DraftStanding.value"
import type { KeptBecause } from "@inventory/catalog-local/Draft"
import type { Tone } from "@inventory/ui/StatusPill.component"

/**
 * How each delivery reads as a status, and in which tone.
 *
 * @category constants
 */
export const deliveryWords: Record<ChoiceDelivery["kind"], { readonly tone: Tone; readonly word: string }> = {
  Unsent: { tone: "Neutral", word: "Waiting to send" },
  Sent: { tone: "Warning", word: "Sent, not confirmed yet" },
  Cancelling: { tone: "Warning", word: "Undo not confirmed yet" },
  Accepted: { tone: "Success", word: "Reached the import" },
  TakeBackOwed: { tone: "Neutral", word: "Undo waiting to send" },
  TakeBackSent: { tone: "Warning", word: "Undo sent, not confirmed yet" },
  TakenBack: { tone: "Neutral", word: "Taken back" },
  Cancelled: { tone: "Neutral", word: "Undone, not in the import" },
  Refused: { tone: "Danger", word: "Refused" },
  Dropped: { tone: "Warning", word: "Came too late" }
}

/**
 * Why an import that is no longer open could not take a choice.
 *
 * @category constants
 */
export const closedWords: Record<DraftStanding, string> = {
  Open: "The import could not take this choice.",
  Imported: "The import was confirmed before this choice arrived.",
  TakenBack: "The import was confirmed and taken back before this choice arrived.",
  Removed: "The import was discarded before this choice arrived."
}

/**
 * Why an import that is no longer open could not take an undo. The choice under it had reached the import.
 *
 * @category constants
 */
export const closedUndoWords: Record<DraftStanding, string> = {
  Open: "Your choice reached the import. The import could not take your undo.",
  Imported: "Your choice reached the import. It was confirmed before your undo arrived.",
  TakenBack: "Your choice reached the import. It was confirmed and taken back before your undo arrived.",
  Removed: "Your choice reached the import. It was discarded before your undo arrived."
}

/**
 * Why a choice, or its undo, came too late. The record is the same for an import confirmed and one removed, so the
 * words name both.
 *
 * @category constants
 */
export const lateWords = {
  choice: "The import was confirmed or removed online before this choice arrived.",
  undo: "Your choice reached the import. It was confirmed or removed online before your undo arrived."
}

/**
 * Why a press changed nothing.
 *
 * @category constants
 */
export const keptWords: Record<KeptBecause, string> = {
  AlreadyShared: "This choice is already shared. Take it back in the online Review.",
  AlreadySo: "The import already read that way, so there is nothing to take back.",
  Uncertain: "The import has not confirmed a choice yet, so the copy stays on this device.",
  NotShared: "Only this device has the file, so the copy stays here.",
  Changed: "This file was changed in another tab, so the copy stays on this device."
}

/**
 * What the person reads when the server knows the upload's key from another file.
 *
 * @category constants
 */
export const uploadKeyReused =
  "This upload was already used for another file, so nothing was shared. Your work stays on this device."

/**
 * What the person reads above the file choice once the copy of a shared draft is gone.
 *
 * @category constants
 */
export const copyGoneNote =
  "The import was confirmed and its Result was read on this device, so the copy here is gone. You can choose another file."

/**
 * Why no second file can be chosen while a shared draft is on this device.
 *
 * @category constants
 */
export const nextFileNote =
  "You can choose another file here once this import is confirmed and its Result was read on this device."

/**
 * What the person reads once sharing is on, of a file they were told is never shared: they chose it while sharing was
 * off, or prepared this browser again at any time while it was off.
 *
 * @category constants
 */
export const chosenUnshared =
  "On this device only. Sharing was off when you chose this file or at a time you prepared this browser since, so it stays on this device."

/**
 * What the person reads of a file that stays private although nobody knows any more what was said when it was chosen.
 *
 * @category constants
 */
export const staysHere = "This file stays on this device only."

/**
 * Added to {@link chosenUnshared} and {@link staysHere} for a person who may choose a file. A viewer cannot prepare this browser again.
 *
 * @category constants
 */
export const howToShare =
  " To share the file, turn off offline access, which deletes this copy and its changes. Then prepare this browser and choose the file again."

/**
 * What the person reads while sharing is off, of a file they chose under the words that it will be shared.
 *
 * @category constants
 */
export const sharedOnceOn =
  "On this device only. Sharing is off now. This file is shared once sharing is on again and you are online."

/**
 * The same file while the person's access is paused: nothing is shared before they press Resume sharing.
 *
 * @category constants
 */
export const sharedOnceResumed =
  "On this device only. Sharing is off now. Your access changed, so this file is not shared by itself. Once sharing is on again and you may edit, press Resume sharing."

/**
 * What the person reads once the server said that the shared import is gone.
 *
 * @category constants
 */
export const importRemoved =
  "The shared import was removed online. This copy stays on this device until you turn off offline access or sign out."

/**
 * Added while a file that is never sent waits for the person's access.
 *
 * @category constants
 */
export const changesPaused = " Changes are paused because your access changed."

/**
 * What the person reads before choosing a file that will be shared.
 *
 * @category constants
 */
export const fileChoiceNote =
  "Colleagues who can see imports will see this one. It is shared by itself once you are online and your access is confirmed. Nothing is added to the inventory until someone confirms it in the online Review."

/**
 * What a browser may do with work that the server lacks, said on the Prepare screen and beside the file choice.
 *
 * @category constants
 */
export const chooseNote =
  "Your browser can clear work that was not shared, for example when the device runs out of space. Keep the original file."
