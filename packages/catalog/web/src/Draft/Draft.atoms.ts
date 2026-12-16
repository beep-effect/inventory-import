/**
 * What this browser keeps of one import's review besides the catalog's: rows kept waiting by a page from before the
 * review was the catalog's model (read, named and let go, never written anew), the entries still to send, the review
 * acts each tab queued, and the take-backs of a match each member dismissed. What reads them through the registry is
 * `Draft.runtime.ts`.
 *
 * @packageDocumentation
 */

import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Atom from "effect/reactivity/Atom"

import { perKey } from "@beep/browser/PerKey"

import { kept } from "@inventory/review/Kept/Kept.atoms"

import type { ReviewActEntry } from "./values/ReviewActEntry.value.ts"
import { StoredWaiting } from "./values/StoredWaiting.value.ts"

/**
 * One import's waiting rows for one member, by one tab, kept in this browser under that key: none is no entry.
 *
 * @category constructors
 */
export const waitingAtOf = perKey((key: string) =>
  kept({ key, schema: StoredWaiting, defaultValue: (): StoredWaiting => O.none() })
)

/**
 * The take-backs of a match one member dismissed for one import, by key, kept in this browser: none is no entry. An
 * older page kept the list bare; it is read the same.
 *
 * @category constructors
 */
export const takeBackDismissalsOf = perKey((key: string) =>
  kept({
    key,
    schema: S.String.pipe(S.Array, S.OptionFromNullOr),
    defaultValue: (): O.Option<ReadonlyArray<string>> => O.none()
  })
)

/**
 * The entries with rows still to be sent in this tab, whoever they belong to (a switch of organization leaves the other
 * one's rows waiting here): counted as they are kept, and as they are found at page start.
 *
 * @category constants
 */
export const entriesToSend = Atom.make(HashSet.empty<string>()).pipe(Atom.keepAlive)

/**
 * One tab's current command queue, including decisions storage refused to keep.
 * @category constructors
 */
export const tabQueueOf = perKey((_key: string) =>
  Atom.make<O.Option<ReadonlyArray<ReviewActEntry>>>(O.none()).pipe(Atom.keepAlive)
)
