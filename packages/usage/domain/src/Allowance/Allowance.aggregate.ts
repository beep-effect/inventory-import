/**
 * Count one organization's model calls on the UTC day they belong to. The first call of a later day starts its count
 * at one. There is no reset command or timer.
 *
 * **Details**
 *
 * `CallTaken` records the organization, day, member and call purpose. Counts from the retired model-call table do not
 * carry over. The prover reads the decision, evolution, transition rules and invariant from the aggregate's blocks.
 * Keep comparisons in terms of UTC instants and encode days as signed offsets from the Unix epoch.
 *
 * @packageDocumentation
 */

import * as Domain from "@alchemy.run/domain"

import { OrganizationId } from "@inventory/kernel/Ids"

import { $I } from "../internal/identity.ts"
import * as AllowanceState from "./Allowance.state.ts"
import {
  ADayChangesOnlyForward,
  ANewDayStartsAtOne,
  AViewerTakesOnlyTheAssistantsCall,
  AnAllowanceNeverChangesOrganization,
  EveryCallSaysWhoAndWhatFor,
  OnlyItsOwnOrganizationTakesACall,
  WithinADayTheCountRisesByOne
} from "./Allowance.transition.ts"
import * as TakeCall from "./commands/TakeCall.command.ts"
import * as CallTaken from "./events/CallTaken.event.ts"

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
      EveryCallSaysWhoAndWhatFor
    },
    commands: [TakeCall.Command],
    keyOf: (cmd) => cmd.organizationId,
    decide: { TakeCall: TakeCall.decide },
    evolve: { CallTaken: CallTaken.evolve }
  },
  $I.named("Allowance", {
    description: "One organization's model calls: forty a UTC day, back together at midnight UTC"
  })
) {}
