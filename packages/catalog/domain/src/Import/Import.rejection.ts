/**
 * The rejections several commands of the import return, the four decisions with them, and how a command on an open
 * import opens (`openImport`, `openSeenImport`).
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
 * **Details**
 *
 * `required` is the lowest role that may do it, so the screen can say which role they have, which one this needs and
 * whom to ask, as a refused write on `/api/v1` says it. It is asked before anything stored is read, so it tells
 * nothing of the import.
 *
 * @category errors
 * @since 0.0.0
 */
export class NotPermitted extends Domain.Rejection(
  "NotPermitted",
  { required: Role.pipe(S.annotateKey({ description: "The lowest role that may do this" })) },
  $I.named("NotPermitted", { description: "The person's role is too low for this", httpApiStatus: 403 })
) {
  /**
   * A refusal: one Info line naming who was refused what, with no stack (`docs/standards/errors.md`). A field, not a
   * getter: the model's Api decodes a rejection to its schema's type, where the key is optional.
   */
  override readonly [ErrorReporter.severity]?: LogLevel.Severity = "Info"
}

/**
 * What a person reads of an import their organization has none of: the words `/api/v1` says today.
 *
 * @category constants
 * @since 0.0.0
 */
export const NoImportThere = ReviewFailure.cases.MissingImport.make({})

/**
 * **Details**
 *
 * The import was never staged, or it is another organization's. Both are answered alike, and before any state is
 * told, so nothing stored is told to whoever names an id that is not theirs. A row or a group kept under another
 * import's name is answered the same.
 *
 * @category errors
 * @since 0.0.0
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
   * A refusal: one Info line naming who was refused what, with no stack (`docs/standards/errors.md`). A field, not a
   * getter: the model's Api decodes a rejection to its schema's type, where the key is optional.
   */
  override readonly [ErrorReporter.severity]?: LogLevel.Severity = "Info"
}
/**
 * **Details**
 *
 * An import that was never staged, is confirmed, is taken back or was removed gets it.
 *
 * @category errors
 * @since 0.0.0
 */
export class NotOpen extends Domain.Rejection(
  "NotOpen",
  {},
  $I.named("NotOpen", { description: "The import is not open for review" })
) {}
/**
 * **Details**
 *
 * `last` is the import's last change, so the screen can catch up to it and send again.
 *
 * @category errors
 * @since 0.0.0
 */
export class ReviewMovedOn extends Domain.Rejection(
  "ReviewMovedOn",
  { last: Change },
  $I.named("ReviewMovedOn", { description: "The sender's screen has not received every change of the import" })
) {}
/**
 * **Details**
 *
 * The act names the opening it was made in, as the import's count of confirms; a confirm since then moved it.
 *
 * @category errors
 * @since 0.0.0
 */
export class ConfirmedSince extends Domain.Rejection(
  "ConfirmedSince",
  {},
  $I.named("ConfirmedSince", { description: "The import was confirmed after this was made" })
) {}
/**
 * **Details**
 *
 * `matching` is the import's matching now, so the screen can read the columns again before it sends.
 *
 * @category errors
 * @since 0.0.0
 */
export class MatchedSince extends Domain.Rejection(
  "MatchedSince",
  { matching: S.Int },
  $I.named("MatchedSince", { description: "A column was matched again after this was made" })
) {}

/**
 * **Details**
 *
 * A take-back stands whose items are not all back yet (`tookBackAt` is not `walkedAt`); `ReopenImport` and
 * `ConfirmImport` wait for its `ItemsTakenBack`.
 *
 * @category errors
 * @since 0.0.0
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
 * @category predicates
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
 * @category predicates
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
 * @category predicates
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
 * @category predicates
 */
export const openSeenImport: {
  (cmd: {
    readonly seen: number
  }): (self: ImportState.State) => Effect.Effect<OpenedImport, OpenImportRefusal | ReviewMovedOn, CurrentActor>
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
