/**
 * Count one organization's model calls on the UTC day they belong to, and close each day into a history. The first
 * call of a later day starts its count at one. There is no reset command or timer: `CloseDay`, which the model
 * Worker's daily cron sends, only records the finished day's total.
 *
 * **Details**
 *
 * `CallTaken` records the organization, day, member and call purpose; `DayClosed` the organization, day and count.
 * The first call of a later day closes the day before it when no `CloseDay` has. Counts from the retired model-call
 * table do not carry over. The prover reads the decision, evolution, transition rules and invariant from the aggregate's blocks.
 * Keep comparisons in terms of UTC instants and encode days as signed offsets from the Unix epoch.
 *
 * @packageDocumentation
 */

import * as Domain from "@alchemy.run/domain"

import { OrganizationId } from "@inventory/kernel/Ids"

import { $I } from "../internal/identity.ts"
import * as AllowanceState from "./Allowance.state.ts"
import {
  AClosingRecordsTheDaysCount,
  ADayChangesOnlyForward,
  ANewDayStartsAtOne,
  AViewerTakesOnlyTheAssistantsCall,
  AnAllowanceNeverChangesOrganization,
  ClosingADayTakesNoCall,
  EveryCallSaysWhoAndWhatFor,
  OnlyItsOwnOrganizationTakesACall,
  WithinADayTheCountRisesByOne
} from "./Allowance.transition.ts"
import * as CloseDay from "./commands/CloseDay.command.ts"
import * as TakeCall from "./commands/TakeCall.command.ts"
import * as CallTaken from "./events/CallTaken.event.ts"
import * as DayClosed from "./events/DayClosed.event.ts"

/**
 * One organization's model calls: forty a UTC day, back together at midnight UTC
 *
 * **Details**
 *
 * One organization's model calls, forty a UTC day, back together at midnight UTC.
 *
 * @category models
 */
export class Allowance extends Domain.Aggregate(
  "Allowance",
  {
    id: OrganizationId,
    state: AllowanceState.State,
    initial: AllowanceState.Fresh.make({}),
    invariants: {
      NeverMoreThanFortyInADay: AllowanceState.NeverMoreThanFortyInADay
    },
    transitions: {
      WithinADayTheCountRisesByOne,
      ANewDayStartsAtOne,
      ADayChangesOnlyForward,
      AnAllowanceNeverChangesOrganization,
      OnlyItsOwnOrganizationTakesACall,
      AViewerTakesOnlyTheAssistantsCall,
      EveryCallSaysWhoAndWhatFor,
      AClosingRecordsTheDaysCount,
      ClosingADayTakesNoCall
    },
    commands: [TakeCall.Command, CloseDay.Command],
    keyOf: (cmd) => cmd.organizationId,
    decide: { TakeCall: TakeCall.decide, CloseDay: CloseDay.decide },
    evolve: { CallTaken: CallTaken.evolve, DayClosed: DayClosed.evolve }
  },
  $I.named("Allowance", {
    description: "One organization's model calls: forty a UTC day, back together at midnight UTC"
  })
) {}
