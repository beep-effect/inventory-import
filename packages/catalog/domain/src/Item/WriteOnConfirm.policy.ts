/**
 * Start the item writes from the committed confirm rather than the request that sent it.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Schedule from "effect/Schedule"
import * as S from "effect/Schema"

import * as Domain from "@alchemy.run/domain"
import type { TriggerOf } from "@alchemy.run/domain/Policy"

import { ConfirmId } from "@inventory/catalog-contract/values/ConfirmId.id"

import { Import } from "../Import/Import.aggregate.ts"
import * as ImportState from "../Import/Import.state.ts"
import * as ImportConfirmed from "../Import/events/ImportConfirmed.event.ts"
import { $I } from "../internal/identity.ts"
import { CreateItems } from "./CreateItems.saga.ts"

/**
 * Start writing the items of a committed confirm
 *
 * **Details**
 *
 * Every committed confirm starts at most one run for its tenant and plan id.
 *
 * @category models
 */
export class WriteOnConfirm extends Domain.Policy(
  "WriteOnConfirm",
  { from: Import, on: [ImportConfirmed.Event] },
  $I.named("WriteOnConfirm", { description: "Start writing the items of a committed confirm" })
) {}

/**
 * Schedule the durable writer without waiting for its result.
 *
 * @category layers
 */
export const WriteOnConfirmLive = WriteOnConfirm.toLayer(
  Effect.gen(function* () {
    const writer = yield* CreateItems
    const imports = yield* Import
    return Effect.fn("WriteOnConfirm.start")(function* ({
      source,
      event
    }: TriggerOf<typeof WriteOnConfirm>): Effect.fn.Return<void> {
      const confirmId = S.decodeOption(ConfirmId)(event.plan)
      if (O.isNone(confirmId)) return
      const state = yield* imports.get(source)
      if (ImportState.guards.Unstaged(state)) return
      const { organizationId } = state
      yield* writer.start(`${organizationId}/${confirmId.value}`, {
        importId: source.id,
        organizationId,
        confirmId: confirmId.value,
        by: event.by
      })
    })
  }),
  // A start that dies (the host's storage, the workflow engine not reached) is tried three times more, 200 ms, 400 ms
  // and 800 ms apart, before the platform's redelivery. The start is keyed, so a try that did start the run and died
  // after it starts nothing twice.
  { retry: Schedule.max([Schedule.exponential("200 millis"), Schedule.recurs(3)]) }
)
