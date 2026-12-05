/**
 * What works on one import's draft through the registry: the member it belongs to, the person's waiting rows, kept
 * under the key of whoever decided them, taken up from a tab that is gone, and let go with their import. The atoms these
 * read and write include `draftOf` and `draftOwnerOf`.
 * A file of its own so that what removes an import can empty its draft and erase its kept rows without knowing how the
 * Review step runs it.
 *
 * **Details**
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
import * as Filter from "effect/Filter"
import { dual, pipe } from "effect/Function"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import type * as AtomRegistry from "effect/reactivity/AtomRegistry"

import { sharedStorage, storageText } from "@beep/browser/Storage"
import { browserLocks } from "@beep/browser/Window"

import { ImportNotFound } from "@inventory/catalog-contract/Import/Import.rejection"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { nextMicrotask } from "@inventory/client/Api.rules"
import type { LockRefused } from "@inventory/client/Locks.browser"
import { heldLocks, holdLock } from "@inventory/client/Locks.browser"
import { member } from "@inventory/client/Member.atoms"
import { thisTab } from "@inventory/client/Tab.atoms"
import { lockOf, takingOf } from "@inventory/client/Tab.rules"
import type { OrganizationId } from "@inventory/kernel/Ids"
import { progressStorage } from "@inventory/review/SavedProgress/ProgressWrites.browser"
import type { ProgressScope } from "@inventory/review/SavedProgress/SavedProgress.rules"
import { progressKey } from "@inventory/review/SavedProgress/SavedProgress.rules"

import { call, catalogRuntime } from "../Catalog.runtime.ts"
import { leaveRemoved, leaveTakenUp } from "../Notices/Notices.runtime.ts"
import { dismissalsKey } from "./Dismissals.rules.ts"
import { draftOf, draftOwnerOf, entriesToSend, keysRead, takeBackDismissalsOf, waitingAtOf } from "./Draft.atoms.ts"
import { claimKept } from "./Draft.data.ts"
import { startAgain } from "./Draft.rules.ts"
import { decisionsIn, eachOnce } from "./DraftNaming.rules.ts"
import { waiting } from "./DraftSends.rules.ts"
import { screenParts } from "./ReviewActStorage.rules.ts"
import { fileNameOf, storedFromText, toStored, toWaiting } from "./StoredWaiting.rules.ts"
import { MemberRef } from "./values/MemberRef.value.ts"
import type { Named } from "./values/Named.value.ts"
import type { StoredWaiting } from "./values/StoredWaiting.value.ts"
import type { Waiting } from "./values/Waiting.value.ts"

const sameMember = S.toEquivalence(MemberRef)

/** One import's draft in one registry: what the helpers below look at. */
interface DraftIn {
  readonly registry: AtomRegistry.AtomRegistry
  readonly id: ImportId
}

/**
 * True when the draft in memory belongs to another member than the one signed in now.
 *
 * @category predicates
 */
export const ownedByAnother = ({ id, registry }: DraftIn): boolean =>
  O.exists(registry.get(draftOwnerOf(id)), (owner) =>
    O.exists(registry.get(member), (actor) => !sameMember(owner, MemberRef.of(actor)))
  )

/**
 * The member one import's draft belongs to now: none while it holds nothing of anyone's the server has not.
 *
 * @category getters
 */
export const ownerOf = ({ id, registry }: DraftIn): O.Option<MemberRef> => registry.get(draftOwnerOf(id))

/**
 * True while `owner` is the member signed in: only then are the rows that member decided sent or confirmed. Rows that
 * waited after a save refused for nobody signed in go only once that member is signed in again, never as whoever
 * signs in next (Benjamin, 2026-11-20, G3). Rows nobody was known to be signed in for when they were decided belong to
 * nobody, and are compared with nobody.
 *
 * @category predicates
 */
export const signedInAs = (input: {
  readonly registry: AtomRegistry.AtomRegistry
  readonly owner: O.Option<MemberRef>
}): boolean =>
  O.match(input.owner, {
    onNone: () => true,
    onSome: (owner) => O.exists(input.registry.get(member), (actor) => sameMember(owner, MemberRef.of(actor)))
  })

/**
 * True when somebody other than `owner` is signed in now: said so, not as a sign-out.
 *
 * @category predicates
 */
export const anotherThan = (input: {
  readonly registry: AtomRegistry.AtomRegistry
  readonly owner: O.Option<MemberRef>
}): boolean =>
  O.exists(input.owner, (owner) =>
    O.exists(input.registry.get(member), (actor) => !sameMember(owner, MemberRef.of(actor)))
  )

/**
 * The member signed in now acts on the draft (opens the step, decides a row, settles one, takes rows up, presses the
 * confirm): from here on its rows are theirs, kept under their key. With nobody signed in, it stays whose it was.
 *
 * @category programs
 */
export const claimDraft = ({ id, registry }: DraftIn): void =>
  void O.map(registry.get(member), (actor) => registry.set(draftOwnerOf(id), O.some(MemberRef.of(actor))))

/**
 * Lets the draft in memory go because it belongs to another member than the one signed in now: its rows stay kept in
 * this browser under its owner's key, for that member's next visit, and nothing of it is written or sent here. The
 * entry is no longer the draft's: it is read again before it is written again.
 *
 * @category programs
 */
export const letAnothersDraftGo = ({ id, registry }: DraftIn): void => {
  O.map(O.all({ owner: registry.get(draftOwnerOf(id)), tab: registry.get(thisTab) }), ({ owner, tab }) =>
    registry.update(keysRead, HashSet.remove(keyOf(owner, id, tab)))
  )
  registry.update(draftOf(id), startAgain)
  registry.set(draftOwnerOf(id), O.none())
}

/** The scope one import's waiting rows are kept under for one member, in one organization: every tab's begins so. */
const scopeOf: {
  (actor: MemberRef, id: ImportId): ProgressScope
  (id: ImportId): (actor: MemberRef) => ProgressScope
} = dual(2, (actor: MemberRef, id: ImportId): ProgressScope => ({
  organizationId: actor.organizationId,
  memberId: actor.id,
  screen: `import:${id}:waiting`
}))

/** The key one import's waiting rows are kept under for one member, in one organization, by one tab. */
const keyOf: {
  (actor: MemberRef, id: ImportId, tab: string): string
  (id: ImportId, tab: string): (actor: MemberRef) => string
} = dual(3, (actor: MemberRef, id: ImportId, tab: string): string =>
  progressKey({ ...scopeOf(actor, id), screen: `import:${id}:waiting:${tab}` })
)

/**
 * The entries kept for one import by the member's other tabs, by key, with the tab each belongs to: the one an older
 * page kept for every tab (no tab in its key) counts as a tab that is gone.
 */
const otherTabs: {
  (actor: MemberRef, id: ImportId, tab: string): ReadonlyArray<Entry>
  (id: ImportId, tab: string): (actor: MemberRef) => ReadonlyArray<Entry>
} = dual(3, (actor: MemberRef, id: ImportId, tab: string): ReadonlyArray<Entry> => {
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

const draftStorage = progressStorage(sharedStorage)

/**
 * Reads one entry from the browser's storage as it is now, erases it there at once, and hands it over: inside the
 * claim, so another tab that claims it next finds it gone (the atom's own write could land after the claim ends).
 */
const takeEntry: {
  (registry: AtomRegistry.AtomRegistry, key: string, take: (stored: StoredWaiting) => void): void
  (key: string, take: (stored: StoredWaiting) => void): (registry: AtomRegistry.AtomRegistry) => void
} = dual(3, (registry: AtomRegistry.AtomRegistry, key: string, take: (stored: StoredWaiting) => void): void => {
  // Read and erased as one: where the browser refuses either, it is not taken.
  const text = draftStorage.attempt((storage) => {
    const found = storageText(key)(storage)
    storage.removeItem(key)
    return found
  })
  if (O.isNone(text)) return
  registry.set(waitingAtOf(key), O.none())
  take(text.pipe(O.flatten, storedFromText))
})

/**
 * The waiting rows the member's tabs that are gone (closed, crashed, discarded by the browser or not loaded yet) kept
 * for one import, taken up by this tab: each entry is claimed (`claiming`), then read, erased and handed over, and the
 * tab it was taken from is told when it loads again (`leaveTakenUp`). Without the browser's locks no tab can be told
 * gone, and only an older page's entry is taken up. Nothing is taken up before this tab's id is its own.
 *
 * @category programs
 */
export const takeUpGoneTabs = (input: {
  readonly registry: AtomRegistry.AtomRegistry
  readonly id: ImportId
  readonly take: (kept: Waiting) => void
}): void => {
  const { registry, id } = input
  O.map(O.all({ actor: registry.get(member), tab: registry.get(thisTab) }), ({ actor, tab }) => {
    const others = otherTabs(MemberRef.of(actor), id, tab)
    if (!A.isReadonlyArrayNonEmpty(others)) return
    takingGone(others, (entry) =>
      takeEntry(registry, entry.key, (stored) =>
        O.map(toWaiting(stored), (kept) => {
          O.map(entry.tab, (from) =>
            leaveTakenUp({
              registry,
              of: MemberRef.of(actor),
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
 * The waiting rows this browser kept for one import, for the person signed in now and this tab: what the step reads
 * when it opens, or when this tab's id becomes its own after the step opened. None while nobody is, or before this
 * tab's id is its own. Once read, the entry is the draft's to write.
 *
 * @category getters
 */
export const keptWaiting = (input: {
  readonly registry: AtomRegistry.AtomRegistry
  readonly id: ImportId
}): O.Option<Waiting> =>
  pipe(
    O.all({ actor: input.registry.get(member), tab: input.registry.get(thisTab) }),
    O.flatMap(({ actor, tab }) => {
      const key = keyOf(MemberRef.of(actor), input.id, tab)
      input.registry.update(keysRead, HashSet.add(key))
      return toWaiting(input.registry.get(waitingAtOf(key)))
    })
  )

/**
 * The waiting rows this browser kept for one import under the member signed in now, by this tab, when that entry has
 * not been read into the draft this page holds: read now, so the draft takes them in before anything is written over
 * the entry. None when it was read already, holds nothing, or nobody is signed in, or before this tab's id is its own.
 *
 * @category getters
 */
export const unreadKept = (input: {
  readonly registry: AtomRegistry.AtomRegistry
  readonly id: ImportId
}): O.Option<Waiting> =>
  pipe(
    O.all({ actor: input.registry.get(member), tab: input.registry.get(thisTab) }),
    O.filter(({ actor, tab }) => !HashSet.has(input.registry.get(keysRead), keyOf(MemberRef.of(actor), input.id, tab))),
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
 *
 * @category programs
 */
export const keepWaiting = (input: {
  readonly registry: AtomRegistry.AtomRegistry
  readonly id: ImportId
  readonly waits: O.Option<Waiting>
  /** The name of the import's file, where this tab knows it: kept with the rows, for what names them later. */
  readonly fileName: O.Option<string>
}): void => {
  const { registry, id } = input
  const key = O.map(O.all({ owner: registry.get(draftOwnerOf(id)), tab: registry.get(thisTab) }), ({ owner, tab }) =>
    keyOf(owner, id, tab)
  )
  // An entry not read into the draft yet is left as it is: the draft does not hold what it keeps.
  const unread = O.exists(key, (kept) => !HashSet.has(registry.get(keysRead), kept))
  const waits = O.exists(input.waits, sends)
  if (!unread) {
    O.map(key, (kept) => {
      const now = registry.get(waitingAtOf(kept))
      const stored = toStored(
        input.waits,
        O.orElse(input.fileName, () => fileNameOf(now))
      )
      if (!Eq.equals(now, stored)) registry.set(waitingAtOf(kept), stored)
    })
  }
  if (O.isNone(input.waits)) registry.set(draftOwnerOf(id), O.none())
  // Counted under the key they are kept under, and under the import's id alone while nobody, or no tab, is known.
  registry.update(entriesToSend, (now) => {
    const before = HashSet.remove(now, id)
    const of = O.match(key, { onNone: () => id, onSome: (key) => key })
    return waits ? HashSet.add(before, of) : unread ? before : HashSet.remove(before, of)
  })
}

/** The members whose rows of one import this page may hold: the draft's, the person signed in now, and `also`. */
const membersHere = ({
  also,
  id,
  registry
}: DraftIn & { readonly also: O.Option<MemberRef> }): ReadonlyArray<MemberRef> =>
  A.dedupeWith(
    A.getSomes([registry.get(draftOwnerOf(id)), O.map(registry.get(member), MemberRef.of), also]),
    sameMember
  )

/** Rows let go with their import: whose they were, and what was kept of them. */
interface LetGo {
  readonly owner: MemberRef
  readonly named: Named
  readonly fileName: O.Option<string>
}

/**
 * Lets go of one import's draft and the rows `owners` kept for it in this browser that no open tab holds (the import was
 * removed): this tab's, a gone tab's and an older page's, each said to `gone` as it goes. An entry of a tab still open
 * stays: that tab finds the import gone itself, and lets its own go.
 */
const lettingGo = (
  input: DraftIn & { readonly owners: ReadonlyArray<MemberRef>; readonly gone: (letGo: LetGo) => void }
): void => {
  const { gone, id, owners, registry } = input
  const draft = registry.get(draftOf(id))
  const of = registry.get(draftOwnerOf(id))
  const isOwner = (owner: MemberRef): boolean => O.exists(of, (drafts) => sameMember(drafts, owner))
  if (O.isNone(of) || A.some(owners, isOwner)) {
    registry.update(draftOf(id), startAgain)
    registry.set(draftOwnerOf(id), O.none())
    registry.update(entriesToSend, HashSet.remove<string>(id))
  }
  // What each of them dismissed of the take-backs a match made goes with the import.
  for (const owner of owners) registry.set(takeBackDismissalsOf(dismissalsKey({ actor: owner, id })), O.none())
  O.map(registry.get(thisTab), (tab) => {
    for (const owner of owners) {
      const own = registry.get(waitingAtOf(keyOf(owner, id, tab)))
      registry.update(entriesToSend, HashSet.remove(keyOf(owner, id, tab)))
      // The draft in memory holds all its entry keeps, unless that was never read into it.
      const inMemory = isOwner(owner) ? waiting(draft) : O.none<Waiting>()
      const named = eachOnce(A.map(A.getSomes([inMemory, toWaiting(own)]), decisionsIn))
      gone({ owner, named, fileName: fileNameOf(own) })
      registry.set(waitingAtOf(keyOf(owner, id, tab)), O.none())
      takingGone(otherTabs(owner, id, tab), (entry) =>
        takeEntry(registry, entry.key, (stored) =>
          O.map(toWaiting(stored), (kept) => gone({ owner, named: decisionsIn(kept), fileName: fileNameOf(stored) }))
        )
      )
    }
  })
}

/**
 * Erases one import's draft and the rows kept for it that no open tab holds: the person removed the import here.
 *
 * @category programs
 */
export const forgetDraft = (input: DraftIn): void =>
  lettingGo({ ...input, owners: membersHere({ ...input, also: O.none() }), gone: () => undefined })

/**
 * An import found removed in `organizationId` (the server looked there, and a colleague or another tab had removed it):
 * the rows that members of that organization kept for it are let go, this tab's and those of their tabs that are gone,
 * and named in this tab until dismissed (Benjamin, 2026-11-21: nothing is dropped unnamed). Rows of a member of another
 * organization are not that import's: they stay. Waits for this tab's id, under which they are named.
 */
const letRemovedGo = (
  input: DraftIn & { readonly organizationId: OrganizationId; readonly also: O.Option<MemberRef> }
): void => {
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
 *
 * @category predicates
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
 *
 * @category getters
 */
export const entriesOfThisTab = (input: {
  readonly registry: AtomRegistry.AtomRegistry
  readonly actor: MemberRef
  readonly tab: string
}): ReadonlyArray<{ readonly key: string; readonly id: ImportId; readonly sends: boolean; readonly own: boolean }> => {
  // Where the browser refuses to list its storage (some private windows), this tab kept nothing there.
  const keys = sharedStorage.keys()
  if (O.isNone(keys)) return []
  const { actor, registry, tab } = input
  const own = progressKey({ organizationId: actor.organizationId, memberId: actor.id, screen: "" })
  // Every key this tab writes names the screen "import:<id>:waiting:<tab>", whatever the member and the import.
  return A.filterMap(
    keys.value,
    Filter.fromPredicateOption((key) =>
      O.flatMap(screenParts(key), ([kind, id, entry, owner, ...rest]) =>
        kind === "import" && entry === "waiting" && owner === tab && A.isReadonlyArrayEmpty(rest) && S.is(ImportId)(id)
          ? O.some({
              key,
              id,
              sends: O.exists(toWaiting(registry.get(waitingAtOf(key))), sends),
              own: Str.startsWith(own)(key)
            })
          : O.none()
      )
    )
  )
}

/**
 * Count the active tab's review acts, including commands the browser could not persist.
 *
 * @category programs
 */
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
 *
 * @category programs
 */
export const forgetIfRemoved = ({ id, of, registry }: DraftIn & { readonly of: MemberRef }): void => {
  catalogRuntime().runFork(
    call((api) => api.imports.get({ query: { row: [] }, params: { id } })).pipe(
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
            onNone: () =>
              Effect.logDebug("A kept import was not read at page start; its rows stay kept").pipe(
                Effect.annotateLogs("error.kind", Cause.hasDies(cause) ? "defect" : "failure")
              )
          }
        )
      )
    )
  )
}
