/**
 * The Review step's confirm, on its own: the press, the one request it sends, and what the screen says when the server
 * does not make it. The decisions are the catalog's model's (the live review); the confirm names the picture the
 * screen holds and carries nothing else. What it names of the import (its last change, and the digest of what every
 * row becomes) is the press of the model's read of the review (`ImportReview`), the read the rows on screen are drawn
 * from, never the import's view.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Struct from "effect/Struct"
import * as SecureRandom from "effect/crypto/SecureRandom"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import * as Atom from "effect/reactivity/Atom"
import type * as AtomRegistry from "effect/reactivity/AtomRegistry"

import { perKey } from "@beep/browser/PerKey"

import { ConfirmRequest } from "@inventory/catalog-contract/Import/Decision.payload"
import { AcceptsTakenBack, DraftMoved, ImportNotFound } from "@inventory/catalog-contract/Import/Import.rejection"
import { pressOf } from "@inventory/catalog-contract/Import/Press.payload"
import { ReviewNotice, reviewNotices } from "@inventory/catalog-contract/Import/ReviewNotice.catalog"
import type { StaleAccept } from "@inventory/catalog-contract/Import/values/StaleAccept.value"
import { TakenBackKind } from "@inventory/catalog-contract/Import/values/TakenBackKind.value"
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
import { importReviewOf } from "../Import/Imports.atoms.ts"
import { putConfirmed } from "../Import/Imports.runtime.ts"
import { forgetReview } from "./ReviewDraft.atoms.ts"
import { acceptsSentenceFor } from "./ReviewDraft.rules.ts"
import { ConfirmHold } from "./values/ConfirmHold.value.ts"

/** A confirm as the JSON text that goes on the wire, to weigh it before it is sent; none when it cannot be encoded. */

/** Where each import's confirm stands in this tab: kept while a confirm is out, whatever screen is drawn. */
const holdOf = perKey((_id: ImportId) => Atom.make(ConfirmHold.make({})).pipe(Atom.keepAlive))

/** The revision of the picture the screen holds of the import, once it holds one. */
const heldRevision: {
  (id: ImportId): (get: Atom.AtomContext) => O.Option<number>
  (get: Atom.AtomContext, id: ImportId): O.Option<number>
} = dual(2, (get: Atom.AtomContext, id: ImportId): O.Option<number> =>
  get(importViewOf(id)).pipe(
    AsyncResult.value,
    O.map((view) => view.revision)
  )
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
 * has reached the revision it waits for. None once the person presses again.
 *
 * @category getters
 */
export const confirmHeldBackOf = perKey((id: ImportId) =>
  Atom.readable((get): O.Option<HeldBack> => {
    const hold = get(holdOf(id))
    const revision = heldRevision(get, id)
    return O.map(hold.heldBack, (why) =>
      why.read || O.exists(revision, (at) => at >= hold.heldUntil)
        ? HeldBack.make(Struct.assign(why, { read: true }))
        : why
    )
  })
)

/**
 * True from the press of Import until the server has answered it, and while a confirm that was not made waits for the
 * newer picture to be read: the button waits.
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
 * @category constructors
 */
export const confirmOnScreenOf = perKey((id: ImportId) =>
  Atom.readable((get) => {
    const registry = get.registry
    registry.update(holdOf(id), (now) =>
      ConfirmHold.make(Struct.assign(now, { onScreen: true, owner: O.orElse(signedIn(registry), () => now.owner) }))
    )
    get.addFinalizer(() =>
      registry.update(holdOf(id), (now) => ConfirmHold.make(Struct.assign(now, { onScreen: false })))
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
  })
)

/** True when every decision taken back was an accept: said in the words an accept always had. */
const onlyAccepts = (accepts: ReadonlyArray<StaleAccept>): boolean =>
  A.every(accepts, (taken) => TakenBackKind.is.Accept(taken.kind))

/** Not made, and held back until the screen has read the revision `until`: the import is asked for again. */
const heldBackUntil = (input: {
  readonly registry: AtomRegistry.AtomRegistry
  readonly id: ImportId
  readonly until: number
  readonly accepts: ReadonlyArray<StaleAccept>
  readonly said: O.Option<string>
}): void =>
  input.registry.update(holdOf(input.id), (now) =>
    ConfirmHold.make(
      Struct.assign(now, {
        out: false,
        heldUntil: input.until,
        heldBack: O.some(HeldBack.make({ read: false, accepts: input.accepts, said: input.said }))
      })
    )
  )

/** Sends the confirm the person pressed, as `owner`, on the picture at `revision`, and does what its answer says. */
const send = Effect.fnUntraced(function* (input: {
  readonly registry: AtomRegistry.AtomRegistry
  readonly id: ImportId
  readonly revision: number
  readonly owner: O.Option<MemberRef>
}): Effect.fn.Return<void> {
  const { registry, id, revision, owner } = input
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
  // The press's own id, made once here and sent again with any retry of this request, and what the model's read of
  // the review, as the screen holds it, names of the import (its last change, and what a confirm would do): the
  // catalog's model refuses a confirm of anything else than the screen was shown. Looked at without asking: with no
  // read held the press names none, and the model refuses it as moved on.
  const named = importReviewOf(id)
    .peek(registry)
    .pipe(
      O.map((read) => read.press),
      pressOf
    )
  yield* ConfirmRequest.makeEffect({
    commandId: ConfirmId.make(SecureRandom.uuidV4Unsafe()),
    seen: named.seen,
    shown: named.shown,
    revision,
    madeOn: {},
    set: {},
    clear: []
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
                if (DraftMoved.is(error)) {
                  // The import, or a stored item the confirm compares with, changed since this screen read it: both
                  // reads are taken anew. Past the revision the confirm named, the newer picture is one after it at
                  // least; still at it, only a stored item changed, and the server's words name it.
                  importViewOf(id).askAgain(registry, O.none())
                  if (registry.getNodes().has(importReviewOf(id))) registry.refresh(importReviewOf(id))
                  return error.revision > revision
                    ? heldBackUntil({ registry, id, until: revision + 1, accepts: [], said: O.none() })
                    : heldBackUntil({ registry, id, until: revision, accepts: [], said: O.some(error.reason) })
                }
                if (AcceptsTakenBack.is(error)) {
                  const accepts = error.accepts
                  const sentence = acceptsSentenceFor(registry.get(readerWording))(accepts)
                  void toast.error(
                    onlyAccepts(accepts)
                      ? sayNotice(ReviewNotice.cases.AcceptTitle.make({ count: accepts.length }))
                      : sayNotice(ReviewNotice.cases.DecisionTitle.make({ count: accepts.length })),
                    {
                      description: onlyAccepts(accepts)
                        ? sayNotice(ReviewNotice.cases.Accepted.make({ accepts: sentence }))
                        : sayNotice(ReviewNotice.cases.Decisions.make({ accepts: sentence }))
                    }
                  )
                  heldBackUntil({ registry, id, until: revision, accepts, said: O.none() })
                  return askAgain()
                }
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
      const revision = O.map(importViewOf(id).peek(registry), (view) => view.revision)
      if (hold.out || O.isNone(revision) || registry.get(confirmingOf(id))) return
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
      registry.set(
        holdOf(id),
        ConfirmHold.make(Struct.assign(hold, { out: true, heldBack: O.none(), confirmOn: revision.value, owner }))
      )
      catalogRuntime().runFork(send({ registry, id, revision: revision.value, owner }))
    }
  )
)
