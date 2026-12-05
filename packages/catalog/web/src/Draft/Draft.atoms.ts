/**
 * Where one import's draft is held in the tab, and what of it this browser keeps: the machine's state
 * (`Draft.state.ts`), one per import; the member it belongs to; the person's waiting rows, kept under the key of
 * whoever decided them; the keys this page has read and the entries it has still to send; and the take-backs of a match
 * each member dismissed. What reads and writes them through the registry is `Draft.runtime.ts`.
 *
 * @packageDocumentation
 */

import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Atom from "effect/reactivity/Atom"

import { perKey } from "@beep/browser/PerKey"

import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { kept } from "@inventory/review/Kept/Kept.atoms"

import * as DraftState from "./Draft.state.ts"
import type { MemberRef } from "./values/MemberRef.value.ts"
import type { ReviewActEntry } from "./values/ReviewActEntry.value.ts"
import { StoredWaiting } from "./values/StoredWaiting.value.ts"

/**
 * One import's draft: what this tab holds of the server's decisions and what the person changed here that the server
 * has not confirmed. Kept for as long as the page lives, because a save that is out, or one waiting for "Save again",
 * is the person's work whether or not the Review step is drawn; the machine empties it when the step has left and the
 * server has everything, and when the import is confirmed or removed.
 *
 * @category constructors
 */
export const draftOf = perKey((_id: ImportId) => Atom.keepAlive(Atom.make<DraftState.State>(DraftState.initial)))

/**
 * The member one import's draft belongs to: whoever was signed in when the step opened, a row was decided or a held
 * one settled, rows were taken up. None while the draft holds nothing of anyone's that the server has not.
 *
 * @category constructors
 */
export const draftOwnerOf = perKey((_id: ImportId) => Atom.make<O.Option<MemberRef>>(O.none()).pipe(Atom.keepAlive))

/**
 * One import's waiting rows for one member, by one tab, kept in this browser under that key: none is no entry.
 *
 * @category constructors
 */
export const waitingAtOf = perKey((key: string) =>
  kept({ key, schema: StoredWaiting, defaultValue: (): StoredWaiting => O.none() })
)

/**
 * The keys of the waiting rows this page has read into the draft it holds: only those are ever written by
 * `keepWaiting`. A draft whose entry was not read yet (the step opened before this tab's id was its own, or the draft
 * is another member's now) holds none of what the entry keeps, and writing it there would erase the rows kept before a
 * reload: such an entry is read into the draft first (`unreadKept`).
 *
 * @category getters
 */
export const keysRead = Atom.make(HashSet.empty<string>()).pipe(Atom.keepAlive)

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
 * @category getters
 */
export const entriesToSend = Atom.make(HashSet.empty<string>()).pipe(Atom.keepAlive)

/**
 * One tab's current command queue, including decisions storage refused to keep.
 * @category constructors
 */
export const tabQueueOf = perKey((_key: string) =>
  Atom.make<O.Option<ReadonlyArray<ReviewActEntry>>>(O.none()).pipe(Atom.keepAlive)
)
