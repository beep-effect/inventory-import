/**
 * The repository's stack: what GitHub must hold so the deploy workflow can run. Three environments (`preview`,
 * `staging` and `production`), a Cloudflare token it makes for production's account and account-owned tokens for
 * the separate preview and staging accounts, production's model key and sign-up list (I5, I8), the emails
 * that may open a preview (goals/alchemy-uptake, step 7), the rule that `main` takes a change only
 * through a pull request whose check passed, with an admin bypass (I7), and the release rules (decision "releases and
 * deploys"): only an admin creates, moves or deletes a `v*` tag, and a `release/*` branch is never rewritten. The
 * reference point (docs/reference.md): the branch `reference`, which no one may delete or rewrite, an admin neither, so
 * it only moves forward, and `reference.yml` moves it after a push run of main passed. And one
 * setting of the repository itself: a pull request's branch is deleted once it merges. And, once its three settings
 * are given, the shared turbo cache: the Worker's address and team as variables, the read token as a repository
 * secret, and the write token in an environment only main may use (goals/ci-speed, step 9; `TurboCache.rules.ts`).
 *
 * Deployed from a workstation only, by the repository's owner: `bunx alchemy deploy
 * packages/infra/src/GitHub.stack.ts --stage prod`. The model key, the preview and staging passwords, tokens and
 * account IDs, the emails that may open a preview and production's sign-up list are asked of 1Password by the stack
 * itself, from the references in `env/op.env` and the owner's own `env/op.env.local`, for that one run
 * (`OpReferences.stack.ts`). No workflow
 * deploys it: a job that could rewrite its own approval rule would have none.
 *
 * A preview job holds credentials for its account only. A staging job holds credentials for its own account and
 * the sign-up list set by hand as its environment's secret. The passwords and lists of emails are written as secrets
 * and never printed, and no email is written
 * as a variable (Benjamin, 2026-11-26: "Repository stack", "Yes, both together"); only a run whose ref is `main` may use
 * the `production` environment, and nothing reaches production without its reviewer approving that run.
 *
 * Staging uses dedicated settings so a preview job cannot reach the isolated account. Its deploy remains gated
 * until the owner verifies data continuity and enables the staging environment's deployment setting.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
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
  cacheWriteEnvironment,
  cacheWriteTokenVariable
} from "./TurboCache.rules.ts"
import {
  exactTrueOf,
  exactTrueText,
  httpAddressOf,
  loginOf,
  refusalsAsConfig,
  secretOf
} from "./internal/deployment.ts"
import {
  StagingIsolationRefused,
  distinctAccounts,
  productionAccountVariable,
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

/**
 * The 1Password settings read by this stack for GitHub's protected environments and the shared cache.
 */
const repositorySecrets: ReadonlyArray<string> = [
  ...secretNamesOf(prod),
  previewPasswordVariable,
  previewAccessVariable,
  previewTokenVariable,
  previewAccountVariable,
  stagingPasswordVariable,
  stagingTokenVariable,
  stagingAccountVariable,
  cacheReadTokenVariable,
  cacheWriteTokenVariable
]

/**
 * The names of the jobs in `.github/workflows/ci.yml` that a pull request must pass: the checks, tests and build, and
 * the job that proves and searches the review's model. The second is required too because the first no longer runs
 * the model's proofs: without it a pull request that breaks a proved rule, or adds a rule the lock does not list,
 * could be merged while that job was red. Renaming either job there blocks every merge until this is deployed again.
 */
const requiredChecks = ["Check, test and build", "Proofs and search of the model", "Not held"] as const

/** GitHub's id of the repository role "admin", the one actor that may bypass the rule on `main`. */
const adminRole = 5

/** The one bypass every ruleset here but the reference point's has: an admin, always. */
const adminBypass: NonNullable<GitHub.RulesetProps["bypassActors"]> = [
  { actorType: "RepositoryRole", actorId: adminRole, bypassMode: "always" }
]

/**
 * What a deploy job may do in one account: the Worker and its assets, the database, and the state store's secrets.
 * Unverified until the first apply; a missing group shows as a refused call naming it.
 */
const account = (accountId: string): Cloudflare.ApiToken.Policy => ({
  effect: "allow",
  permissionGroups: [
    "Account Settings Read",
    "Workers Scripts Write",
    "D1 Write",
    "Secrets Store Write",
    "Workers Tail Read"
  ],
  resources: { [`com.cloudflare.api.account.${accountId}`]: "*" }
})

/** What production's job needs on top: to attach the one host name on the zone. Every zone in the account. */
const zones = (accountId: string): Cloudflare.ApiToken.Policy => ({
  effect: "allow",
  permissionGroups: ["Zone Read", "Workers Routes Write", "DNS Write"],
  resources: { [`com.cloudflare.api.account.${accountId}`]: { "com.cloudflare.api.account.zone.*": "*" } }
})

/** Declare the repository settings under the configuration selected by the stack. */
export const github = Effect.gen(function* () {
  // Asked for so that an unknown stage name stops this stack too; the repository has one set of settings.
  yield* InfraStage

  const { production: productionAccount, preview: previewAccount, staging: stagingAccount } = yield* distinctAccounts
  const givenPreviewTokenValue = yield* secretOf(previewTokenVariable)
  const previewToken = yield* givenPreviewTokenValue.pipe(givenPreviewToken, Effect.fromResult)
  const tokenForStaging = yield* stagingToken
  if (Eq.equals(tokenForStaging, previewToken)) {
    return yield* StagingIsolationRefused.make({
      message: `Set ${stagingTokenVariable} to the isolated account's token and ${previewTokenVariable} to the preview account's token.`
    })
  }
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
  // The emails that may open a preview (step 7). Checked here as a preview's deploy checks them, so a list that
  // is no list of emails stops this stack, on the owner's workstation, and not every preview after it.
  const givenAccess = yield* secretOf(previewAccessVariable)
  const previewAccess = yield* givenAccess.pipe(givenPreviewAccess, Effect.fromResult)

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
  })
  const preview = yield* GitHub.Environment("Preview", { ...repository, name: "preview" })
  // Only a run for main gets the credentials for the isolated staging account.
  const staging = yield* GitHub.Environment("Staging", {
    ...repository,
    name: "staging",
    deploymentBranchPolicy: { customBranchPolicies: ["main"] }
  })

  const productionToken = yield* Cloudflare.ApiToken.AccountApiToken("ProductionDeployToken", {
    accountId: productionAccount,
    policies: [account(productionAccount), zones(productionAccount)]
  })

  yield* GitHub.Secret("ProductionCloudflareToken", {
    ...repository,
    environment: production,
    name: cloudflareTokenName,
    value: productionToken.value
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
  yield* GitHub.Secret("PreviewAccess", {
    ...repository,
    environment: preview,
    name: previewAccessVariable,
    value: previewAccess
  })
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

  // The shared turbo cache (goals/ci-speed, step 9): all three settings or none. With none, the workflow finds no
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
    // The write token only here: a job takes this environment on a push to main alone, and the environment refuses
    // any other ref, so a pull request's copy of the workflow cannot name it into its run.
    const cacheWrite = yield* GitHub.Environment("TurboCacheWrite", {
      ...repository,
      name: cacheWriteEnvironment,
      deploymentBranchPolicy: { customBranchPolicies: ["main"] }
    })
    yield* GitHub.Secret("TurboCacheWriteToken", {
      ...repository,
      environment: cacheWrite,
      name: cacheWriteTokenVariable,
      value: cache.value.write
    })
  }

  // Benjamin's ask of 2026-11-25: a pull request's branch is deleted once it merges. Only that one setting is
  // given, so every other one (visibility, description, merge methods) stays as GitHub holds it: a setting left out
  // is not sent. The repository is retained on removal, so taking this out of the stack never deletes it. A
  // `release/*` branch is never deleted this way: its ruleset refuses the deletion.
  yield* GitHub.Repository("Repository", {
    owner: repository.owner,
    name: repository.repository,
    deleteBranchOnMerge: true
  })

  // Decision I7: the rule on main, as code, with the admin bypass that is the way out of a check that never ran.
  yield* GitHub.Ruleset("Main", {
    ...repository,
    name: "main",
    target: "branch",
    enforcement: "active",
    conditions: { include: ["~DEFAULT_BRANCH"] },
    bypassActors: adminBypass,
    pullRequest: { requiredApprovingReviewCount: 0 },
    // Two groups leave half the runners for pull requests. Every entry must pass, including the hold check.
    mergeQueue: { mergeMethod: "MERGE", maxEntriesToBuild: 2, groupingStrategy: "ALLGREEN" },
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

  // Reference-grade, step 4: the reference point is the commit another project's agent reads this repository at, and
  // a push run of main that passed moves it (decision "the reference point is the branch reference"). It moves forward
  // only: no one may delete or rewrite it, an admin neither, and it has no bypass. GitHub refused GitHub Actions as the
  // one bypass on this repository, which a person owns (Benjamin's deploy, 2026-12-03), so a push forward is not
  // refused: someone with write access could move it to a commit of main CI did not pass (decision "the reference
  // point moves forward only").
  yield* GitHub.Ruleset("ReferencePoint", {
    ...repository,
    name: "reference point",
    target: "branch",
    enforcement: "active",
    conditions: { include: ["refs/heads/reference"] },
    deletion: true,
    nonFastForward: true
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
 * The repository's settings: `bunx alchemy deploy packages/infra/src/GitHub.stack.ts --stage prod`, from a
 * workstation.
 *
 * @category stacks
 */
export default Alchemy.Stack(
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
