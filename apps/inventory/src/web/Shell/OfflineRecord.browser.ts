/**
 * Whether this browser keeps anything of offline import. The ordinary app asks this before it loads any code for it.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"

import { sharedStorage, storageText } from "@beep/browser/Storage"

import { indexKey } from "@/Offline/Index.data"

/** The record's text, or no record. None where the browser refused to say. */
const recordRead = () => sharedStorage.attempt(storageText(indexKey))

/**
 * Whether the record of prepared memberships is there, readable or not. It is written before any private file is, so
 * without it there is nothing to count, lock or erase.
 *
 * **Details**
 *
 * A browser that refuses the read answers no. That is right for work that needs the record, and wrong for a sign-out,
 * which asks {@link mayKeepOfflineRecord}.
 *
 * **Gotchas**
 *
 * Another tab may prepare this browser while a page is open. Ask again at each use, and never keep the answer.
 *
 * @category predicates
 */
export const keepsOfflineRecord = (): boolean => recordRead().pipe(O.flatten, O.isSome)

/**
 * Whether files of offline import may be here: the record is there, or the browser refused to say. Only a read that
 * found no record proves that nothing is kept.
 *
 * @category predicates
 */
export const mayKeepOfflineRecord = (): boolean => O.match(recordRead(), { onNone: () => true, onSome: O.isSome })
