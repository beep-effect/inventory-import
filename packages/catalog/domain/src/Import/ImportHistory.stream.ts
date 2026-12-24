/**
 * What happened to one import once it was confirmed, kept per import as a log a screen replays and follows: a line for
 * each confirm whose items are stored, and a line for each take-back whose walk of the items is done. A reopening adds
 * no line. Each line carries the name the member had when it was written and the numbers of what was stored, so a
 * reader looks nothing up later and counts nothing again.
 *
 * **Details**
 *
 * A line is written when its numbers are stored, not at the press: the import's `ItemsWritten` and `ItemsTakenBack`
 * say what the write and the walk did, and the press before them (`ImportConfirmed`, `ImportTakenBack`) says who and
 * when. A projection keeps nothing between two events but the stream it writes, so each press is an entry too
 * (`ImportHistoryConfirmPressed`, `ImportHistoryTakeBackPressed`), which the writer reads back when the numbers
 * arrive. A press is not a line: a screen lists the two lines and passes over the two presses.
 *
 * Who may read it: every member of the import's organization, whatever their role, while the organization's record
 * still holds them. Every entry carries its organization, which `validate` compares with the actor's; before the first
 * entry it asks the draft's store for the import's. The one thing not to break: the stream's key is the import's id
 * alone, global to the model, so every read and every pushed entry goes through `validate`.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import * as Domain from "@alchemy.run/domain"

import { ConfirmCounts } from "@inventory/catalog-contract/Import/values/ImportEvent.value"
import { SessionLookup } from "@inventory/kernel/SessionLookup"
import { StorageUnavailable } from "@inventory/kernel/Storage"
import { Instant } from "@inventory/kernel/Text"

import { CurrentActor } from "../Actor/Actor.context.ts"
import { Session } from "../Actor/Session.middleware.ts"
import { DraftStore } from "../Draft/DraftStore.port.ts"
import { $I } from "../internal/identity.ts"
import { Change } from "../values/Change.value.ts"
import { Import } from "./Import.aggregate.ts"
import { NotPermitted } from "./Import.rejection.ts"
import { mayRead } from "./ImportReader.rules.ts"

/** Who an entry is by and whose it is: on every entry, so `validate` reads the organization from the latest one. */
const whoFields = {
  organizationId: S.String.annotateKey({ description: "The organization the import belongs to" }),
  by: S.String.annotateKey({ description: "The member who pressed, by id" }),
  byName: S.String.annotateKey({
    description: "The member's name as the member record held it when this entry was written"
  })
}

/**
 * A confirm was pressed and its items are being written: who pressed, and the counts the review stated
 *
 * **Details**
 *
 * Not a line of the history. It keeps who confirmed and what the review stated until the items are stored, when
 * `ImportHistoryConfirmed` is written from it and from what the write did. The time of the press is its envelope's.
 *
 * @see {@link ConfirmPressed.Encoded} for fields such as `_tag` and `organizationId`
 * @category models
 */
export class ConfirmPressed extends Domain.Event(
  "ImportHistoryConfirmPressed",
  {
    ...whoFields,
    plan: S.String.annotateKey({ description: "The confirm's id: the command id its plan was staged under" }),
    created: S.Natural.annotateKey({ description: "Items the review stated the confirm would create" }),
    updated: S.Natural.annotateKey({ description: "Stored items the review stated it would replace" }),
    already: S.Natural.annotateKey({ description: "Rows the review found already there" }),
    notImported: S.Natural.annotateKey({ description: "Rows the review left out" })
  },
  $I.named("ImportHistoryConfirmPressed", {
    description: "A confirm was pressed and its items are being written: who pressed, and the counts the review stated"
  })
) {
  static readonly is = S.is(this)
}

export declare namespace ConfirmPressed {
  /**
   * The `ConfirmPressed` shape as it is encoded.
   *
   * @see {@link ConfirmPressed} for the schema that checks fields such as `_tag` and `organizationId`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "ImportHistoryConfirmPressed"
    readonly organizationId: string
    readonly by: string
    readonly byName: string
    readonly plan: string
    readonly created: number
    readonly updated: number
    readonly already: number
    readonly notImported: number
  }
}

/**
 * A confirm's line: who confirmed, when, and what its write stored
 *
 * **Details**
 *
 * One line of an import's history, written once the confirm's items are stored. `created` and `updated` are what the
 * write did (`ItemsWritten`); `already` and `notImported` are the review's, with each item the write found already
 * there or changed since added to them, as the import's own state counts them. `at` is when the confirm was pressed.
 *
 * @see {@link Confirmed.Encoded} for fields such as `_tag` and `organizationId`
 * @category models
 */
export class Confirmed extends Domain.Event(
  "ImportHistoryConfirmed",
  {
    ...whoFields,
    plan: S.String.annotateKey({ description: "The confirm's id: the command id its plan was staged under" }),
    at: Instant.pipe(S.annotateKey({ description: "When the confirm was pressed" })),
    ...ConfirmCounts.fields
  },
  $I.named("ImportHistoryConfirmed", {
    description: "A confirm's line: who confirmed, when, and what its write stored"
  })
) {
  static readonly is = S.is(this)
}

export declare namespace Confirmed {
  /**
   * The `Confirmed` shape as it is encoded.
   *
   * @see {@link Confirmed} for the schema that checks fields such as `_tag` and `organizationId`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "ImportHistoryConfirmed"
    readonly organizationId: string
    readonly by: string
    readonly byName: string
    readonly plan: string
    readonly at: string
    readonly created: number
    readonly updated: number
    readonly already: number
    readonly notImported: number
  }
}

/**
 * A take-back was pressed and its items are being walked: who pressed
 *
 * **Details**
 *
 * Not a line of the history. It keeps who took the import back until the walk of its items is done, when
 * `ImportHistoryTakenBack` is written from it and from what the walk did. The time of the press is its envelope's.
 *
 * @see {@link TakeBackPressed.Encoded} for fields such as `_tag` and `organizationId`
 * @category models
 */
export class TakeBackPressed extends Domain.Event(
  "ImportHistoryTakeBackPressed",
  {
    ...whoFields,
    change: Change.annotateKey({ description: "The change of the take-back" })
  },
  $I.named("ImportHistoryTakeBackPressed", {
    description: "A take-back was pressed and its items are being walked: who pressed"
  })
) {
  static readonly is = S.is(this)
}

export declare namespace TakeBackPressed {
  /**
   * The `TakeBackPressed` shape as it is encoded.
   *
   * @see {@link TakeBackPressed} for the schema that checks fields such as `_tag` and `organizationId`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "ImportHistoryTakeBackPressed"
    readonly organizationId: string
    readonly by: string
    readonly byName: string
    readonly change: Change.Encoded
  }
}

/**
 * A take-back's line: who took the import back, when, and what its walk removed, put back and kept
 *
 * **Details**
 *
 * One line of an import's history, written once the take-back's walk of the items is done, with what the walk did
 * (`ItemsTakenBack`) over every confirm it reversed: one take-back is one line. `kept` is one number, every item kept
 * because someone had changed it since, whether a confirm created it or replaced it. `at` is when the take-back was
 * pressed.
 *
 * @see {@link TakenBack.Encoded} for fields such as `_tag` and `organizationId`
 * @category models
 */
export class TakenBack extends Domain.Event(
  "ImportHistoryTakenBack",
  {
    ...whoFields,
    change: Change.annotateKey({ description: "The change of the take-back" }),
    at: Instant.pipe(S.annotateKey({ description: "When the take-back was pressed" })),
    removed: S.Natural.annotateKey({ description: "Every item the take-back removed" }),
    restored: S.Natural.annotateKey({
      description: "Every stored item the confirms had replaced that the take-back put back as it was"
    }),
    kept: S.Natural.annotateKey({
      description: "Every item it kept because someone had changed it since: one created, or one replaced"
    })
  },
  $I.named("ImportHistoryTakenBack", {
    description: "A take-back's line: who took the import back, when, and what its walk removed, put back and kept"
  })
) {
  static readonly is = S.is(this)
}

export declare namespace TakenBack {
  /**
   * The `TakenBack` shape as it is encoded.
   *
   * @see {@link TakenBack} for the schema that checks fields such as `_tag` and `organizationId`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "ImportHistoryTakenBack"
    readonly organizationId: string
    readonly by: string
    readonly byName: string
    readonly change: Change.Encoded
    readonly at: string
    readonly removed: number
    readonly restored: number
    readonly kept: number
  }
}

/**
 * What happened to one import once it was confirmed: a line for each confirm whose items are stored and each take-back whose walk is done
 *
 * **Details**
 *
 * The history of one import, appended by `ImportHistoryWriter` alone. Its lines are `ImportHistoryConfirmed` and
 * `ImportHistoryTakenBack`; the two presses between them are the writer's own and a screen passes over them.
 *
 * @category models
 */
export class ImportHistory extends Domain.Stream(
  "ImportHistory",
  {
    key: Import,
    entries: [ConfirmPressed, Confirmed, TakeBackPressed, TakenBack],
    middleware: [Session],
    rejects: [NotPermitted, StorageUnavailable]
  },
  $I.named("ImportHistory", {
    description:
      "What happened to one import once it was confirmed: a line for each confirm whose items are stored and each take-back whose walk is done"
  })
) {}

/**
 * Each read and each delivered entry checks the entry's organization against the caller's and the caller's current
 * membership. A viewer who is still a member may read.
 *
 * **Details**
 *
 * Before the first entry the stream holds no organization, so the draft's store is asked for the
 * import's: a member of another organization, and whoever names an import no file was staged for, is refused an empty
 * history too.
 *
 * @category layers
 */
export const ImportHistoryLive = ImportHistory.toLayer(
  Effect.gen(function* () {
    const drafts = yield* DraftStore
    const sessions = yield* SessionLookup
    const refused = NotPermitted.make({ required: "viewer" })
    return Effect.fn("ImportHistory.validate")(function* (request, latest): Effect.fn.Return<
      void,
      NotPermitted | StorageUnavailable,
      CurrentActor
    > {
      const actor = yield* CurrentActor
      const organization = yield* O.match(O.fromNullOr(latest), {
        onNone: () => drafts.organizationOf(request.key.id),
        onSome: (entry) => Effect.succeedSome(entry.event.organizationId)
      })
      if (!(yield* mayRead({ organization, actor, sessions }))) return yield* refused
    })
  })
)
