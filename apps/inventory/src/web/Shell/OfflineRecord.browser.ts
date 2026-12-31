/**
 * Whether this browser keeps anything of offline import. The ordinary app asks this before it loads any code for it.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"

import { sharedStorage } from "@beep/browser/Storage"

import { indexKey } from "@/Offline/Index.data"

/**
 * Whether the record of prepared memberships is there, readable or not. It is written before any private file is, so
 * without it there is nothing to count, lock or erase.
 *
 * **Gotchas**
 *
 * Another tab may prepare this browser while a page is open. Ask again at each use, and never keep the answer.
 *
 * @category predicates
 */
export const keepsOfflineRecord = (): boolean => O.isSome(sharedStorage.read(indexKey))
