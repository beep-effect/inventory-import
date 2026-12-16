/**
 * The words an admin reads when a people act in an organization the access model holds was recorded, and the list
 * did not show it within the model's ten seconds: the act stands, and the list follows in a moment.
 *
 * **Details**
 *
 * decision: 2026-12-16-a-recorded-people-act-says-so-when-the-list-is-behind
 *
 * @packageDocumentation
 */

import type { Role } from "@inventory/kernel/Role"
import { roleWithArticle } from "@inventory/kernel/Role"
import type { DisplayName, Sentence } from "@inventory/kernel/Text"

/** What the list will show: the same last words for each act. */
const listFollows = "The list will show the change in a moment."

/**
 * An add recorded before the list showed it.
 *
 * **Example** (Tom was added, the list behind)
 *
 * ```ts
 * import { addedBeforeTheList } from "@inventory/access-domain/People/ListBehind.rules"
 *
 * addedBeforeTheList("Tom Becker")
 * // => "Tom Becker was added. The list will show the change in a moment."
 * ```
 *
 * @category formatting
 */
export const addedBeforeTheList = (name: DisplayName): Sentence => `${name} was added. ${listFollows}`

/**
 * A change of role recorded before the list showed it.
 *
 * **Example** (Tom made an editor, the list behind)
 *
 * ```ts
 * import { roleChangedBeforeTheList } from "@inventory/access-domain/People/ListBehind.rules"
 *
 * roleChangedBeforeTheList({ name: "Tom Becker", role: "editor" })
 * // => "Tom Becker was made an editor. The list will show the change in a moment."
 * ```
 *
 * @see {@link roleWithArticle} for how the new role is phrased in the message
 * @category formatting
 */
export const roleChangedBeforeTheList = (change: { readonly name: DisplayName; readonly role: Role }): Sentence =>
  `${change.name} was made ${roleWithArticle(change.role)}. ${listFollows}`

/**
 * A removal recorded before the list showed it.
 *
 * **Example** (Tom removed, the list behind)
 *
 * ```ts
 * import { removedBeforeTheList } from "@inventory/access-domain/People/ListBehind.rules"
 *
 * removedBeforeTheList("Tom Becker")
 * // => "Tom Becker was removed. The list will show the change in a moment."
 * ```
 *
 * @category formatting
 */
export const removedBeforeTheList = (name: DisplayName): Sentence => `${name} was removed. ${listFollows}`
