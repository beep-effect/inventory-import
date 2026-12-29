/**
 * One command of an upload: the rejection only it returns, and what the upload decides of it.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import * as Domain from "@alchemy.run/domain"

import type { Actor } from "../../Actor/Actor.context.ts"
import { CurrentActor } from "../../Actor/Actor.context.ts"
import { Session } from "../../Actor/Session.middleware.ts"
import { NotPermitted } from "../../Import/Import.rejection.ts"
import { $I } from "../../internal/identity.ts"
import { ImportKey } from "../../values/ImportKey.id.ts"
import type { UploadEnding } from "../Upload.rejection.ts"
import { UploadEnded } from "../Upload.rejection.ts"
import * as UploadState from "../Upload.state.ts"
import * as UploadBegun from "../events/UploadBegun.event.ts"

/**
 * An upload with this id was begun already
 *
 * **Details**
 *
 * An upload on its way gets it, and so does an ended upload that someone else began: an id is begun once. The starter of
 * an ended upload gets `UploadEnded`. A begin sent again under the same command id never reaches it: it is answered
 * with the first one's receipt.
 *
 * @category errors
 */
export class AlreadyBegun extends Domain.Rejection(
  "AlreadyBegun",
  {},
  $I.named("AlreadyBegun", { description: "An upload with this id was begun already" })
) {}

/**
 * Begin an upload: how many rows the file has and in how many pieces they travel
 *
 * **Details**
 *
 * The command names no organization and no member: the upload takes the ones of the person beginning it. `uploadId`
 * is the id the import will have once the upload is finished.
 *
 * @see {@link Command.Encoded} for fields such as `_tag` and `uploadId`
 * @category models
 */
export class Command extends Domain.Command(
  "BeginUpload",
  {
    middleware: [Session],
    input: {
      uploadId: ImportKey,
      rows: S.Natural.pipe(S.annotateKey({ description: "How many rows the browser said the file has" })),
      pieces: S.Natural.pipe(S.annotateKey({ description: "In how many pieces the rows travel" }))
    },
    events: [UploadBegun.Event],
    rejects: [NotPermitted, UploadEnded, AlreadyBegun]
  },
  $I.named("BeginUpload", {
    description: "Begin an upload: how many rows the file has and in how many pieces they travel"
  })
) {
  static readonly is = S.is(this)
}
export declare namespace Command {
  /**
   * The `Command` shape as it is encoded.
   *
   * @see {@link Command} for the schema that checks fields such as `_tag` and `uploadId`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "BeginUpload"
    readonly uploadId: ImportKey.Encoded
    readonly rows: number
    readonly pieces: number
  }
}

const isEnded = UploadState.isAnyOf(["Finished", "Discarded", "Expired"])

/** How the actor's own upload ended. None while it has not, and none for an upload someone else began. */
const endingOf = ({
  state,
  actor
}: {
  readonly state: UploadState.State
  readonly actor: Actor
}): O.Option<UploadEnding> =>
  isEnded(state) && state.organizationId === actor.organizationId && state.by === actor.memberId
    ? O.some(state.status)
    : O.none()

/**
 * Begins an upload nobody began, recording one `UploadBegun` in the actor's organization and name.
 *
 * **Details**
 *
 * The checks run in this order, and the first that fails is the rejection: `NotPermitted` for a viewer;
 * `UploadEnded` for an ended upload this member began; `AlreadyBegun` for any other state but `Unbegun`.
 *
 * @category combinators
 */
export const decide: {
  /**
   * Data-last. Set the other arguments before supplying the input.
   *
   * **Example** (Record who began an upload)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as O from "effect/Option"
   * import { Actor, CurrentActor } from "@inventory/catalog-domain/Actor/Actor.context"
   * import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
   * import { Command, decide } from "@inventory/catalog-domain/Upload/commands/BeginUpload.command"
   * import * as UploadState from "@inventory/catalog-domain/Upload/Upload.state"
   *
   * const actor = Actor.make({ organizationId: "org-1", memberId: "ana", name: "Ana", role: "editor", agent: O.none() })
   * const before = UploadState.Unbegun.make({})
   * const command = Command.make({ uploadId: ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c55"), rows: 2, pieces: 1 })
   * const after = decide(command)(before).pipe(Effect.provideService(CurrentActor, actor), Effect.runSync)
   *
   * after[0]?.by // => "ana"
   * ```
   */
  (
    cmd: Command
  ): (
    self: UploadState.State
  ) => Effect.Effect<ReadonlyArray<UploadBegun.Event>, AlreadyBegun | NotPermitted | UploadEnded, CurrentActor>
  /**
   * Data-first. Pass the input before the other arguments.
   *
   * **Example** (Record who began an upload)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as O from "effect/Option"
   * import { Actor, CurrentActor } from "@inventory/catalog-domain/Actor/Actor.context"
   * import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
   * import { Command, decide } from "@inventory/catalog-domain/Upload/commands/BeginUpload.command"
   * import * as UploadState from "@inventory/catalog-domain/Upload/Upload.state"
   *
   * const actor = Actor.make({ organizationId: "org-1", memberId: "ana", name: "Ana", role: "editor", agent: O.none() })
   * const before = UploadState.Unbegun.make({})
   * const command = Command.make({ uploadId: ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c55"), rows: 2, pieces: 1 })
   * const after = decide(before, command).pipe(Effect.provideService(CurrentActor, actor), Effect.runSync)
   *
   * after[0]?.by // => "ana"
   * ```
   */
  (
    self: UploadState.State,
    cmd: Command
  ): Effect.Effect<ReadonlyArray<UploadBegun.Event>, AlreadyBegun | NotPermitted | UploadEnded, CurrentActor>
} = dual(
  2,
  Effect.fn("Upload.BeginUpload")(function* (
    s: UploadState.State,
    cmd: Command
  ): Effect.fn.Return<ReadonlyArray<UploadBegun.Event>, AlreadyBegun | NotPermitted | UploadEnded, CurrentActor> {
    const actor = yield* CurrentActor
    if (actor.role === "viewer") return yield* NotPermitted.make({ required: "editor" })
    const ending = endingOf({ state: s, actor })
    if (O.isSome(ending)) return yield* UploadEnded.make({ stands: ending.value })
    if (!UploadState.guards.Unbegun(s)) return yield* AlreadyBegun.make({})
    return [
      UploadBegun.Event.make({
        organizationId: actor.organizationId,
        by: actor.memberId,
        rows: cmd.rows,
        pieces: cmd.pieces
      })
    ]
  })
)
