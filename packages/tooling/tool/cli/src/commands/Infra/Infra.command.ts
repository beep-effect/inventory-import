/**
 * `infra plan-check <file>`: the deploy workflow's guard between a stage's plan and its deploy; reads a file and
 * reaches no account, so anyone may run it.
 *
 * **Details**
 *
 * `infra setup` prepares the first deploy from an interactive workstation terminal. Its 1Password calls use the
 * PATH shim. `--dry-run` prints the steps without invoking tools. While deployments are paused it refuses any
 * other run.
 *
 * `infra export --stage <name>`: a dump of a stage's database on the workstation. Production export requires
 * approval from the repository owner.
 *
 * @packageDocumentation
 */

import * as Config from "effect/Config"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import type * as FileSystem from "effect/FileSystem"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import type * as Path from "effect/Path"
import * as Argument from "effect/cli/Argument"
import * as Command from "effect/cli/Command"
import * as Flag from "effect/cli/Flag"

import type { RepoError } from "../../Cli.errors.ts"
import { CheckFailed } from "../../Cli.errors.ts"
import { example } from "../../Door.data.ts"
import type { Repo } from "../../Repo.service.ts"
import { emit } from "../../Report.schema.ts"
import { runTool } from "../../Tool.task.ts"
import { tools } from "../../Tools.data.ts"
import type { DumpStopped } from "./DatabaseDump.task.ts"
import { databaseDump } from "./DatabaseDump.task.ts"
import { stop } from "./InfraSetup.rules.ts"
import type { SetupStopped } from "./InfraSetup.schema.ts"
import { setupOptions } from "./InfraSetup.schema.ts"
import type { SetupSize } from "./InfraSetup.task.ts"
import { setup } from "./InfraSetup.task.ts"
import { PlanFinding, planCheck } from "./PlanCheck.check.ts"
import type { Workstation } from "./Workstation.service.ts"

const size: {
  (description: string): (name: SetupSize) => Flag.Flag<boolean>
  (name: SetupSize, description: string): Flag.Flag<boolean>
} = dual(2, (name: SetupSize, description: string): Flag.Flag<boolean> =>
  Flag.Boolean(name).pipe(Flag.withDescription(description), Flag.withDefault(false))
)

const flags = {
  testStage: size("test-stage", "Deploy your own test stage, test_<user>, to one Cloudflare account: a live address"),
  staging: size(
    "staging",
    "Deploy the repository's stack: what GitHub must hold so the workflow deploys previews, staging and production"
  ),
  production: size("production", "Deploy production from this workstation"),
  dryRun: Flag.Boolean("dry-run").pipe(
    Flag.withDescription(
      "Print the steps and the commands a run would start, and start nothing; with no size, every size's steps"
    ),
    Flag.withDefault(false)
  ),
  user: Flag.String("user").pipe(
    Flag.withDescription("The name in your test stage, test_<user>; yours on this machine when left out"),
    Flag.optional
  ),
  vault: Flag.String("vault").pipe(
    Flag.withDescription("The 1Password vault for the previews' password, by name or id; asked when there are several"),
    Flag.optional
  ),
  previewAccount: Flag.String("preview-account").pipe(
    Flag.withDescription("The Cloudflare account for previews and test stages, by name or id; asked when left out"),
    Flag.optional
  ),
  productionAccount: Flag.String("production-account").pipe(
    Flag.withDescription("The Cloudflare account for production, by name or id; asked when left out"),
    Flag.optional
  ),
  previewProfile: Flag.String("preview-profile").pipe(
    Flag.withDescription("The Alchemy profile for the previews' account"),
    Flag.withDefault("inventory-preview")
  ),
  productionProfile: Flag.String("production-profile").pipe(
    Flag.withDescription("The Alchemy profile for production's account"),
    Flag.withDefault("inventory-production")
  ),
  approver: Flag.String("approver").pipe(
    Flag.withDescription(
      "The GitHub login that approves a production deploy; the one gh is logged in as when left out"
    ),
    Flag.optional
  )
}

/** A stop said on standard error, then the command's failure: the person reads why, and the exit code is not 0. */
const saidAndFailed = (stopped: { readonly message: string }): Effect.Effect<never, CheckFailed> =>
  Console.error(stopped.message).pipe(Effect.andThen(Effect.fail(CheckFailed.make({}))))

/** What a run of the setup is told while deployments are paused. */
const setupPaused = `This repository makes no deployments until Benjamin says otherwise (decisions/2026-12-24-no-deployments-until-further-notice.md), so nothing was started. \`--dry-run\` prints the steps.`

/**
 * `infra setup`.
 *
 * @category programs
 */
export const infraSetupCommand = Command.make(
  "setup",
  flags,
  Effect.fnUntraced(
    function* (args): Effect.fn.Return<void, RepoError | SetupStopped | Config.ConfigError, Workstation | Repo> {
      if (!args.dryRun) return yield* stop(setupPaused)
      const user = yield* Config.String("USER").pipe(Config.withDefault(""))
      const sizes: ReadonlyArray<SetupSize> = [
        ...(args.testStage ? ["test-stage" as const] : []),
        ...(args.staging ? ["staging" as const] : []),
        ...(args.production ? ["production" as const] : [])
      ]
      const options = setupOptions({
        sizes,
        dryRun: args.dryRun,
        user: O.getOrElse(args.user, () => user),
        vault: args.vault,
        previewAccount: args.previewAccount,
        productionAccount: args.productionAccount,
        previewProfile: args.previewProfile,
        productionProfile: args.productionProfile,
        approver: args.approver
      })
      return yield* setup(options)
    },
    Effect.catchTags({
      SetupStopped: saidAndFailed,
      ConfigError: Effect.die
    })
  )
).pipe(
  Command.withShortDescription(
    "Paused with every deployment: only `--dry-run` runs. Set up deployment from a workstation terminal using the 1Password op shim, Cloudflare accounts and Alchemy profiles."
  ),
  Command.withDescription(
    "Paused: this repository makes no deployments until further notice, so only `--dry-run` runs. Set up deployment from a workstation terminal outside CI. The PATH `op` shim finds or creates the 1Password item and setup writes its reference. Setup checks Cloudflare accounts and Alchemy profiles, bootstraps the state store, then shows the plan for confirmation. `--test-stage` deploys a test stage, `--staging` sets up the GitHub environments, and `--production` deploys production with Benjamin’s approval. `--dry-run` prints the steps without running them (`goals/infra/PLAN.md`)."
  ),
  example({ words: "--dry-run", does: "Prints the setup's steps and the commands it would start, and starts nothing" })
)

const planFile = Argument.String("file").pipe(
  Argument.withDescription("The file `alchemy deploy --dry-run` or `alchemy plan` printed the plan to")
)

/**
 * `infra plan-check <file>`: guards the app's database, the model Worker's Durable Object records, and GitHub's
 * repository with its environments.
 *
 * @category programs
 */
export const infraPlanCheckCommand = Command.make(
  "plan-check",
  {
    file: planFile,
    requireExistingData: Flag.Boolean("require-existing-data").pipe(
      Flag.withDescription("Require the database and model Worker to already be managed by the stage's Alchemy state"),
      Flag.withDefault(false)
    )
  },
  (args) => Effect.flatMap(planCheck(args), emit(PlanFinding.planSentence))
).pipe(
  Command.withDescription(
    "Check that a printed plan keeps the database and model Worker, and that a plan of GitHub's stacks (`packages/infra/src/GitHub.stack.ts`, `AuthTrialWorkflow.stack.ts`) keeps the repository and its environments: one that replaces, deletes or orphans any of them is refused. Only the app's deploys run it by themselves; run it by hand on GitHub's plans. Use `--require-existing-data` for staging to verify both resources remain managed by Alchemy."
  ),
  example({
    words: "plan.txt",
    does: "Refuses the plan in plan.txt when it deletes, replaces or orphans the database, the model Worker, or GitHub's repository or an environment of it"
  })
)

/**
 * `infra export --stage <name>`: a dump of a stage's database into a private file under the workstation user's home.
 *
 * @category programs
 */
export const infraExportCommand = Command.make(
  "export",
  {
    stage: Flag.String("stage").pipe(
      Flag.withDescription("The stage whose database is dumped: prod, staging, pr-<number>, test_<user>")
    ),
    dryRun: Flag.Boolean("dry-run").pipe(
      Flag.withDescription("Print the steps and the commands a run would start, and start nothing"),
      Flag.withDefault(false)
    ),
    previewProfile: flags.previewProfile.pipe(
      Flag.withDescription(
        "The Alchemy preview profile; for legacy staging exports this names the local state authentication cache"
      )
    ),
    legacyStaging: Flag.Boolean("legacy-staging").pipe(
      Flag.withDescription("Use the preview account ID and token to read the legacy staging database"),
      Flag.withDefault(false)
    ),
    stagingProfile: Flag.String("staging-profile").pipe(
      Flag.withDescription("The local Alchemy state authentication cache name for isolated staging exports"),
      Flag.withDefault("inventory-staging")
    ),
    productionProfile: flags.productionProfile
  },
  Effect.fnUntraced(
    function* (
      args
    ): Effect.fn.Return<
      void,
      RepoError | DumpStopped | Config.ConfigError,
      Workstation | FileSystem.FileSystem | Path.Path | Repo
    > {
      // A dry run needs no home folder; a run without one stops with a sentence before it starts anything.
      const home = yield* Config.option(Config.String("HOME"))
      return yield* databaseDump({ ...args, home })
    },
    Effect.catchTags({
      DumpStopped: saidAndFailed,
      ConfigError: Effect.die
    })
  )
).pipe(
  Command.withShortDescription(
    "Dump one stage's database into a private file under ~/inventory-dumps. Production export requires Benjamin's approval"
  ),
  Command.withDescription(
    "Dump one stage's rows into a private file under `~/inventory-dumps`. Staging uses the named staging account and token. Use `--legacy-staging` to read the old stage using the preview account and token. The staging export profile names its local state authentication cache. Production export requires Benjamin's approval. Use `--dry-run` to print the steps without starting tools or writing files."
  ),
  example({
    words: "--stage staging --dry-run",
    does: "Prints the steps that would dump staging's database, and starts nothing"
  })
)

/**
 * `infra dev`: the Dev stack on Alchemy's local providers, empty on every start.
 *
 * @category programs
 */
export const infraDevCommand = Command.make("dev", {}, () => runTool(tools.infraDev)).pipe(
  Command.withShortDescription(
    "The app's Dev stack on Alchemy's local providers (packages/infra/src/InventoryDev.stack.ts), empty on every start; it reaches no account"
  ),
  Command.withDescription(
    "The app's Dev stack on Alchemy's local providers (packages/infra/src/InventoryDev.stack.ts), the same stack as `bun run dev`, empty on every start: its state is in memory and it reads no `.dev.vars`; it reaches no account. `bun run two-reviewers -- --expect chosen` starts it. What its trial showed is in `goals/alchemy-uptake/PLAN.md`"
  ),
  example({ does: "Runs the app's Dev stack on Alchemy's local providers, empty, reaching no account" })
)

/**
 * The `infra` group.
 *
 * @category programs
 */
export const infraCommand = Command.make("infra").pipe(
  Command.withDescription(
    "What is deployed: the owner's setup before a first deploy, the guard on a plan, a dump of a stage's database, and the Dev stack run locally"
  ),
  example({ words: "--help", does: "Lists the deploy commands" }),
  Command.withSubcommands([infraSetupCommand, infraPlanCheckCommand, infraExportCommand, infraDevCommand])
)
