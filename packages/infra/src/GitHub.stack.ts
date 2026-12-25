/**
 * Configures the repository’s deployment environments, merge and release rules, reference branch and shared cache.
 *
 * **Details**
 *
 * Deploy this stack from a workstation. A workflow that could change its own approval rules could
 * bypass them. Production needs a run from main and a reviewer’s approval. Preview and staging jobs receive
 * neither the production deploy token nor its model key.
 *
 * The repository stack reads the preview access list and production sign-up list from 1Password and writes
 * environment secrets. Staging has its own sign-up secret. The preview password and all email lists stay out of
 * the public workflow logs.
 *
 * decision: 2026-11-26-repository-stack-writes-access-lists
 * decision: 2026-12-16-preview-and-staging-get-one-operator-kept-in-1password
 *
 * Staging uses a dedicated account, token and password. The cutover operator manages its sign-up list, auth store
 * and deployment switch separately. Applying this stack must leave those settings alone.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Config from "effect/Config"
import * as Effect from "effect/Effect"
import * as Eq from "effect/Equal"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"

import * as Cloudflare from "@alchemy.run/cloudflare"
import * as GitHub from "@alchemy.run/github"
import * as Alchemy from "alchemy"
import * as Secrets from "alchemy/Secrets"

import { InfraStage } from "./InfraStage.service.ts"
import { secretNamesOf } from "./OpReferences.rules.ts"
import { opEnvReferences } from "./OpReferences.stack.ts"
import { ProductionPlan } from "./Stage.schema.ts"
import {
  anyPreviewStage,
  givenPreviewAccess,
  givenPreviewToken,
  givenSignUpList,
  givenTestPassword,
  modelKeyFor,
  previewAccessVariable,
  previewAccountVariable,
  previewAgentTokenVariable,
  previewPasswordVariable,
  previewTokenVariable,
  signUpVariable,
  stagingPasswordVariable,
  withoutModelKeyFlag
} from "./StagePlan.rules.ts"
import {
  cacheApiVariable,
  cacheReadTokenVariable,
  cacheSettingsOf,
  cacheTeam,
  cacheTeamVariable,
  cacheWriteBranches,
  cacheWriteEnvironment,
  cacheWriteTokenVariable
} from "./TurboCache.rules.ts"
import { seedOperatorEmailVariable } from "./internal/authIntegration.ts"
import {
  discordOf,
  exactTrueOf,
  exactTrueText,
  httpAddressOf,
  loginOf,
  previewMailNames,
  previewMailOf,
  refusalsAsConfig,
  secretOf
} from "./internal/deployment.ts"
import { whileDeploymentsArePaused } from "./internal/deploymentsPaused.ts"
import {
  StagingIsolationRefused,
  distinctAccounts,
  productionAccountVariable,
  productionToken,
  productionTokenVariable,
  stagingAccountVariable,
  stagingToken,
  stagingTokenVariable
} from "./internal/staging.ts"

/** Production's plan: the stage whose model key and sign-up list this stack writes. */
const prod = ProductionPlan.make({})

/** The repository the deploy workflow runs in. */
const repository = { owner: "beep-effect", repository: "inventory-import" } as const

/** The secret each deploy job's environment holds its Cloudflare token in, as the deploy workflow reads it. */
const cloudflareTokenName = "CLOUDFLARE_API_TOKEN"

/** The variable each deploy job's environment holds its Cloudflare account id in, as the deploy workflow reads it. */
const cloudflareAccountName = "CLOUDFLARE_ACCOUNT_ID"

// Each protected environment gets its own application. Never fall back to production for a preview.
const productionDiscord = {
  from: "Environment" as const,
  id: "PRODUCTION_DISCORD_CLIENT_ID",
  secret: "PRODUCTION_DISCORD_CLIENT_SECRET"
}
const previewDiscord = {
  from: "Environment" as const,
  id: "PREVIEW_DISCORD_CLIENT_ID",
  secret: "PREVIEW_DISCORD_CLIENT_SECRET"
}

const seedOperatorPasswordVariable = "SEED_OPERATOR_PASSWORD"
const previewAgentClientIdVariable = "PREVIEW_AGENT_CLIENT_ID"
const previewAgentClientSecretVariable = "PREVIEW_AGENT_CLIENT_SECRET"

/**
 * The 1Password settings read by this stack for GitHub's protected environments and the shared cache.
 */
const repositorySecrets: ReadonlyArray<string> = [
  ...secretNamesOf(prod),
  productionDiscord.id,
  productionDiscord.secret,
  previewDiscord.id,
  previewDiscord.secret,
  productionTokenVariable,
  previewPasswordVariable,
  previewAccessVariable,
  ...previewMailNames,
  previewAgentTokenVariable,
  previewAgentClientIdVariable,
  previewAgentClientSecretVariable,
  seedOperatorEmailVariable,
  seedOperatorPasswordVariable,
  previewTokenVariable,
  previewAccountVariable,
  stagingPasswordVariable,
  stagingTokenVariable,
  stagingAccountVariable,
  cacheReadTokenVariable,
  cacheWriteTokenVariable
]

/**
 * Required pull request checks cover the build, the model proofs, the merge hold and the similar-code review. The
 * ruleset matches these names exactly. Renaming a job requires updating the deployed ruleset as well.
 */
const requiredChecks = [
  "Fleet / Check, test and build",
  "Fleet / Proofs and search of the model",
  "Fleet / Not held",
  "Fleet / Fallow similar code review"
] as const

/** GitHub's id of the repository role "admin", the one actor that may bypass the release rules. */
const adminRole = 5

/**
 * The one bypass the release rulesets have: an admin, always. Neither `main` nor the reference point has one, and the
 * merge queue's branches have the queue's own.
 */
const adminBypass: NonNullable<GitHub.RulesetProps["bypassActors"]> = [
  { actorType: "RepositoryRole", actorId: adminRole, bypassMode: "always" }
]

/**
 * GitHub's id of the GitHub Merge Queue app, as the bypass actors GitHub suggests for this repository's rulesets name
 * it. The app has no public page in GitHub's API, so this is where the id is read.
 */
const mergeQueueApp = 262318

/**
 * The branches the merge queue makes for its groups, of every base (`gh-readonly-queue/main/pr-<n>-<sha>`). The
 * trailing `/*` is needed: in GitHub's ref patterns a trailing `**` does not cross a `/`, so `gh-readonly-queue/**`
 * alone matches no group's branch, and a person's push of one is never evaluated.
 */
const mergeQueueBranches = "gh-readonly-queue/**/*"

/** The one bypass of the merge queue's branches: the queue itself, always. */
const mergeQueueBypass: NonNullable<GitHub.RulesetProps["bypassActors"]> = [
  { actorType: "Integration", actorId: mergeQueueApp, bypassMode: "always" }
]

/** Refuse a missing or shared deploy token before declaring any of the three environments. */
const repositoryTokens = Effect.gen(function* () {
  const givenPreviewTokenValue = yield* secretOf(previewTokenVariable)
  const previewToken = yield* givenPreviewTokenValue.pipe(givenPreviewToken, Effect.fromResult)
  const tokenForStaging = yield* stagingToken
  if (Eq.equals(tokenForStaging, previewToken)) {
    return yield* StagingIsolationRefused.make({
      message: `Set ${stagingTokenVariable} to the isolated account's token and ${previewTokenVariable} to the preview account's token.`
    })
  }
  const tokenForProduction = yield* productionToken
  if (Eq.equals(tokenForProduction, previewToken) || Eq.equals(tokenForProduction, tokenForStaging)) {
    return yield* StagingIsolationRefused.make({
      message: `Set ${productionTokenVariable} to a dedicated production token that differs from both preview and staging.`
    })
  }
  return { previewToken, tokenForProduction, tokenForStaging }
}).pipe(Effect.withSpan("GitHub.repositoryTokens"))

/**
 * Declare the repository settings under the configuration selected by the stack.
 *
 * @category programs
 */
export const github = Effect.gen(function* () {
  // Asked for so that an unknown stage name stops this stack too; the repository has one set of settings.
  yield* InfraStage

  const { production: productionAccount, preview: previewAccount, staging: stagingAccount } = yield* distinctAccounts
  const { previewToken, tokenForProduction, tokenForStaging } = yield* repositoryTokens
  const approver = yield* loginOf("PRODUCTION_APPROVER")
  // Production's sign-up list (decision I8), now from 1Password: never a default, so a run again that lost the
  // line stops instead of closing production to everyone.
  const givenSignUp = yield* secretOf(signUpVariable)
  const signUp = yield* givenSignUp.pipe(givenSignUpList, Effect.fromResult)
  // Production's plan says where its model key comes from. With none given this stack stops, as production's own
  // deploy would, unless the flag says a deploy without a model is meant; the flag is then handed on to it.
  const given = yield* secretOf(prod.modelKey.variable)
  const withoutOnPurpose = yield* exactTrueOf(withoutModelKeyFlag)
  const modelKey = yield* Effect.fromResult(
    modelKeyFor({ stage: prod.stage, source: prod.modelKey, key: given, withoutOnPurpose })
  )

  // The one password every preview's test accounts take (decision "infra, a preview's password"). Without it no
  // preview could be signed in to, so this stack stops as a preview's own deploy would.
  const givenPreviewPassword = yield* secretOf(previewPasswordVariable)
  const previewPassword = yield* Effect.fromResult(
    givenTestPassword({ stage: anyPreviewStage, given: givenPreviewPassword })
  )
  const givenStagingPassword = yield* secretOf(stagingPasswordVariable)
  const stagingPassword = yield* Effect.fromResult(givenTestPassword({ stage: "staging", given: givenStagingPassword }))
  if (Eq.equals(stagingPassword, previewPassword)) {
    return yield* StagingIsolationRefused.make({
      message: `Set ${stagingPasswordVariable} and ${previewPasswordVariable} to different passwords.`
    })
  }
  // Validate preview access before publishing the environment. A list that
  // is no list of emails stops this stack, on the owner's workstation, and not every preview after it.
  const givenAccess = yield* secretOf(previewAccessVariable)
  const previewAccess = yield* givenAccess.pipe(givenPreviewAccess, Effect.fromResult)
  // The id of the Access service token agents open a preview with; absent, previews keep the email policy alone.
  const previewAgentToken = yield* secretOf(previewAgentTokenVariable)
  const seedOperatorEmail = yield* Config.Redacted(seedOperatorEmailVariable)
  const seedOperatorPassword = yield* Config.Redacted(seedOperatorPasswordVariable)
  const previewAgentClientId = yield* Config.Redacted(previewAgentClientIdVariable)
  const previewAgentClientSecret = yield* Config.Redacted(previewAgentClientSecretVariable)

  // hazard: the repository and each environment are retained. GitHub sends a moved repository's old address on to the
  // live one, so deleting what a replacement left behind there would delete the live environment, with every secret and
  // variable in it, this stack's or not. Retained, an environment also stays on GitHub when its declaration is dropped,
  // once an apply has stored this policy in its record: only the record goes, and a person removes the environment by
  // hand. Protecting them would not do: it refuses a replacement that is new or still being made, but lets one whose
  // new half is already recorded finish with the delete.

  // Production deploys after CI passed on a release branch whose head carries its tag (decisions "releases and
  // deploys"). The deploy workflow is started for that by CI's completed run, which GitHub runs from main: this
  // workflow file as main has it, with main as the run's ref. So only main may deploy to this environment: a pull
  // request's or a pushed branch's own copy of the workflow is refused here before anyone is asked to approve, and
  // the release branch brings neither the workflow nor its guard. Then the reviewer approves each deploy.
  const production = yield* GitHub.Environment("Production", {
    ...repository,
    name: "production",
    reviewers: { users: [approver] },
    deploymentBranchPolicy: { customBranchPolicies: ["main"] }
  }).pipe(Alchemy.RemovalPolicy.retain())
  const preview = yield* GitHub.Environment("Preview", { ...repository, name: "preview" }).pipe(
    Alchemy.RemovalPolicy.retain()
  )
  // Only a run for main gets the credentials for the isolated staging account.
  const staging = yield* GitHub.Environment("Staging", {
    ...repository,
    name: "staging",
    deploymentBranchPolicy: { customBranchPolicies: ["main"] }
  }).pipe(Alchemy.RemovalPolicy.retain())

  const applications = [
    ["Production", production, productionDiscord],
    ["Preview", preview, previewDiscord]
  ] as const
  yield* Effect.forEach(
    applications,
    Effect.fnUntraced(function* ([scope, environment, names]: (typeof applications)[number]): Effect.fn.Return<
      void,
      Config.ConfigError,
      GitHub.Providers
    > {
      const discord = yield* discordOf(names)
      if (O.isSome(discord)) {
        yield* GitHub.Variable(`${scope}DiscordClientId`, {
          ...repository,
          environment,
          name: prod.discord.id,
          value: discord.value.id
        })
        yield* GitHub.Secret(`${scope}DiscordClientSecret`, {
          ...repository,
          environment,
          name: prod.discord.secret,
          value: discord.value.secret
        })
      }
    }),
    { concurrency: 1, discard: true }
  )

  // The site's HTTPS Page Rule needs a user-owned token. Its owner sets the zone and expiry outside this stack.
  yield* GitHub.Secret("ProductionCloudflareToken", {
    ...repository,
    environment: production,
    name: cloudflareTokenName,
    value: tokenForProduction
  })
  yield* GitHub.Variable("ProductionCloudflareAccount", {
    ...repository,
    environment: production,
    name: cloudflareAccountName,
    value: productionAccount
  })
  // A secret, so no log and no page of the repository shows an email. It takes the place of the variable of the
  // same name this stack wrote before, which the setup command read back; that variable is removed.
  yield* GitHub.Secret("ProductionSignUpList", {
    ...repository,
    environment: production,
    name: signUpVariable,
    value: signUp
  })
  yield* GitHub.Variable("ProductionWithoutModelKey", {
    ...repository,
    environment: production,
    name: withoutModelKeyFlag,
    value: exactTrueText(O.isNone(modelKey))
  })
  if (O.isSome(modelKey)) {
    yield* GitHub.Secret("ProductionModelKey", {
      ...repository,
      environment: production,
      name: prod.modelKey.variable,
      value: modelKey.value
    })
  }

  yield* GitHub.Secret("PreviewCloudflareToken", {
    ...repository,
    environment: preview,
    name: cloudflareTokenName,
    value: previewToken
  })
  yield* GitHub.Secret("PreviewTestAccountPassword", {
    ...repository,
    environment: preview,
    name: previewPasswordVariable,
    value: previewPassword
  })
  yield* GitHub.Secret("PreviewSeedOperatorEmail", {
    ...repository,
    environment: preview,
    name: seedOperatorEmailVariable,
    value: seedOperatorEmail
  })
  yield* GitHub.Secret("PreviewSeedOperatorPassword", {
    ...repository,
    environment: preview,
    name: seedOperatorPasswordVariable,
    value: seedOperatorPassword
  })
  yield* GitHub.Secret("PreviewAgentClientId", {
    ...repository,
    environment: preview,
    name: previewAgentClientIdVariable,
    value: previewAgentClientId
  })
  yield* GitHub.Secret("PreviewAgentClientSecret", {
    ...repository,
    environment: preview,
    name: previewAgentClientSecretVariable,
    value: previewAgentClientSecret
  })
  yield* GitHub.Secret("PreviewAccess", {
    ...repository,
    environment: preview,
    name: previewAccessVariable,
    value: previewAccess
  })
  const sender = yield* previewMailOf
  yield* sender.pipe(
    O.toArray,
    Effect.forEach(
      (settings) =>
        Effect.forEach(
          previewMailNames,
          (name) => GitHub.Secret(name, { ...repository, environment: preview, name, value: settings[name] }),
          { concurrency: 1 }
        ),
      { concurrency: 1 }
    )
  )
  yield* previewAgentToken.pipe(
    O.toArray,
    Effect.forEach(
      (value) =>
        GitHub.Secret("PreviewAgentToken", {
          ...repository,
          environment: preview,
          name: previewAgentTokenVariable,
          value
        }),
      { concurrency: 1 }
    )
  )
  yield* GitHub.Variable("PreviewCloudflareAccount", {
    ...repository,
    environment: preview,
    name: cloudflareAccountName,
    value: previewAccount
  })

  yield* GitHub.Secret("StagingCloudflareToken", {
    ...repository,
    environment: staging,
    name: stagingTokenVariable,
    value: tokenForStaging
  })
  yield* GitHub.Secret("StagingTestAccountPassword", {
    ...repository,
    environment: staging,
    name: stagingPasswordVariable,
    value: stagingPassword
  })
  yield* GitHub.Secret("StagingSeedOperatorEmail", {
    ...repository,
    environment: staging,
    name: seedOperatorEmailVariable,
    value: seedOperatorEmail
  })
  yield* GitHub.Secret("StagingSeedOperatorPassword", {
    ...repository,
    environment: staging,
    name: seedOperatorPasswordVariable,
    value: seedOperatorPassword
  })
  yield* GitHub.Variable("StagingCloudflareAccount", {
    ...repository,
    environment: staging,
    name: stagingAccountVariable,
    value: stagingAccount
  })
  yield* GitHub.Variable("StagingPreviewAccountBoundary", {
    ...repository,
    environment: staging,
    name: previewAccountVariable,
    value: previewAccount
  })
  yield* GitHub.Variable("StagingProductionAccountBoundary", {
    ...repository,
    environment: staging,
    name: productionAccountVariable,
    value: productionAccount
  })

  // The shared build cache requires all three settings together. With none, the workflow finds no
  // address and runs with turbo's local cache only, as before; a part stops the stack and names what is missing.
  const cacheApi = yield* httpAddressOf(cacheApiVariable)
  const cacheRead = yield* secretOf(cacheReadTokenVariable)
  const cacheWriteToken = yield* secretOf(cacheWriteTokenVariable)
  const cache = yield* Effect.fromResult(cacheSettingsOf({ api: cacheApi, read: cacheRead, write: cacheWriteToken }))
  if (O.isSome(cache)) {
    yield* GitHub.Variable("TurboCacheApi", { ...repository, name: cacheApiVariable, value: cache.value.api })
    yield* GitHub.Variable("TurboCacheTeam", { ...repository, name: cacheTeamVariable, value: cacheTeam })
    // A repository secret: GitHub hands it to a run of this repository's own branches and never to a fork's.
    yield* GitHub.Secret("TurboCacheReadToken", {
      ...repository,
      name: cacheReadTokenVariable,
      value: cache.value.read
    })
    // The write token only here: a job takes this environment on a merge group, or on a push to main the merge queue
    // did not make, and the environment refuses any ref but main and the queue's own branches
    // (`gh-readonly-queue/main/*`), so a pull request's copy of the workflow cannot name it into its run.
    const cacheWrite = yield* GitHub.Environment("TurboCacheWrite", {
      ...repository,
      name: cacheWriteEnvironment,
      deploymentBranchPolicy: { customBranchPolicies: [...cacheWriteBranches] }
    }).pipe(Alchemy.RemovalPolicy.retain())
    yield* GitHub.Secret("TurboCacheWriteToken", {
      ...repository,
      environment: cacheWrite,
      name: cacheWriteTokenVariable,
      value: cache.value.write
    })
  }

  // decision: 2026-11-26-delete-merged-head-branches
  // Keep merges on the repository gate and remove merged head branches. The release ruleset protects release
  // branches from deletion. The provider leaves omitted settings alone. Retaining the repository on removal is its
  // default, stated here.
  yield* GitHub.Repository("Repository", {
    owner: repository.owner,
    name: repository.repository,
    allowAutoMerge: false,
    deleteBranchOnMerge: true
  }).pipe(Alchemy.RemovalPolicy.retain())

  // The rule on main, as code. No one bypasses it, an admin neither: a bypass lets a pull request whose checks are
  // red merge, so a drain is a deliberate edit of the ruleset.
  // decision: 2026-12-05-main-has-no-bypass
  yield* GitHub.Ruleset("Main", {
    ...repository,
    name: "main",
    target: "branch",
    enforcement: "active",
    conditions: { include: ["~DEFAULT_BRANCH"] },
    pullRequest: { requiredApprovingReviewCount: 0 },
    mergeQueue: { mergeMethod: "MERGE", maxEntriesToBuild: 5, groupingStrategy: "ALLGREEN" },
    requiredStatusChecks: {
      checks: A.map(requiredChecks, (context) => ({ context })),
      strictRequiredStatusChecksPolicy: false
    },
    deletion: true,
    nonFastForward: true
  })

  // Decision "releases and deploys": a release tag is what deploys production, so only an admin may make, move
  // or delete one; a release branch keeps its history, since its tags point into it.
  yield* GitHub.Ruleset("ReleaseTags", {
    ...repository,
    name: "release tags",
    target: "tag",
    enforcement: "active",
    conditions: { include: ["refs/tags/v*"] },
    bypassActors: adminBypass,
    creation: true,
    update: true,
    deletion: true
  })
  yield* GitHub.Ruleset("ReleaseBranches", {
    ...repository,
    name: "release branches",
    target: "branch",
    enforcement: "active",
    conditions: { include: ["refs/heads/release/*"] },
    bypassActors: adminBypass,
    deletion: true,
    nonFastForward: true
  })

  // CI advances the reference after a successful push to main. The ruleset prevents deletion and rewrites by
  // every actor. A user with write access can still fast-forward it independently of CI.
  // decision: 2026-12-03-the-reference-point-moves-forward-only
  yield* GitHub.Ruleset("ReferencePoint", {
    ...repository,
    name: "reference point",
    target: "branch",
    enforcement: "active",
    conditions: { include: ["refs/heads/reference"] },
    deletion: true,
    nonFastForward: true
  })

  // The merge queue's branches may use the cache's write environment, so only the queue makes or moves them: a person
  // who could push one could run a workflow with the write token. The queue is the only actor that bypasses, and
  // deleting is left to it as before.
  yield* GitHub.Ruleset("MergeQueueBranches", {
    ...repository,
    name: "merge queue branches",
    target: "branch",
    enforcement: "active",
    conditions: { include: [`refs/heads/${mergeQueueBranches}`] },
    bypassActors: mergeQueueBypass,
    creation: true,
    update: true
  })

  return {
    environments: ["preview", "staging", "production"],
    modelKey: O.isSome(modelKey) ? "written to production" : "none, on purpose: production's rules answer",
    signUp: "written to production as a secret",
    previewAccess: "written to the previews as a secret",
    turboCache: O.isSome(cache) ? `team ${cacheTeam}, written` : "none: CI keeps turbo's local cache"
  }
}).pipe(Effect.withSpan("GitHub.stack"))

/**
 * The repository settings stack runs from a workstation. A full apply also changes production credentials.
 *
 * @category programs
 */
export default whileDeploymentsArePaused(
  Alchemy.Stack(
    "inventory-github",
    {
      providers: Layer.mergeAll(Cloudflare.providers(), GitHub.providers()),
      state: Cloudflare.state(),
      // This stack writes production's model key and sign-up list, the previews' password and the emails that may
      // open a preview to GitHub, so it asks 1Password for each that `env/op.env` or `env/op.env.local` gives a
      // reference for. A `.env` at the root is still read first.
      secrets: [Secrets.DotEnv(), opEnvReferences(() => repositorySecrets)]
    },
    github.pipe(InfraStage.provided, refusalsAsConfig)
  )
)
