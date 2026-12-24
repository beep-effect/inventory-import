/**
 * Keep each result with its confirmer and each correction with the people whose results it reverses.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Struct from "effect/Struct"

import * as Domain from "@alchemy.run/domain"

import { Instant } from "@inventory/kernel/Text"

import { $I } from "../internal/identity.ts"
import { Change } from "../values/Change.value.ts"
import { Import } from "./Import.aggregate.ts"
import * as ImportConfirmed from "./events/ImportConfirmed.event.ts"
import * as ItemsTakenBack from "./events/ItemsTakenBack.event.ts"
import * as ItemsWritten from "./events/ItemsWritten.event.ts"

/**
 * A member whose confirmation has not been taken back
 *
 * @see {@link StandingConfirmation.Encoded} for the `by` and `at` fields
 * @category models
 */
export class StandingConfirmation extends S.Opaque<StandingConfirmation, { readonly brand: unique symbol }>()(
  S.Struct({
    by: S.String.annotateKey({ description: "The member who confirmed" }),
    at: Instant.pipe(S.annotateKey({ description: "When they first confirmed since the last take-back" }))
  }).pipe($I.annotate("StandingConfirmation", { description: "A member whose confirmation has not been taken back" }))
) {}
export declare namespace StandingConfirmation {
  /**
   * The member's id and the time they first confirmed, as the view stores them.
   *
   * @see {@link StandingConfirmation} for the schema that checks the `by` and `at` fields
   * @category models
   */
  export interface Encoded {
    readonly by: string
    readonly at: Instant.Encoded
  }
}

/**
 * The confirmed plan that the next result notice reports on
 *
 * **Details**
 *
 * It holds only what the notice reads. The event also names the operator, and every queued delivery carries this
 * state, so the whole event would put that name in the queue.
 *
 * @see {@link NoticedConfirmation.Encoded} for the `plan`, `by` and count fields
 * @category models
 */
export class NoticedConfirmation extends S.Opaque<NoticedConfirmation, { readonly brand: unique symbol }>()(
  S.Struct({
    plan: ImportConfirmed.Event.fields.plan,
    by: ImportConfirmed.Event.fields.by,
    created: ImportConfirmed.Event.fields.created,
    updated: ImportConfirmed.Event.fields.updated,
    already: ImportConfirmed.Event.fields.already,
    notImported: ImportConfirmed.Event.fields.notImported
  }).pipe(
    $I.annotate("NoticedConfirmation", { description: "The confirmed plan that the next result notice reports on" })
  )
) {}
export declare namespace NoticedConfirmation {
  /**
   * The plan, the confirming member's id and the four counts, as the view stores them.
   *
   * @see {@link NoticedConfirmation} for the schema that checks the `plan`, `by` and count fields
   * @category models
   */
  export interface Encoded {
    readonly plan: string
    readonly by: string
    readonly created: number
    readonly updated: number
    readonly already: number
    readonly notImported: number
  }
}

/**
 * Which members receive the next import notice
 *
 * **Details**
 *
 * The class is exported because the model's search builds the state through the class it imports. It cannot read the
 * optional fields of a class that stays private to this file.
 *
 * @see {@link ImportNoticeRecipientState.Encoded} for the `confirmation`, `standing` and `correction` fields
 * @category models
 */
export class ImportNoticeRecipientState extends S.Opaque<
  ImportNoticeRecipientState,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    organizationId: S.OptionFromNullOr(S.String).annotateKey({
      description: "The organization that staged the import"
    }),
    confirmation: S.OptionFromNullOr(NoticedConfirmation).annotateKey({
      description: "The plan whose item writes will supply the next result"
    }),
    standing: S.Array(StandingConfirmation).annotateKey({
      description: "Distinct members who confirmed since the last take-back, in order of first confirmation"
    }),
    correction: S.OptionFromNullOr(
      S.Struct({
        takeBack: Change.annotateKey({ description: "The change that started the take-back" }),
        confirmers: S.Array(StandingConfirmation).annotateKey({
          description: "Members whose results the walk corrects"
        })
      })
    ).annotateKey({ description: "The people to notify when the walk finishes" })
  }).pipe($I.annotate("ImportNoticeRecipientState", { description: "Which members receive the next import notice" }))
) {
  static readonly encodeOption = S.encodeOption(this)
}
export declare namespace ImportNoticeRecipientState {
  /**
   * The recipients as the view stores them, with `null` where nothing is due.
   *
   * @see {@link ImportNoticeRecipientState} for the schema that checks the `confirmation` and `correction` fields
   * @category models
   */
  export interface Encoded {
    readonly organizationId: string | null
    readonly confirmation: NoticedConfirmation.Encoded | null
    readonly standing: ReadonlyArray<StandingConfirmation.Encoded>
    readonly correction: {
      readonly takeBack: Change.Encoded
      readonly confirmers: ReadonlyArray<StandingConfirmation.Encoded>
    } | null
  }
}

/**
 * The confirmer of each plan and the members affected by a take-back
 *
 * **Details**
 *
 * The view emits only finished writes and walks. Each delivery has the state at that event, so a later
 * confirmation cannot redirect a retry. A reopen keeps the standing confirmations. Each take-back moves
 * their distinct members, each with the time they first confirmed, to that walk and starts a fresh list for
 * the next one. No name or address is kept here.
 *
 * decision: 2026-12-23-the-confirmer-receives-the-import-correction
 *
 * @category models
 */
export class ImportNoticeRecipient extends Domain.View(
  "ImportNoticeRecipient",
  {
    from: [Import],
    key: Import,
    state: ImportNoticeRecipientState,
    initial: ImportNoticeRecipientState.make({
      organizationId: O.none(),
      confirmation: O.none(),
      standing: [],
      correction: O.none()
    }),
    evolve: {
      ImportStaged: (state, event) =>
        ImportNoticeRecipientState.make(Struct.assign(state, { organizationId: O.some(event.organizationId) })),
      ImportConfirmed: (state, event, { at }) =>
        ImportNoticeRecipientState.make(
          Struct.assign(state, {
            confirmation: O.some(
              NoticedConfirmation.make({
                plan: event.plan,
                by: event.by,
                created: event.created,
                updated: event.updated,
                already: event.already,
                notImported: event.notImported
              })
            ),
            standing: A.dedupeWith(
              A.append(state.standing, StandingConfirmation.make({ by: event.by, at })),
              (one, other) => one.by === other.by
            )
          })
        ),
      ImportTakenBack: (state, event) =>
        ImportNoticeRecipientState.make(
          Struct.assign(state, {
            correction: O.some({ takeBack: event.change, confirmers: state.standing }),
            standing: [],
            confirmation: O.none()
          })
        ),
      ImportRemoved: () => null
    },
    events: [ItemsWritten.Event, ItemsTakenBack.Event]
  },
  $I.named("ImportNoticeRecipient", {
    description: "The confirmer of each plan and the members affected by a take-back"
  })
) {}
