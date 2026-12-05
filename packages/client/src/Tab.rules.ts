/**
 * The names of a tab's two browser locks, built from its id. The one thing a reader must not break: the names keep
 * their bytes, `inventory-tab:<id>` and `inventory-taking:<id>`, since another tab (an older build among them) asks
 * for the same names to tell this one is gone.
 *
 * @packageDocumentation
 */

/**
 * The lock a tab holds for as long as it is open: another tab tells it is gone when nobody holds it.
 *
 * **Example** (Naming a browser lock for one import)
 *
 * ```ts
 * import { lockOf } from "@inventory/client/Tab.rules"
 *
 * lockOf("6f1c…") // => "inventory-tab:6f1c…"
 * ```
 *
 * @category converting
 */
export const lockOf = (tab: string): string => `inventory-tab:${tab}`

/**
 * The lock another tab holds (shared) while it takes up what the tab of this id kept, believing it gone. The tab takes
 * it whole, once, before its id is its own: a take-up that had begun is over by then, so what it kept is read by one of
 * the two, never both; and one that begins later finds the tab's own lock held.
 *
 * **Example** (Naming the take-back signal for one import)
 *
 * ```ts
 * import { takingOf } from "@inventory/client/Tab.rules"
 *
 * takingOf("6f1c…") // => "inventory-taking:6f1c…"
 * ```
 *
 * @category converting
 */
export const takingOf = (tab: string): string => `inventory-taking:${tab}`
