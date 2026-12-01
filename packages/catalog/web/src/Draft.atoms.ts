/**
 * Where one import's draft is held in the tab, and what of it this browser keeps: the machine's state
 * (`Draft.state.ts`), one per import; the member it belongs to; the person's waiting rows, kept under the key of
 * whoever decided them; and the question the browser asks before the page is left while rows wait. A file of its own so
 * that what removes an import can empty its draft and erase its kept rows without knowing how the Review step runs it.
 *
 * The one thing not to break: rows are kept, cleared and sent only under the member who decided them, whoever is signed
 * in when the server answers (a switch of organization, or someone else signing in on this page, can fall between the
 * two; Benjamin, 2026-11-20, G3); and under the tab that decided them ("Each tab keeps its own", G4): a tab keeps and
 * sends only its own, takes up rows only from a tab that is gone, and never writes over or erases another tab's entry.
 * Nothing here is a module-level variable a screen depends on: the tab, the owner and the counts are atoms.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as Eq from "effect/Equal"
import { dual, pipe } from "effect/Function"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as Atom from "effect/reactivity/Atom"
import type * as AtomRegistry from "effect/reactivity/AtomRegistry"

import { ImportNotFound } from "@inventory/catalog-contract/Import/Import.rejection"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { nextMicrotask, perKey } from "@inventory/client/Api"
import type { LockRefused } from "@inventory/client/Locks"
import { heldLocks, holdLock } from "@inventory/client/Locks"
import { member } from "@inventory/client/MemberAtoms"
import { browserWindow, sharedStorage, storageText } from "@inventory/client/Storage"
import { browserLocks, lockOf, takingOf, thisTab } from "@inventory/client/TabAtoms"
import { kept } from "@inventory/review/Kept"
import { progressKey } from "@inventory/review/SavedProgress"
import { leavingApp } from "@inventory/ui/Route"

import { call, catalogRuntime } from "./Catalog.runtime.ts"
import type { Draft, Named, Waiting } from "./Draft.state.ts"
import { emptyDraft, startAgain } from "./Draft.state.ts"
import { leaveRemoved, leaveTakenUp } from "./Notices/Notices.runtime.ts"
import { decisionsIn, eachOnce } from "./internal/draftNaming.ts"
import { waiting } from "./internal/draftSends.ts"
import { tabHasReviewActs } from "./internal/reviewActStorage.ts"
import { StoredWaiting, fileNameOf, storedFromText, toStored, toWaiting } from "./internal/storedWaiting.ts"

/**
 * One import's draft: what this tab holds of the server's decisions and what the person changed here that the server
 * has not confirmed. Kept for as long as the page lives, because a save that is out, or one waiting for "Save again",
 * is the person's work whether or not the Review step is drawn; the machine empties it when the step has left and the
 * server has everything, and when the import is confirmed or removed.
 */
export const draftOf = perKey((_id: ImportId) => Atom.keepAlive(Atom.make<Draft>(emptyDraft)))

/** A member as the draft knows whom its rows belong to. */
export interface Owner {
  readonly organizationId: string
  readonly id: string
}

const sameMember: {
  (one: Owner, other: Owner): boolean
  (other: Owner): (one: Owner) => boolean
} = dual(2, (one: Owner, other: Owner): boolean => one.id === other.id && one.organizationId === other.organizationId)

/**
 * The member one import's draft belongs to: whoever was signed in when the step opened, a row was decided or a held
 * one settled, rows were taken up. None while the draft holds nothing of anyone's that the server has not.
 */
const draftOwner = perKey((_id: ImportId) => Atom.make<O.Option<Owner>>(O.none()).pipe(Atom.keepAlive))

/** One import's draft in one registry: what the helpers below look at. */
interface DraftIn {
  readonly registry: AtomRegistry.AtomRegistry
  readonly id: ImportId
}

/** True when the draft in memory belongs to another member than the one signed in now. */
export const ownedByAnother = ({ id, registry }: DraftIn): boolean =>
  O.exists(registry.get(draftOwner(id)), (owner) =>
    O.exists(registry.get(member), (actor) => !sameMember(owner, actor))
  )

/** The member one import's draft belongs to now: none while it holds nothing of anyone's the server has not. */
export const ownerOf = ({ id, registry }: DraftIn): O.Option<Owner> => registry.get(draftOwner(id))

/**
 * True while `owner` is the member signed in: only then are the rows that member decided sent or confirmed. Rows that
 * waited after a save refused for nobody signed in go only once that member is signed in again, never as whoever
 * signs in next (Benjamin, 2026-11-20, G3). Rows nobody was known to be signed in for when they were decided belong to
 * nobody, and are compared with nobody.
 */
export const signedInAs = (input: {
  readonly registry: AtomRegistry.AtomRegistry
  readonly owner: O.Option<Owner>
}): boolean =>
  O.match(input.owner, {
    onNone: () => true,
    onSome: (owner) => O.exists(input.registry.get(member), (actor) => sameMember(owner, actor))
  })

/** True when somebody other than `owner` is signed in now: said so, not as a sign-out. */
export const anotherThan = (input: {
  readonly registry: AtomRegistry.AtomRegistry
  readonly owner: O.Option<Owner>
}): boolean =>
  O.exists(input.owner, (owner) => O.exists(input.registry.get(member), (actor) => !sameMember(owner, actor)))

/**
 * The member signed in now acts on the draft (opens the step, decides a row, settles one, takes rows up, presses the
 * confirm): from here on its rows are theirs, kept under their key. With nobody signed in, it stays whose it was.
 */
export const claimDraft = ({ id, registry }: DraftIn): void =>
  void O.map(registry.get(member), (actor) =>
    registry.set(draftOwner(id), O.some({ organizationId: actor.organizationId, id: actor.id }))
  )

/**
 * Lets the draft in memory go because it belongs to another member than the one signed in now: its rows stay kept in
 * this browser under its owner's key, for that member's next visit, and nothing of it is written or sent here. The
 * entry is no longer the draft's: it is read again before it is written again.
 */
export const letAnothersDraftGo = ({ id, registry }: DraftIn): void => {
  O.map(O.all({ owner: registry.get(draftOwner(id)), tab: registry.get(thisTab) }), ({ owner, tab }) =>
    registry.update(keysRead, HashSet.remove(keyOf(owner, id, tab)))
  )
  registry.update(draftOf(id), startAgain)
  registry.set(draftOwner(id), O.none())
}

const waitingAt = Atom.family((key: string) =>
  kept({ key, schema: StoredWaiting, defaultValue: (): StoredWaiting => O.none() })
)

/** The scope one import's waiting rows are kept under for one member, in one organization: every tab's begins so. */
const scopeOf: {
  (
    actor: Owner,
    id: ImportId
  ): {
    readonly organizationId: string
    readonly memberId: string
    readonly screen: string
  }
  (id: ImportId): (actor: Owner) => {
    readonly organizationId: string
    readonly memberId: string
    readonly screen: string
  }
} = dual(
  2,
  (
    actor: Owner,
    id: ImportId
  ): {
    readonly organizationId: string
    readonly memberId: string
    readonly screen: string
  } => ({
    organizationId: actor.organizationId,
    memberId: actor.id,
    screen: `import:${id}:waiting`
  })
)

/** The key one import's waiting rows are kept under for one member, in one organization, by one tab. */
const keyOf: {
  (actor: Owner, id: ImportId, tab: string): string
  (id: ImportId, tab: string): (actor: Owner) => string
} = dual(3, (actor: Owner, id: ImportId, tab: string): string =>
  progressKey({ ...scopeOf(actor, id), screen: `import:${id}:waiting:${tab}` })
)

/**
 * The entries kept for one import by the member's other tabs, by key, with the tab each belongs to: the one an older
 * page kept for every tab (no tab in its key) counts as a tab that is gone.
 */
const otherTabs: {
  (actor: Owner, id: ImportId, tab: string): ReadonlyArray<Entry>
  (id: ImportId, tab: string): (actor: Owner) => ReadonlyArray<Entry>
} = dual(3, (actor: Owner, id: ImportId, tab: string): ReadonlyArray<Entry> => {
  // Where the browser refuses to list its storage (some private windows), no other tab kept anything.
  const keys = sharedStorage.keys()
  if (O.isNone(keys)) return []
  const legacy = progressKey(scopeOf(actor, id))
  const prefix = progressKey({ ...scopeOf(actor, id), screen: `import:${id}:waiting:` })
  const own = keyOf(actor, id, tab)
  const found: Array<Entry> = []
  for (const key of keys.value) {
    if (key === own) continue
    if (key === legacy) found.push({ key, tab: O.none() })
    else if (Str.startsWith(prefix)(key)) found.push({ key, tab: O.some(Str.slice(Str.length(prefix))(key)) })
  }
  return found
})

/** One entry kept by another of the member's tabs: an older page's names no tab. */
interface Entry {
  readonly key: string
  readonly tab: O.Option<string>
}

/** What a tab claims before taking an entry up: a lock named for that entry, so only one tab ever takes it. */
const claimOf = (entry: Entry): string => `inventory-kept:${entry.key}`

/**
 * Reads one entry from the browser's storage as it is now, erases it there at once, and hands it over: inside the
 * claim, so another tab that claims it next finds it gone (the atom's own write could land after the claim ends).
 */
const takeEntry: {
  (registry: AtomRegistry.AtomRegistry, key: string, take: (stored: StoredWaiting) => void): void
  (key: string, take: (stored: StoredWaiting) => void): (registry: AtomRegistry.AtomRegistry) => void
} = dual(3, (registry: AtomRegistry.AtomRegistry, key: string, take: (stored: StoredWaiting) => void): void => {
  // Read and erased as one: where the browser refuses either, it is not taken.
  const text = sharedStorage.attempt((storage) => {
    const found = storageText(key)(storage)
    storage.removeItem(key)
    return found
  })
  if (O.isNone(text)) return
  registry.set(waitingAt(key), O.none())
  take(text.pipe(O.flatten, storedFromText))
})

/**
 * The waiting rows the member's tabs that are gone (closed, crashed, discarded by the browser or not loaded yet) kept
 * for one import, taken up by this tab: each entry is claimed (`claiming`), then read, erased and handed over, and the
 * tab it was taken from is told when it loads again (`leaveTakenUp`). Without the browser's locks no tab can be told
 * gone, and only an older page's entry is taken up. Nothing is taken up before this tab's id is its own.
 */
export const takeUpGoneTabs = (input: {
  readonly registry: AtomRegistry.AtomRegistry
  readonly id: ImportId
  readonly take: (kept: Waiting) => void
}): void => {
  const { registry, id } = input
  O.map(O.all({ actor: registry.get(member), tab: registry.get(thisTab) }), ({ actor, tab }) => {
    const others = otherTabs(actor, id, tab)
    if (!A.isReadonlyArrayNonEmpty(others)) return
    takingGone(others, (entry) =>
      takeEntry(registry, entry.key, (stored) =>
        O.map(toWaiting(stored), (kept) => {
          O.map(entry.tab, (from) =>
            leaveTakenUp({
              registry,
              of: actor,
              tab: from,
              from: { id, fileName: fileNameOf(stored) },
              rows: R.keys(decisionsIn(kept).rows),
              named: O.isSome(kept.leftOver)
            })
          )
          input.take(kept)
        })
      )
    )
  })
}

/**
 * How long a claim is kept after this tab has read and erased the entry it took. An assumption, not a guarantee: that
 * every other tab of this browser sees the erase in its own copy of the browser's storage within half a second. Nothing
 * here can check that: this tab's own copy reads the entry as gone at once, whatever the others read. A tab whose copy
 * lags longer than that, and that claims the same entry after this claim is let go, would find it still there and take
 * it up a second time. Kept short so that a tab of that id that comes back and is gone again (a reload, then a close)
 * is soon taken up again.
 */
const claimKept = "500 millis"

/** The entry's own claim, and where its tab is gone, `then` done under it and the claim kept `claimKept` longer. */
const claimOne = Effect.fn("Draft.claimOne")(function* (input: {
  readonly locks: LockManager
  readonly entry: Entry
  readonly then: () => void
}): Effect.fn.Return<void, LockRefused, Scope.Scope> {
  if (!(yield* holdLock({ locks: input.locks, name: claimOf(input.entry), options: { ifAvailable: true } }))) return
  const held = yield* heldLocks(input.locks)
  if (O.exists(input.entry.tab, (tab) => A.contains(held, lockOf(tab)))) return
  yield* Effect.sync(input.then)
  yield* Effect.sleep(claimKept)
}, Effect.scoped)

/** `claimOne` while holding the entry's tab's take-up lock (shared), from before it looks until the claim ends. */
const claimTaking = Effect.fn("Draft.claimTaking")(function* (input: {
  readonly locks: LockManager
  readonly entry: Entry
  readonly then: () => void
  readonly tab: string
}): Effect.fn.Return<void, LockRefused, Scope.Scope> {
  const taking = holdLock({
    locks: input.locks,
    name: takingOf(input.tab),
    options: { mode: "shared", ifAvailable: true }
  })
  if (!(yield* taking)) return
  yield* claimOne(input)
}, Effect.scoped)

/**
 * Claims one entry of another tab and, where that tab is gone, does `then` with it. The claim is a lock of the entry's
 * own, so of two tabs that find the same tab gone at once only one gets it; it is not the gone tab's own lock (a tab
 * loading meanwhile would find that held, and take another id). What keeps a tab that loads at that moment (the browser
 * had discarded it) from reading what is being taken:
 *
 * - the taker holds the tab's take-up lock (`takingOf`, shared) from before it looks whether the tab's own lock is held
 *   until the claim ends; the tab takes it whole after its own lock, before its id is its own and anything kept is read;
 * - so a tab that had its own lock before the taker looked is open, and nothing is taken from it; one that gets it later
 *   waits, and reads an entry that is gone and the notice that says so. Never both.
 *
 * The claim is let go `claimKept` after the take-up is done, so that a tab of that id that comes back and is gone again
 * later (a reload, then a close) is taken up again, by this page or another.
 */
const claiming: {
  (locks: LockManager, then: () => void): (entry: Entry) => void
  (entry: Entry, locks: LockManager, then: () => void): void
} = dual(3, (entry: Entry, locks: LockManager, then: () => void): void => {
  const claim = O.match(entry.tab, {
    onNone: () => claimOne({ locks, entry, then }),
    onSome: (tab) => claimTaking({ locks, entry, then, tab })
  })
  // A lock the browser refuses to ask for: nothing is taken up, as if another tab had claimed it.
  catalogRuntime().runFork(
    claim.pipe(
      Effect.ignore({ log: "Debug", message: "The browser refused a lock of a take-up: nothing was taken up" })
    )
  )
})

/**
 * Each of these entries whose tab is gone, once claimed. Without the browser's locks no tab can be told gone: only an
 * older page's.
 */
const takingGone: {
  (then: (entry: Entry) => void): (entries: ReadonlyArray<Entry>) => void
  (entries: ReadonlyArray<Entry>, then: (entry: Entry) => void): void
} = dual(2, (entries: ReadonlyArray<Entry>, then: (entry: Entry) => void): void => {
  const locks = browserLocks()
  for (const entry of entries) {
    O.match(locks, {
      onSome: (locks) => claiming(entry, locks, () => then(entry)),
      onNone: () => {
        if (O.isNone(entry.tab)) then(entry)
      }
    })
  }
})

/**
 * The keys of the waiting rows this page has read into the draft it holds: only those are ever written by
 * `keepWaiting`. A draft whose entry was not read yet (the step opened before this tab's id was its own, or the draft
 * is another member's now) holds none of what the entry keeps, and writing it there would erase the rows kept before a
 * reload: such an entry is read into the draft first (`unreadKept`).
 */
const keysRead = Atom.make(HashSet.empty<string>()).pipe(Atom.keepAlive)

/**
 * The waiting rows this browser kept for one import, for the person signed in now and this tab: what the step reads
 * when it opens, or when this tab's id becomes its own after the step opened. None while nobody is, or before this
 * tab's id is its own. Once read, the entry is the draft's to write.
 */
export const keptWaiting = (input: {
  readonly registry: AtomRegistry.AtomRegistry
  readonly id: ImportId
}): O.Option<Waiting> =>
  pipe(
    O.all({ actor: input.registry.get(member), tab: input.registry.get(thisTab) }),
    O.flatMap(({ actor, tab }) => {
      const key = keyOf(actor, input.id, tab)
      input.registry.update(keysRead, HashSet.add(key))
      return toWaiting(input.registry.get(waitingAt(key)))
    })
  )

/**
 * The waiting rows this browser kept for one import under the member signed in now, by this tab, when that entry has
 * not been read into the draft this page holds: read now, so the draft takes them in before anything is written over
 * the entry. None when it was read already, holds nothing, or nobody is signed in, or before this tab's id is its own.
 */
export const unreadKept = (input: {
  readonly registry: AtomRegistry.AtomRegistry
  readonly id: ImportId
}): O.Option<Waiting> =>
  pipe(
    O.all({ actor: input.registry.get(member), tab: input.registry.get(thisTab) }),
    O.filter(({ actor, tab }) => !HashSet.has(input.registry.get(keysRead), keyOf(actor, input.id, tab))),
    O.flatMap(() => keptWaiting(input))
  )

/**
 * True for an entry with rows still to be sent. Rows on a line wait for the person, and rows left over are only to be
 * named: they are kept, and ask nothing before the page is left.
 */
const sends = (waits: Waiting): boolean => !R.isEmptyReadonlyRecord(waits.rows)

/**
 * Keeps what waits of one import's draft after an event, under the member the rows belong to (`claimDraft`): the
 * person signed in when the step opened or a row was decided, not whoever is signed in when the server answers.
 * Nothing waiting is no entry, and the import's draft then belongs to nobody until the next press.
 */
export const keepWaiting = (input: {
  readonly registry: AtomRegistry.AtomRegistry
  readonly id: ImportId
  readonly waits: O.Option<Waiting>
  /** The name of the import's file, where this tab knows it: kept with the rows, for what names them later. */
  readonly fileName: O.Option<string>
}): void => {
  const { registry, id } = input
  const key = O.map(O.all({ owner: registry.get(draftOwner(id)), tab: registry.get(thisTab) }), ({ owner, tab }) =>
    keyOf(owner, id, tab)
  )
  // An entry not read into the draft yet is left as it is: the draft does not hold what it keeps.
  const unread = O.exists(key, (kept) => !HashSet.has(registry.get(keysRead), kept))
  const waits = O.exists(input.waits, sends)
  if (!unread) {
    O.map(key, (kept) => {
      const now = registry.get(waitingAt(kept))
      const stored = toStored(
        input.waits,
        O.orElse(input.fileName, () => fileNameOf(now))
      )
      if (!Eq.equals(now, stored)) registry.set(waitingAt(kept), stored)
    })
  }
  if (O.isNone(input.waits)) registry.set(draftOwner(id), O.none())
  // Counted under the key they are kept under, and under the import's id alone while nobody, or no tab, is known.
  registry.update(entriesToSend, (now) => {
    const before = HashSet.remove(now, id)
    const of = O.match(key, { onNone: () => id, onSome: (key) => key })
    return waits ? HashSet.add(before, of) : unread ? before : HashSet.remove(before, of)
  })
}

/**
 * The take-backs of a match one member dismissed for one import, by key, kept in this browser: none is no entry. An
 * older page kept the list bare; it is read the same.
 */
export const takeBackDismissals = Atom.family((key: string) =>
  kept({
    key,
    schema: S.String.pipe(S.Array, S.OptionFromNullOr),
    defaultValue: (): O.Option<ReadonlyArray<string>> => O.none()
  })
)

/** Where one member's dismissals of one import's take-backs are kept. */
export const dismissalsKey = (of: { readonly actor: Owner; readonly id: ImportId }): string =>
  progressKey({ organizationId: of.actor.organizationId, memberId: of.actor.id, screen: `import:${of.id}:takenBack` })

/** The members whose rows of one import this page may hold: the draft's, the person signed in now, and `also`. */
const membersHere = ({ also, id, registry }: DraftIn & { readonly also: O.Option<Owner> }): ReadonlyArray<Owner> =>
  A.dedupeWith(
    A.getSomes([
      registry.get(draftOwner(id)),
      O.map(registry.get(member), (actor) => ({ organizationId: actor.organizationId, id: actor.id })),
      also
    ]),
    sameMember
  )

/** Rows let go with their import: whose they were, and what was kept of them. */
interface LetGo {
  readonly owner: Owner
  readonly named: Named
  readonly fileName: O.Option<string>
}

/**
 * Lets go of one import's draft and the rows `owners` kept for it in this browser that no open tab holds (the import was
 * removed): this tab's, a gone tab's and an older page's, each said to `gone` as it goes. An entry of a tab still open
 * stays: that tab finds the import gone itself, and lets its own go.
 */
const lettingGo = (
  input: DraftIn & { readonly owners: ReadonlyArray<Owner>; readonly gone: (letGo: LetGo) => void }
): void => {
  const { gone, id, owners, registry } = input
  const draft = registry.get(draftOf(id))
  const of = registry.get(draftOwner(id))
  const isOwner = (owner: Owner): boolean => O.exists(of, (drafts) => sameMember(drafts, owner))
  if (O.isNone(of) || A.some(owners, isOwner)) {
    registry.update(draftOf(id), startAgain)
    registry.set(draftOwner(id), O.none())
    registry.update(entriesToSend, HashSet.remove<string>(id))
  }
  // What each of them dismissed of the take-backs a match made goes with the import.
  for (const owner of owners) registry.set(takeBackDismissals(dismissalsKey({ actor: owner, id })), O.none())
  O.map(registry.get(thisTab), (tab) => {
    for (const owner of owners) {
      const own = registry.get(waitingAt(keyOf(owner, id, tab)))
      registry.update(entriesToSend, HashSet.remove(keyOf(owner, id, tab)))
      // The draft in memory holds all its entry keeps, unless that was never read into it.
      const inMemory = isOwner(owner) ? waiting(draft) : O.none<Waiting>()
      const named = eachOnce(A.map(A.getSomes([inMemory, toWaiting(own)]), decisionsIn))
      gone({ owner, named, fileName: fileNameOf(own) })
      registry.set(waitingAt(keyOf(owner, id, tab)), O.none())
      takingGone(otherTabs(owner, id, tab), (entry) =>
        takeEntry(registry, entry.key, (stored) =>
          O.map(toWaiting(stored), (kept) => gone({ owner, named: decisionsIn(kept), fileName: fileNameOf(stored) }))
        )
      )
    }
  })
}

/** Erases one import's draft and the rows kept for it that no open tab holds: the person removed the import here. */
export const forgetDraft = (input: DraftIn): void =>
  lettingGo({ ...input, owners: membersHere({ ...input, also: O.none() }), gone: () => undefined })

/**
 * An import found removed in `organizationId` (the server looked there, and a colleague or another tab had removed it):
 * the rows that members of that organization kept for it are let go, this tab's and those of their tabs that are gone,
 * and named in this tab until dismissed (Benjamin, 2026-11-21: nothing is dropped unnamed). Rows of a member of another
 * organization are not that import's: they stay. Waits for this tab's id, under which they are named.
 */
const letRemovedGo = (input: DraftIn & { readonly organizationId: string; readonly also: O.Option<Owner> }): void => {
  const { id, organizationId, registry } = input
  onceTabKnown(registry, (tab) =>
    lettingGo({
      registry,
      id,
      owners: A.filter(
        membersHere({ registry, id, also: input.also }),
        (owner) => owner.organizationId === organizationId
      ),
      gone: ({ fileName, named, owner }) => leaveRemoved({ registry, of: owner, tab, from: { id, fileName }, named })
    })
  )
}

/**
 * An import was not found: removed, where the server looked in the organization the rows belong to (the draft's
 * member's, or whoever is signed in). Its rows are then let go and named (`letRemovedGo`), and this says true. Anywhere
 * else (the session's organization was switched in another tab) nothing kept is touched, and it says false.
 */
export const removedHere = (input: DraftIn & { readonly error: ImportNotFound }): boolean => {
  const { error, id, registry } = input
  const of = O.orElse(ownerOf({ registry, id }), () => registry.get(member))
  if (!O.exists(of, (one) => one.organizationId === error.organizationId)) return false
  letRemovedGo({ registry, id, organizationId: error.organizationId, also: O.none() })
  return true
}

/** Does `then` once this tab's id is its own: at once, or as soon as it is. */
const onceTabKnown: {
  (then: (tab: string) => void): (registry: AtomRegistry.AtomRegistry) => void
  (registry: AtomRegistry.AtomRegistry, then: (tab: string) => void): void
} = dual(2, (registry: AtomRegistry.AtomRegistry, then: (tab: string) => void): void =>
  O.match(registry.get(thisTab), {
    onSome: then,
    onNone: () => {
      const stop = registry.subscribe(thisTab, (tab) => {
        if (O.isNone(tab)) return
        stop()
        then(tab.value)
      })
    }
  })
)

/**
 * The entries of waiting rows this tab kept, whoever they belong to, read from the keys in the browser's storage: each
 * key is its member's scope, then `import:<id>:waiting:<tab>` (escaped by `progressKey`). Whether any of its rows are
 * still to be sent, and whether it is this member's own.
 */
const entriesOfThisTab = (input: {
  readonly registry: AtomRegistry.AtomRegistry
  readonly actor: Owner
  readonly tab: string
}): ReadonlyArray<{ readonly key: string; readonly id: ImportId; readonly sends: boolean; readonly own: boolean }> => {
  // Where the browser refuses to list its storage (some private windows), this tab kept nothing there.
  const keys = sharedStorage.keys()
  if (O.isNone(keys)) return []
  const { actor, registry, tab } = input
  const own = progressKey({ organizationId: actor.organizationId, memberId: actor.id, screen: "" })
  // The escaped start and end of the last part of every key this tab writes, whatever the member and the import.
  const bare = Str.length(progressKey({ organizationId: "", memberId: "", screen: "" }))
  const escaped = (screen: string) => Str.slice(bare)(progressKey({ organizationId: "", memberId: "", screen }))
  const start = escaped("import:")
  const end = escaped(`:waiting:${tab}`)
  const found: Array<{ readonly key: string; readonly id: ImportId; readonly sends: boolean; readonly own: boolean }> =
    []
  for (const key of keys.value) {
    if (!Str.endsWith(end)(key)) continue
    const screen = A.lastNonEmpty(Str.split(":")(key))
    if (!Str.startsWith(start)(screen)) continue
    const id = pipe(
      screen,
      Str.slice(Str.length(start), Str.length(screen) - Str.length(end)),
      Str.replaceAll("%3A", ":"),
      Str.replaceAll("%25", "%")
    )
    if (!S.is(ImportId)(id)) continue
    const waits = O.exists(toWaiting(registry.get(waitingAt(key))), sends)
    found.push({ key, id, sends: waits, own: Str.startsWith(own)(key) })
  }
  return found
}

/**
 * The entries with rows still to be sent in this tab, whoever they belong to (a switch of organization leaves the other
 * one's rows waiting here): counted as they are kept, and as they are found at page start.
 */
const entriesToSend = Atom.make(HashSet.empty<string>()).pipe(Atom.keepAlive)

/** Count the active tab's review acts, including commands the browser could not persist. */
export const rememberReviewWaiting = (input: {
  readonly registry: AtomRegistry.AtomRegistry
  readonly key: string
  readonly waiting: boolean
}): void => {
  const { key, registry, waiting } = input
  registry.update(entriesToSend, waiting ? HashSet.add(key) : HashSet.remove(key))
}

/**
 * An import this tab kept rows for is asked for once at page start: one that was removed meanwhile (by anyone) has its
 * kept rows let go and named here, and asks nothing before the page is left. Only where the server looked in the
 * organization the rows belong to (`of`): a session switched to another organization in another tab, between the
 * session's answer and this read, finds nothing there and says nothing of them. Any other answer, or none, leaves them.
 */
const forgetIfRemoved = ({ id, of, registry }: DraftIn & { readonly of: Owner }): void => {
  catalogRuntime().runFork(
    call((api) => api.imports.get({ params: { id } })).pipe(
      Effect.asVoid,
      Effect.catchCause((cause) =>
        O.match(
          cause.pipe(
            Cause.findErrorOption,
            O.filter(S.is(ImportNotFound)),
            O.filter((error) => error.organizationId === of.organizationId)
          ),
          {
            // Let go on the next microtask, as a Promise's callback was: never inside the read that asked.
            onSome: () =>
              nextMicrotask.pipe(
                Effect.andThen(
                  Effect.sync(() => letRemovedGo({ registry, id, organizationId: of.organizationId, also: O.some(of) }))
                )
              ),
            onNone: () => Effect.logDebug("A kept import was not read at page start; its rows stay kept", cause)
          }
        )
      )
    )
  )
}

/**
 * The browser asks before the page is left while any import has rows still to be sent, wherever the person is in the
 * app: kept for the page by the workspace. Rows left over by a closed import are only to be named, and never sent,
 * so they ask nothing; nor do rows of an import removed meanwhile. A page the app leaves on purpose (a sign-out, a
 * sign-in as somebody else) asks nothing either: the session is ended by then, and the rows stay kept in this browser
 * for that person's next visit. This tab's rows are counted once its id is its own (a copied tab counts none of the
 * original's), and again when somebody else is signed in: what the last one's entries still have to send stays counted.
 */
export const askBeforeLeaving = Atom.readable((get) => {
  const browser = browserWindow()
  if (O.isNone(browser)) return
  const window = browser.value
  const registry = get.registry
  // Rows this tab kept before a reload wait to be sent wherever the person is, whether or not their import's step is
  // opened again: they count from the start.
  O.map(O.all({ actor: get(member), tab: get(thisTab) }), ({ actor, tab }) => {
    const found = entriesOfThisTab({ registry, actor, tab })
    const sending = A.map(
      A.filter(found, (entry) => entry.sends),
      (entry) => entry.key
    )
    registry.update(entriesToSend, (now) => HashSet.union(now, HashSet.fromIterable(sending)))
    for (const { id, own } of found) {
      if (own) forgetIfRemoved({ registry, id, of: { organizationId: actor.organizationId, id: actor.id } })
    }
  })
  const ask = (event: BeforeUnloadEvent) => {
    if (
      HashSet.size(registry.get(entriesToSend)) > 0 ||
      O.exists(registry.get(thisTab), (tab) => tabHasReviewActs({ tab, storage: sharedStorage }))
    )
      event.preventDefault()
  }
  const onPurpose = () => window.removeEventListener("beforeunload", ask)
  window.addEventListener("beforeunload", ask)
  window.addEventListener(leavingApp, onPurpose)
  get.addFinalizer(() => {
    window.removeEventListener("beforeunload", ask)
    window.removeEventListener(leavingApp, onPurpose)
  })
})
