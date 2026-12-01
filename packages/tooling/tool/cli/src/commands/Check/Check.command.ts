/**
 * Commands for checking the tree and reading turbo's last failure summary.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Argument from "effect/cli/Argument"
import * as Command from "effect/cli/Command"
import * as Flag from "effect/cli/Flag"

import { RepoError } from "../../Cli.errors.ts"
import { emit } from "../../Report.schema.ts"
import { checkAffects } from "./CheckAffects.command.ts"
import { checkChanged } from "./CheckChanged.command.ts"
import { checkLaws, checkTier } from "./CheckLaws.command.ts"
import { checkPackages } from "./CheckPackages.command.ts"
import { checkProfile } from "./CheckProfile.command.ts"
import { ProfileJob } from "./CheckProfile.schema.ts"
import { checkReplay } from "./CheckReplay.command.ts"
import { checkRun } from "./CheckRunner.task.ts"
import { checkSentence, checkSummary } from "./CheckSummary.task.ts"
import { CheckTier } from "./CheckTier.schema.ts"

export { checkRun } from "./CheckRunner.task.ts"

/** Shows the latest turbo record without starting another check. */
export const checkSummaryCommand = Command.make("summary", {}, () =>
  checkSummary().pipe(Effect.flatMap(emit(checkSentence)))
)
/**
 * With `--tier`, runs that tier's package tasks and every root law `turbo.json` defines, with turbo's flags after
 * `--`; without it, runs the command after `--` as it is written.
 */
export const checkRunCommand = Command.make(
  "run",
  {
    tier: Flag.Literals("tier", CheckTier.literals).pipe(
      Flag.withDescription("The tier of the check: loop (bun run check), ci (check:ci) or full (check:full)"),
      Flag.optional
    ),
    args: Argument.String("args").pipe(Argument.variadic())
  },
  ({ tier, args }) => (O.isSome(tier) ? checkTier({ tier: tier.value, args }) : checkRun(args))
)
/** Checks changed packages and their dependents, with only the changed packages' own tests. */
export const checkChangedCommand = Command.make(
  "changed",
  {
    base: Flag.String("base").pipe(
      Flag.withDescription(
        "The commit the change is counted from, an ancestor of HEAD; by default where HEAD and origin/main meet"
      ),
      Flag.optional
    ),
    args: Argument.String("args").pipe(Argument.variadic())
  },
  ({ base, args }) => checkChanged({ base, args })
)
/** Says whether the change since a base reaches the named workspaces, ending with `run=true` or `run=false`. */
export const checkAffectsCommand = Command.make(
  "affects",
  {
    base: Argument.String("base"),
    subjects: Argument.String("subjects").pipe(Argument.variadic({ min: 1 }))
  },
  ({ base, subjects }) => checkAffects({ base, subjects })
)
/** Says what the change since a base is for one job, ending with `documents=` and `run=` lines a workflow reads. */
export const checkProfileCommand = Command.make(
  "profile",
  {
    job: Argument.String("job"),
    base: Argument.String("base")
  },
  ({ job, base }) =>
    S.decodeUnknownEffect(ProfileJob)(job).pipe(
      Effect.mapError(() =>
        RepoError.make({
          path: job,
          message: `No job is named ${job}. The jobs: ${A.join(ProfileJob.literals, ", ")}.`
        })
      ),
      Effect.flatMap((known) => checkProfile({ job: known, base }))
    )
)
/** Runs every root law and no package task; accepts turbo's flags after `--`. */
export const checkLawsCommand = Command.make(
  "laws",
  { args: Argument.String("args").pipe(Argument.variadic()) },
  ({ args }) => checkLaws(args)
)
/** Runs every package task of `check:ci` and no root law; accepts turbo's flags after `--`. */
export const checkPackagesCommand = Command.make(
  "packages",
  { args: Argument.String("args").pipe(Argument.variadic()) },
  ({ args }) => checkPackages(args)
)
/** Sets today's profile beside how each job ended on every merged pull request. */
export const checkReplayCommand = Command.make("replay", {}, () => checkReplay())
/** The commands for running a check or reading its last summary. */
export const checkCommand = Command.make("check").pipe(
  Command.withSubcommands([
    checkSummaryCommand,
    checkRunCommand,
    checkChangedCommand,
    checkAffectsCommand,
    checkProfileCommand,
    checkReplayCommand,
    checkLawsCommand,
    checkPackagesCommand
  ])
)
