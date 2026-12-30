/**
 * The rejections more than one command of the review returns, `whose`, a record of fields that one of them and
 * two of `DecideRow`'s own rejections spread, and how a decide of the review opens (`openReview`, `openRowReview`).
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import * as Domain from "@alchemy.run/domain"

import type { Actor, CurrentActor } from "../Actor/Actor.context.ts"
import type { Import } from "../Import/Import.aggregate.ts"
import type { MatchedSince, OpenImportRefusal } from "../Import/Import.rejection.ts"
import { ConfirmedSince, ImportNotFound, NoImportThere, openImport } from "../Import/Import.rejection.ts"
import type * as ImportState from "../Import/Import.state.ts"
import type { Row } from "../Row/Row.aggregate.ts"
import * as RowState from "../Row/Row.state.ts"
import { $I } from "../internal/identity.ts"
import { Change } from "../values/Change.value.ts"
import type { ImportKey } from "../values/ImportKey.id.ts"

/**
 * Refuse a row already owned by a different import or organization.
 *
 * @category programs
 */
export const requireRowOfImport = Effect.fn("Review.requireRowOfImport")(function* ({
  row,
  importId,
  organizationId
}: {
  readonly row: RowState.State
  readonly importId: ImportKey
  readonly organizationId: string
}): Effect.fn.Return<void, ImportNotFound> {
  if (!RowState.guards.Untouched(row) && (row.importId !== importId || row.organizationId !== organizationId)) {
    return yield* ImportNotFound.make({ reason: NoImportThere })
  }
})

/**
 * Whose a decision or an undo on a row is, and the change that recorded it: what a refusal that names one hands back.
 *
 * @category models
 */
export const whose = {
  by: S.String.pipe(
    $I.annotate("ReviewBy", { description: "The member whose act it is" }),
    S.annotateKey({ description: "The member whose act it is" })
  ),
  change: Change.pipe(
    $I.annotate("ReviewChange", { description: "The change that recorded it" }),
    S.annotateKey({ description: "The change that recorded it" })
  )
}

/**
 * An act on a group of rows landed that the sender's screen had not received
 *
 * **Details**
 *
 * It hands back no number: the screen learns the last group act only by receiving it, so nothing it is told here lets
 * the same act pass.
 *
 * @category errors
 */
export class GroupedSince extends Domain.Rejection(
  "GroupedSince",
  {},
  $I.named("GroupedSince", {
    description: "An act on a group of rows landed that the sender's screen had not received"
  })
) {}

/**
 * A later act on a group is still in force: the number of the import's last group in force
 *
 * **Details**
 *
 * The later act is in force over what is being taken back. `last` is the import's last group in force, the one to
 * take back first: groups are taken back last first. For a group's undo it is the group over this one. For a row's
 * undo, whose sender says a group covers the row since its decision, it is that group or one made after it: the model
 * keeps no reading of a group's rows, so it cannot say which. In both, the later act was drawn on a screen that had
 * this one.
 *
 * @category errors
 */
export class GroupedAfter extends Domain.Rejection(
  "GroupedAfter",
  { last: Change },
  $I.named("GroupedAfter", {
    description: "A later act on a group is still in force: the number of the import's last group in force"
  })
) {
  static readonly is = S.is(this)
}

/**
 * An undo landed on the row that the sender's screen had not received: whose, and of which change
 *
 * **Details**
 *
 * `by` is who took the undo and `change` is the change it took back. A press drawn before the undo may name exactly
 * what the row holds again, so the number of the row's decision does not tell it from a press made after: the last
 * undo the screen has received does.
 *
 * @category errors
 */
export class UndoneSince extends Domain.Rejection(
  "UndoneSince",
  whose,
  $I.named("UndoneSince", {
    description: "An undo landed on the row that the sender's screen had not received: whose, and of which change"
  })
) {
  static readonly is = S.is(this)
}

/**
 * The named row or group step is unavailable to the sender for undo
 *
 * **Details**
 *
 * When the named row or group change is still current and has a different author, `otherAuthor` records that
 * fact. When the step is absent, stale or already undone, the refusal makes no claim about its author.
 *
 * @category errors
 */
export class NotYourStep extends Domain.Rejection(
  "NotYourStep",
  {
    otherAuthor: S.Boolean.pipe(
      S.withDecodingDefaultKey(Effect.succeed(false)),
      S.withConstructorDefault(Effect.succeed(false)),
      S.annotateKey({ description: "True when someone else made the named decision and it still stands" })
    )
  },
  $I.named("NotYourStep", { description: "The named row or group step is unavailable to the sender for undo" })
) {
  static readonly decodeEffect = S.decodeEffect(this)
  static readonly encodeEffect = S.encodeEffect(this)
}

/**
 * The decision was made before a confirm that stands, so it is not undone here
 *
 * **Details**
 *
 * A confirm that stands was made after the decision: the row is decided again, the item edited, or the import taken
 * back. What a standing confirm wrote is taken back with the import, not by an undo.
 *
 * @category errors
 */
export class DecidedBeforeTheConfirm extends Domain.Rejection(
  "DecidedBeforeTheConfirm",
  {},
  $I.named("DecidedBeforeTheConfirm", {
    description: "The decision was made before a confirm that stands, so it is not undone here"
  })
) {}

/**
 * An open import is required, and its confirmation count must match what the reviewer saw.
 *
 * @category errors
 */
export type ReviewRefusal = OpenImportRefusal | ConfirmedSince

/**
 * A row action also checks the group, the matching and the last undo the reviewer saw.
 *
 * @category errors
 */
export type RowReviewRefusal = ReviewRefusal | GroupedSince | MatchedSince | UndoneSince

/** What a decide of the review opens with: the sender, and the import they act on, open, with its `record`. */
type Opened = {
  readonly actor: Actor
  readonly life: {
    readonly state: ImportState.Open
    readonly record: Domain.Decision.Read<typeof Import>["record"]
  }
}

/**
 * Open a decide of the review: read the sender and require the import open for them, as `openImport` does.
 *
 * @category programs
 */
export const openReview = Effect.fn("Review.openReview")(function* (
  read: Domain.Decision.Read<typeof Import>
): Effect.fn.Return<Opened, OpenImportRefusal, CurrentActor> {
  const { actor, state } = yield* openImport(read.state)
  return { actor, life: { state, record: read.record } }
})

/** What a decide of the review on one row opens on: the open review, the row it read, and the command's marks. */
type RowOpening = {
  readonly opened: Opened
  readonly row: Domain.Decision.Read<typeof Row>
  readonly cmd: { readonly importId: ImportKey; readonly opening: number; readonly sawGroup: number }
}

/** Whether the row holds this very act already, from the sender `by`. */
type SentAgain = (by: string) => boolean

/** What `openRowReview` refuses. */
type RowOpeningRefusal = ImportNotFound | ConfirmedSince | GroupedSince

/**
 * Open a decide of the review on one row, once `openReview` has opened the import: refuse a row of another import or organization, an act of
 * another opening (`ConfirmedSince`) and one sent before the last act on a group (`GroupedSince`).
 *
 * **Details**
 *
 * `sentAgain` says whether the row holds this very act already, from the sender `by`. It is asked only inside each of
 * the two refusals, where a copy is answered as the first time, with nothing new: `O.none()`. Asked once before them,
 * its comparisons would multiply every way through the decide for the prover.
 *
 * @category programs
 */
export const openRowReview: {
  /**
   * Data-last. Set the other arguments before supplying the input.
   *
   * **Example** (Open a row with the import’s current group and confirm counts)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as O from "effect/Option"
   * import { Actor, CurrentActor } from "@inventory/catalog-domain/Actor/Actor.context"
   * import * as Decision from "@alchemy.run/domain/Decision"
   * import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
   * import * as ImportState from "@inventory/catalog-domain/Import/Import.state"
   * import { openReview, openRowReview } from "@inventory/catalog-domain/Review/Review.rejection"
   * import * as RowState from "@inventory/catalog-domain/Row/Row.state"
   * import { noUndo } from "@inventory/catalog-domain/Row/values/Undone.value"
   * import { RowId } from "@inventory/catalog-contract/values/RowId.id"
   *
   * const actor = Actor.make({ organizationId: "org-1", memberId: "ana", name: "Ana", role: "editor", agent: O.none() })
   * const importId = ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c55")
   * const before = ImportState.Open.make({ organizationId: "org-1", rows: 2, columns: "{}" })
   * const lifeStream = `Life/${importId}`
   * const life = { id: importId, stream: lifeStream, state: before, version: 1,
   *   record: <E>(event: E) => Decision.recorded(lifeStream, event)
   * }
   * const rowId = RowId.make("row-2")
   * const rowStream = `Row/${rowId}`
   * const row = { id: rowId, stream: rowStream, state: RowState.Untouched.make({ undone: noUndo }), version: 0,
   *   record: <E>(event: E) => Decision.recorded(rowStream, event)
   * }
   * const cmd = { importId, opening: 0, sawGroup: 0 }
   * const after = openReview(life).pipe(Effect.flatMap((opened) => openRowReview(() => false)({ opened, row, cmd })), Effect.provideService(CurrentActor, actor), Effect.runSync)
   *
   * O.isSome(after) && after.value.actor.memberId // => "ana"
   * ```
   */
  (sentAgain: SentAgain): (self: RowOpening) => Effect.Effect<O.Option<Opened>, RowOpeningRefusal>
  /**
   * Data-first. Pass the input before the other arguments.
   *
   * **Example** (Open a row with the import’s current group and confirm counts)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as O from "effect/Option"
   * import { Actor, CurrentActor } from "@inventory/catalog-domain/Actor/Actor.context"
   * import * as Decision from "@alchemy.run/domain/Decision"
   * import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
   * import * as ImportState from "@inventory/catalog-domain/Import/Import.state"
   * import { openReview, openRowReview } from "@inventory/catalog-domain/Review/Review.rejection"
   * import * as RowState from "@inventory/catalog-domain/Row/Row.state"
   * import { noUndo } from "@inventory/catalog-domain/Row/values/Undone.value"
   * import { RowId } from "@inventory/catalog-contract/values/RowId.id"
   *
   * const actor = Actor.make({ organizationId: "org-1", memberId: "ana", name: "Ana", role: "editor", agent: O.none() })
   * const importId = ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c55")
   * const before = ImportState.Open.make({ organizationId: "org-1", rows: 2, columns: "{}" })
   * const lifeStream = `Life/${importId}`
   * const life = { id: importId, stream: lifeStream, state: before, version: 1,
   *   record: <E>(event: E) => Decision.recorded(lifeStream, event)
   * }
   * const rowId = RowId.make("row-2")
   * const rowStream = `Row/${rowId}`
   * const row = { id: rowId, stream: rowStream, state: RowState.Untouched.make({ undone: noUndo }), version: 0,
   *   record: <E>(event: E) => Decision.recorded(rowStream, event)
   * }
   * const cmd = { importId, opening: 0, sawGroup: 0 }
   * const after = openReview(life).pipe(Effect.flatMap((opened) => openRowReview({ opened, row, cmd }, () => false)), Effect.provideService(CurrentActor, actor), Effect.runSync)
   *
   * O.isSome(after) && after.value.actor.memberId // => "ana"
   * ```
   */
  (self: RowOpening, sentAgain: SentAgain): Effect.Effect<O.Option<Opened>, RowOpeningRefusal>
} = dual(
  2,
  Effect.fn("Review.openRowReview")(function* (
    { opened, row, cmd }: RowOpening,
    sentAgain: SentAgain
  ): Effect.fn.Return<O.Option<Opened>, RowOpeningRefusal> {
    const { actor, life } = opened
    yield* requireRowOfImport({ row: row.state, importId: cmd.importId, organizationId: life.state.organizationId })
    if (cmd.opening !== life.state.confirms) {
      if (sentAgain(actor.memberId)) return O.none()
      return yield* ConfirmedSince.make({})
    }
    if (cmd.sawGroup !== life.state.lastGroup) {
      if (sentAgain(actor.memberId)) return O.none()
      return yield* GroupedSince.make({})
    }
    return O.some(opened)
  })
)
