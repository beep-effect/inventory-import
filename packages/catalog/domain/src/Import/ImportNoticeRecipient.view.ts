/**
 * Keep the person who confirmed alongside each completion, even on delayed delivery.
 *
 * @packageDocumentation
 */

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
      description: "The last standing confirmation"
    }),
    correction: S.OptionFromNullOr(
      S.Struct({
        takeBack: Change.annotateKey({ description: "The change that started the take-back" }),
        by: S.String.annotateKey({ description: "The member who confirmed the import" })
      })
    ).annotateKey({ description: "The confirmation to correct when the walk finishes" })
  }).pipe($I.annotate("ImportNoticeRecipientState", { description: "Which member receives the next import result" }))
) {}

/**
 * The confirmer and the counts promised when they pressed Confirm
 *
 * **Details**
 *
 * The view emits only finished writes and walks. Each delivery has the state at that event, so a later
 * confirmation cannot redirect a retry. Save the correction's recipient at the take-back press in case
 * another confirmation lands before the walk finishes. No address is kept here.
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
      correction: O.none()
    }),
    evolve: {
      ImportStaged: (state, event) =>
        ImportNoticeRecipientState.make(Struct.assign(state, { organizationId: O.some(event.organizationId) })),
      ImportConfirmed: (state, event) =>
        ImportNoticeRecipientState.make(Struct.assign(state, { confirmation: O.some(event) })),
      ImportTakenBack: (state, event) =>
        ImportNoticeRecipientState.make(
          Struct.assign(state, {
            correction: O.map(state.confirmation, ({ by }) => ({ takeBack: event.change, by })),
            confirmation: O.none()
          })
        ),
      ImportRemoved: () => null
    },
    events: [ItemsWritten.Event, ItemsTakenBack.Event]
  },
  $I.named("ImportNoticeRecipient", { description: "The confirmer and the counts promised when they pressed Confirm" })
) {}
