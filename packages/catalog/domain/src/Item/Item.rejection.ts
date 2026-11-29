/**
 * The rejection several commands of the item return.
 *
 * @packageDocumentation
 */

import * as Domain from "@alchemy.run/domain"

/**
 * **Details**
 *
 * A replace found no item stored under the key (never created, or removed by a take-back), or the key names another
 * organization, whatever the command. A restore or a removal of an item that is not stored is not refused: it is
 * accepted and answers `Kept`. Both are answered alike, and before any state is told, so nothing stored is told to whoever names a
 * key that is not theirs. Only the server sends an item's commands, so no person reads it and it carries no sentence.
 *
 * @category rejections
 * @since 0.0.0
 */
export class ItemNotFound extends Domain.Rejection(
  "ItemNotFound",
  {},
  { description: "No item is stored under this key in the sender's organization", httpApiStatus: 404 }
) {}
