/**
 * Where one import is in its life and how far its review has come, kept per import and pushed live to every open screen
 * of its organization: its status, the number of its last change (its place), its matching and columns, and the counts
 * its events carry. It is the import's own state, folded by each event's own `evolve`, so the view and the aggregate
 * cannot come to read an event differently; an Api never serves an aggregate, and this is the one read of it a browser
 * has. It holds only what the import's events say: the four counts of a confirmed import are the numbers its confirm
 * stated, and the Result step's numbers stay read back from what is stored. A change number's 0 for "none" stays as the
 * state holds it, and a screen reads it by name through the view's two `computed` readers, never by comparing a number
 * with 0. They are not served: a client calls `ImportStatus.computed.confirmStands(state)` on the state it read or
 * watches. No count of rows is among them: "Needs you N" stays what `review` gives.
 *
 * **Details**
 *
 * Who may read it: every member of the import's organization, whatever their role, as `GET /imports/:id` lets them
 * today, while the organization's record still holds them. The organization is in the state, never in the key, so
 * `validate` compares the state's with the actor's. Anybody else is answered `ImportNotFound`, the same for another
 * organization's import, for one never staged and for a member removed since their session was read. The one thing not
 * to break: a filter never grants access, so every read of a key goes through `validate`, and it tells nothing of an
 * import to whoever is not in its organization.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"

import * as Domain from "@alchemy.run/domain"

import { SessionLookup } from "@inventory/kernel/SessionLookup"
import { StorageUnavailable } from "@inventory/kernel/Storage"

import { CurrentActor } from "../Actor/Actor.context.ts"
import { Session } from "../Actor/Session.middleware.ts"
import { $I } from "../internal/identity.ts"
import { Import } from "./Import.aggregate.ts"
import { ImportNotFound, NotPermitted } from "./Import.rejection.ts"
import * as ImportState from "./Import.state.ts"
import { mayRead, notThere, organizationOf } from "./ImportReader.rules.ts"
import * as ActCounted from "./events/ActCounted.event.ts"
import * as ActWithdrawn from "./events/ActWithdrawn.event.ts"
import * as ColumnMatched from "./events/ColumnMatched.event.ts"
import * as GroupCounted from "./events/GroupCounted.event.ts"
import * as ImportConfirmed from "./events/ImportConfirmed.event.ts"
import * as ImportRemoved from "./events/ImportRemoved.event.ts"
import * as ImportReopened from "./events/ImportReopened.event.ts"
import * as ImportStaged from "./events/ImportStaged.event.ts"
import * as ImportTakenBack from "./events/ImportTakenBack.event.ts"
import * as ItemsTakenBack from "./events/ItemsTakenBack.event.ts"
import * as ItemsWritten from "./events/ItemsWritten.event.ts"
import * as SuggestionPassEnded from "./events/SuggestionPassEnded.event.ts"
import * as SuggestionRecorded from "./events/SuggestionRecorded.event.ts"

/**
 * Where one import is in its life: its status, the number of its last change, and its counts
 *
 * **Details**
 *
 * One import's status and place, as a member's screen follows it.
 *
 * Its state is the import's own (`ImportState.State`): one of five cases told by `status`, each with the counts that
 * case holds, and `changes`, the number of its last change. It declares no events of its own, so it emits each event
 * it applies unchanged, and a screen settles its own act by the `commandId` on the event's envelope.
 *
 * `ImportStatus.computed` holds its three readers of that state: `confirmStands`, whether a confirm was made and not
 * taken back since; `hasGroupInForce`, whether an act on a group of rows is still in force; and `itemsBeingTakenBack`,
 * whether the last take-back's walk of the items is still running, so the Result step says the import is being taken
 * back until its numbers are there.
 *
 * **Gotchas**
 *
 * `NotPermitted` is declared and never answered today: every role may read an import. It is here so that a role rule on
 * this read, if added, changes no client's contract.
 *
 * @category models
 */
export class ImportStatus extends Domain.View(
  "ImportStatus",
  {
    from: [Import],
    key: Import,
    middleware: [Session],
    rejects: [ImportNotFound, NotPermitted, StorageUnavailable],
    state: ImportState.State,
    initial: ImportState.Unstaged.make({}),
    evolve: {
      ImportStaged: ImportStaged.evolve,
      ColumnMatched: ColumnMatched.evolve,
      ActCounted: ActCounted.evolve,
      ActWithdrawn: ActWithdrawn.evolve,
      GroupCounted: GroupCounted.evolve,
      SuggestionRecorded: SuggestionRecorded.evolve,
      SuggestionPassEnded: SuggestionPassEnded.evolve,
      ImportConfirmed: ImportConfirmed.evolve,
      ItemsWritten: ItemsWritten.evolve,
      ImportTakenBack: ImportTakenBack.evolve,
      ItemsTakenBack: ItemsTakenBack.evolve,
      ImportReopened: ImportReopened.evolve,
      ImportRemoved: ImportRemoved.evolve
    },
    // What a screen asks of the state it holds, where the state says "none" with a 0: whether a confirm stands
    // (`confirmedAt`), and whether an act on a group is still in force (`topGroup`). Each is the state's own reader,
    // so the model and a screen read the 0 in one place. They are worked out where the state is read, never stored,
    // so a change to one needs no new `version`.
    computed: {
      confirmStands: ImportState.confirmStands,
      hasGroupInForce: ImportState.hasGroupInForce,
      itemsBeingTakenBack: ImportState.itemsBeingTakenBack,
      suggesting: ImportState.suggesting
    },
    // The library's count of changes to what the view computes, 0 by default (`@alchemy.run/domain/src/View.ts:260`).
    // The view has never been deployed, so nothing is rebuilt from an earlier version. Once a deploy is kept, raise
    // it with any change to what the view computes: an event's `evolve`, the import's state, or the events it reads.
    version: 0
  },
  $I.named("ImportStatus", {
    description: "Where one import is in its life: its status, the number of its last change, and its counts"
  })
) {}

/**
 * Who may read a key of `ImportStatus`: a member of the import's organization, whatever their role, while the
 * organization's record still holds them. A member of another organization is refused `ImportNotFound`, on every read
 * and on every change while they watch, and so is whoever names an import no file was staged for; so is a member
 * removed since their session was read, at the import's next change, so a page left open receives nothing more
 * (decision 22). The member record is read through the kernel's `SessionLookup`, resolved when the Layer is built,
 * since `validate` may read only what the middleware provides.
 *
 * @category layers
 */
export const ImportStatusLive = ImportStatus.toLayer(
  Effect.gen(function* () {
    const sessions = yield* SessionLookup
    return Effect.fn("ImportStatus.validate")(function* (_request, state): Effect.fn.Return<
      void,
      ImportNotFound | StorageUnavailable,
      CurrentActor
    > {
      const actor = yield* CurrentActor
      const organization = O.flatMap(O.fromNullOr(state), organizationOf)
      if (!(yield* mayRead({ organization, actor, sessions }))) return yield* notThere
    })
  })
)
