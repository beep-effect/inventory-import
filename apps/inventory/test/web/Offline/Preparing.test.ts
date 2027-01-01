/**
 * What the press on the Prepare page does in the browser. The rule that would hurt if wrong: a browser that cannot keep
 * the import stores something of it, or a person loses the way to a draft that is already on their device.
 *
 * @packageDocumentation
 */

import { afterEach, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Fiber from "effect/Fiber"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as SecureRandom from "effect/crypto/SecureRandom"

import { vi } from "vitest"

import { SignInFeatures } from "@inventory/access-contract/Session/values/SignInFeatures.value"
import { changedKey } from "@inventory/access-web/Session/Session.data"
import { SessionView } from "@inventory/access-web/Session/values/SessionView.value"
import type { UnopenedBecause } from "@inventory/catalog-local/Draft"
import { Enrollment, Start } from "@inventory/catalog-local/Draft"
import { MemberKey } from "@inventory/kernel/Member"

import type { Preparation } from "../../../src/web/Offline/Enrollment.browser.ts"
import { indexKey } from "../../../src/web/Offline/Index.data.ts"
import type { Access } from "../../../src/web/Offline/Permission.browser.ts"
import { OfflineIndex } from "../../../src/web/Offline/values/OfflineIndex.value.ts"
import { OfflineRefusal } from "../../../src/web/Offline/values/OfflineRefusal.value.ts"
import { Prepared } from "../../../src/web/Offline/values/Prepared.value.ts"
import type { SiteAnswer } from "../support/device.ts"
import { closeTabs, draftAccount, draftOwner as member, openDevice, openTab } from "../support/device.ts"

const newest = "/offline-import/shell-new.js"

/** A prepared browser and what the Prepare page runs in it. A closed tab leaves the way to the server in place. */
const preparedBrowser = Effect.gen(function* () {
  const device = yield* openDevice()
  const tab = yield* openTab({ online: false })
  tab.close()
  const { prepare, recheck, renew } = yield* Effect.promise(
    () => import("../../../src/web/Offline/Enrollment.browser.ts")
  )
  return { device, prepare, recheck, renew }
})

// The files of the page itself come from a build, which this test has none of.
const meanwhile = MutableRef.make<Effect.Effect<void>>(Effect.void)
const installed = vi.hoisted(() => vi.fn<() => boolean>(() => true))
const forgotten = vi.hoisted(() => vi.fn<(current: string) => void>())
vi.mock("../../../src/web/Offline/Shell.browser.ts", () => ({
  prepareShell: Effect.suspend(() => MutableRef.get(meanwhile)).pipe(
    Effect.andThen(
      Effect.suspend(() =>
        installed() ? Effect.succeed(newest) : Effect.fail(OfflineRefusal.make({ reason: "OpenElsewhere" }))
      )
    )
  ),
  forgetOlderShells: (current: string) => Effect.sync(() => forgotten(current))
}))

afterEach(() => {
  closeTabs()
  MutableRef.set(meanwhile, Effect.void)
  installed.mockReset().mockReturnValue(true)
  forgotten.mockReset()
  vi.unstubAllGlobals()
})

// Breaks when the question comes after the first request or the first write.
it.live(
  "refuses another browser before it asks the server or stores anything",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const { device, prepare } = yield* preparedBrowser
    const before = device.row()
    Object.assign(window.navigator, { userAgentData: { brands: [{ brand: "Another engine" }] } })
    const problem = yield* prepare({ member, view }).pipe(Effect.flip, Effect.orDie)
    expect(problem.reason).toBe("Browser")
    expect(device.asked).toEqual([])
    expect(device.row()).toEqual(before)
    expect(installed).not.toHaveBeenCalled()
  })
)

// Breaks when the setting that stops new browsers also keeps an old one from the page that can open its draft.
it.live(
  "renews a prepared browser's page and keeps its draft where the site prepares no more",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, OfflineRefusal> {
    const { device, renew } = yield* preparedBrowser
    MutableRef.set(device.site, { kind: "Granted", role: "editor", noNewFiles: true })
    const { access } = yield* renew(member)
    expect(access.row.file).toEqual(O.some(device.draftId))
    expect(O.map(device.row(), ({ locked }) => locked)).toEqual(O.some(false))
    // Asked before anything is locked, and once more by the check that opens the work.
    expect(device.asked).toHaveLength(2)
    expect(installed).toHaveBeenCalledOnce()
    // Breaks when the older copy of the page stays, which takes the room the draft needs.
    expect(forgotten.mock.calls).toEqual([[newest]])
  })
)

// Breaks when the row is locked or the server asked before the page's files are there: the draft would be shut by an
// update that did not happen, and the older copy that still opens it could be gone.
it.live(
  "leaves the draft as it was when the newest page cannot be installed",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const { device, renew } = yield* preparedBrowser
    const before = [device.row(), MutableRef.get(device.draft)]
    installed.mockReturnValue(false)
    const problem = yield* renew(member).pipe(Effect.flip, Effect.orDie)
    expect(problem.reason).toBe("OpenElsewhere")
    expect([device.row(), MutableRef.get(device.draft)]).toEqual(before)
    expect([device.asked, device.erased]).toEqual([[], []])
    expect(forgotten).not.toHaveBeenCalled()
  })
)

// Breaks when the row that was read before the long download is trusted after it.
it.live(
  "renews nothing when the browser was cleared while the page was installed",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const { device, renew } = yield* preparedBrowser
    installed.mockImplementation(() => {
      window.localStorage.removeItem(indexKey)
      return true
    })
    const problem = yield* renew(member).pipe(Effect.flip, Effect.orDie)
    expect(problem.reason).toBe("Unprepared")
    expect(device.asked).toEqual([])
    expect(forgotten).not.toHaveBeenCalled()
  })
)

const present = <A>(value: A): O.Some<A> => {
  const some = O.some(value)
  expect.assert(O.isSome(some))
  return some
}
const view = SessionView.cases.NoOrganization.make({
  email: present(draftAccount.email.pipe(O.getOrThrow)),
  organizations: [],
  features: present(SignInFeatures.make({ testAccounts: O.none(), pwnedPasswordCheck: false, signUp: "Closed" })),
  error: O.none()
})
const written = (index: OfflineIndex) =>
  OfflineIndex.Text.encodeEffect(index).pipe(
    Effect.orDie,
    Effect.map((text) => window.localStorage.setItem(indexKey, text))
  )
const nothingPrepared = Effect.suspend(() => written(OfflineIndex.empty))
/** The scope of a membership nobody prepares here. */
const another = Str.repeat("c", 64)
/** What another tab writes in the record while the page's files are on their way. */
const checkedIn = ({ row, scope }: { readonly row: Prepared; readonly scope: string }) => {
  const next = Enrollment.make(Struct.assign(row.enrollment, { scope, grant: SecureRandom.uuidV4Unsafe() }))
  const entry = Prepared.make(Struct.assign(row, { enrollment: next }))
  return written(OfflineIndex.make({ active: O.some(next.grant), entries: [entry] }))
}

/** Another membership is selected, and this one is prepared too. */
const both = (row: Prepared) => {
  const enrollment = Enrollment.make({ scope: another, grant: SecureRandom.uuidV4Unsafe() })
  const chosen = Prepared.make(Struct.assign(row, { enrollment }))
  return written(OfflineIndex.make({ active: O.some(enrollment.grant), entries: [chosen, row] }))
}

// Breaks when the grants are compared: a look at the offline page during a long download would end the preparation.
it.live.each<{ readonly found: string; readonly before: (row: Prepared) => Effect.Effect<void> }>([
  { found: "opened the offline page", before: () => Effect.void },
  { found: "prepared the same membership first", before: () => nothingPrepared },
  { found: "turned to the same membership first", before: (row) => checkedIn({ row, scope: another }) }
])(
  "goes on where another tab $found while the files were on their way",
  Effect.fnUntraced(function* ({ before }): Effect.fn.Return<void, OfflineRefusal> {
    const { device, prepare } = yield* preparedBrowser
    const row = O.getOrThrow(device.row())
    yield* before(row)
    MutableRef.set(meanwhile, checkedIn({ row, scope: device.scope }))
    const { access } = yield* prepare({ member, view })
    expect(access.row.enrollment.scope).toBe(device.scope)
    expect(access.row.file).toEqual(O.some(device.draftId))
    expect(O.map(device.row(), ({ locked }) => locked)).toEqual(O.some(false))
  })
)

// Breaks when the record is looked at only after the files: a membership that was just removed would be enrolled again.
it.live.each<{
  readonly found: string
  readonly before: (row: Prepared) => Effect.Effect<void>
  readonly then: (row: Prepared) => Effect.Effect<void>
}>([
  { found: "removed the membership", before: () => Effect.void, then: () => nothingPrepared },
  {
    found: "turned to another membership",
    before: () => Effect.void,
    then: (row) => checkedIn({ row, scope: another })
  },
  {
    found: "removed the membership beside the selected one",
    before: (row) => both(row),
    then: (row) => checkedIn({ row, scope: another })
  }
])(
  "prepares nothing where another tab $found while the files were on their way",
  Effect.fnUntraced(function* ({ before, then }): Effect.fn.Return<void> {
    const { device, prepare } = yield* preparedBrowser
    const row = O.getOrThrow(device.row())
    yield* before(row)
    const change = then(row)
    const left = MutableRef.make<string | null>(null)
    MutableRef.set(
      meanwhile,
      Effect.andThen(
        change,
        Effect.sync(() => MutableRef.set(left, device.index()))
      )
    )
    const problem = yield* prepare({ member, view }).pipe(Effect.flip, Effect.orDie)
    expect(problem.reason).toBe("Changed")
    expect(device.index()).toBe(MutableRef.get(left))
    expect(forgotten).not.toHaveBeenCalled()
  })
)

// Breaks when any selection that vanished ends the preparation: this one is of another membership.
it.live(
  "goes on where another tab removed the other membership that was selected",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, OfflineRefusal> {
    const { device, prepare } = yield* preparedBrowser
    yield* checkedIn({ row: O.getOrThrow(device.row()), scope: another })
    MutableRef.set(meanwhile, nothingPrepared)
    const { access } = yield* prepare({ member, view })
    expect(access.row.enrollment.scope).toBe(device.scope)
  })
)

// Breaks when the server's answer from before the download counts: the draft would open again after its owner has left.
it.live(
  "unlocks nothing where a sign-out was confirmed while the files were on their way",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const { device, prepare } = yield* preparedBrowser
    const left = { locked: true, signingOut: true }
    MutableRef.set(
      meanwhile,
      device.amend((row) => Prepared.make(Struct.assign(row, left)))
    )
    const problem = yield* prepare({ member, view }).pipe(Effect.flip, Effect.orDie)
    // Breaks when the person reads of another account, which nobody has signed in to.
    expect(problem.reason).toBe("Locked")
    expect(O.map(device.row(), Struct.pick(["locked", "signingOut"]))).toEqual(O.some(left))
  })
)

type Browser = Effect.Success<typeof preparedBrowser>

// Breaks when the unlock takes the note away, or passes over it: the tab that wrote it may be closed before it marks the
// files for removal, and the draft of the person who left would open here without a connection.
it.live.each<{
  readonly press: string
  readonly during: string
  readonly hold: (browser: Browser) => ReturnType<Browser["device"]["holdProof"]>
  readonly run: (browser: Browser) => Effect.Effect<unknown, OfflineRefusal>
}>([
  {
    press: "a preparation",
    during: "proved the storage",
    hold: ({ device }) => device.holdProof(),
    run: ({ prepare }) => prepare({ member, view })
  },
  {
    press: "an update",
    during: "proved the storage",
    hold: ({ device }) => device.holdProof(),
    run: ({ renew }) => renew(member)
  },
  {
    press: "a check",
    during: "proved the storage",
    hold: ({ device }) => device.holdProof(),
    run: ({ recheck }) => recheck({ resume: false })
  },
  {
    press: "a check",
    during: "waited for the server's answer",
    hold: ({ device }) => device.holdAnswer(),
    run: ({ recheck }) => recheck({ resume: false })
  }
])(
  "unlocks nothing where a sign-out was confirmed while $press $during",
  Effect.fnUntraced(function* ({ hold, run }): Effect.fn.Return<void> {
    const browser = yield* preparedBrowser
    const { device } = browser
    const gate = hold(browser)
    const pressing = yield* Effect.forkChild(run(browser).pipe(Effect.flip, Effect.orDie))
    yield* gate.reached
    const left = { locked: true, signingOut: true }
    yield* device.amend((row) => Prepared.make(Struct.assign(row, left)))
    yield* gate.release
    expect((yield* Fiber.join(pressing)).reason).toBe("Locked")
    expect(O.map(device.row(), Struct.pick(["locked", "signingOut"]))).toEqual(O.some(left))
  })
)

/** The disk is full: a proof cannot be written, and the nonce of the last one is still there. */
const withoutRoom = ({ device }: Browser) => MutableRef.set(device.unproved, O.some("NotOpened"))

// Breaks when a check of a prepared browser has to write: with a full disk it would hide the last save, and the edit
// that could not be saved with it.
it.live.each<{
  readonly press: string
  readonly run: (browser: Browser) => Effect.Effect<Access, OfflineRefusal>
}>([
  { press: "a check", run: ({ recheck }) => recheck({ resume: false }) },
  { press: "an update", run: ({ renew }) => renew(member).pipe(Effect.map(({ access }) => access)) }
])(
  "keeps the last save open where $press finds no room to write",
  Effect.fnUntraced(function* ({ run }): Effect.fn.Return<void, OfflineRefusal> {
    const browser = yield* preparedBrowser
    const { device } = browser
    withoutRoom(browser)
    const access = yield* run(browser)
    expect(access.row.file).toEqual(O.some(device.draftId))
    expect(O.map(device.row(), ({ locked }) => locked)).toEqual(O.some(false))
    // With room the next check proves by writing again.
    MutableRef.set(device.unproved, O.none())
    const again = yield* browser.recheck({ resume: false })
    expect(MutableRef.get(device.nonces)).toEqual([again.row.enrollment.grant])
  })
)

// Breaks when the check takes any database for the last save, or any refusal for a full disk.
it.live.each<{
  readonly found: string
  readonly because: UnopenedBecause
  readonly nonces: ReadonlyArray<string>
  readonly reason: string
}>([
  { found: "the browser cleared the database", because: "NotOpened", nonces: [], reason: "Storage" },
  {
    found: "the database holds more than one proof",
    because: "NotOpened",
    nonces: ["one", "two"],
    reason: "Storage"
  },
  { found: "a newer version saved the database", because: "Newer", nonces: ["one"], reason: "Newer" },
  { found: "the update of the database failed", because: "NotUpgraded", nonces: ["one"], reason: "NotUpgraded" }
])(
  "keeps the work locked where nothing can be written and $found",
  Effect.fnUntraced(function* ({ because, nonces, reason }): Effect.fn.Return<void> {
    const { device, recheck } = yield* preparedBrowser
    MutableRef.set(device.unproved, O.some(because))
    MutableRef.set(device.nonces, nonces)
    const problem = yield* recheck({ resume: false }).pipe(Effect.flip, Effect.orDie)
    expect(problem.reason).toBe(reason)
    expect(O.map(device.row(), ({ locked }) => locked)).toEqual(O.some(true))
  })
)

// Breaks when a preparation takes an earlier proof for its own: it would promise to keep work it has no room for.
it.live(
  "prepares nothing where there is no room to write and no work is kept",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const browser = yield* preparedBrowser
    yield* browser.device.amend((row) => Prepared.make(Struct.assign(row, { file: O.none(), revision: O.none() })))
    withoutRoom(browser)
    const problem = yield* browser.prepare({ member, view }).pipe(Effect.flip, Effect.orDie)
    expect(problem.reason).toBe("Storage")
    expect(O.map(browser.device.row(), ({ locked }) => locked)).toEqual(O.some(true))
  })
)

// Breaks when Prepare, pressed again on a full disk, locks what this browser already keeps. A workbook whose question for
// a sheet waits has a kept file and no draft yet.
it.live.each<{ readonly keeps: string; readonly left: (row: Prepared) => Prepared["revision"] }>([
  { keeps: "a draft", left: ({ revision }) => revision },
  { keeps: "a file with an open question", left: O.none }
])(
  "keeps $keeps open where it is prepared again without room to write",
  Effect.fnUntraced(function* ({ left }): Effect.fn.Return<void, OfflineRefusal> {
    const browser = yield* preparedBrowser
    const { device } = browser
    yield* device.amend((row) => Prepared.make(Struct.assign(row, { revision: left(row) })))
    withoutRoom(browser)
    const { access } = yield* browser.prepare({ member, view })
    expect(access.row.file).toEqual(O.some(device.draftId))
    expect(O.map(device.row(), ({ locked }) => locked)).toEqual(O.some(false))
  })
)

// Breaks when the page cannot tell a browser that keeps new work from one that only shows the last save.
it.live.each<{
  readonly press: string
  readonly run: (browser: Browser) => Effect.Effect<Preparation, OfflineRefusal>
}>([
  { press: "a preparation", run: ({ prepare }) => prepare({ member, view }) },
  { press: "an update", run: ({ renew }) => renew(member) }
])(
  "says whether $press found room to write",
  Effect.fnUntraced(function* ({ run }): Effect.fn.Return<void, OfflineRefusal> {
    const browser = yield* preparedBrowser
    expect((yield* run(browser)).saves).toBe("Writing")
    withoutRoom(browser)
    expect((yield* run(browser)).saves).toBe("Reading")
  })
)

// Breaks when the last save is shown to somebody who left, or was removed, while it was read.
it.live.each([
  { found: "a sign-out was confirmed", left: { signingOut: true, clearing: false }, reason: "Locked" },
  { found: "the membership was removed", left: { signingOut: false, clearing: true }, reason: "Changed" }
])(
  "opens no last save where $found while it was read",
  Effect.fnUntraced(function* ({ left, reason }): Effect.fn.Return<void> {
    const browser = yield* preparedBrowser
    const { device, recheck } = browser
    withoutRoom(browser)
    const writing = device.holdProof()
    const checking = yield* Effect.forkChild(recheck({ resume: false }).pipe(Effect.flip, Effect.orDie))
    yield* writing.reached
    const reading = device.holdProof()
    yield* writing.release
    yield* reading.reached
    yield* device.amend((row) => Prepared.make(Struct.assign(row, left)))
    yield* reading.release
    expect((yield* Fiber.join(checking)).reason).toBe(reason)
    expect(O.map(device.row(), ({ locked }) => locked)).toEqual(O.some(true))
  })
)

// Breaks when the storage is proved a second time for somebody who may not see the work: the true reason waits for it.
it.live(
  "looks for no last save where a sign-out was confirmed during the first proof",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const { device, recheck } = yield* preparedBrowser
    const writing = device.holdProof()
    const checking = yield* Effect.forkChild(recheck({ resume: false }).pipe(Effect.flip, Effect.orDie))
    yield* writing.reached
    yield* device.amend((row) => Prepared.make(Struct.assign(row, { signingOut: true })))
    yield* writing.release
    expect((yield* Fiber.join(checking)).reason).toBe("Locked")
    expect(A.map(device.proofs, Start.guards.WriteProbe)).toEqual([true])
  })
)

const signInTold = (word: string) => Effect.sync(() => window.localStorage.setItem(changedKey, word))

// Breaks when the note that another tab leaves is taken for a change of the member: a saved language leaves one too.
it.live(
  "renews where another tab only said that something of the session changed",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, OfflineRefusal> {
    const { device, renew } = yield* preparedBrowser
    MutableRef.set(meanwhile, signInTold("another language"))
    const { access } = yield* renew(member)
    expect(access.row.file).toEqual(O.some(device.draftId))
    expect(forgotten.mock.calls).toEqual([[newest]])
  })
)

// Breaks when the row is locked and selected before the server has answered for its member. The person would then read of
// a locked draft, though nothing was locked. The account is said to have changed only where the answer says so.
it.live.each<{ readonly found: string; readonly answer: SiteAnswer; readonly reason: string }>([
  { found: "the server refuses the member", answer: { kind: "AnotherMember" }, reason: "NotUpgraded" },
  { found: "the answer is for somebody else", answer: { kind: "AnotherAccount" }, reason: "Changed" },
  { found: "the site answers with an error", answer: { kind: "Unavailable" }, reason: "NotUpgraded" },
  { found: "the site does not answer", answer: { kind: "NoAnswer" }, reason: "NotUpgraded" }
])(
  "renews nothing, and leaves the record as it was, where $found",
  Effect.fnUntraced(function* ({ answer, reason }): Effect.fn.Return<void> {
    const { device, renew } = yield* preparedBrowser
    const before = device.index()
    MutableRef.set(device.site, answer)
    const problem = yield* renew(member).pipe(Effect.flip, Effect.orDie)
    expect(problem.reason).toBe(reason)
    expect(device.index()).toBe(before)
    expect(forgotten).not.toHaveBeenCalled()
  })
)

// Breaks when a sign-in during the question itself goes unseen: the draft of the person before would be shut.
it.live(
  "renews nothing where somebody signed in while the server was asked",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const { device, renew } = yield* preparedBrowser
    const before = device.index()
    const answer = device.holdAnswer()
    const renewing = yield* Effect.forkChild(renew(member).pipe(Effect.flip, Effect.orDie))
    yield* answer.reached
    yield* signInTold("another sign-in")
    yield* answer.release
    expect((yield* Fiber.join(renewing)).reason).toBe("Changed")
    expect(device.index()).toBe(before)
  })
)

// Breaks when renewing becomes a second way to prepare a browser.
it.live(
  "renews nothing for a member this browser was not prepared for",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const { device, renew } = yield* preparedBrowser
    const other = MemberKey.make("mem_marcus/org_prairie")
    const problem = yield* renew(other).pipe(Effect.flip, Effect.orDie)
    expect(problem.reason).toBe("Unprepared")
    expect(device.asked).toEqual([])
    expect(installed).not.toHaveBeenCalled()
  })
)
