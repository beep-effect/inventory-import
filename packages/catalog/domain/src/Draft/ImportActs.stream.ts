/**
 * The ordered acts recorded for one import. A group's undo is already named by the import's `GroupCounted`,
 * with the group's step and a top other than the undo's change. `GroupUndone` carries only the change and has
 * no import key. Suggestions carry no change number and are read with the review.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"

import * as Domain from "@alchemy.run/domain"

import { SessionLookup } from "@inventory/kernel/SessionLookup"
import { StorageUnavailable } from "@inventory/kernel/Storage"

import { CurrentActor } from "../Actor/Actor.context.ts"
import { Session } from "../Actor/Session.middleware.ts"
import * as GroupDecided from "../Group/events/GroupDecided.event.ts"
import { Import } from "../Import/Import.aggregate.ts"
import { NotPermitted } from "../Import/Import.rejection.ts"
import { mayRead } from "../Import/ImportReader.rules.ts"
import * as ActCounted from "../Import/events/ActCounted.event.ts"
import * as ColumnMatched from "../Import/events/ColumnMatched.event.ts"
import * as GroupCounted from "../Import/events/GroupCounted.event.ts"
import * as ImportConfirmed from "../Import/events/ImportConfirmed.event.ts"
import * as ImportRemoved from "../Import/events/ImportRemoved.event.ts"
import * as ImportReopened from "../Import/events/ImportReopened.event.ts"
import * as ImportTakenBack from "../Import/events/ImportTakenBack.event.ts"
import { $I } from "../internal/identity.ts"
import { DraftStore } from "./DraftStore.port.ts"

/**
 * The recorded acts of one import, in the order its draft projection received them
 *
 * **Details**
 *
 * The acts of one import, appended by `DraftRows`.
 *
 * @category models
 */
export class ImportActs extends Domain.Stream(
  "ImportActs",
  {
    key: Import,
    entries: [
      ColumnMatched.Event,
      ActCounted.Event,
      GroupCounted.Event,
      GroupDecided.Event,
      ImportConfirmed.Event,
      ImportTakenBack.Event,
      ImportReopened.Event,
      ImportRemoved.Event
    ],
    middleware: [Session],
    rejects: [NotPermitted, StorageUnavailable]
  },
  $I.named("ImportActs", {
    description: "The recorded acts of one import, in the order its draft projection received them"
  })
) {}

/**
 * Each read, including an empty stream and each delivered entry, checks the draft's organization and the caller's
 * current membership. A viewer who is still a member may read.
 *
 * @category layers
 */
export const ImportActsLive = ImportActs.toLayer(
  Effect.gen(function* () {
    const drafts = yield* DraftStore
    const sessions = yield* SessionLookup
    const refused = NotPermitted.make({ required: "viewer" })
    return Effect.fn("ImportActs.validate")(function* (request): Effect.fn.Return<
      void,
      NotPermitted | StorageUnavailable,
      CurrentActor
    > {
      const actor = yield* CurrentActor
      const organization = yield* drafts.organizationOf(request.key.id)
      if (!(yield* mayRead({ organization, actor, sessions }))) return yield* refused
    })
  })
)
