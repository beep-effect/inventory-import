/**
 * `docs`: the repository's documents as Open Knowledge Format bundles, their decisions each a file, and a plan's
 * status cells each one word.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as Command from "effect/cli/Command"
import * as Flag from "effect/cli/Flag"

import { emit } from "../../Report.schema.ts"
import { decisions, decisionsSentence } from "../Decisions/Decisions.check.ts"
import { okf, okfSentence } from "./Okf.check.ts"
import { planStatus, planStatusSentence } from "./PlanStatus.check.ts"

const verbose = Flag.Boolean("verbose").pipe(
  Flag.withDescription("Print the validator's full report for every bundle"),
  Flag.withDefault(false)
)

/**
 * `docs check`: the frozen logs are unchanged and each decision file is whole, then `docs/`, `explorations/` and
 * `goals/` are each a conformant OKF bundle.
 */
export const docsCheckCommand = Command.make("check", { verbose }, (flags) =>
  Effect.flatMap(decisions(), emit(decisionsSentence)).pipe(
    Effect.andThen(Effect.flatMap(planStatus(), emit(planStatusSentence))),
    Effect.andThen(Effect.flatMap(okf(flags.verbose), emit(okfSentence)))
  )
).pipe(Command.withDescription("docs/, explorations/ and goals/ are each a conformant OKF v0.2 bundle"))

/** The `docs` group. */
export const docsCommand = Command.make("docs").pipe(
  Command.withDescription("The repository's documents"),
  Command.withSubcommands([docsCheckCommand])
)
