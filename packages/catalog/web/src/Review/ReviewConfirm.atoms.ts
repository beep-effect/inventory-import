/**
 * The Review step's confirm, on its own: the press, the one request it sends, and what the screen says when the server
 * does not make it. The decisions are the catalog's model's (the live review); the confirm names the picture the
 * screen holds and carries nothing else. What it names of the import (its last change, and the digest of what every
 * row becomes) is the press of the model's read of the review (`ImportReview`), the read the rows on screen are drawn
 * from, never the import's view.
 *
 * @packageDocumentation
 */

import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import { dual } from "effect/Function"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as S from "effect/Schema"
import * as Struct from "effect/Struct"
import * as SecureRandom from "effect/crypto/SecureRandom"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import * as Atom from "effect/reactivity/Atom"
import type * as AtomRegistry from "effect/reactivity/AtomRegistry"

import { perKey } from "@beep/browser/PerKey"

import { ConfirmRequest } from "@inventory/catalog-contract/Import/Decision.payload"
import { CommitRejection, DraftMoved, ImportNotFound } from "@inventory/catalog-contract/Import/Import.rejection"
import type { PressPicture } from "@inventory/catalog-contract/Import/Press.payload"
import { pressOf } from "@inventory/catalog-contract/Import/Press.payload"
import { reviewFailures } from "@inventory/catalog-contract/Import/ReviewFailure.catalog"
import { ReviewNotice, reviewNotices } from "@inventory/catalog-contract/Import/ReviewNotice.catalog"
import { ImportPlace } from "@inventory/catalog-contract/Import/values/ImportPlace.value"
import { ReviewFailure } from "@inventory/catalog-contract/Import/values/ReviewFailure.value"
import { ConfirmId } from "@inventory/catalog-contract/values/ConfirmId.id"
import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { registryOf } from "@inventory/client/Api.atoms"
import { onceEnded } from "@inventory/client/Api.rules"
import { apiNow, fitsPastThePage, outlivesThePage } from "@inventory/client/Api.runtime"
import { member, whoIsSignedInAsked } from "@inventory/client/Member.atoms"
import { askWhoIsSignedIn, onceSignedInKnown } from "@inventory/client/Member.runtime"
import { readerWording } from "@inventory/client/Reader.atoms"
import { failureOf } from "@inventory/client/SayError.rules"
import { toastError } from "@inventory/client/Toast.browser"
import { navigate } from "@inventory/ui/Route.browser"
import { toast } from "@inventory/ui/components/toast"

import { call, catalogRuntime } from "../Catalog.runtime.ts"
import { HeldBack } from "../Draft/values/HeldBack.value.ts"
import { MemberRef } from "../Draft/values/MemberRef.value.ts"
import { importAddress } from "../Import/ImportAddress.rules.ts"
import { importViewOf, importViewShownOf } from "../Import/ImportView.atoms.ts"
import { importRefusalFor } from "../Import/ImportWords.rules.ts"
import { askImportAgain, importReviewOf } from "../Import/Imports.atoms.ts"
import { putConfirmed } from "../Import/Imports.runtime.ts"
import { keepPress, pressAnswered } from "../Import/PressBefore.atoms.ts"
import { forgetReview, holdOf } from "./ReviewDraft.atoms.ts"
import { ConfirmHold } from "./values/ConfirmHold.value.ts"

/** Whether the server answered the press, by refusing it: any other failure leaves open what became of it. */
const isRefusal = S.is(CommitRejection)

/** How long a held-back confirm waits before the newer picture is asked for again. */
const heldAskedAgainAfter = "2 seconds"

/** How many times it is asked for again before the button is given back without it. */
const heldAsksAgain = 4

/**
 * Whether the screen holds the picture a held-back confirm waits for: the import's view has reached its place, and so
 * has the review the rows are drawn from, where the screen holds one (`seen`, the change its press names). A press
 * names the review's change, so a newer view beside the refused review is not enough.
 */
const pictureReached = (input: {
  readonly until: ImportPlace.Encoded
  readonly viewed: O.Option<ImportPlace.Encoded>
  readonly seen: O.Option<number>
}): boolean =>
  O.exists(input.viewed, Order.isGreaterThanOrEqualTo(ImportPlace.Order)(input.until)) &&
  O.match(input.seen, { onNone: () => true, onSome: (seen) => seen >= input.until.change })

/** The change the review on screen names in a press. Looked at only where the page reads the review: none is asked for. */
const reviewSeen: {
  (id: ImportId): (get: Atom.AtomContext) => O.Option<number>
  (get: Atom.AtomContext, id: ImportId): O.Option<number>
} = dual(2, (get: Atom.AtomContext, id: ImportId): O.Option<number> =>
  get.registry.getNodes().has(importReviewOf(id))
    ? get(importReviewOf(id)).pipe(
        AsyncResult.value,
        O.map((read) => read.press.seen)
      )
    : O.none()
)

/** True when the two are the same member of the same organization. */
const sameMember: {
  (other: MemberRef): (one: MemberRef) => boolean
  (one: MemberRef, other: MemberRef): boolean
} = dual(
  2,
  (one: MemberRef, other: MemberRef): boolean => one.id === other.id && one.organizationId === other.organizationId
)

/** The member signed in now, as this browser keeps records for them. */
const signedIn = (registry: AtomRegistry.AtomRegistry): O.Option<MemberRef> => O.map(registry.get(member), MemberRef.of)

/**
 * Why the last confirm was not made, as the screen says it above the review: read once the picture the screen holds
 * has reached the place it waits for, or once that picture was waited for long enough (`followHeld`). None once the
 * person presses again.
 *
 * @category getters
 */
export const confirmHeldBackOf = perKey((id: ImportId) =>
  Atom.readable((get): O.Option<HeldBack> => {
    const hold = get(holdOf(id))
    const viewed = AsyncResult.value(get(importViewOf(id)))
    return O.map(hold.heldBack, (why) =>
      why.read || pictureReached({ until: hold.heldUntil, viewed, seen: reviewSeen(get, id) })
        ? HeldBack.make(Struct.assign(why, { read: true }))
        : why
    )
  })
)

/**
 * True from the press of Import until the server has answered it: the import is being written.
 *
 * @category getters
 */
export const confirmOutOf = perKey((id: ImportId) => Atom.map(holdOf(id), (hold) => hold.out))

/**
 * True from the press of Import until the server has answered it, and while a confirm that was not made waits for the
 * newer picture to be read: the button waits, for about ten seconds at most after the refusal.
 *
 * @category getters
 */
export const confirmingOf = perKey((id: ImportId) =>
  Atom.readable((get) => get(holdOf(id)).out || O.exists(get(confirmHeldBackOf(id)), (why) => !why.read))
)

/**
 * The organization an import was not found in when who is signed in was last asked because of it: none once the import
 * has been found again.
 */
const askedWhere = perKey((_id: ImportId) => Atom.make<O.Option<string>>(O.none()).pipe(Atom.keepAlive))

/**
 * Mounted while the Review step is drawn: a confirm made then takes the person to its result, and the member who
 * opened it is the one a press is made for. The import not found in the organization of that member (the session's
 * was switched in another tab) asks who is signed in, once for that organization, and not while it is being asked
 * already: the page's live reads are refused there too, and ask it themselves (`askedWhenRefused`).
 *
 * **Details**
 *
 * Let go as soon as the step is left, with no idle time: a refusal that comes just after is then kept for the return.
 *
 * @category constructors
 */
export const confirmOnScreenOf = perKey((id: ImportId) =>
  Atom.setIdleTTL(
    Atom.readable((get) => {
      const registry = get.registry
      registry.update(holdOf(id), (now) =>
        ConfirmHold.make(Struct.assign(now, { onScreen: true, owner: O.orElse(signedIn(registry), () => now.owner) }))
      )
      get.addFinalizer(() =>
        registry.update(holdOf(id), (now) => {
          // Said while the step was drawn: a later visit does not open on it. One that still waits is kept.
          const heldBack = O.filter(
            now.heldBack,
            (why) => !why.read && !newerHeld({ registry, id, until: now.heldUntil })
          )
          return ConfirmHold.make(Struct.assign(now, { onScreen: false, heldBack }))
        })
      )
      get.subscribe(
        importViewShownOf(id),
        (result) =>
          AsyncResult.matchWithWaiting(result, {
            onWaiting: () => undefined,
            onSuccess: () => registry.set(askedWhere(id), O.none()),
            onDefect: () => undefined,
            onError: (error) => {
              if (!ImportNotFound.is(error)) return
              const where = error.organizationId
              const of = O.orElse(registry.get(holdOf(id)).owner, () => signedIn(registry))
              // Removed where the member's rows are: the import page says so (`followRemovalOf`).
              if (O.exists(of, (one) => one.organizationId === where)) return
              // Asked once for the organization it was looked for in: a step drawn again over the same answer asks
              // nothing.
              if (O.exists(registry.get(askedWhere(id)), (asked) => asked === where)) return
              registry.set(askedWhere(id), O.some(where))
              if (!registry.get(whoIsSignedInAsked)) askWhoIsSignedIn(registry)
            }
          }),
        { immediate: true }
      )
    }),
    0
  )
)

/** What a refusal leaves to follow: the import, the place its newer picture has at least, and the server's words. */
interface Refused {
  readonly registry: AtomRegistry.AtomRegistry
  readonly id: ImportId
  /** Just before the reads taken anew for it left: a read that left after this moment is one of them, or a later one. */
  readonly since: DateTime.Utc
  readonly until: ImportPlace
  readonly reason: string
}

/** Whether this refusal still holds the button back: not pressed again, not refused since at another place. */
const stillHeld = ({ registry, id, until }: Refused): boolean => {
  const hold = registry.get(holdOf(id))
  return ImportPlace.same(hold.heldUntil, until) && O.exists(hold.heldBack, (why) => !why.read)
}

/** Whether the page's reads, looked at without asking, hold the newer picture. */
const newerHeld = ({
  registry,
  id,
  until
}: Pick<Refused, "registry" | "id"> & { readonly until: ImportPlace.Encoded }): boolean =>
  pictureReached({
    until,
    viewed: importViewOf(id).peek(registry),
    seen: O.map(importReviewOf(id).peek(registry), (read) => read.press.seen)
  })

/** Asks again for the review the page reads, unless an answer is on its way. A page that reads none asks for none. */
const askReviewAgain = ({ registry, id }: Refused): void => {
  const review = importReviewOf(id)
  if (registry.getNodes().has(review) && !registry.get(review).waiting) registry.refresh(review)
}

/** Gives the button back for good: with nothing more said where the newer picture came, else with the server's words. */
const release = (refused: Refused): void => {
  if (!stillHeld(refused)) return
  const said = newerHeld(refused) ? O.none<string>() : O.some(refused.reason)
  refused.registry.update(holdOf(refused.id), (now) =>
    ConfirmHold.make(
      Struct.assign(now, {
        heldBack: O.map(now.heldBack, (why) => HeldBack.make(Struct.assign(why, { read: true, said })))
      })
    )
  )
}

/**
 * What ends a held-back confirm where no newer picture comes: the reads failed, never answer, or answer from rows that
 * have not caught up. The picture is asked for again a few times, and then the button is the person's again, whatever
 * the reads did. The server still refuses a press on the picture it refused before. Where the import's view and the
 * review then stand at different changes, a press sends nothing and is held back the same way (`holdUntilRead`).
 */
const followHeld = Effect.fnUntraced(function* (refused: Refused): Effect.fn.Return<void> {
  const { registry, id, since } = refused
  const askedAgain = Effect.sync(() => {
    if (!stillHeld(refused) || newerHeld(refused)) return false
    // A read that left after the refusal is not asked behind: its answer is still to come.
    importViewOf(id).askAgain(registry, O.some(since))
    askReviewAgain(refused)
    return true
  })
  const waiting = yield* Effect.delay(askedAgain, heldAskedAgainAfter).pipe(
    Effect.repeat({ times: heldAsksAgain - 1, while: (asked: boolean) => asked })
  )
  if (waiting) yield* Effect.sleep(heldAskedAgainAfter)
  yield* Effect.sync(() => release(refused))
})

/**
 * Not made: the import, or a stored item the confirm compares with, changed since this screen read it, and both reads
 * are taken anew. Refused at a later place than the one pressed on, the button waits for a picture of that place. At
 * the same place only a stored item changed: the server's words name it, and nothing newer is waited for.
 */
const heldBackBy = (input: {
  readonly registry: AtomRegistry.AtomRegistry
  readonly id: ImportId
  readonly pressedOn: ImportPlace
  readonly error: DraftMoved
}): void => {
  const { registry, id, pressedOn, error } = input
  const since = DateTime.subtract(apiNow(registry), { milliseconds: 1 })
  askImportAgain({ registry, id })
  const until = ImportPlace.make({ change: error.change })
  const newer = error.change > pressedOn.change
  const heldBack = newer
    ? HeldBack.make({ read: false, said: O.none() })
    : HeldBack.make({ read: true, said: O.some(error.reason), samePlace: true })
  registry.update(holdOf(id), (now) =>
    ConfirmHold.make(Struct.assign(now, { out: false, heldUntil: until, heldBack: O.some(heldBack) }))
  )
  if (newer) catalogRuntime().runFork(followHeld({ registry, id, since, until, reason: error.reason }))
}

/**
 * A press of Import that is not sent, because the import's view and the review on screen read different changes, or
 * one of them names none. The view is asked for again, and the screen says that nothing was imported and why, as for a
 * confirm the server held back: the button waits until both reach the newer of the two changes, and the person then
 * presses again on what is shown. Pressed while it waits, only the view is asked for again.
 *
 * @category programs
 */
export const holdUntilRead = (input: { readonly registry: AtomRegistry.AtomRegistry; readonly id: ImportId }): void => {
  const { registry, id } = input
  const since = DateTime.subtract(apiNow(registry), { milliseconds: 1 })
  importViewOf(id).askAgain(registry, O.none())
  if (registry.get(confirmingOf(id))) return
  // Said where no newer picture of the import explains why nothing was sent.
  const tryAgainSoon = registry.get(readerWording).say(ReviewFailure.cases.Retry.make({}), reviewFailures)
  const read = O.all({
    viewed: O.flatMap(importViewOf(id).peek(registry), (view) => view.press),
    review: importReviewOf(id).peek(registry)
  })
  O.match(read, {
    onNone: () => {
      const heldBack = O.some(HeldBack.make({ read: true, said: O.some(tryAgainSoon) }))
      registry.update(holdOf(id), (now) => ConfirmHold.make(Struct.assign(now, { heldBack })))
    },
    onSome: ({ viewed, review }) => {
      const until = ImportPlace.make({ change: Num.max(viewed.seen, review.place.change) })
      // A decision of the person's own is in the review first: nothing changed under them, and the words say so.
      const ahead = review.place.change > viewed.seen
      const heldBack = O.some(HeldBack.make({ read: false, said: O.none(), ahead }))
      registry.update(holdOf(id), (now) => ConfirmHold.make(Struct.assign(now, { heldUntil: until, heldBack })))
      catalogRuntime().runFork(followHeld({ registry, id, since, until, reason: tryAgainSoon }))
    }
  })
}

/**
 * Sends the confirm the person pressed, as `owner`, and does what its answer says. `pressedOn` is the place of the
 * picture the press was made on: it is not sent, and says whether a refusal is about a newer one. `named` is what the
 * review on screen named when Import was pressed: a review that changes while this waits for who is signed in is not
 * what the person confirmed.
 */
const send = Effect.fnUntraced(function* (input: {
  readonly registry: AtomRegistry.AtomRegistry
  readonly id: ImportId
  readonly pressedOn: ImportPlace
  readonly named: PressPicture
  readonly owner: O.Option<MemberRef>
}): Effect.fn.Return<void> {
  const { registry, id, pressedOn, named, owner } = input
  const sayNotice = (notice: ReviewNotice) => registry.get(readerWording).say(notice, reviewNotices)
  // Asked again no older than the server's answer: a read that left before it may be served the import as it was.
  const askAgain = () => importViewOf(id).askAgain(registry, O.some(apiNow(registry)))
  const failed = () => {
    registry.update(holdOf(id), (now) => ConfirmHold.make(Struct.assign(now, { out: false })))
    askAgain()
  }
  // Only as the member it was pressed for: with that member not signed in, nothing is sent and nothing imported.
  // While who is signed in is being asked again, the confirm waits for the answer, and that answer decides.
  yield* onceSignedInKnown(registry)
  const now = signedIn(registry)
  const as = O.match(owner, {
    onNone: () => true,
    onSome: (pressedFor) => O.exists(now, (actor) => sameMember(pressedFor, actor))
  })
  if (!as) {
    void toast.error(
      O.isSome(owner) && O.isSome(now)
        ? sayNotice(ReviewNotice.cases.OtherConfirm.make({}))
        : sayNotice(ReviewNotice.cases.SignedOutConfirm.make({})),
      { description: sayNotice(ReviewNotice.cases.ConfirmHeld.make({})) }
    )
    return failed()
  }
  // The press's own id, made once here and sent again with any retry of this request.
  const commandId = ConfirmId.make(SecureRandom.uuidV4Unsafe())
  const key = keepPress({ registry, id, commandId })
  yield* ConfirmRequest.makeEffect({
    commandId,
    seen: named.seen,
    shown: named.shown
  }).pipe(
    Effect.mapError((issue) => new S.SchemaError(issue)),
    Effect.flatMap((payload) => {
      // A small request can still finish after the person leaves the page.
      const kept = O.exists(ConfirmRequest.FromJson.encodeOption(payload), fitsPastThePage)
      return call((api) => {
        const commit = api.imports.commit({ params: { id }, payload })
        return kept ? outlivesThePage(commit) : commit
      })
    }),
    onceEnded((exit) =>
      Exit.match(exit, {
        onSuccess: (view) => {
          pressAnswered({ registry, key })
          const onScreen = registry.get(holdOf(id)).onScreen
          registry.update(holdOf(id), (now) => ConfirmHold.make(Struct.assign(now, { out: false, heldBack: O.none() })))
          putConfirmed({ registry, view })
          forgetReview({ registry, id })
          if (onScreen) navigate(importAddress(view.id, "result"), { replace: false })
        },
        onFailure: (cause) =>
          cause.pipe(
            failureOf,
            O.match({
              // Cut off (the page's runtime let go): nothing is said, and the import's picture says what was written.
              onNone: failed,
              onSome: (error) => {
                // A lost answer leaves the press kept: a page loaded again then asks what became of it.
                if (isRefusal(error)) pressAnswered({ registry, key })
                if (DraftMoved.is(error)) return heldBackBy({ registry, id, pressedOn, error })
                // Closed already, or the answer was lost: said, and the import's picture says what was written.
                const reader = registry.get(readerWording)
                toastError(error, { lead: O.none(), reader, refusal: importRefusalFor(reader) })
                failed()
              }
            })
          )
      })
    )
  )
})

/**
 * The person pressed Import. Nothing happens while a confirm is out, before the screen holds a picture of the import,
 * or while a confirm that was not made waits for the newer picture. Pressed on a screen opened for another member than
 * the one signed in now, nothing is confirmed: the button said what that screen showed.
 *
 * @category constructors
 */
export const pressConfirmOf = perKey((id: ImportId) =>
  Atom.writable(
    () => undefined,
    (ctx, _pressed: void) => {
      const registry = ctx.get(registryOf)
      const hold = registry.get(holdOf(id))
      const viewed = importViewOf(id).peek(registry)
      if (hold.out || O.isNone(viewed) || registry.get(confirmingOf(id))) return
      const now = signedIn(registry)
      if (O.exists(hold.owner, (owner) => O.exists(now, (actor) => !sameMember(owner, actor)))) {
        const words = registry.get(readerWording)
        registry.set(holdOf(id), ConfirmHold.make(Struct.assign(hold, { owner: now })))
        void toast.error(words.say(ReviewNotice.cases.NoneImported.make({}), reviewNotices), {
          description: words.say(ReviewNotice.cases.AnotherDraft.make({}), reviewNotices)
        })
        return
      }
      const owner = O.orElse(now, () => hold.owner)
      // What the model's read of the review, as the screen holds it, names of the import (its last change, and what a
      // confirm would do): the catalog's model refuses a confirm of anything else than the screen was shown. Looked at
      // without asking: with no read held the press names none, and the model refuses it as moved on.
      const press = O.map(importReviewOf(id).peek(registry), (read) => read.press)
      const named = pressOf(press)
      // The review's change where the screen holds one: the import's view can be a read behind it.
      const pressedOn = ImportPlace.make({
        change: O.match(press, { onNone: () => viewed.value.change, onSome: ({ seen }) => seen })
      })
      registry.set(
        holdOf(id),
        ConfirmHold.make(Struct.assign(hold, { out: true, heldBack: O.none(), confirmOn: pressedOn, owner }))
      )
      catalogRuntime().runFork(send({ registry, id, pressedOn, named, owner }))
    }
  )
)
