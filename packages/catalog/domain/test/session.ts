/**
 * The catalog's `Session` middleware for a test that sends through an Api: who is signed in, named by the test, or
 * nobody. It stays in this package's tests: a host may not import another context's domain, and the Layer of the real
 * session (one lookup, through the kernel's port) is built by the model's Worker. The one thing not to break: this
 * file is a test's only, so no Worker's bundle may hold `sessionAs`: the site's build looks for `givenByATest`
 * through the production identity rules.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import type * as O from "effect/Option"

import type { Actor } from "@inventory/catalog-domain/Actor/Actor.context"
import { CurrentActor } from "@inventory/catalog-domain/Actor/Actor.context"
import { Session } from "@inventory/catalog-domain/Actor/Session.middleware"
import { CatalogHandlers } from "@inventory/catalog-domain/Catalog.model"
import { ConfirmPlanStoreMemory } from "@inventory/catalog-domain/Confirm/ConfirmPlanStore.memory"
import { draftRowsMemory } from "@inventory/catalog-domain/Draft/DraftStore.memory"
import { importResultsMemory } from "@inventory/catalog-domain/Draft/ImportResultStore.memory"
import { TeamChannelSettingEmpty } from "@inventory/catalog-domain/Import/TeamChannelSetting.port"
import { HeldItemsMemory } from "@inventory/catalog-domain/Item/HeldItems.memory"
import { itemRowsMemory } from "@inventory/catalog-domain/Item/ItemRowStore.memory"
import {
  SuggestionStoreOnDrafts,
  suggestionPassMemory
} from "@inventory/catalog-domain/Suggestion/SuggestionPass.memory"
import { AccessReason, NotSignedIn } from "@inventory/kernel/AccessError"
import { Member } from "@inventory/kernel/Member"
import { NoticeRecipientsEmpty } from "@inventory/kernel/NoticeRecipients"
import type { SessionLookupShape } from "@inventory/kernel/SessionLookup"
import { SessionLookup, noOperator, noVerdict } from "@inventory/kernel/SessionLookup"

import { MailOnConfirm } from "../src/Import/MailOnConfirm.policy.ts"
import { TellTheChannel } from "../src/Import/TellTheChannel.policy.ts"
import { TellTheChannelWhenWritten } from "../src/Import/TellTheChannelWhenWritten.policy.ts"
import { SuggestOnAsk } from "../src/Suggestion/SuggestOnAsk.policy.ts"
import { SuggestionDeadline } from "../src/Suggestion/SuggestionDeadline.policy.ts"

/**
 * What a session given outright says of itself in its log lines. It is a string the Layer carries when it runs, so
 * it is still in a bundle after minifying, where the production identity check finds it; the same words are in that
 * check's list and in the usage model's `sessionOf`.
 */
const givenByATest = "session given by a test, with no sign-in"

/** The session of `who`: every call served through it acts as them, as a story's `Story.provide(CurrentActor, who)`. */
export const sessionAs = (who: Actor): Layer.Layer<Session> =>
  Layer.succeed(Session, (effect) =>
    Effect.provideService(effect, CurrentActor, who).pipe(Effect.annotateLogs("session", givenByATest))
  )

/** Nobody is signed in: every call is refused `NotSignedIn`, as a request with no session is. */
export const noSession: Layer.Layer<Session> = Layer.succeed(Session, () =>
  Effect.fail(NotSignedIn.make({ detail: AccessReason.cases.SignIn.make({}) }))
)

/**
 * The kernel's `SessionLookup` for a story, for Verify and for an Api test that removes nobody: every member asked
 * about is still in their organization. Its `verdictOf` refuses every call: the test's session names who acts.
 */
export const EveryoneStillIn = Layer.sync(SessionLookup, () => {
  const memberNow: SessionLookupShape["memberNow"] = Effect.fn("SessionLookup.memberNow")(function* (
    asked: Pick<Member, "id" | "organizationId">
  ): Effect.fn.Return<O.Option<Member>> {
    return yield* Effect.succeedSome(
      Member.make({
        id: asked.id,
        name: `Member ${asked.id}`,
        role: "viewer",
        organizationId: asked.organizationId,
        organizationName: `Organization ${asked.organizationId}`
      })
    )
  })
  const verdictOf: SessionLookupShape["verdictOf"] = noVerdict
  const operatorOf: SessionLookupShape["operatorOf"] = noOperator
  return SessionLookup.of({ verdictOf, memberNow, operatorOf })
})

/** The model's handlers on a member record where everyone is still in, over the twins of the results and the items. */
const stillInOverTwins = CatalogHandlers.pipe(
  Layer.provide(EveryoneStillIn),
  Layer.provide(Layer.provideMerge(importResultsMemory, ConfirmPlanStoreMemory)),
  Layer.provide(Layer.provideMerge(HeldItemsMemory, itemRowsMemory))
)

/**
 * What the model needs to be hosted (`CatalogHandlers`: its guarded read's `validate` and its projections' handlers), on
 * a member record where everyone is still in and the twins of the item rows (with the items a take-back reaches, read
 * from them) and the draft rows in memory: what a
 * story, Verify and an Api test that removes nobody give `Story.make` or `Catalog.layer`.
 */
export const CatalogHandlersAnyone = stillInOverTwins.pipe(
  Layer.provide(Layer.provideMerge(suggestionPassMemory, draftRowsMemory))
)

/**
 * Verify supplies the stores and the channel setting. Its story supplies every external system as a stub. A missing
 * stub therefore leaves a requirement on the replay instead of calling an adapter with a default answer.
 *
 * The search skips the policies that start and end a suggestion pass, and records no event for the ones that post to
 * the channel and mail the confirmer. Their handlers do nothing during replay because the search expects no events or
 * calls from them. Dedicated stories exercise the real policies, including a pass that misses its deadline and each
 * notice.
 */
export const CatalogHandlersSearched = Layer.mergeAll(
  stillInOverTwins.pipe(
    Layer.provide(Layer.merge(TeamChannelSettingEmpty, NoticeRecipientsEmpty)),
    Layer.provide(Layer.provideMerge(SuggestionStoreOnDrafts, draftRowsMemory))
  ),
  SuggestOnAsk.toLayer(Effect.succeed(() => Effect.void)),
  SuggestionDeadline.toLayer(Effect.succeed(() => Effect.void)),
  TellTheChannel.toLayer(Effect.succeed(() => Effect.void)),
  TellTheChannelWhenWritten.toLayer(Effect.succeed(() => Effect.void)),
  MailOnConfirm.toLayer(Effect.succeed(() => Effect.void))
)
