/**
 * One organization's model calls, counted per UTC day: one instance per organization, the day held as a whole number
 * of days since 1970-01-01 UTC and worked out from the time `decide` is given (decision 25: "the 40 come back together
 * at 00:00 UTC"; decision 26: an aggregate per organization). No command starts a day and nothing is scheduled: the
 * first call of a later day counts 1 against that day. This is trial 9 of research 07 with the answers of 2026-11-26
 * applied: `CallTaken` keeps the organization, the day, who asked and for what ("Org, day, who, purpose"), and a state
 * is told by its schema's own guard and built by its case's own `make` (docs/building.md, "The model's blocks: what
 * Verify reads"). No count is carried over from the `modelCall` table (decision 37).
 *
 * Verify reads the code of the files listed here, not only their types: the `.command.ts` decide, the `.event.ts`
 * evolve, the `.transition.ts` rules and the `.state.ts` invariant. The one thing not to break: every rule is one
 * comparison the prover reads, and the day is a number, never its date text (the prover has no order on text: trial
 * 9's second variant proved nothing).
 *
 * @packageDocumentation
 */

import * as Domain from "@alchemy.run/domain"

import { $I } from "../internal/identity.ts"
import { IdText } from "../values/IdText.value.ts"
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
 * One organization's model calls, forty a UTC day, back together at midnight UTC.
 *
 * @category aggregates
 * @since 0.0.0
 */
export class Allowance extends Domain.Aggregate(
  "Allowance",
  {
    id: IdText,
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
