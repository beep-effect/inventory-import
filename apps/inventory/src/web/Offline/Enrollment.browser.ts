/**
 * The online page prepares the static shell, pins the first key and verifies a real storage round trip. A required
 * recheck invalidates the old grant before sending anything and never shares work.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Eq from "effect/Equal"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as Struct from "effect/Struct"
import * as SecureRandom from "effect/crypto/SecureRandom"

import type { OfflineAnswer } from "@inventory/access-contract/Session/OfflineAccess.payload"
import { OfflineClaim } from "@inventory/access-contract/Session/OfflineAccess.payload"
import type { SessionView } from "@inventory/access-web/Session/values/SessionView.value"
import type { OwnerAccess } from "@inventory/catalog-local/Draft"
import { Enrollment } from "@inventory/catalog-local/Draft"
import type { MemberKey } from "@inventory/kernel/Member"

import {
  choose,
  enrollmentRefusal,
  isSameSelection,
  lock,
  pausedAfter,
  pausesLate,
  preparedRow,
  refusal,
  selected
} from "./Access.rules.ts"
import { cleanupOwner, disable, resumeCleanup } from "./Cleanup.browser.ts"
import type { IndexChange } from "./Index.browser.ts"
import { readIndex, sessionMarker, withIndex } from "./Index.browser.ts"
import { proveStorage } from "./Owner.browser.ts"
import type { Access } from "./Permission.browser.ts"
import { ask, authorize, availableStorage, canKeepOffline, offlineOrigin, verifyProof } from "./Permission.browser.ts"
import { forgetOlderShells, prepareShell } from "./Shell.browser.ts"
import { OfflineRefusal } from "./values/OfflineRefusal.value.ts"
import { Prepared } from "./values/Prepared.value.ts"

const changed = OfflineRefusal.because("Changed")
const signedOut = OfflineRefusal.because("Locked")
const storage = OfflineRefusal.because("Storage")

// Another tab's check replaces the grant of the same membership. Nothing about the account changed then.
const takenOver = (input: { readonly saved: Prepared; readonly expected: Enrollment }) =>
  enrollmentRefusal({ saved: O.some(input.saved), expected: input.expected }).pipe(
    O.filter(({ reason }) => reason === "Renewed"),
    O.match({ onNone: () => Effect.void, onSome: Effect.fail })
  )

const persistence = Effect.gen(function* () {
  const manager = yield* availableStorage
  if (!P.isFunction(manager.persist)) return false
  return yield* Effect.tryPromise({ try: () => manager.persist(), catch: storage }).pipe(
    Effect.orElseSucceed(() => false)
  )
})

const eligible = Effect.fn("Offline.eligible")(function* (row: Prepared): Effect.fn.Return<void, OfflineRefusal> {
  const claim = yield* verifyProof(row)
  const issue = refusal({
    row,
    claim,
    origin: yield* offlineOrigin,
    session: yield* sessionMarker,
    now: yield* DateTime.now,
    write: false
  })
  if (O.isSome(issue)) return yield* issue.value
})

/** The opened work, and whether the browser proved that it keeps new work or only that the last save can be read. */
interface Opened {
  readonly access: Access
  readonly saves: OwnerAccess
}

// No other tab can display a draft until the nonce survives close and reopen. The stored row is unlocked, not the one in
// hand, for a late answer in another tab may have added a pause meanwhile. A row that carries the note of a sign-out stays
// locked: a check has taken away a note that was there when it began, so this one was written since, and the tab that wrote
// it may be closed before it marks the files for removal.
const activate = Effect.fn("Offline.activate")(function* ({
  acceptsLastSave,
  row
}: {
  readonly row: Prepared
  readonly acceptsLastSave: boolean
}): Effect.fn.Return<Opened, OfflineRefusal> {
  const { enrollment } = row
  const permission = Effect.gen(function* () {
    const current = yield* readIndex.pipe(Effect.map(selected))
    if (O.isSome(current)) yield* takenOver({ saved: current.value, expected: enrollment })
    if (!O.exists(current, (saved) => saved.enrollment.grant === enrollment.grant && saved.locked && !saved.clearing))
      return yield* changed()
    if (O.exists(current, ({ signingOut }) => signingOut)) return yield* signedOut()
    yield* eligible(row)
  })
  yield* permission
  // The proof asks for the permission too, and says of a refusal only that the storage was not proved.
  const saves = yield* proveStorage({ enrollment, permission, acceptsLastSave }).pipe(Effect.tapError(() => permission))
  yield* withIndex(
    Effect.fnUntraced(function* ({ index, put }: IndexChange): Effect.fn.Return<void, OfflineRefusal> {
      yield* permission
      const saved = yield* Effect.fromOption(selected(index)).pipe(Effect.mapError(changed))
      yield* put(choose({ index, row: Prepared.make(Struct.assign(saved, { locked: false })) }))
    })
  )
  return { access: yield* authorize({ expected: O.some(enrollment), write: false }), saves }
})

/**
 * What a preparation leaves: the access it ended with, whether the browser keeps new work or has no room for it, and
 * whether it promised not to clear its storage.
 *
 * @category models
 */
export interface Preparation extends Opened {
  readonly persistent: boolean
}

// Nothing is stored or locked before the site has answered. A refusal up to there may not speak of a lock.
const mayPrepare = Effect.fnUntraced(
  function* (
    member: MemberKey
  ): Effect.fn.Return<{ readonly claim: OfflineClaim; readonly proof: OfflineAnswer }, OfflineRefusal> {
    yield* offlineOrigin
    const proof = yield* ask({ member })
    const claim = yield* verifyProof({ proof, pin: proof.publicKey })
    return { claim, proof }
  },
  Effect.mapError(OfflineRefusal.because("NotPrepared"))
)

/**
 * Prepare only from an explicit press on a live, signed-in page. A new pin is trusted here alone. A browser that cannot
 * keep the import is refused before anything is asked or stored.
 *
 * @category programs
 */
export const prepare = Effect.fn("Offline.prepare")(function* ({
  member,
  view
}: {
  readonly member: MemberKey
  readonly view: SessionView
}): Effect.fn.Return<Preparation, OfflineRefusal> {
  if (!canKeepOffline()) return yield* OfflineRefusal.make({ reason: "Browser" })
  const session = yield* sessionMarker
  const before = yield* readIndex
  const { claim, proof } = yield* mayPrepare(member)
  if (!OfflineClaim.guards.Granted(claim) || claim.role === "viewer") return yield* changed()
  yield* resumeCleanup(O.some(claim.scope))
  const owner = yield* cleanupOwner({ email: view.email, account: claim.account })
  const persistent = yield* persistence
  const shell = yield* prepareShell
  const enrollment = Enrollment.make({ scope: claim.scope, grant: SecureRandom.uuidV4Unsafe() })
  const row = yield* withIndex(
    Effect.fnUntraced(function* ({ index, put }: IndexChange): Effect.fn.Return<Prepared, OfflineRefusal> {
      if (!isSameSelection({ before, now: index, claimed: claim.scope })) return yield* changed()
      const stored = A.findFirst(index.entries, (entry) => entry.enrollment.scope === claim.scope)
      if (O.exists(stored, (entry) => entry.clearing || entry.account !== claim.account || entry.member !== member))
        return yield* changed()
      // The server answered before the download, so it may have ended the session since.
      if (O.exists(stored, ({ signingOut }) => signingOut)) return yield* signedOut()
      const row = preparedRow({ claim, cleanupOwner: owner, enrollment, member, proof, session, stored })
      yield* eligible(row)
      yield* put(choose({ index, row: lock(row) }))
      return row
    })
  )
  // Work kept from an earlier preparation stays open on a full disk, also a file whose first draft waits for an answer.
  // Without any, the promise to keep work needs room.
  const opened = yield* activate({ row, acceptsLastSave: O.isSome(row.file) })
  yield* forgetOlderShells(shell)
  return { ...opened, persistent }
})

// The answer is saved while the row is still locked. A tab closed during the storage check keeps a viewer's pause. When
// another tab checked meanwhile, the answer is refused, and only its pause is kept on the row that tab saved. The stored
// row keeps what other tabs wrote while the server was asked. That includes the note of a sign-out. A note that
// was there before goes, for the server still knew the session when it answered.
const saveAnswer = (input: {
  readonly row: Prepared
  readonly claim: OfflineClaim.Granted
  readonly resume: boolean
}) =>
  withIndex(
    Effect.fnUntraced(function* ({ index, put }: IndexChange): Effect.fn.Return<void, OfflineRefusal> {
      const { claim, resume, row } = input
      const found = O.filter(selected(index), (entry) => !entry.clearing)
      if (O.isNone(found)) return yield* changed()
      const saved = found.value
      if (saved.enrollment.grant === row.enrollment.grant) {
        const answered = Struct.pick(row, ["session", "proof", "observed"])
        const paused = pausedAfter({ row: saved, claim, resume })
        const signingOut = saved.signingOut && !row.signingOut
        const next = Prepared.make(Struct.assign(saved, { ...answered, paused, signingOut }))
        return yield* put(choose({ index, row: lock(next) }))
      }
      if (pausesLate({ saved, row, claim }))
        yield* put(choose({ index, row: Prepared.make(Struct.assign(saved, { paused: true })) }))
      yield* takenOver({ saved, expected: row.enrollment })
      return yield* changed()
    })
  )

const isFor = (input: { readonly claim: OfflineClaim; readonly row: Prepared; readonly origin: string }) => {
  const { claim, origin, row } = input
  return claim.origin === origin && claim.account === row.account && claim.scope === row.enrollment.scope
}

const checkAgain = Effect.fn("Offline.checkAgain")(function* (
  resume: boolean
): Effect.fn.Return<Opened, OfflineRefusal> {
  yield* resumeCleanup(O.none())
  const session = yield* sessionMarker
  const previous = yield* withIndex(
    Effect.fnUntraced(function* ({ index, put }: IndexChange): Effect.fn.Return<Prepared, OfflineRefusal> {
      const found = selected(index)
      if (O.isNone(found)) return yield* OfflineRefusal.make({ reason: "Unprepared" })
      if (found.value.clearing) return yield* OfflineRefusal.make({ reason: "Cleanup" })
      const enrollment = Enrollment.make({ scope: found.value.enrollment.scope, grant: SecureRandom.uuidV4Unsafe() })
      const next = Prepared.make(Struct.assign(found.value, { enrollment, locked: true }))
      yield* put(choose({ index, row: next }))
      return next
    })
  )
  const proof = yield* ask({ previous })
  const claim = yield* verifyProof({ proof, pin: previous.pin })
  const latest = yield* sessionMarker
  if (!isFor({ claim, row: previous, origin: yield* offlineOrigin }) || !Eq.equals(session, latest))
    return yield* changed()
  if (OfflineClaim.guards.Removed(claim)) {
    yield* disable(previous.enrollment)
    return yield* OfflineRefusal.make({ reason: "Removed" })
  }
  const row = Prepared.make(
    Struct.assign(previous, {
      session,
      proof,
      observed: claim.checkedAt,
      locked: false
    })
  )
  yield* saveAnswer({ row, claim, resume })
  // Without room the last save can still be read. A lock would hide it, with the edit that could not be saved.
  return yield* activate({ row, acceptsLastSave: true })
})

/**
 * Fence delayed requests, answers and other tabs before the network call. A refusal leaves the work locked.
 * Only a signed removal for this exact principal may erase it.
 *
 * **Details**
 *
 * An answer for a viewer saves a pause. `resume` ends one, and only the person's own press may ask for it.
 *
 * A browser with no room to write keeps its work open for reading, as long as the last save can be read.
 *
 * @category programs
 */
export const recheck = Effect.fn("Offline.recheck")(function* ({
  resume
}: {
  readonly resume: boolean
}): Effect.fn.Return<Access, OfflineRefusal> {
  const { access } = yield* checkAgain(resume)
  return access
})

const preparedFor =
  (member: MemberKey) =>
  ({ entries }: IndexChange["index"]): Effect.Effect<Prepared, OfflineRefusal> =>
    Effect.fromOption(A.findFirst(entries, (entry) => entry.member === member && !entry.clearing)).pipe(
      Effect.mapError(OfflineRefusal.because("Unprepared"))
    )

/**
 * Asks whether the row is still that of the person who is signed in, before anything of it is locked. A removal is an
 * answer for that person too, and the check that follows carries it out. Only an answer for somebody else, or another
 * sign-in meanwhile, says that the account changed.
 */
const stillOwn = Effect.fnUntraced(
  function* (row: Prepared): Effect.fn.Return<void, OfflineRefusal> {
    const proof = yield* ask({ previous: row })
    const claim = yield* verifyProof({ proof, pin: row.pin })
    if (!isFor({ claim, row, origin: yield* offlineOrigin })) return yield* changed()
  },
  Effect.mapError(({ reason }) => OfflineRefusal.make({ reason: reason === "Changed" ? "Changed" : "NotUpgraded" }))
)

/**
 * Gives a browser that was prepared earlier the newest copy of the offline page, and opens its work with it.
 *
 * **When to use**
 *
 * The site prepares no more browsers, and this one still keeps work that a newer version of the page has to open. It
 * adds no membership and trusts no new key.
 *
 * **Details**
 *
 * The page's files come first. Where they cannot be installed, the work stays as it was, open to the copy it has. Then
 * the server says whether the work is still that of the person who is signed in. Where it does not, the work stays so too.
 *
 * @category programs
 */
export const renew = Effect.fn("Offline.renew")(function* (
  member: MemberKey
): Effect.fn.Return<Preparation, OfflineRefusal> {
  yield* offlineOrigin
  const find = readIndex.pipe(Effect.flatMap(preparedFor(member)))
  yield* find
  const shell = yield* prepareShell
  const session = yield* sessionMarker
  yield* find.pipe(Effect.flatMap(stillOwn))
  yield* withIndex(
    Effect.fnUntraced(function* ({ index, put }: IndexChange): Effect.fn.Return<void, OfflineRefusal> {
      const kept = yield* preparedFor(member)(index)
      const latest = yield* sessionMarker
      if (!Eq.equals(session, latest)) return yield* changed()
      yield* put(choose({ index, row: lock(kept) }))
    })
  )
  const opened = yield* checkAgain(false)
  const persistent = yield* persistence
  yield* forgetOlderShells(shell)
  return { ...opened, persistent }
})
