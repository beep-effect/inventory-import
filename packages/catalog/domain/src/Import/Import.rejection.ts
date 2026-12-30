/**
 * The rejections several commands of the import return, the four decisions with them, and how a command on an open
 * import opens (`openImport`, `openSeenImport`, `openSeenAfterTakeBack`).
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as ErrorReporter from "effect/ErrorReporter"
import { dual } from "effect/Function"
import type * as LogLevel from "effect/LogLevel"
import * as S from "effect/Schema"

import * as Domain from "@alchemy.run/domain"

import { ReviewFailure } from "@inventory/catalog-contract/Import/values/ReviewFailure.value"
import { Role } from "@inventory/kernel/Role"

import type { Actor } from "../Actor/Actor.context.ts"
import { CurrentActor } from "../Actor/Actor.context.ts"
import { $I } from "../internal/identity.ts"
import { Change } from "../values/Change.value.ts"
import * as ImportState from "./Import.state.ts"

/**
 * The person's role is too low for this
 *
 * **Details**
 *
 * `required` is the lowest role that may do it, so the screen can say which role they have, which one this needs and
 * whom to ask, as a refused write on `/api/v1` says it. It is asked before anything stored is read, so it tells
 * nothing of the import.
 *
 * @category errors
 */
export class NotPermitted extends Domain.Rejection(
  "NotPermitted",
  { required: Role.pipe(S.annotateKey({ description: "The lowest role that may do this" })) },
  $I.named("NotPermitted", { description: "The person's role is too low for this", httpApiStatus: 403 })
) {
  /**
   * A refusal: one Info line naming who was refused what, with no stack (the error standard). A field, not a getter:
   * the model's Api decodes a rejection to its schema's type, where the key is optional.
   */
  override readonly [ErrorReporter.severity]?: LogLevel.Severity = "Info"

  static readonly is = S.is(this)
  static readonly encodeEffect = S.encodeEffect(this)
}

/**
 * What a person reads of an import their organization has none of: the words `/api/v1` says today.
 *
 * @category constants
 */
export const NoImportThere = ReviewFailure.cases.MissingImport.make({})

/**
 * No import with this id is in the person's organization
 *
 * **Details**
 *
 * The import was never staged, or it is another organization's. Both are answered alike, and before any state is
 * told, so nothing stored is told to whoever names an id that is not theirs. A row or a group kept under another
 * import's name is answered the same.
 *
 * @category errors
 */
export class ImportNotFound extends Domain.Rejection(
  "ImportNotFound",
  {
    reason: ReviewFailure.cases.MissingImport.pipe(
      S.annotateKey({ description: "The missing-import case the reader words" })
    )
  },
  $I.named("ImportNotFound", {
    description: "No import with this id is in the person's organization",
    httpApiStatus: 404
  })
) {
  /**
   * A refusal: one Info line naming who was refused what, with no stack (the error standard). A field, not a getter:
   * the model's Api decodes a rejection to its schema's type, where the key is optional.
   */
  override readonly [ErrorReporter.severity]?: LogLevel.Severity = "Info"

  static readonly encodeResult = S.encodeResult(this)
  static readonly is = S.is(this)
}
/**
 * The import is not open for review
 *
 * **Details**
 *
 * An import that is confirmed, is taken back or was removed gets it. Removing a removed one again gets `ImportNotFound`.
 *
 * @category errors
 */
export class NotOpen extends Domain.Rejection(
  "NotOpen",
  {},
  $I.named("NotOpen", { description: "The import is not open for review" })
) {
  static readonly is = S.is(this)
}
/**
 * The sender's screen has not received every change of the import
 *
 * **Details**
 *
 * `last` is the import's last change, so the screen can catch up to it and send again.
 *
 * @category errors
 */
export class ReviewMovedOn extends Domain.Rejection(
  "ReviewMovedOn",
  { last: Change },
  $I.named("ReviewMovedOn", { description: "The sender's screen has not received every change of the import" })
) {
  static readonly is = S.is(this)
}
/**
 * The import was confirmed after this was made
 *
 * **Details**
 *
 * The act names the opening it was made in, as the import's count of confirms; a confirm since then moved it.
 *
 * @category errors
 */
export class ConfirmedSince extends Domain.Rejection(
  "ConfirmedSince",
  {},
  $I.named("ConfirmedSince", { description: "The import was confirmed after this was made" })
) {}
/**
 * A column was matched again after this was made
 *
 * **Details**
 *
 * `matching` is the import's matching now, so the screen can read the columns again before it sends.
 *
 * @category errors
 */
export class MatchedSince extends Domain.Rejection(
  "MatchedSince",
  { matching: S.Int },
  $I.named("MatchedSince", { description: "A column was matched again after this was made" })
) {
  static readonly is = S.is(this)
}

/**
 * The sender withdrew this choice before it arrived
 *
 * **Details**
 *
 * A `WithdrawAct` of the same member named the choice's step in this opening. A copy that arrives late is refused, so
 * what the person undid is never recorded.
 *
 * @category errors
 */
export class WithdrawnSince extends Domain.Rejection(
  "WithdrawnSince",
  {},
  $I.named("WithdrawnSince", { description: "The sender withdrew this choice before it arrived" })
) {
  static readonly is = S.is(this)
}

/**
 * This import is still being taken back. Try again in a moment.
 *
 * **Details**
 *
 * A take-back stands whose items are not all back yet (`tookBackAt` differs from `walkedAt`).
 * `ReopenImport`, `ConfirmImport` and `RemoveImport` wait for its `ItemsTakenBack`.
 *
 * @category errors
 */
export class StillBeingTakenBack extends Domain.Rejection(
  "StillBeingTakenBack",
  {},
  $I.named("StillBeingTakenBack", { description: "This import is still being taken back. Try again in a moment." })
) {}

/**
 * Refusals shared by commands that require an editor and an open import in their organization.
 *
 * @category errors
 */
export type OpenImportRefusal = ImportNotFound | NotOpen | NotPermitted

type ImportAccess = {
  readonly state: ImportState.State
  readonly actor: Pick<Actor, "role" | "organizationId">
}
type OwnedImport = Exclude<ImportState.State, ImportState.Unstaged>
type OwnedImportRefusal = ImportNotFound | NotPermitted

/**
 * Require an editor before checking that the import belongs to their organization.
 *
 * @category programs
 */
export const requireOwnedImport = Effect.fn("Import.requireOwnedImport")(function* ({
  state,
  actor
}: ImportAccess): Effect.fn.Return<OwnedImport, OwnedImportRefusal> {
  if (actor.role === "viewer") return yield* NotPermitted.make({ required: "editor" })
  if (ImportState.guards.Unstaged(state) || actor.organizationId !== state.organizationId) {
    return yield* ImportNotFound.make({ reason: NoImportThere })
  }
  return state
})

/**
 * Require an owned import that is still open for review.
 *
 * @category programs
 */
export const requireOpenImport = Effect.fn("Import.requireOpenImport")(function* (
  access: ImportAccess
): Effect.fn.Return<ImportState.Open, OpenImportRefusal> {
  const state = yield* requireOwnedImport(access)
  if (!ImportState.guards.Open(state)) return yield* NotOpen.make({})
  return state
})

/** The sender, and the open import a command of the import requires of them. */
type OpenedImport = { readonly actor: Actor; readonly state: ImportState.Open }

/**
 * The sender, read from `CurrentActor`, and the open import a command of the import requires of them.
 *
 * @category programs
 */
export const openImport = Effect.fn("Import.openImport")(function* (
  state: ImportState.State
): Effect.fn.Return<OpenedImport, OpenImportRefusal, CurrentActor> {
  const actor = yield* CurrentActor
  return { actor, state: yield* requireOpenImport({ state, actor }) }
})

/**
 * `openImport`, then `ReviewMovedOn` unless the sender's screen has received the import's last change, `seen`.
 *
 * @category programs
 */
export const openSeenImport: {
  /**
   * Data-last. Set the other arguments before supplying the input.
   *
   * **Example** (Read the exact change seen by the screen)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as O from "effect/Option"
   * import { Actor, CurrentActor } from "@inventory/catalog-domain/Actor/Actor.context"
   * import * as ImportState from "@inventory/catalog-domain/Import/Import.state"
   * import { openSeenImport } from "@inventory/catalog-domain/Import/Import.rejection"
   *
   * const actor = Actor.make({ organizationId: "org-1", memberId: "ana", name: "Ana", role: "editor", agent: O.none() })
   * const before = ImportState.Open.make({ organizationId: "org-1", rows: 2, changes: 3, columns: "{}" })
   * const after = openSeenImport({ seen: 3 })(before).pipe(Effect.provideService(CurrentActor, actor), Effect.runSync)
   *
   * after.state.changes // => 3
   * after.actor.memberId // => "ana"
   * ```
   */
  (cmd: {
    readonly seen: number
  }): (self: ImportState.State) => Effect.Effect<OpenedImport, OpenImportRefusal | ReviewMovedOn, CurrentActor>
  /**
   * Data-first. Pass the input before the other arguments.
   *
   * **Example** (Read the exact change seen by the screen)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as O from "effect/Option"
   * import { Actor, CurrentActor } from "@inventory/catalog-domain/Actor/Actor.context"
   * import * as ImportState from "@inventory/catalog-domain/Import/Import.state"
   * import { openSeenImport } from "@inventory/catalog-domain/Import/Import.rejection"
   *
   * const actor = Actor.make({ organizationId: "org-1", memberId: "ana", name: "Ana", role: "editor", agent: O.none() })
   * const before = ImportState.Open.make({ organizationId: "org-1", rows: 2, changes: 3, columns: "{}" })
   * const after = openSeenImport(before, { seen: 3 }).pipe(Effect.provideService(CurrentActor, actor), Effect.runSync)
   *
   * after.state.changes // => 3
   * after.actor.memberId // => "ana"
   * ```
   */
  (
    self: ImportState.State,
    cmd: { readonly seen: number }
  ): Effect.Effect<OpenedImport, OpenImportRefusal | ReviewMovedOn, CurrentActor>
} = dual(
  2,
  Effect.fn("Import.openSeenImport")(function* (
    self: ImportState.State,
    cmd: { readonly seen: number }
  ): Effect.fn.Return<OpenedImport, OpenImportRefusal | ReviewMovedOn, CurrentActor> {
    const opened = yield* openImport(self)
    if (cmd.seen !== opened.state.changes) return yield* ReviewMovedOn.make({ last: opened.state.changes })
    return opened
  })
)

/**
 * Confirm and Remove require the change the person saw, with every item of the last take-back accounted for.
 * Check the change first so a stale press still gets the current change number.
 *
 * @category programs
 */
export const openSeenAfterTakeBack = Effect.fn("Import.openSeenAfterTakeBack")(function* ({
  before,
  cmd
}: {
  readonly before: ImportState.State
  readonly cmd: { readonly seen: number }
}): Effect.fn.Return<OpenedImport, OpenImportRefusal | ReviewMovedOn | StillBeingTakenBack, CurrentActor> {
  const opened = yield* openSeenImport(before, cmd)
  if (opened.state.tookBackAt !== opened.state.walkedAt) return yield* StillBeingTakenBack.make({})
  return opened
})
