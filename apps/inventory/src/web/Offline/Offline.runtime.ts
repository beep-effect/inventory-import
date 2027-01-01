/**
 * The offline page has its own registry. It starts no session, model, analytics or upload service.
 * Retiring a page closes its candidate and invalidates every outstanding callback before redrawing.
 *
 * @packageDocumentation
 */

import { scheduleTask } from "@effect/atom-react/RegistryContext"
import * as A from "effect/Array"
import * as Data from "effect/Data"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Eq from "effect/Equal"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as Result from "effect/Result"
import * as Atom from "effect/reactivity/Atom"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"

import { pageRuntime } from "@beep/browser/PageRuntime"
import { browserWindow } from "@beep/browser/Window"

import { changedKey } from "@inventory/access-web/Session/Session.data"
import type { ImportView } from "@inventory/catalog-contract/Import/Import.read"
import { ImportNotFound } from "@inventory/catalog-contract/Import/Import.rejection"
import { ChoiceDelivery } from "@inventory/catalog-domain/Delivery/values/ChoiceDelivery.value"
import type { SharedDraft } from "@inventory/catalog-domain/Delivery/values/SharedDraft.value"
import { SharingState } from "@inventory/catalog-domain/Delivery/values/Sharing.value"
import type { Enrollment, KeptBecause, OwnerAccess } from "@inventory/catalog-local/Draft"
import { Command, Draft, SharingCommand } from "@inventory/catalog-local/Draft"
import type { Comparison } from "@inventory/catalog-web/Review/OfflineComparison.rules"
import { comparedKeys } from "@inventory/catalog-web/Review/OfflineComparison.rules"
import type { TypedCell } from "@inventory/catalog-web/Review/OfflineReview.screen"

import { enrollmentRefusal, selected, senderOf } from "./Access.rules.ts"
import { disable, resumeCleanup } from "./Cleanup.browser.ts"
import { comparisonPace } from "./Comparing.data.ts"
import { compareRound } from "./Comparing.rules.ts"
import { recheck } from "./Enrollment.browser.ts"
import type { PressedSheet, Restored } from "./Files.browser.ts"
import { forgetUnread, record, recordPress, recordSharing, restore } from "./Files.browser.ts"
import { forgetResult, noteFound } from "./Handover.browser.ts"
import { indexNow } from "./Index.browser.ts"
import { indexKey } from "./Index.data.ts"
import { forgetCopy, letGo } from "./LettingGo.browser.ts"
import type { Operation, Owner, Saved } from "./Owner.browser.ts"
import { connect, operation } from "./Owner.browser.ts"
import type { Access } from "./Permission.browser.ts"
import { authorize } from "./Permission.browser.ts"
import { Question, letGoElsewhere, openedInstead } from "./Recovery.rules.ts"
import { readSharedImport } from "./SharedImport.browser.ts"
import type { OmittedLine, Outcome } from "./SharedOutcome.rules.ts"
import { confirmsOf, omittedLines, storedResult } from "./SharedOutcome.rules.ts"
import { copyGoneSentence } from "./SharedWords.rules.ts"
import { asRemoved, hasUncertain, heldBack, importOf, withOpening, withPause } from "./Sharing.rules.ts"
import { OfflineRefusal } from "./values/OfflineRefusal.value.ts"
import type { Prepared } from "./values/Prepared.value.ts"

export type View = Data.TaggedEnum<{
  readonly Opening: {}
  readonly Locked: { readonly problem: OfflineRefusal }
  readonly Workspace: {
    readonly access: Access
    readonly draft: O.Option<Draft>
    /** What the person has to answer before there is a draft. */
    readonly asks: O.Option<Question>
    readonly busy: boolean
    readonly message: O.Option<string>
    readonly retry: O.Option<Operation>
  }
}>
/**
 * Constructors and guards for the mutually exclusive states of the offline page.
 *
 * @category constructors
 */
export const View = Data.taggedEnum<View>()

/**
 * The private page's entire visible state, including the value of a failed press while Retry is available.
 *
 * @category constants
 */
export const view = Atom.make<View>(View.Opening()).pipe(Atom.keepAlive)

/**
 * What this browser's copy of the inventory last answered for the draft on screen. None where the server offers no
 * inventory feed, and until a first answer.
 *
 * @category constants
 */
export const comparison = Atom.make<O.Option<Comparison>>(O.none()).pipe(Atom.keepAlive)

/**
 * How the draft on screen is shared, as the worker last saved it: how far its file is, whether sending is paused and how
 * each choice stands. None for a private draft, and while no draft is open.
 *
 * @category constants
 */
export const sharing = Atom.make<O.Option<SharedDraft>>(O.none()).pipe(Atom.keepAlive)

/**
 * Whether the person chose the file on screen under the words that it will be shared. Without that it stays private.
 *
 * @category constants
 */
export const sharingTold = Atom.make(false).pipe(Atom.keepAlive)

/**
 * Whether the person has just left a question for the file choice, so that the keyboard goes there with them.
 *
 * @category constants
 */
export const questionLeft = Atom.make(false).pipe(Atom.keepAlive)

/**
 * The link to the online import that the page shows in the place of the file choice, while it is drawn.
 *
 * @category constants
 */
export const onlineLink = Atom.make<O.Option<HTMLAnchorElement>>(O.none()).pipe(Atom.keepAlive)

/**
 * The link to the online import once the keyboard should go there, whichever comes first: the link or the wish.
 *
 * @category getters
 */
export const linkToFocus = Atom.make((get) => (get(questionLeft) ? get(onlineLink) : O.none<HTMLAnchorElement>()))

/**
 * How often a pressed sheet ended in a question again, so that the keyboard goes back to the question each time. A read
 * of the page's own does not count.
 *
 * @category constants
 */
export const sheetsAnswered = Atom.make(0).pipe(Atom.keepAlive)

/**
 * Whether this page's worker may send now. It names whom it sends for only after the server answered this page, and
 * nothing leaves a disconnected browser.
 *
 * @category models
 */
export const sending = Atom.make(false).pipe(Atom.keepAlive)

/**
 * Whether the worker saves edits, or could open only the last save, as it said last. It sends nothing from a last save.
 *
 * @category constants
 */
export const ownerAccess = Atom.make<OwnerAccess>("Writing").pipe(Atom.keepAlive)

/**
 * The stored Result of the shared import, once the import was confirmed and this page read it. It outlives the copy of
 * the draft, so that the person can still read which choices it lacks.
 *
 * @category constants
 */
export const outcome = Atom.make<O.Option<Outcome>>(O.none()).pipe(Atom.keepAlive)

/**
 * Whether the server said that the shared import is gone, when this page last read it. Anyone who may import can remove
 * one that was not confirmed. The draft here stays.
 *
 * @category constants
 */
export const removedOnline = Atom.make(false).pipe(Atom.keepAlive)

/**
 * Why the last press changed nothing. None from the next press on, whether that one is saved or not.
 *
 * @category constants
 */
export const kept = Atom.make<O.Option<KeptBecause>>(O.none()).pipe(Atom.keepAlive)

/**
 * A single local registry with none of the online application's mounted reads.
 *
 * @category constants
 */
export const localRegistry = AtomRegistry.make({ scheduleTask, defaultIdleTTL: 400 })
const show = (next: View) => localRegistry.set(view, next)
const workspace = () => O.filter(O.some(localRegistry.get(view)), View.$is("Workspace"))

/** What the page says of a change that is on screen and not on the device. */
const stillHere = "Not saved. Your last change is still in this tab."

const run = (program: Effect.Effect<void>) => {
  pageRuntime().runFork(program)
}

/** A save that another tab or the worker told of. Each file counts its own revisions. */
interface Notice {
  readonly file: string
  readonly revision: number
}

let live = O.none<Owner>()
let watching = O.none<Enrollment>()
// Never put an unsaved command in the locked view or persistent storage.
let waiting = O.none<{ readonly scope: string; readonly action: Operation }>()
// The grant the server answered for since this page was opened. Another one may show the draft, and sends nothing.
let checked = O.none<string>()
let notified = O.none<Notice>()
// A pause another tab saved under this page's grant. Only a new grant can end it.
let pausedElsewhere = false
let takeover = false
// The record said that another tab let go of what this page shows. A read that has ended since may have settled it.
let leftElsewhere = false
let generation = 0
// Once for each connection: a share that could not be saved waits for the next one.
let askedToShare = false
// What this browser's pages know of the shared import, and the last opening of it this page reported to the worker.
let handover: Prepared["handover"] = O.none()
let askedOpening = 0
// The file that all this page knows of a shared import belongs to.
let about = O.none<string>()
// Whether the browser says that it has a network. The page's window answers once it has started.
let hasNetwork = () => true
// The connection went while this opening was under way, so an answer from before says nothing of now.
let disconnected = false
// The server answered this page's own check, and the connection was not lost since.
let reachable = false
// The network came back while a cell held typed text. A check opens the page again, and the text would go with it.
let recheckDue = false
// One read of the shared import at a time, and whether a look that came while it was under way still has to ask.
let looking = false
let lookedAgain = false
// The stored Result, with every choice it lacks, was drawn on this page.
let shownResult = false
// The record and the revision under which the copy could not go. Only a change of either is worth a new attempt.
let staying = O.none<{ readonly record: SharedDraft; readonly revision: number }>()
// A round tries such a copy once more, for the page that marked it may have closed before it told this one.
let stayingRetried = false
// Another tab had a press under way when this page last read the browser's index.
let pressedElsewhere = false
// The last message about a file. No other message outlives a check of the page's own, which may have ended its reason.
let fileNote = O.none<string>()
// The last message that only tells what became of a workbook. It asks for nothing, so no change of rights can end it.
let fate = O.none<string>()
// The review cells a person typed into and has not left. What they hold is saved nowhere yet.
let typed = HashMap.empty<TypedCell["row"], TypedCell["holds"]>()
// The worker stopped while a cell held typed text. Locking the page waits, so that the text is not lost with it.
let stopped = O.none<OfflineRefusal>()
// Whether this page knows of a copy here whose import was shared. Only such a copy goes because its import was confirmed.
let wasShared = false
let comparing = false
let comparedScope = O.none<string>()
let keyed = O.none<{ readonly id: string; readonly revision: number; readonly keys: ReadonlyArray<string> }>()
const retire = () => {
  generation++
  comparing = false
  watching = O.none()
  notified = O.none()
  pausedElsewhere = false
  takeover = false
  leftElsewhere = false
  askedToShare = false
  handover = O.none()
  askedOpening = 0
  about = O.none()
  reachable = false
  disconnected = false
  recheckDue = false
  looking = false
  lookedAgain = false
  shownResult = false
  staying = O.none()
  pressedElsewhere = false
  typed = HashMap.empty()
  stopped = O.none()
  wasShared = false
  O.map(live, (owner) => owner.close())
  live = O.none()
  localRegistry.set(sending, false)
  localRegistry.set(ownerAccess, "Writing")
  localRegistry.set(sharing, O.none())
  localRegistry.set(sharingTold, false)
  localRegistry.set(questionLeft, false)
  localRegistry.set(removedOnline, false)
  localRegistry.set(kept, O.none())
}
const shared = () => localRegistry.get(sharing)
/**
 * The keyboard's focus has reached the file choice. It goes there once for each question the person leaves.
 *
 * @category programs
 */
export const focusArrived = () => localRegistry.set(questionLeft, false)
const accessNow = (access: Access) => (pausedElsewhere ? withPause(access) : heldBack({ access, shared: shared() }))
// Stored costs and vendors leave the page with the access that showed them.
const forgetComparison = () => {
  comparedScope = O.none()
  keyed = O.none()
  localRegistry.set(comparison, O.none())
}
// The Result of an import, its people and the choices it lacks belong to one membership and one file.
const forgetOutcome = () => localRegistry.set(outcome, O.none())
const remember = () => {
  O.map(workspace(), ({ access, retry }) => {
    waiting = O.map(retry, (action) => ({ scope: access.row.enrollment.scope, action }))
  })
}
const hide = (problem: OfflineRefusal) => {
  remember()
  if (
    problem.reason === "Removed" ||
    problem.reason === "Changed" ||
    problem.reason === "Renewed" ||
    problem.reason === "Cleanup" ||
    problem.reason === "Unprepared"
  )
    waiting = O.none()
  retire()
  forgetComparison()
  forgetOutcome()
  show(View.Locked({ problem }))
}
const changed = () => hide(OfflineRefusal.make({ reason: "Changed" }))
const fatal = () => hide(OfflineRefusal.make({ reason: "Storage" }))

interface Comparable {
  readonly owner: Owner
  readonly keys: ReadonlyArray<string>
}

/** The keys of one revision, worked out once: a long file takes a whole review to read. */
const keysOf = (draft: Draft): ReadonlyArray<string> => {
  const { revision, source } = draft
  const known = O.filter(keyed, (last) => last.id === source.id && last.revision === revision)
  if (O.isSome(known)) return known.value.keys
  const storedItems = O.match(localRegistry.get(comparison), { onNone: () => [], onSome: ({ items }) => items })
  const keys = comparedKeys({ ...Draft.inputs(draft), storedItems })
  keyed = O.some({ id: source.id, revision, keys })
  return keys
}

/** The review on screen and whom to ask about it. None during a round, and where the server offers no feed. */
const comparable = (): O.Option<Comparable> => {
  if (comparing) return O.none()
  const held = workspace()
  if (O.isNone(held) || O.isNone(live) || !held.value.access.feed) return O.none()
  const owner = live.value
  return held.value.draft.pipe(
    O.filter((draft) => draft.reviewing),
    O.map((draft) => ({ owner, keys: keysOf(draft) }))
  )
}

// One round at a time, beside the page's own work. Its answer may belong to an older draft, so the keys are looked at
// once more when it ends.
const compare = ({ keys, owner }: Comparable): void => {
  comparing = true
  const token = generation
  run(
    compareRound({ keys, last: localRegistry.get(comparison), ask: owner.compare }).pipe(
      Effect.map((next) => {
        if (token !== generation) return
        comparing = false
        localRegistry.set(comparison, next)
        comparable().pipe(
          O.filter((now) => !Eq.equals(now.keys, keys)),
          O.map(compare)
        )
      })
    )
  )
}

/** Ask at once about a SKU the last answer does not cover. */
const compareNew = () => {
  const asked = O.map(localRegistry.get(comparison), (last) => last.asked)
  comparable().pipe(
    O.filter(({ keys }) => O.isNone(asked) || !A.every(keys, (key) => HashSet.has(asked.value, key))),
    O.map(compare)
  )
}

/** The worker does not say when its copy changed, so ask again while someone can see the review. */
const compareAgain = (page: Window) => {
  if (page.document.visibilityState === "visible") O.map(comparable(), compare)
}

const publish = (input: {
  readonly access: Access
  readonly draft: O.Option<Draft>
  readonly message: O.Option<string>
}) => {
  show(
    View.Workspace({
      ...input,
      access: accessNow(input.access),
      asks: O.none(),
      busy: false,
      retry: O.none()
    })
  )
  // The answer to a press came before its draft was on screen, so the list could not name that press yet.
  nameOmitted()
  goOn()
}

const say = (message: string) => {
  O.map(workspace(), (state) => show(View.Workspace({ ...state, message: O.some(message) })))
}

/**
 * Keep a validation refusal beside the file picker without opening any file.
 *
 * @category programs
 */
export const sayOfFile = (message: string) => {
  fileNote = O.some(message)
  say(message)
}

// A reconnect may have interrupted a press or followed a quota refusal. Never repeat it.
// A fresh durable revision wins, including a press that committed before its reply was lost.
const stillUnsaved = ({ draft, retry }: { readonly draft: O.Option<Draft>; readonly retry: O.Option<Operation> }) =>
  O.filter(
    retry,
    ({ command }) =>
      !Command.guards.Read(command) &&
      !Command.guards.Stage(command) &&
      O.exists(draft, (saved) => saved.source.id === command.id && saved.revision === command.revision)
  )

const lostOf = (asks: O.Option<Question>) => O.filter(asks, Question.$is("Lost"))
const askedNow = () => O.flatMap(workspace(), ({ asks }) => asks)

/** The file on screen: that of the draft, or the one a question is about. */
const fileOf = ({ asks, draft }: Pick<Restored, "asks" | "draft">) =>
  draft.pipe(
    O.map(({ source }) => source.id),
    O.orElse(() => O.map(asks, ({ draftId }) => draftId))
  )

/** What the page showed before its own check of the access took it off the screen, and what it said beside it. */
interface Before extends Pick<Restored, "asks" | "draft"> {
  readonly said: O.Option<string>
  readonly scope: string
  readonly noNewFiles: boolean
  readonly editable: boolean
}

/**
 * The page as it is now, for a check of its own to come back to. Of its words only a note about a file is kept. None
 * where a change waits for its retry, which is said anew, and where a page without a draft is at work.
 */
const beforeCheck = (): O.Option<Before> =>
  workspace().pipe(
    O.filter(({ busy, draft, retry }) => O.isNone(retry) && (!busy || O.isSome(draft))),
    O.map(({ access, asks, draft, message }) => ({
      asks,
      draft,
      said: O.filter(message, (words) => O.contains(fileNote, words)),
      scope: access.row.enrollment.scope,
      noNewFiles: access.noNewFiles,
      editable: access.editable
    }))
  )

/**
 * What a check of the page's own leaves of the words beside the file choice. That a copy is gone stays true, with the way
 * on that the check has found. What became of a workbook stays true as it was said. Other words without a draft may tell
 * the person to choose a file here. That holds only while the site takes one and the person may give it.
 */
const saidAfterCheck = (input: { readonly page: Before; readonly access: Access }): O.Option<string> => {
  const { access, page } = input
  if (O.contains(page.said, copyGoneSentence(page))) return O.some(copyGoneSentence(access))
  if (O.isSome(page.said) && Eq.equals(page.said, fate)) return fate
  const isSameChoice = page.editable === access.editable && page.noNewFiles === access.noNewFiles
  return O.filter(page.said, () => O.isSome(page.draft) || isSameChoice)
}

/**
 * What the page said before a read or a save of its own, as long as it still shows the same file, or none. Only a press
 * of the person ends a message.
 */
const stillSaid = (input: {
  readonly restored: Pick<Restored, "asks" | "draft">
  readonly said: O.Option<string>
  readonly before: O.Option<Before>
}): O.Option<string> => {
  const { before, restored, said } = input
  const isSame = (state: Pick<Restored, "asks" | "draft">) =>
    Eq.equals(fileOf(state), fileOf(restored)) && O.isSome(state.draft) === O.isSome(restored.draft)
  return O.filter(said, () =>
    workspace().pipe(
      O.orElse(() => before),
      O.exists(isSame)
    )
  )
}

/** Whether the file this page shows is an import, as the worker's report or the browser's record tells. */
const isShared = () => O.isSome(handover) || O.exists(shared(), (record) => O.isSome(importOf(record)))

/**
 * Forgets the sharing of a file that made way for another, whose own record tells how it stands. A draft that is there
 * ends the Result of the last one. A cleared draft has no copy here that an import could have replaced.
 */
const settleAnother = (input: { readonly restored: Restored; readonly row: O.Option<Prepared> }) => {
  const { restored, row } = input
  const now = fileOf(restored)
  if (O.isSome(now) && !Eq.equals(now, about)) {
    if (O.isSome(about)) forgetShared()
    row.pipe(
      O.flatMap((entry) => entry.handover),
      showHandover
    )
  }
  if (O.isSome(now)) wasShared = O.exists(restored.draft, isShared)
  about = now
  if (O.isSome(restored.draft) && O.exists(localRegistry.get(outcome), ({ gone }) => gone)) forgetOutcome()
}

/** Forgets the sharing of a file that is gone, and says so of a shared copy. A cleared draft was no copy any more. */
const settleGone = (input: { readonly restored: Restored; readonly access: Access }): O.Option<string> => {
  const { access, restored } = input
  if (O.isSome(fileOf(restored))) return O.none()
  const isGone = wasShared
  forgetShared()
  return O.liftPredicate(copyGoneSentence(access), () => isGone)
}

/**
 * What became of the workbook this page asked about, where another tab saved a draft before a sheet was chosen, or let
 * the workbook go. Of one the person let go here, only a draft that took its place is said, without a cause.
 */
const givenUp = (input: {
  readonly restored: Restored
  readonly row: O.Option<Prepared>
  readonly left: boolean
}): O.Option<string> => {
  const { left, restored, row } = input
  const now = fileOf(restored)
  return askedNow().pipe(
    O.filter(Question.$is("Sheet")),
    O.filter(({ draftId }) => !O.contains(now, draftId)),
    O.flatMap(({ draftId, fileName }) =>
      O.match(restored.draft, {
        onNone: () => O.liftPredicate(letGoElsewhere(fileName), () => !left),
        onSome: ({ source }) => {
          const gaveWay = !left && O.exists(row, (entry) => O.contains(entry.gaveWay, draftId))
          return O.some(openedInstead({ dropped: fileName, gaveWay, opened: source.start.head.fileName }))
        }
      })
    )
  )
}

/** What the record says of the promise beside the choice of the file on screen. */
const showPromise = (row: O.Option<Prepared>) =>
  localRegistry.set(
    sharingTold,
    O.exists(row, (entry) => entry.sharingTold)
  )

/**
 * Where the keyboard goes once a read ended: after a pressed sheet to the question that is asked again, or to the file
 * choice where nothing is left to ask about. A file choice that comes later takes no focus.
 */
const settleFocus = (input: Pick<Restored, "asks" | "draft"> & { readonly sheet: O.Option<PressedSheet> }) => {
  const hasFile = O.isSome(fileOf(input))
  if (hasFile) localRegistry.set(questionLeft, false)
  if (O.isNone(input.sheet)) return
  if (!hasFile) localRegistry.set(questionLeft, true)
  if (O.isSome(input.asks)) localRegistry.update(sheetsAnswered, Num.increment)
}

const read = (input: {
  readonly owner: Owner
  readonly access: Access
  readonly file: O.Option<File>
  readonly sheet: O.Option<PressedSheet>
  readonly retry: O.Option<Operation>
  /** Whether the person has just left the question on screen. */
  readonly left?: boolean
  /** What the page said before it read of its own accord. None after a press of the person. */
  readonly said: O.Option<string>
  /** What was on screen before a check of the page's own, which shows nothing until this read has ended. */
  readonly before?: O.Option<Before>
}) => {
  const token = generation
  const { access } = input
  const progress = (words: string) => {
    if (token === generation) say(words)
  }
  return restore({ ...input, progress }).pipe(
    // Only the kind of failure. A file's name and its cells stay out of every log.
    Effect.tapError((error) =>
      Effect.logDebug("The page did not open the saved work.").pipe(
        Effect.annotateLogs({ "error.type": "problem" in error ? error.kind : error.reason })
      )
    ),
    Effect.match({
      onFailure: (error) => {
        if (token !== generation) return
        if ("problem" in error) {
          settleFocus({ asks: O.none(), draft: O.none(), sheet: input.sheet })
          fileNote = O.some(error.problem + " " + error.todo)
          publish({ access, draft: O.none(), message: fileNote })
        } else hide(error)
      },
      onSuccess: (restored) => {
        if (token !== generation) return
        // Read in this step: a promise that another tab has kept meanwhile may not be drawn as it was before.
        const index = indexNow()
        if (O.isNone(index)) return hide(OfflineRefusal.make({ reason: "Storage" }))
        const { asks, draft, letGo, note } = restored
        const file = fileOf(restored)
        const before = O.flatten(O.fromUndefinedOr(input.before))
        const said = stillSaid({ restored, said: input.said, before })
        const row = O.filter(selected(index.value), (entry) => O.isSome(file) && Eq.equals(entry.file, file))
        const retry = stillUnsaved({ retry: input.retry, draft })
        waiting = O.none()
        showPromise(row)
        settleAnother({ restored, row })
        settleFocus({ asks, draft, sheet: input.sheet })
        keepReport({ expected: access.row.enrollment, read: true })
        const unsaved = O.map(retry, () => stillHere)
        const became = givenUp({ restored, row, left: input.left === true })
        fate = O.firstSomeOf([O.filter(note, () => letGo), became, fate])
        const aboutFile = O.firstSomeOf([settleGone({ restored, access }), note, became])
        fileNote = O.orElse(aboutFile, () => fileNote)
        const message = O.firstSomeOf([aboutFile, unsaved, said])
        show(View.Workspace({ access: accessNow(access), asks, draft, message, busy: false, retry }))
        nameOmitted()
        goOn()
        lookAtImport()
      }
    })
  )
}

// A record keeps the revision of a cleared draft, and reading it once more finds nothing new.
const isOnScreen = (input: { readonly next: Notice; readonly state: Pick<Restored, "asks" | "draft"> }) => {
  const { next, state } = input
  const lost = lostOf(state.asks)
  if (O.exists(lost, ({ draftId }) => draftId === next.file)) return true
  return O.exists(state.draft, ({ revision, source }) => source.id === next.file && revision >= next.revision)
}

/** Whether another tab let go of the copy or the workbook, or acknowledged the cleared draft, that this page shows. */
const isLeftElsewhere = ({ file }: Prepared) =>
  O.exists(
    workspace(),
    ({ asks, draft }) =>
      (O.isNone(file) && O.isSome(draft)) || O.exists(asks, ({ draftId }) => !O.contains(file, draftId))
  )

/**
 * Whether the record still disagrees with what is shown. It may have changed during a read that has taken it in since,
 * and one more read would wipe what the first one said of a file that is gone.
 */
const stillLeft = () => leftElsewhere && indexNow().pipe(O.flatMap(selected), O.exists(isLeftElsewhere))

/** Whether anything asks for another read of what is shown. Every reason is used up by asking. */
const takeReasons = (state: Pick<Restored, "asks" | "draft">) => {
  const newer = O.exists(notified, (next) => !isOnScreen({ next, state }))
  const isDue = takeover || newer || stillLeft()
  notified = O.none()
  leftElsewhere = false
  takeover = false
  return isDue
}

// Re-read through the owner after takeover or a later revision. A notification alone cannot put a row on screen.
const refresh = (): void => {
  const held = workspace()
  if (O.isNone(held) || held.value.busy || O.isSome(held.value.retry) || O.isNone(live)) return
  const { access, message: said } = held.value
  if (!takeReasons(held.value)) return
  show(View.Workspace({ ...held.value, busy: true }))
  run(read({ owner: live.value, access, file: O.none(), sheet: O.none(), retry: O.none(), said }))
}

const notice = (next: Notice) => {
  if (!O.exists(notified, (seen) => seen.file === next.file && seen.revision >= next.revision)) notified = O.some(next)
  refresh()
}

const keepReport = (input: { readonly expected: Enrollment; readonly read: boolean }) =>
  run(
    recordSharing({ ...input, latest: shared }).pipe(
      Effect.ignore({
        log: "Debug",
        message: "The page did not save the worker's pause. The next read copies it again."
      })
    )
  )

// The atom follows every report at once. The page's own record follows once the first read may have been drawn.
const heard = (input: { readonly expected: Enrollment; readonly report: O.Option<SharedDraft> }) => {
  const { expected, report } = input
  const isNews = O.isSome(report) && !Eq.equals(O.map(shared(), standing), O.map(report, standing))
  localRegistry.set(sharing, report)
  if (O.isNone(live) || O.isNone(report)) return
  if (O.isSome(importOf(report.value))) wasShared = true
  O.map(workspace(), (state) => show(View.Workspace({ ...state, access: accessNow(state.access) })))
  keepReport({ expected, read: false })
  nameOmitted()
  if (isNews) lookAtImport()
  letCopyGo()
}

// A press on Resume ended the page's own pause in the recheck before this. The worker's ends here, before any read
// could save it again.
const resumeWorker = Effect.fnUntraced(function* (owner: Owner): Effect.fn.Return<void, OfflineRefusal> {
  const { draft, sharing } = yield* owner.send(operation(Command.cases.Read.make({})))
  if (O.isNone(draft) || !O.exists(sharing, (found) => found.sharing.paused)) return
  yield* owner.share(SharingCommand.cases.Resume.make({ id: draft.value.source.id }))
})

const connected = Effect.fnUntraced(function* (input: {
  readonly start: Parameters<typeof connect>[0]
  readonly resume: () => boolean
}): Effect.fn.Return<Owner, OfflineRefusal> {
  const owner = yield* connect(input.start)
  if (input.resume()) yield* resumeWorker(owner).pipe(Effect.onError(() => Effect.sync(owner.close)))
  return owner
})

const reach = Effect.fnUntraced(function* (
  mode: "Local" | "OnlineEntry" | "Recheck" | "Resume"
): Effect.fn.Return<Access, OfflineRefusal> {
  if (mode === "Recheck" || mode === "Resume") return yield* recheck({ resume: mode === "Resume" })
  yield* resumeCleanup(O.none())
  const access = yield* authorize({ expected: O.none(), write: false })
  return mode === "Local" ? access : yield* recheck({ resume: false })
})

const senderFor = (access: Access) => senderOf({ access, rechecked: O.contains(checked, access.row.enrollment.grant) })
const sharesNow = (access: Access) => O.isSome(senderFor(access))

type OpeningMode = Parameters<typeof reach>[0]

// Opening the last save asks the server nothing, so only the browser can tell that the network went after the last check.
// A check that the server answered is the better witness: a browser can say that it is offline while the site answers.
const isConnected = (mode: OpeningMode) => (mode === "Local" ? hasNetwork() : !disconnected)

interface OpenedAccess {
  readonly access: Access
  readonly mode: OpeningMode
}

const reachesImport = ({ access, mode }: OpenedAccess) =>
  isConnected(mode) && O.contains(checked, access.row.enrollment.grant)
const sendsNow = ({ access, mode }: OpenedAccess) => isConnected(mode) && sharesNow(access)

const open = (mode: OpeningMode) => {
  if (mode === "Recheck" || mode === "Resume") remember()
  // Reopen last save is the explicit discard action on an unlocked workspace.
  if (mode === "Local" && O.isSome(workspace())) waiting = O.none()
  // The last save opens without a check, so one that is due stays due.
  const isStillDue = mode === "Local" && recheckDue
  // Only the page's own check is a "Recheck" of what is on screen. Every other opening is a press of the person.
  const shown = mode === "Recheck" ? beforeCheck() : O.none()
  retire()
  recheckDue = isStillDue
  show(View.Opening())
  const token = generation
  const denied = (problem: OfflineRefusal) => {
    if (generation !== token) return
    if (!isTyping()) return hide(problem)
    stopped = O.some(problem)
    say("Saving stopped on this device. Leave the cell to keep what you typed for a retry.")
  }
  const opening = Effect.gen(function* () {
    const access = yield* reach(mode)
    if (token !== generation) return
    const { enrollment } = access.row
    if (mode !== "Local") checked = O.some(enrollment.grant)
    watching = O.some(enrollment)
    about = access.row.file
    showHandover(access.row.handover)
    pressedElsewhere = access.row.pressing
    // Another tab may be letting a confirmed copy go. Whether a copy is here is for the read to tell.
    wasShared = O.exists(access.row.handover, () => access.row.leaving)
    // Reopening the last save asks for no new check, and a page checked before may still read the import.
    reachable = reachesImport({ access, mode })
    if (!O.contains(comparedScope, enrollment.scope)) forgetOutcome()
    // The last answer outlives a reconnect of the same membership, and nothing else.
    if (!access.feed || !O.contains(comparedScope, enrollment.scope)) forgetComparison()
    comparedScope = O.some(enrollment.scope)
    const owner = yield* connected({
      resume: () => mode === "Resume" && access.editable && token === generation,
      start: {
        enrollment,
        feed: access.feed,
        sharesAs: senderFor(access),
        denied,
        access: (told) => {
          if (token === generation) localRegistry.set(ownerAccess, told)
        },
        sharing: (report) => {
          if (token === generation) heard({ expected: enrollment, report })
        },
        takeover: () => {
          if (token !== generation) return
          takeover = true
          refresh()
        },
        changed: (draft) => {
          if (token !== generation || O.isNone(draft)) return
          notice({ file: draft.value.source.id, revision: draft.value.revision })
        }
      }
    })
    if (token !== generation) return owner.close()
    live = O.some(owner)
    localRegistry.set(sending, sendsNow({ access, mode }))
    const retry = waiting.pipe(
      O.filter((prior) => prior.scope === enrollment.scope),
      O.map((prior) => prior.action)
    )
    // Another member's words are not said here.
    const before = O.filter(shown, ({ scope }) => scope === enrollment.scope)
    const said = O.flatMap(before, (page) => saidAfterCheck({ page, access }))
    // The words may have changed, and the next check keeps only those of the last note.
    fileNote = O.orElse(said, () => fileNote)
    yield* read({ owner, access, file: O.none(), sheet: O.none(), retry, said, before })
  })
  run(
    opening.pipe(
      Effect.catch((error) => Effect.sync(() => denied(error))),
      Effect.catchCause(() =>
        Effect.sync(() => {
          if (generation === token) fatal()
        })
      )
    )
  )
}

/**
 * On a connected launch, verify the session before showing a previously eligible draft. A sticky lock
 * still needs an explicit check. A disconnected launch never tries the network.
 *
 * @category programs
 */
export const openWorkspace = (mode: "Local" | "OnlineEntry" | "Recheck") => open(mode)

/**
 * Ends a pause, and nothing else does. Only the person's own press may call it.
 *
 * **Details**
 *
 * The server is asked first. Where the member may edit again, the draft can be changed once more, and a shared one is
 * sent on. For a viewer, or without an answer, the pause stays.
 *
 * @category programs
 */
export const resumeSharing = () => {
  if (O.exists(workspace(), ({ access, busy }) => access.paused && !busy)) open("Resume")
}

/** The page without a draft at rest, and its worker. */
const withoutDraft = () =>
  O.all({ owner: live, state: workspace() }).pipe(O.filter(({ state }) => !state.busy && O.isNone(state.draft)))

/**
 * Keep the file and start the same reader used online. A site that offers offline import no more takes no new file.
 *
 * @category programs
 */
export const chooseFile = (file: File) => {
  withoutDraft().pipe(
    O.filter(({ state: { access, asks } }) => access.editable && !access.noNewFiles && O.isNone(asks)),
    O.map(({ owner, state }) => {
      localRegistry.set(questionLeft, false)
      show(View.Workspace({ ...state, busy: true, message: O.none() }))
      run(read({ owner, access: state.access, file: O.some(file), sheet: O.none(), retry: O.none(), said: O.none() }))
    })
  )
}

/**
 * Read the pressed sheet of the workbook this page keeps. Until then nothing of it is a draft.
 *
 * @category programs
 */
export const readSheet = (sheet: string) => {
  withoutDraft().pipe(
    O.filter(({ state }) => state.access.editable),
    O.bind("asked", ({ state }) => O.filter(state.asks, Question.$is("Sheet"))),
    O.map(({ asked, owner, state }) => {
      const pressed = O.some({ draftId: asked.draftId, name: sheet })
      show(View.Workspace({ ...state, busy: true, message: O.none() }))
      run(read({ owner, access: state.access, file: O.none(), sheet: pressed, retry: O.none(), said: O.none() }))
    })
  )
}

/**
 * Leaves a question by the person's own press: the unread workbook is let go, or a cleared draft is acknowledged. Only
 * then does the record forget it, and another file can be chosen. A member who may not edit cannot choose one, so an
 * unread workbook stays.
 *
 * @category programs
 */
export const leaveQuestion = () => {
  withoutDraft().pipe(
    O.bind("asked", ({ state }) => state.asks),
    O.filter(({ asked, state }) => state.access.editable || Question.$is("Lost")(asked)),
    O.map(({ asked, owner, state }) => {
      const { access } = state
      const expected = access.row.enrollment
      const token = generation
      show(View.Workspace({ ...state, busy: true, message: O.none() }))
      const forget = Question.$match(asked, {
        Lost: ({ draftId }) => Effect.asVoid(forgetCopy({ expected, draftId })),
        // Another tab has read it meanwhile, so its draft is opened instead.
        Sheet: ({ draftId }) =>
          forgetUnread({ expected, draftId }).pipe(
            Effect.catchIf(
              ({ reason }) => reason === "Busy",
              () => Effect.void
            )
          )
      })
      run(
        forget.pipe(
          Effect.andThen(
            Effect.sync(() => {
              if (token === generation) localRegistry.set(questionLeft, true)
            })
          ),
          Effect.andThen(
            Effect.suspend(() =>
              token === generation
                ? read({ owner, access, file: O.none(), sheet: O.none(), retry: O.none(), left: true, said: O.none() })
                : Effect.void
            )
          ),
          Effect.catch((error) =>
            Effect.sync(() => {
              if (token === generation) hide(error)
            })
          )
        )
      )
    })
  )
}

interface Press {
  readonly owner: Owner
  readonly access: Access
  readonly draft: Draft
}

/** What the page says of a change that a read did not find. An answer that never came is no news by then. */
const whyNotSaved = (failure: OfflineRefusal) =>
  failure.reason === "Unanswered" ? stillHere : OfflineRefusal.explain(failure)

/** Nobody knows whether the worker did what it was asked. The next read tells. */
const mayBeSaved = (problem: OfflineRefusal) => problem.reason === "Save" || OfflineRefusal.leavesOpen(problem)

/**
 * The press as it was saved, or the latest save where its answer was lost. Only a change of the draft can be retried.
 * What was said before a press of the page's own stays, unless the change is not saved.
 */
const reconciled = Effect.fnUntraced(function* (
  input: Pick<Press, "owner"> & {
    readonly said: O.Option<string>
    readonly saving: Effect.Effect<Saved, OfflineRefusal>
    readonly unsaved: (durable: Draft) => boolean
  }
): Effect.fn.Return<
  {
    readonly saved: O.Option<Saved>
    readonly message: O.Option<string>
    readonly failed: boolean
  },
  OfflineRefusal
> {
  const { owner, said, saving, unsaved } = input
  const result = yield* Effect.result(saving)
  if (Result.isSuccess(result)) return { saved: O.some(result.success), message: said, failed: false }
  const { failure } = result
  if (!mayBeSaved(failure)) return yield* failure
  const saved = yield* owner.send(operation(Command.cases.Read.make({}))).pipe(
    Effect.asSome,
    // Without room even for a read, the value stays on screen, to be saved once there is some.
    Effect.catchIf(
      ({ reason }) => reason === "Full" && failure.reason === "Save",
      () => Effect.succeedNone
    )
  )
  const failed = O.isNone(saved) || O.exists(saved.value.draft, unsaved)
  if (failed) return { saved, message: failure.pipe(whyNotSaved, O.some), failed }
  const restored = { asks: O.none(), draft: O.flatMap(saved, ({ draft }) => draft) }
  const message = O.orElse(stillSaid({ restored, said, before: O.none() }), () =>
    O.some("Reopened the latest save on this device.")
  )
  return { saved, message, failed }
})

const press = (input: {
  readonly held: Press
  readonly saving: Effect.Effect<Saved, OfflineRefusal>
  readonly retry: O.Option<Operation>
  /** What the page said before it pressed of its own accord. None for a press of the person. */
  readonly said: O.Option<string>
}) => {
  const { held, saving, retry, said } = input
  const { access, draft, owner } = held
  const { enrollment } = access.row
  const token = generation
  const save = Effect.gen(function* () {
    if (O.isSome(shared())) yield* recordPress(enrollment)
    const { failed, message, saved } = yield* reconciled({
      owner,
      said,
      saving,
      unsaved: ({ revision }) => O.isSome(retry) && revision === draft.revision
    })
    if (token !== generation) return
    // The answer's own report is on the page by now and names the choice of this press.
    keepReport({ expected: enrollment, read: true })
    if (failed || O.isNone(saved)) {
      show(
        View.Workspace({
          access: accessNow(access),
          asks: O.none(),
          draft: O.some(draft),
          busy: false,
          message,
          retry
        })
      )
      return
    }
    // Another tab let the copy go, or nothing explains it. The read tells which.
    const { draft: stored, kept: unchanged, sharing: reported } = saved.value
    if (O.isNone(stored)) return yield* read({ owner, access, file: O.none(), sheet: O.none(), retry: O.none(), said })
    yield* record({ expected: enrollment, draft: stored.value, sharing: reported })
    if (generation !== token) return
    localRegistry.set(kept, unchanged)
    publish({ access, draft: stored, message })
  })
  run(
    save.pipe(
      Effect.catch((error) =>
        Effect.sync(() => {
          if (generation === token) hide(error)
        })
      )
    )
  )
}

const pressable = (): O.Option<Press> =>
  O.all({ owner: live, state: workspace() }).pipe(
    O.filter(({ state }) => !state.busy && state.access.editable),
    O.flatMap(({ owner, state }) => O.map(state.draft, (draft) => ({ owner, access: state.access, draft })))
  )

const begin = (input: { readonly retry: O.Option<Operation>; readonly said: O.Option<string> }) => {
  const { retry, said } = input
  localRegistry.set(kept, O.none())
  O.map(workspace(), (state) => show(View.Workspace({ ...state, busy: true, message: said, retry })))
}

/** The message on screen, for a press of the page's own to keep. */
const saidNow = () => O.flatMap(workspace(), ({ message }) => message)

/**
 * A refusal keeps the editor mounted. Retry keeps its id and revision and cannot duplicate a committed press.
 *
 * @category programs
 */
export const send = (action: Operation) => {
  O.map(pressable(), (held) => {
    const retry = O.some(action)
    begin({ retry, said: O.none() })
    press({ held, saving: held.owner.send(action), retry, said: O.none() })
  })
}

/**
 * The presses about sharing this page saves for the person.
 *
 * **Details**
 *
 * `Pause` and `Resume` are absent, for {@link resumeSharing} alone ends a pause. `LetGo` is absent too, for the page
 * sends it itself once the stored Result was shown, and forgets the file it keeps for the draft with it.
 *
 * @category models
 */
export type SharingPress = Exclude<SharingCommand, { readonly _tag: "Pause" | "Resume" | "LetGo" }>

const pressSharing = (input: { readonly command: SharingPress; readonly said: O.Option<string> }) => {
  const { command, said } = input
  pressable().pipe(
    O.map((held) => {
      begin({ retry: O.none(), said })
      press({ held, saving: held.owner.share(command), retry: O.none(), said })
    })
  )
}

/**
 * Saves what the person decides about sharing the draft on screen. {@link sharing} and {@link kept} tell what came of it.
 *
 * @category programs
 */
export const share = (command: SharingPress) => pressSharing({ command, said: O.none() })

const isPrivate = O.match({
  onNone: () => true,
  onSome: (record: SharedDraft) => SharingState.guards.Private(record.sharing.state)
})

// The person agreed at the file choice, so nobody presses Share. A press that waits for a retry goes first.
const shareNew = () => {
  const isDue = localRegistry.get(sending) && localRegistry.get(sharingTold) && isPrivate(shared())
  if (askedToShare || !isDue || isTyping()) return
  pressable().pipe(
    O.filter(() => !O.exists(workspace(), ({ retry }) => O.isSome(retry))),
    O.map(({ draft }) => {
      askedToShare = true
      pressSharing({ command: SharingCommand.cases.Share.make({ id: draft.source.id }), said: saidNow() })
    })
  )
}

// A step of the page's own disables every cell, and one that lets the copy go would take the typed text with it.
const isTyping = () => HashMap.some(typed, (holds) => holds())

/** The import's id and how often it was confirmed, where the worker's record has not heard of that confirm yet. */
const unheardOpening = (): O.Option<number> => {
  const record = shared()
  if (O.isNone(record) || O.isNone(handover)) return O.none()
  const { state } = record.value.sharing
  const { importId, opening } = handover.value
  if (!SharingState.guards.Shared(state) || state.importId !== importId) return O.none()
  return opening > Num.max(record.value.opening, askedOpening) ? O.some(opening) : O.none()
}

// A choice made after a confirm must count from it, also while another one still waits. The online Review told this
// browser of the confirm, so no connection is needed.
const reportOpening = () => {
  const opening = unheardOpening()
  if (O.isNone(opening) || isTyping()) return
  pressable().pipe(
    O.filter(() => !O.exists(workspace(), ({ retry }) => O.isSome(retry))),
    O.map(({ draft }) => {
      askedOpening = opening.value
      const command = SharingCommand.cases.Opened.make({ id: draft.source.id, opening: opening.value })
      pressSharing({ command, said: saidNow() })
    })
  )
}

/** Whether the draft is an import, and how many of its choices came too late for a confirm. */
const standing = (record: SharedDraft) => ({
  importId: importOf(record),
  late: A.countBy(record.choices, ({ delivery }) => ChoiceDelivery.guards.Dropped(delivery))
})

const omittedNow = () =>
  O.match(O.all({ draft: O.flatMap(workspace(), ({ draft }) => draft), shared: shared() }), {
    onNone: () => A.empty<OmittedLine>(),
    onSome: omittedLines
  })

// Two frames: the first runs before the browser draws the change, the second once it was drawn. A hidden page draws
// nothing, so its Result was not read.
const onceDrawn = () => {
  const token = generation
  const drawn = () => {
    if (token !== generation) return
    shownResult = O.isSome(localRegistry.get(outcome))
    letCopyGo()
  }
  O.map(browserWindow(), (page) => page.requestAnimationFrame(() => page.requestAnimationFrame(drawn)))
}

// A choice that joins the list was not on screen yet. Without a draft there is no list to read: a page that is still
// opening keeps the one it has.
const nameOmitted = () => {
  if (!O.exists(workspace(), ({ draft }) => O.isSome(draft))) return
  localRegistry.get(outcome).pipe(
    O.filter(({ gone, omitted }) => !gone && !Eq.equals(omitted, omittedNow())),
    O.map((found) => {
      shownResult = false
      localRegistry.set(outcome, O.some({ ...found, omitted: omittedNow() }))
      onceDrawn()
    })
  )
}

const showOutcome = (view: ImportView) => {
  localRegistry.set(removedOnline, false)
  handover = withOpening({ stored: handover, importId: view.id, opening: confirmsOf(view) })
  shownResult = false
  localRegistry.set(
    outcome,
    O.map(storedResult(view), (result) => ({ view, result, omitted: omittedNow(), gone: false }))
  )
  onceDrawn()
  reportOpening()
}

/** The import the draft on screen became, and for whom to read it. */
const sharedImport = () =>
  O.all({ importId: O.flatMap(shared(), importOf), state: workspace() }).pipe(
    O.filter(({ state }) => O.isSome(state.draft)),
    O.map(({ importId, state }) => ({ importId, member: state.access.row.member }))
  )

// The copy here is the only one now. A Result read before belongs to nothing, and must not let the copy go.
const showRemoved = () => {
  localRegistry.set(removedOnline, true)
  forgetOutcome()
  shownResult = false
  handover = O.map(handover, asRemoved)
}

/** What this browser's index knows of the import. A removal that any page of it heard of is said on this one too. */
const showHandover = (known: Prepared["handover"]) => {
  handover = known
  if (O.exists(known, ({ removed }) => removed)) showRemoved()
}

/** What an answered read or a failed one changes on the page. Only the server's own word says that the import is gone. */
const showImport = Result.match({
  onSuccess: showOutcome,
  onFailure: (problem: OfflineRefusal | ImportNotFound) => {
    if (ImportNotFound.is(problem)) showRemoved()
  }
})

/**
 * Whether the shared import may still be confirmed by a colleague, as far as this page knows. Neither the worker nor the
 * server tells the page of a confirm, so it has to ask.
 */
const isOpenOnline = () => O.isNone(localRegistry.get(outcome)) && !localRegistry.get(removedOnline)

/** Read the shared import once: whoever confirmed it, its stored Result is shown here. */
const lookAtImport = () => {
  if (looking) lookedAgain = true
  if (!reachable || looking) return
  O.map(sharedImport(), (which) => {
    looking = true
    lookedAgain = false
    const token = generation
    run(
      readSharedImport(which).pipe(
        Effect.tap((view) =>
          noteFound({ ...which, opening: confirmsOf(view), isCurrent: () => token === generation }).pipe(
            Effect.ignore({ log: "Debug", message: "The page did not save how often the import was confirmed." })
          )
        ),
        Effect.tapError((problem) =>
          ImportNotFound.is(problem)
            ? forgetResult(which).pipe(
                Effect.ignore({ log: "Debug", message: "The page did not save that the import is gone." })
              )
            : Effect.void
        ),
        Effect.result,
        Effect.map((found) => {
          if (token !== generation) return
          looking = false
          // The copy may have gone while the server was asked, and another file may be an import of its own by now.
          const isSame = O.exists(sharedImport(), ({ importId }) => importId === which.importId)
          if (isSame) showImport(found)
          // The answer may be older than the look that came meanwhile. While the import is open the next round asks
          // anyway. Afterwards nothing but a look does.
          if (!isSame || (lookedAgain && !isOpenOnline())) lookAtImport()
        })
      )
    )
  })
}

/** What this page knew of the shared draft goes with its copy, so that the next file starts afresh. */
const forgetShared = () => {
  wasShared = false
  askedToShare = false
  askedOpening = 0
  shownResult = false
  staying = O.none()
  handover = O.none()
  localRegistry.set(removedOnline, false)
  localRegistry.update(
    outcome,
    O.map((found) => ({ ...found, gone: true }))
  )
}

/** Whether this page drew the stored Result of the very import this draft became. */
const wasShownHere = (record: SharedDraft) =>
  shownResult &&
  O.exists(localRegistry.get(outcome), ({ gone, view }) => !gone && O.contains(importOf(record), view.id))

/**
 * The record of a draft whose Result was read here or in the online Review and that has no uncertain request. None once
 * the import was removed online, for the copy is all that is left of the work.
 */
const mayGo = () =>
  shared().pipe(
    O.filter(() => !localRegistry.get(removedOnline) && !O.exists(handover, ({ removed }) => removed)),
    O.filter((record) => {
      const wasRead = wasShownHere(record) || O.exists(handover, ({ resultRead }) => resultRead)
      return wasRead && !hasUncertain(record)
    })
  )

// The import holds the work now. A copy that cannot go yet stays readable, and the next report of the worker tries again.
const letCopyGo = () => {
  const record = mayGo()
  if (O.isNone(record) || isTyping()) return
  const attempt = (draft: Draft) => ({ record: record.value, revision: draft.revision })
  pressable().pipe(
    O.filter(() => !O.exists(workspace(), ({ retry }) => O.isSome(retry))),
    O.filter(({ draft }) => !O.exists(staying, Eq.equals(attempt(draft)))),
    O.map(({ access, draft, owner }) => {
      staying = O.some(attempt(draft))
      stayingRetried = false
      const said = saidNow()
      begin({ retry: O.none(), said })
      const token = generation
      run(
        letGo({ expected: access.row.enrollment, owner, draft, resultShown: wasShownHere(record.value) }).pipe(
          Effect.result,
          Effect.flatMap((result) => {
            if (token !== generation) return Effect.void
            if (Result.isFailure(result) && !mayBeSaved(result.failure)) return Effect.sync(() => hide(result.failure))
            return read({ owner, access, file: O.none(), sheet: O.none(), retry: O.none(), said })
          })
        )
      )
    })
  )
}

const letStayingGo = () => {
  if (O.isNone(staying) || stayingRetried || !O.exists(workspace(), ({ busy }) => !busy)) return
  staying = O.none()
  letCopyGo()
  stayingRetried = true
}

/** Makes the check that waited for the typed text. A change that waits for Retry goes first. */
const recheckLate = (): boolean => {
  const rests = O.exists(workspace(), ({ busy, retry }) => !busy && O.isNone(retry))
  if (!recheckDue || !rests || isTyping()) return false
  openWorkspace("Recheck")
  return true
}

/** What the page does by itself once the draft on screen rests. Each step finds the page busy if one before it began. */
const goOn = () => {
  // A value that was sent just before is the page's retry by now, and hiding the page keeps it.
  if (O.isSome(stopped) && !isTyping()) return hide(stopped.value)
  if (recheckLate()) return
  refresh()
  compareNew()
  shareNew()
  reportOpening()
  letCopyGo()
}

/**
 * Keeps the draft on screen while a person types into a cell of its review, whatever the page reads of the import
 * meanwhile. {@link leaveCell} ends that.
 *
 * @category programs
 */
export const typeInCell = ({ holds, row }: TypedCell) => {
  typed = HashMap.set(typed, row, holds)
}

/**
 * Goes on with what waited while the person typed. A value to save is sent before this, so that it is saved first.
 *
 * @category programs
 */
export const leaveCell = (row: TypedCell["row"]) => {
  typed = HashMap.remove(typed, row)
  goOn()
}

/**
 * Revoke the displayed grant only after the operator has accepted the warning.
 *
 * @category programs
 */
export const forgetWorkspace = () => {
  const held = workspace()
  if (O.isNone(held)) return
  const { enrollment } = held.value.access.row
  retire()
  forgetComparison()
  forgetOutcome()
  show(View.Opening())
  const token = generation
  run(
    disable(enrollment).pipe(
      Effect.match({
        onFailure: (problem) => {
          if (generation === token) hide(problem)
        },
        onSuccess: () => {
          if (generation === token) hide(OfflineRefusal.make({ reason: "Unprepared" }))
        }
      })
    )
  )
}

/**
 * Retry a locked page under the same connection policy as a fresh navigation.
 *
 * @category programs
 */
export const enterWorkspace = (page: Window) => openWorkspace(page.navigator.onLine ? "OnlineEntry" : "Local")

// The press that stopped the copy from going may have saved nothing. Then neither the record nor the revision changes.
const notePress = (isPressing: boolean) => {
  if (pressedElsewhere && !isPressing) staying = O.none()
  pressedElsewhere = isPressing
}

// The browser tells of every write in turn, so the text it hands over may be older than what this page has read.
const observeIndex = () => {
  const same = O.flatMap(indexNow(), selected)
  if (O.isNone(watching)) {
    waiting = O.filter(waiting, (pending) =>
      O.exists(same, (row) => !row.clearing && row.enrollment.scope === pending.scope)
    )
    return
  }
  const problem = enrollmentRefusal({ saved: same, expected: watching.value })
  if (O.isSome(problem)) return hide(problem.value)
  if (O.exists(same, (row) => row.paused)) {
    pausedElsewhere = true
    O.map(workspace(), (state) => show(View.Workspace({ ...state, access: accessNow(state.access) })))
  }
  // What the record says of another file is shown once that file is.
  same.pipe(
    O.filter(({ file }) => Eq.equals(file, about)),
    O.map((row) => {
      showHandover(row.handover)
      showPromise(O.some(row))
    })
  )
  if (O.exists(same, isLeftElsewhere)) {
    leftElsewhere = true
    refresh()
  }
  same.pipe(
    O.flatMap(({ file, revision }) => O.all({ file, revision })),
    O.map(notice)
  )
  same.pipe(
    O.exists(({ pressing }) => pressing),
    notePress
  )
  shareNew()
  reportOpening()
  letCopyGo()
}

/**
 * Recheck on wake, deadline and every change of the browser's signed-in identity.
 *
 * @category programs
 */
export const startPage = (page: Window) => {
  hasNetwork = () => page.navigator.onLine
  const inspect = (force: boolean) => {
    const held = workspace()
    if (O.isNone(held)) return
    const token = generation
    const { access } = held.value
    run(
      Effect.gen(function* () {
        const now = yield* DateTime.now
        if (
          !force &&
          DateTime.isLessThan(now, access.deadline) &&
          !DateTime.isLessThan(now, access.row.observed) &&
          DateTime.isLessThan(now, DateTime.addDuration(access.row.observed, "30 seconds"))
        )
          return
        const result = yield* authorize({ expected: O.some(access.row.enrollment), write: false }).pipe(Effect.result)
        if (token !== generation) return
        if (Result.isFailure(result)) return hide(result.failure)
        O.map(workspace(), (state) => show(View.Workspace({ ...state, access: accessNow(result.success) })))
      })
    )
  }
  page.addEventListener("storage", (event) => {
    if (event.key === changedKey || P.isNull(event.key)) return changed()
    if (event.key !== indexKey) return
    observeIndex()
  })
  page.addEventListener("beforeunload", (event) => {
    if (O.isSome(waiting) || O.exists(workspace(), (state) => state.busy || O.isSome(state.retry)))
      event.preventDefault()
  })
  page.addEventListener("pagehide", () => {
    retire()
    checked = O.none()
    forgetComparison()
    forgetOutcome()
    show(View.Opening())
  })
  const enter = () => enterWorkspace(page)
  page.addEventListener("pageshow", (event) => {
    if (event.persisted) enter()
  })
  page.addEventListener("online", () => {
    // The saved work is still being read. The check waits for it, or nobody would ask again.
    if (O.isNone(workspace())) {
      recheckDue = View.$is("Opening")(localRegistry.get(view))
      return
    }
    if (!isTyping()) return openWorkspace("Recheck")
    recheckDue = true
    // The worker was not told that the network was gone. One that was given a sender goes on sending until the check.
    localRegistry.set(
      sending,
      O.exists(workspace(), ({ access }) => sharesNow(access))
    )
  })
  page.addEventListener("offline", () => {
    disconnected = true
    reachable = false
    recheckDue = false
    localRegistry.set(sending, false)
  })
  const look = () => {
    if (page.document.visibilityState === "visible") lookAtImport()
  }
  page.document.addEventListener("visibilitychange", () => {
    inspect(true)
    compareAgain(page)
    look()
  })
  page.addEventListener("focus", () => {
    inspect(true)
    look()
  })
  page.setInterval(() => inspect(false), 500)
  page.setInterval(() => {
    // A cell may hold its saved value again without being left.
    if (recheckLate()) return
    if (page.document.visibilityState === "visible") letStayingGo()
    compareAgain(page)
    if (isOpenOnline()) look()
  }, comparisonPace)
  enter()
}
