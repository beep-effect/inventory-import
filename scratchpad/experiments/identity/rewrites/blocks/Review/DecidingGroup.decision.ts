// Ported from packages/catalog/domain/src/Review/DecidingGroup.decision.ts. Two things changed: it reads the ported `Group`, and
// its last argument is `$I.named("DecidingGroup", { description })`. A decision has no name literal of its own: the library
// names it by its command's tag, which the command's own `$I.named` already takes, so the class name is used here.
/**
 * One act on a group of rows, decided across the import and the group it names, and recorded on both or on neither:
 * one command, whatever the number of rows (Benjamin, 2026-11-22: "One unit per group"). It is taken only from a
 * screen that has every change of the import, so the rows it names are the ones the act fits now. It becomes the last
 * group in force and keeps which one was before it, so that its undo can put that one back as the last. The one thing
 * not to break: every check in `DecideGroup.decide` (`DecideGroup.command.ts`) that refuses an act has its rule in
 * `DecidingGroup.transition.ts`, so a check that is removed breaks a named rule under Verify.
 *
 * @packageDocumentation
 */

import * as Domain from "@alchemy.run/domain"

import { Group } from "../Group/Group.aggregate.ts"
import { $I } from "../internal/identity.ts"
import { Import } from "../../../../../../packages/catalog/domain/src/Import/Import.aggregate.ts"
import {
  AGroupDecidedIsTheLastInForce,
  AGroupIsDecidedOnlyOnAnOpenImport,
  AGroupIsMadeOnEveryChange,
  AGroupIsMadeOnTheMatchingNow,
  AGroupIsOfThisOpening,
  AGroupIsOneChange,
  AGroupIsRecorded,
  AStepDecidesOneGroup,
  AViewerChangesNoGroup,
  AndKeepsWhichOneWasBeforeIt,
  AsItsSenders,
  InForce,
  OnItsMatching,
  OnTheGroupToo,
  OnlyItsOwnOrganizationChangesTheGroup,
  TheImportHoldsItAsItsLastGroupAct,
  TheImportsEventSaysHowManyRows,
  WithEveryRowItNames,
  WithItsCount,
  WithWhatItDoes
} from "../../../../../../packages/catalog/domain/src/Review/DecidingGroup.transition.ts"
import * as DecideGroup from "../../../../../../packages/catalog/domain/src/Review/commands/DecideGroup.command.ts"

/**
 * **Details**
 *
 * It reads the import and the group the command names. The group's instance is keyed by the import's id and the step,
 * as `<importId>/<step>`, so a step names one group.
 *
 * @category decisions
 * @since 0.0.0
 */
export class DecidingGroup extends Domain.Decision(
  DecideGroup.Command,
  {
    reads: { life: Import, group: Group },
    keyOf: (cmd: DecideGroup.Command) => ({ life: cmd.importId, group: `${cmd.importId}/${cmd.step}` }),
    decide: DecideGroup.decide,
    reply: DecideGroup.reply,
    transitions: {
      AGroupIsDecidedOnlyOnAnOpenImport,
      AGroupIsOfThisOpening,
      AGroupIsMadeOnEveryChange,
      AGroupIsMadeOnTheMatchingNow,
      AStepDecidesOneGroup,
      AGroupIsRecorded,
      WithEveryRowItNames,
      WithWhatItDoes,
      WithItsCount,
      OnItsMatching,
      InForce,
      AsItsSenders,
      AGroupIsOneChange,
      OnTheGroupToo,
      TheImportHoldsItAsItsLastGroupAct,
      AGroupDecidedIsTheLastInForce,
      AndKeepsWhichOneWasBeforeIt,
      TheImportsEventSaysHowManyRows,
      OnlyItsOwnOrganizationChangesTheGroup,
      AViewerChangesNoGroup
    }
  },
  $I.named("DecidingGroup", {
    description: "One act on a group of rows, recorded on the import and on the group, or on neither"
  })
) {}
