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

import { $I } from "../internal/identity.ts"
import { Change } from "../values/Change.value.ts"
import { Import } from "./Import.aggregate.ts"
import * as ImportConfirmed from "./events/ImportConfirmed.event.ts"
import * as ItemsTakenBack from "./events/ItemsTakenBack.event.ts"
import * as ItemsWritten from "./events/ItemsWritten.event.ts"

class ImportNoticeRecipientState extends S.Opaque<ImportNoticeRecipientState, { readonly brand: unique symbol }>()(
  S.Struct({
    organizationId: S.OptionFromNullOr(S.String).annotateKey({
      description: "The organization that staged the import"
    }),
    confirmation: S.OptionFromNullOr(ImportConfirmed.Event).annotateKey({
      description: "The plan whose item writes will supply the next result"
    }),
    standing: S.Array(S.String).annotateKey({
      description: "Distinct members who confirmed since the last take-back, in order of first confirmation"
    }),
    correction: S.OptionFromNullOr(
      S.Struct({
        takeBack: Change.annotateKey({ description: "The change that started the take-back" }),
        confirmers: S.Array(S.String).annotateKey({ description: "Members whose results the walk corrects" })
      })
    ).annotateKey({ description: "The people to notify when the walk finishes" })
  }).pipe($I.annotate("ImportNoticeRecipientState", { description: "Which members receive the next import notice" }))
) {}

/**
 * The confirmer of each plan and the members affected by a take-back
 *
 * **Details**
 *
 * The view emits only finished writes and walks. Each delivery has the state at that event, so a later
 * confirmation cannot redirect a retry. A reopen keeps the standing confirmations. Each take-back moves
 * their distinct members to that walk and starts a fresh list for the next one. No address is kept here.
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
      ImportConfirmed: (state, event) =>
        ImportNoticeRecipientState.make(
          Struct.assign(state, { confirmation: O.some(event), standing: A.union(state.standing, [event.by]) })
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
