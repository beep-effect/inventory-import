/**
 * Evaluate the deploy programs against an in-memory resource registry using synthetic settings.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import { assertDefined, assertNone, assertSome, assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import type * as Config from "effect/Config"
import * as ConfigProvider from "effect/ConfigProvider"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as FileSystem from "effect/FileSystem"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import * as R from "effect/Record"
import * as Redacted from "effect/Redacted"
import * as Result from "effect/Result"
import * as Str from "effect/String"
import * as Terminal from "effect/Terminal"
import * as TestConsole from "effect/testing/TestConsole"

import * as Cloudflare from "@alchemy.run/cloudflare"
import * as GitHub from "@alchemy.run/github"
import * as Alchemy from "alchemy"
import { LoggingCli, formatPlanLines } from "alchemy/Cli/LoggingCli"
import * as Output from "alchemy/Output"
import * as Plan from "alchemy/Plan"
import { Cli } from "alchemy/Report"
import type { State } from "alchemy/State"

import { authTrialWorkflow } from "@beep/infra/AuthTrialWorkflow"
import { github } from "@beep/infra/GitHub"
import { InfraStage } from "@beep/infra/InfraStage"
import {
  GivenLocalSettings,
  KeptAcrossRestarts,
  OfflinePreview,
  ServeProductionBuild,
  inventory
} from "@beep/infra/Inventory"
import {
  MissingModelKey,
  MissingPreviewAccess,
  MissingPreviewPassword,
  MissingPreviewToken,
  MissingSignUpList,
  anyPreviewStage
} from "@beep/infra/StagePlan"
import { IncompleteCacheSettings } from "@beep/infra/TurboCache"

import ciWorkflow from "../../../.github/workflows/ci.yml?raw"
import fleetCiWorkflow from "../../../.github/workflows/fleet-ci.yml?raw"
import fleetHoldWorkflow from "../../../.github/workflows/fleet-hold.yml?raw"
import holdWorkflow from "../../../.github/workflows/hold.yml?raw"
import {
  integrationSiteWorker,
  integrationSwitchRefusal,
  integrationSwitches,
  turnstileTestKeys
} from "../src/internal/authIntegration.ts"
import { refusalsAsConfig } from "../src/internal/deployment.ts"
import { offlineSettings } from "../src/internal/inventoryOffline.ts"
import { StagingIsolationRefused } from "../src/internal/staging.ts"
import { assertRefusedAsConfig } from "./assertRefused.ts"
import { declarationLayer, workerProvider } from "./declarationLayer.ts"

const githubForStage = github.pipe(InfraStage.provided, refusalsAsConfig)
const declarations = githubForStage.pipe(Effect.andThen(Alchemy.Stack))

const websitePlan = Effect.gen(function* () {
  const stack = yield* Alchemy.Stack
  const website = stack.resources.Website
  assertDefined(website)
  const empty = yield* Plan.make({ ...stack, resources: {}, bindings: {}, output: undefined })
  const provider = yield* workerProvider
  const plan: Plan.Plan = {
    ...empty,
    resources: {
      Website: {
        action: "create",
        resource: website,
        provider,
        mode: undefined,
        state: undefined,
        downstream: [],
        bindings: [],
        props: website.Props
      }
    }
  }
  const plain = A.join(formatPlanLines(plan), "\n")
  const detailed = A.join(formatPlanLines(plan, { detailed: true }), "\n")
  return { website, plan, plain, detailed }
})

const previewEmailList = "  Ben@Example.test, qa@example.test "
const reviewMail =
  '{"origin":"https://inventory.beep-effect.com","from":"review@example.test","key":"synthetic","recipients":["reader@example.test"]}'
const reviewPair = { REVIEW_OPERATOR_EMAIL: "reviewer@example.test", DEMO_MAIL: reviewMail }

const signUpList = "invite@example.test"
const modelKeyValue = "synthetic-model-key"
const scoreKeyValue = "synthetic-score-key"
const channelTokenValue = "synthetic-channel-token"

const discordSettings = {
  DISCORD_CLIENT_ID: "synthetic-discord-id",
  DISCORD_CLIENT_SECRET: "synthetic-discord-secret"
}
const repositoryDiscord = {
  PRODUCTION_DISCORD_CLIENT_ID: "synthetic-production-id",
  PRODUCTION_DISCORD_CLIENT_SECRET: "synthetic-production-secret",
  PREVIEW_DISCORD_CLIENT_ID: "synthetic-preview-id",
  PREVIEW_DISCORD_CLIENT_SECRET: "synthetic-preview-secret"
}

const senderSettings = {
  AUTH_PREVIEW_RESEND_KEY: "synthetic-preview-key",
  AUTH_PREVIEW_FROM: "preview@example.test"
}

const repoSettings = {
  PRODUCTION_CLOUDFLARE_API_TOKEN: "synthetic-production-token",
  PRODUCTION_CLOUDFLARE_ACCOUNT_ID: "0123456789abcdef0123456789abcdef",
  PREVIEW_CLOUDFLARE_ACCOUNT_ID: "fedcba9876543210fedcba9876543210",
  PREVIEW_CLOUDFLARE_API_TOKEN: "synthetic-preview-token",
  STAGING_CLOUDFLARE_ACCOUNT_ID: "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
  STAGING_CLOUDFLARE_API_TOKEN: "synthetic-staging-token",
  STAGING_TEST_ACCOUNT_PASSWORD: "synthetic-staging-password",
  PRODUCTION_APPROVER: "release-reviewer",
  SIGN_UP: signUpList,
  PREVIEW_TEST_ACCOUNT_PASSWORD: "synthetic-preview-password",
  PREVIEW_ACCESS: previewEmailList,
  SEED_OPERATOR_EMAIL: "operator@example.test",
  SEED_OPERATOR_PASSWORD: "synthetic-operator-password",
  PREVIEW_AGENT_CLIENT_ID: "synthetic-agent-client-id",
  PREVIEW_AGENT_CLIENT_SECRET: "synthetic-agent-client-secret"
}

const cacheSettings = {
  TURBO_CACHE_API: "https://cache.example.test",
  TURBO_CACHE_READ_TOKEN: "synthetic-read-token",
  TURBO_CACHE_WRITE_TOKEN: "synthetic-write-token"
}

const mintedPassword = "synthetic-minted-password"
const upstream = {
  SignInSecret: { text: Redacted.make("synthetic-sign-in") },
  TestAccountPassword: { text: Redacted.make(mintedPassword) },
  TelemetryTraces: { name: "synthetic-traces" },
  TelemetryLogs: { name: "synthetic-logs" }
}

const readSecret = (value: unknown) =>
  Output.evaluate(value, upstream).pipe(
    Effect.map((resolved) => {
      assertTrue(Redacted.isRedacted(resolved))
      return Redacted.value(resolved)
    })
  )

const mainOnly = { customBranchPolicies: ["main"] }

/** Main and the merge queue's groups of main: a merge group writes the shared cache. */
const mainAndQueue = { customBranchPolicies: ["main", "gh-readonly-queue/main/*"] }

const resourceProps: {
  (id: string): (stack: Alchemy.Stack["Service"]) => unknown
  (stack: Alchemy.Stack["Service"], id: string): unknown
} = dual(2, (stack: Alchemy.Stack["Service"], id: string): unknown => {
  const resource = stack.resources[id]
  assertDefined(resource)
  return resource.Props
})

const environmentsOfSecrets = (stack: Alchemy.Stack["Service"]) =>
  A.filterMap(R.values(stack.resources), (resource) =>
    resource.Type === GitHub.Secret.Type
      ? Result.succeed([resource.Props.name, resource.Props.environment?.LogicalId])
      : Result.failVoid
  )

const environmentsOfVariables = (stack: Alchemy.Stack["Service"]) =>
  A.filterMap(R.values(stack.resources), (resource) =>
    resource.Type === GitHub.Variable.Type
      ? Result.succeed([resource.Props.name, resource.Props.environment?.LogicalId, resource.Props.value])
      : Result.failVoid
  )

const adminBypass = [{ actorType: "RepositoryRole", actorId: 5, bypassMode: "always" }]

layer(
  declarationLayer({
    stage: "prod",
    env: {
      ...repoSettings,
      ...senderSettings,
      ...repositoryDiscord,
      ...cacheSettings,
      OPENROUTER_API_KEY: modelKeyValue
    }
  }),
  {
    buildPerTest: true
  }
)("GitHub declarations with a model key and a cache", (it) => {
  it.effect(
    "restricts production and staging and sends secrets to their exact scopes",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RenderError, Effect.Services<typeof declarations> | State> {
      const result = yield* githubForStage
      const stack = yield* Alchemy.Stack
      expect(result).toMatchObject({ modelKey: "written to production", turboCache: "team inventory, written" })
      expect(resourceProps(stack, "Production")).toMatchObject({
        name: "production",
        reviewers: { users: ["release-reviewer"] },
        deploymentBranchPolicy: mainOnly
      })
      expect(resourceProps(stack, "Staging")).toMatchObject({ name: "staging", deploymentBranchPolicy: mainOnly })
      expect(resourceProps(stack, "Preview")).toMatchObject({ name: "preview" })
      expect(environmentsOfSecrets(stack)).toEqual([
        ["DISCORD_CLIENT_SECRET", "Production"],
        ["DISCORD_CLIENT_SECRET", "Preview"],
        ["CLOUDFLARE_API_TOKEN", "Production"],
        ["SIGN_UP", "Production"],
        ["OPENROUTER_API_KEY", "Production"],
        ["CLOUDFLARE_API_TOKEN", "Preview"],
        ["PREVIEW_TEST_ACCOUNT_PASSWORD", "Preview"],
        ["SEED_OPERATOR_EMAIL", "Preview"],
        ["SEED_OPERATOR_PASSWORD", "Preview"],
        ["PREVIEW_AGENT_CLIENT_ID", "Preview"],
        ["PREVIEW_AGENT_CLIENT_SECRET", "Preview"],
        ["PREVIEW_ACCESS", "Preview"],
        ["AUTH_PREVIEW_RESEND_KEY", "Preview"],
        ["AUTH_PREVIEW_FROM", "Preview"],
        ["STAGING_CLOUDFLARE_API_TOKEN", "Staging"],
        ["STAGING_TEST_ACCOUNT_PASSWORD", "Staging"],
        ["SEED_OPERATOR_EMAIL", "Staging"],
        ["SEED_OPERATOR_PASSWORD", "Staging"],
        ["TURBO_CACHE_READ_TOKEN", undefined],
        ["TURBO_CACHE_WRITE_TOKEN", "TurboCacheWrite"]
      ])
      const supplied = [
        ["ProductionDiscordClientSecret", repositoryDiscord.PRODUCTION_DISCORD_CLIENT_SECRET],
        ["PreviewDiscordClientSecret", repositoryDiscord.PREVIEW_DISCORD_CLIENT_SECRET],
        ["ProductionCloudflareToken", repoSettings.PRODUCTION_CLOUDFLARE_API_TOKEN],
        ["PreviewCloudflareToken", repoSettings.PREVIEW_CLOUDFLARE_API_TOKEN],
        ["StagingCloudflareToken", repoSettings.STAGING_CLOUDFLARE_API_TOKEN],
        ["ProductionModelKey", modelKeyValue],
        ["ProductionSignUpList", repoSettings.SIGN_UP],
        ["PreviewAccess", repoSettings.PREVIEW_ACCESS],
        ["AUTH_PREVIEW_RESEND_KEY", senderSettings.AUTH_PREVIEW_RESEND_KEY],
        ["AUTH_PREVIEW_FROM", senderSettings.AUTH_PREVIEW_FROM],
        ["PreviewTestAccountPassword", repoSettings.PREVIEW_TEST_ACCOUNT_PASSWORD],
        ["StagingTestAccountPassword", repoSettings.STAGING_TEST_ACCOUNT_PASSWORD],
        ["TurboCacheReadToken", cacheSettings.TURBO_CACHE_READ_TOKEN],
        ["TurboCacheWriteToken", cacheSettings.TURBO_CACHE_WRITE_TOKEN]
      ] as const
      yield* Effect.forEach(
        supplied,
        ([id, expected]) => {
          const secret = stack.resources[id]
          assertDefined(secret)
          return readSecret(secret.Props.value).pipe(Effect.map((value) => expect(value).toBe(expected)))
        },
        { discard: true, concurrency: 1 }
      )
      expect(resourceProps(stack, "ProductionWithoutModelKey")).toMatchObject({
        environment: stack.resources.Production,
        name: "DEPLOY_WITHOUT_MODEL_KEY",
        value: "false"
      })
      // No email is ever written as a variable, and each environment holds its own account.
      expect(environmentsOfVariables(stack)).toEqual([
        ["DISCORD_CLIENT_ID", "Production", repositoryDiscord.PRODUCTION_DISCORD_CLIENT_ID],
        ["DISCORD_CLIENT_ID", "Preview", repositoryDiscord.PREVIEW_DISCORD_CLIENT_ID],
        ["CLOUDFLARE_ACCOUNT_ID", "Production", "0123456789abcdef0123456789abcdef"],
        ["DEPLOY_WITHOUT_MODEL_KEY", "Production", "false"],
        ["CLOUDFLARE_ACCOUNT_ID", "Preview", "fedcba9876543210fedcba9876543210"],
        ["STAGING_CLOUDFLARE_ACCOUNT_ID", "Staging", repoSettings.STAGING_CLOUDFLARE_ACCOUNT_ID],
        ["PREVIEW_CLOUDFLARE_ACCOUNT_ID", "Staging", repoSettings.PREVIEW_CLOUDFLARE_ACCOUNT_ID],
        ["PRODUCTION_CLOUDFLARE_ACCOUNT_ID", "Staging", repoSettings.PRODUCTION_CLOUDFLARE_ACCOUNT_ID],
        ["TURBO_CACHE_API", undefined, cacheSettings.TURBO_CACHE_API],
        ["TURBO_CACHE_TEAM", undefined, "inventory"]
      ])
      expect(stack.resources).not.toHaveProperty("ProductionDeployToken")
      expect(stack.resources.Repository?.Type).toBe(GitHub.Repository.Type)
      expect(resourceProps(stack, "Repository")).toMatchObject({ allowAutoMerge: false, deleteBranchOnMerge: true })
    })
  )

  it.effect(
    "gives its write token only to the cache environment that main and the merge queue's groups may use",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Config.ConfigError, Effect.Services<typeof declarations>> {
      const stack = yield* declarations
      expect(resourceProps(stack, "TurboCacheWrite")).toMatchObject({
        name: "turbo-cache-write",
        deploymentBranchPolicy: mainAndQueue
      })
    })
  )

  it.effect(
    "leaves the repository and its environments on GitHub when their records are replaced or dropped",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Config.ConfigError, Effect.Services<typeof declarations>> {
      const stack = yield* declarations
      const policyOf = (id: string) => O.map(R.get(stack.resources, id), (resource) => resource.RemovalPolicy)
      expect(A.map(["Repository", "Production", "Preview", "Staging", "TurboCacheWrite"], policyOf)).toEqual(
        A.replicate(O.some("retain"), 5)
      )
      // A key or a setting this stack stops declaring still leaves GitHub.
      expect(A.map(["ProductionModelKey", "TurboCacheApi"], policyOf)).toEqual(A.replicate(O.some("destroy"), 2))
    })
  )

  it.effect(
    "requires the CI jobs on main and protects release tags and branches",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Config.ConfigError, Effect.Services<typeof declarations>> {
      const stack = yield* declarations
      const ciCaller = Str.match(/^  fleet:\r?\n    name: ([^\r\n]+)/m)(ciWorkflow)
      assertSome(
        O.map(ciCaller, ([, caller]) => caller),
        "Fleet"
      )
      const holdCaller = Str.match(/^  fleet:\r?\n    name: ([^\r\n]+)/m)(holdWorkflow)
      assertSome(
        O.map(holdCaller, ([, caller]) => caller),
        "Fleet"
      )
      const matched = Str.match(/^  check:\r?\n    name: ([^\r\n]+)[\s\S]*?^  proofs:\r?\n    name: ([^\r\n]+)/m)(
        fleetCiWorkflow
      )
      const checkName = "Fleet / Check, test and build"
      const proofsName = "Fleet / Proofs and search of the model"
      assertSome(
        O.map(matched, ([, check, proofs]) => [`Fleet / ${check}`, `Fleet / ${proofs}`]),
        [checkName, proofsName]
      )
      const holdName = "Fleet / Not held"
      const holdJob = Str.match(/^  not-held:\r?\n    name: ([^\r\n]+)/m)(fleetHoldWorkflow)
      assertSome(
        O.map(holdJob, ([, name]) => `Fleet / ${name}`),
        holdName
      )
      const reviewName = "Fleet / Fallow similar code review"
      const reviewJob = Str.match(/^  similar-code-review:\r?\n    name: ([^\r\n]+)/m)(fleetCiWorkflow)
      assertSome(
        O.map(reviewJob, ([, name]) => `Fleet / ${name}`),
        reviewName
      )
      expect(resourceProps(stack, "Main")).toMatchObject({
        target: "branch",
        enforcement: "active",
        conditions: { include: ["~DEFAULT_BRANCH"] },
        pullRequest: { requiredApprovingReviewCount: 0 },
        mergeQueue: { mergeMethod: "MERGE", maxEntriesToBuild: 5, groupingStrategy: "ALLGREEN" },
        requiredStatusChecks: {
          checks: [{ context: checkName }, { context: proofsName }, { context: holdName }, { context: reviewName }]
        },
        deletion: true,
        nonFastForward: true
      })
      // No one bypasses the rule on main, an admin neither.
      expect(resourceProps(stack, "Main")).not.toHaveProperty("bypassActors")
      expect(resourceProps(stack, "ReleaseTags")).toMatchObject({
        target: "tag",
        enforcement: "active",
        conditions: { include: ["refs/tags/v*"] },
        bypassActors: adminBypass,
        creation: true,
        update: true,
        deletion: true
      })
      expect(resourceProps(stack, "ReleaseBranches")).toMatchObject({
        target: "branch",
        enforcement: "active",
        conditions: { include: ["refs/heads/release/*"] },
        bypassActors: adminBypass,
        deletion: true,
        nonFastForward: true
      })
    })
  )

  it.effect(
    "lets no one rewrite or delete the reference point, an admin neither, with no bypass",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Config.ConfigError, Effect.Services<typeof declarations>> {
      const stack = yield* declarations
      expect(resourceProps(stack, "ReferencePoint")).toEqual({
        owner: "beep-effect",
        repository: "inventory-import",
        name: "reference point",
        target: "branch",
        enforcement: "active",
        conditions: { include: ["refs/heads/reference"] },
        deletion: true,
        nonFastForward: true
      })
    })
  )

  it.effect(
    "lets only the merge queue make or move its branches, which may use the cache's write environment",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Config.ConfigError, Effect.Services<typeof declarations>> {
      const stack = yield* declarations
      expect(resourceProps(stack, "MergeQueueBranches")).toEqual({
        owner: "beep-effect",
        repository: "inventory-import",
        name: "merge queue branches",
        target: "branch",
        enforcement: "active",
        conditions: { include: ["refs/heads/gh-readonly-queue/**/*"] },
        bypassActors: [{ actorType: "Integration", actorId: 262318, bypassMode: "always" }],
        creation: true,
        update: true
      })
    })
  )
})

layer(
  declarationLayer({
    stage: "auth-integration",
    env: {
      PREVIEW_CLOUDFLARE_ACCOUNT_ID: repoSettings.PREVIEW_CLOUDFLARE_ACCOUNT_ID,
      PREVIEW_CLOUDFLARE_API_TOKEN: repoSettings.PREVIEW_CLOUDFLARE_API_TOKEN,
      AUTH_INTEGRATION_NEON_ORG: "synthetic-neon-organization",
      NEON_API_KEY: "synthetic-neon-key"
    }
  })
)("the hosted trials' GitHub declarations", (it) => {
  it.effect(
    "leave the environment on GitHub when its record is replaced or dropped, and retire its credentials",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      Config.ConfigError,
      Effect.Services<typeof authTrialWorkflow> | Alchemy.Stack
    > {
      yield* authTrialWorkflow
      const stack = yield* Alchemy.Stack
      expect(resourceProps(stack, "AuthIntegration")).toMatchObject({
        name: "auth-integration",
        deploymentBranchPolicy: mainOnly
      })
      expect(stack.resources.AuthIntegration).toHaveProperty("RemovalPolicy", "retain")
      expect(stack.resources.NeonApiKey).toHaveProperty("RemovalPolicy", "destroy")
    })
  )
})

layer(declarationLayer({ stage: "prod", env: { ...repoSettings, DEPLOY_WITHOUT_MODEL_KEY: "true" } }))(
  "GitHub declarations without a model key or cache",
  (it) => {
    it.effect(
      "sets the explicit production flag and declares no cache resources",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, Config.ConfigError, Effect.Services<typeof declarations>> {
        const result = yield* githubForStage
        const stack = yield* Alchemy.Stack
        expect(result).toMatchObject({
          modelKey: "none, on purpose: production's rules answer",
          turboCache: "none: CI keeps turbo's local cache"
        })
        expect(resourceProps(stack, "ProductionWithoutModelKey")).toMatchObject({
          environment: stack.resources.Production,
          name: "DEPLOY_WITHOUT_MODEL_KEY",
          value: "true"
        })
        expect(environmentsOfSecrets(stack)).toEqual([
          ["CLOUDFLARE_API_TOKEN", "Production"],
          ["SIGN_UP", "Production"],
          ["CLOUDFLARE_API_TOKEN", "Preview"],
          ["PREVIEW_TEST_ACCOUNT_PASSWORD", "Preview"],
          ["SEED_OPERATOR_EMAIL", "Preview"],
          ["SEED_OPERATOR_PASSWORD", "Preview"],
          ["PREVIEW_AGENT_CLIENT_ID", "Preview"],
          ["PREVIEW_AGENT_CLIENT_SECRET", "Preview"],
          ["PREVIEW_ACCESS", "Preview"],
          ["STAGING_CLOUDFLARE_API_TOKEN", "Staging"],
          ["STAGING_TEST_ACCOUNT_PASSWORD", "Staging"],
          ["SEED_OPERATOR_EMAIL", "Staging"],
          ["SEED_OPERATOR_PASSWORD", "Staging"]
        ])
        expect(A.filter(R.keys(stack.resources), Str.startsWith("TurboCache"))).toEqual([])
      })
    )
  }
)

layer(
  declarationLayer({
    stage: "prod",
    env: {
      ...repoSettings,
      OPENROUTER_API_KEY: modelKeyValue,
      DEPLOY_WITHOUT_MODEL_KEY: "true",
      PRODUCTION_DISCORD_CLIENT_ID: repositoryDiscord.PRODUCTION_DISCORD_CLIENT_ID,
      PREVIEW_DISCORD_CLIENT_SECRET: repositoryDiscord.PREVIEW_DISCORD_CLIENT_SECRET
    }
  })
)("GitHub declarations with a model key and the flag", (it) => {
  it.effect(
    "still writes the key, and tells production it has one",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RenderError, Effect.Services<typeof declarations> | State> {
      const result = yield* githubForStage
      const stack = yield* Alchemy.Stack
      expect(result).toMatchObject({ modelKey: "written to production" })
      for (const scope of ["Production", "Preview"]) {
        expect(stack.resources).not.toHaveProperty(`${scope}DiscordClientId`)
        expect(stack.resources).not.toHaveProperty(`${scope}DiscordClientSecret`)
      }
      const key = stack.resources.ProductionModelKey
      assertDefined(key)
      const written = yield* readSecret(key.Props.value)
      expect(written).toBe(modelKeyValue)
      expect(resourceProps(stack, "ProductionWithoutModelKey")).toMatchObject({ value: "false" })
    })
  )
})

const agentTokenId = "4e25cbe3-0000-4000-8000-000000000001"

layer(
  declarationLayer({
    stage: "prod",
    env: { ...repoSettings, OPENROUTER_API_KEY: modelKeyValue, PREVIEW_AGENT_TOKEN_ID: agentTokenId }
  })
)("GitHub declarations with the agents' Access token", (it) => {
  it.effect(
    "writes its id to the preview environment beside the list of emails",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RenderError, Effect.Services<typeof declarations> | State> {
      yield* githubForStage
      const stack = yield* Alchemy.Stack
      expect(environmentsOfSecrets(stack)).toContainEqual(["PREVIEW_AGENT_TOKEN_ID", "Preview"])
      const token = stack.resources.PreviewAgentToken
      assertDefined(token)
      const written = yield* readSecret(token.Props.value)
      expect(written).toBe(agentTokenId)
    })
  )
})

// A setting the repository's stack cannot do without stops it whole, before any of the repository's settings is written.
const withoutSignUp = R.remove(repoSettings, "SIGN_UP")
const withoutAccess = R.remove(repoSettings, "PREVIEW_ACCESS")
const withoutToken = R.remove(repoSettings, "PREVIEW_CLOUDFLARE_API_TOKEN")
const withoutProductionToken = R.remove(repoSettings, "PRODUCTION_CLOUDFLARE_API_TOKEN")
const missingProductionToken =
  "Set PRODUCTION_CLOUDFLARE_API_TOKEN to an expiring user-owned token for the production account and the beep-effect.com zone. On a workstation, add its 1Password reference to packages/infra/env/op.env.local."
const sharedProductionToken =
  "Set PRODUCTION_CLOUDFLARE_API_TOKEN to a dedicated production token that differs from both preview and staging."
const withoutPassword = R.remove(repoSettings, "PREVIEW_TEST_ACCOUNT_PASSWORD")
for (const { name, env, defect } of [
  {
    name: "the cache's address alone",
    env: { ...repoSettings, DEPLOY_WITHOUT_MODEL_KEY: "true", TURBO_CACHE_API: cacheSettings.TURBO_CACHE_API },
    defect: IncompleteCacheSettings.make({ missing: ["TURBO_CACHE_READ_TOKEN", "TURBO_CACHE_WRITE_TOKEN"] })
  },
  {
    name: "no sign-up list",
    env: { ...withoutSignUp, DEPLOY_WITHOUT_MODEL_KEY: "true" },
    defect: MissingSignUpList.make({ variable: "SIGN_UP" })
  },
  {
    name: "no list of who may open a preview",
    env: { ...withoutAccess, DEPLOY_WITHOUT_MODEL_KEY: "true" },
    defect: MissingPreviewAccess.make({ stage: anyPreviewStage, variable: "PREVIEW_ACCESS", reason: "Unset" })
  },
  {
    name: "no Cloudflare token for production",
    env: { ...withoutProductionToken, DEPLOY_WITHOUT_MODEL_KEY: "true" },
    defect: StagingIsolationRefused.make({ message: missingProductionToken })
  },
  {
    name: "no Cloudflare token for previews",
    env: { ...withoutToken, DEPLOY_WITHOUT_MODEL_KEY: "true" },
    defect: MissingPreviewToken.make({ variable: "PREVIEW_CLOUDFLARE_API_TOKEN" })
  },
  {
    name: "no password for the previews' test accounts",
    env: { ...withoutPassword, DEPLOY_WITHOUT_MODEL_KEY: "true" },
    defect: MissingPreviewPassword.make({ stage: anyPreviewStage, variable: "PREVIEW_TEST_ACCOUNT_PASSWORD" })
  },
  {
    name: "no model key and no flag",
    env: repoSettings,
    defect: MissingModelKey.make({ stage: "prod", variable: "OPENROUTER_API_KEY" })
  },
  {
    // Read as the preview's own deploy reads it: a blank list is no list, in the same words.
    name: "a blank list of who may open a preview",
    env: { ...repoSettings, DEPLOY_WITHOUT_MODEL_KEY: "true", PREVIEW_ACCESS: " \t " },
    defect: MissingPreviewAccess.make({ stage: anyPreviewStage, variable: "PREVIEW_ACCESS", reason: "Unset" })
  },
  {
    name: "a list of who may open a preview that is no list of emails",
    env: { ...repoSettings, DEPLOY_WITHOUT_MODEL_KEY: "true", PREVIEW_ACCESS: "everyone" },
    defect: MissingPreviewAccess.make({ stage: anyPreviewStage, variable: "PREVIEW_ACCESS", reason: "Unreadable" })
  }
]) {
  layer(declarationLayer({ stage: "prod", env }))(`GitHub declarations with ${name}`, (it) => {
    it.effect(
      "stop, and write no cache setting",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Effect.Services<typeof declarations>> {
        const exit = yield* Effect.exit(githubForStage)
        const stack = yield* Alchemy.Stack
        assertRefusedAsConfig(exit, defect)
        expect(A.filter(R.keys(stack.resources), Str.startsWith("TurboCache"))).toEqual([])
      })
    )
  })
}

for (const { name, env, message } of [
  {
    name: "a blank production token",
    env: R.singleton("PRODUCTION_CLOUDFLARE_API_TOKEN", " \t "),
    message: missingProductionToken
  },
  {
    name: "the preview token reused for production",
    env: R.singleton("PRODUCTION_CLOUDFLARE_API_TOKEN", repoSettings.PREVIEW_CLOUDFLARE_API_TOKEN),
    message: sharedProductionToken
  },
  {
    name: "the staging token reused for production",
    env: R.singleton("PRODUCTION_CLOUDFLARE_API_TOKEN", repoSettings.STAGING_CLOUDFLARE_API_TOKEN),
    message: sharedProductionToken
  },
  {
    name: "a blank staging token",
    env: R.singleton("STAGING_CLOUDFLARE_API_TOKEN", " \t "),
    message:
      "Set STAGING_CLOUDFLARE_API_TOKEN to an account-owned token for the isolated staging account. On a workstation, add its 1Password reference to packages/infra/env/op.env.local."
  },
  {
    name: "the preview token reused for staging",
    env: R.singleton("STAGING_CLOUDFLARE_API_TOKEN", repoSettings.PREVIEW_CLOUDFLARE_API_TOKEN),
    message:
      "Set STAGING_CLOUDFLARE_API_TOKEN to the isolated account's token and PREVIEW_CLOUDFLARE_API_TOKEN to the preview account's token."
  },
  {
    name: "the preview password reused for staging",
    env: R.singleton("STAGING_TEST_ACCOUNT_PASSWORD", repoSettings.PREVIEW_TEST_ACCOUNT_PASSWORD),
    message: "Set STAGING_TEST_ACCOUNT_PASSWORD and PREVIEW_TEST_ACCOUNT_PASSWORD to different passwords."
  }
]) {
  layer(declarationLayer({ stage: "prod", env: { ...repoSettings, ...env, DEPLOY_WITHOUT_MODEL_KEY: "true" } }))(
    `GitHub declarations with ${name}`,
    (it) => {
      it.effect(
        "refuses before declaring any resources",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Effect.Services<typeof declarations>> {
          const exit = yield* Effect.exit(githubForStage)
          const stack = yield* Alchemy.Stack
          assertRefusedAsConfig(exit, StagingIsolationRefused.make({ message }))
          expect(R.isEmptyReadonlyRecord(stack.resources), A.join(R.keys(stack.resources), ", ")).toBe(true)
        })
      )
    }
  )
}

// A setting that is there and cannot be what it names stops the stack where it is read, in words naming the variable,
// before it goes into a token's policy, a reviewer list or a GitHub variable (settings are decoded at start-up).
for (const { name, env, variable } of [
  {
    name: "a blank production account id",
    env: { ...repoSettings, DEPLOY_WITHOUT_MODEL_KEY: "true", PRODUCTION_CLOUDFLARE_ACCOUNT_ID: " " },
    variable: "PRODUCTION_CLOUDFLARE_ACCOUNT_ID"
  },
  {
    name: "a preview account id that is no account id",
    env: { ...repoSettings, DEPLOY_WITHOUT_MODEL_KEY: "true", PREVIEW_CLOUDFLARE_ACCOUNT_ID: "preview-account" },
    variable: "PREVIEW_CLOUDFLARE_ACCOUNT_ID"
  },
  {
    name: "a staging account id that is no account id",
    env: { ...repoSettings, STAGING_CLOUDFLARE_ACCOUNT_ID: "staging-account", DEPLOY_WITHOUT_MODEL_KEY: "true" },
    variable: "STAGING_CLOUDFLARE_ACCOUNT_ID"
  },
  {
    name: "a blank approver",
    env: { ...repoSettings, DEPLOY_WITHOUT_MODEL_KEY: "true", PRODUCTION_APPROVER: "" },
    variable: "PRODUCTION_APPROVER"
  },
  {
    name: "a cache address with no scheme",
    env: { ...repoSettings, ...cacheSettings, DEPLOY_WITHOUT_MODEL_KEY: "true", TURBO_CACHE_API: "cache.example" },
    variable: "TURBO_CACHE_API"
  }
]) {
  layer(declarationLayer({ stage: "prod", env }))(`GitHub declarations with ${name}`, (it) => {
    it.effect(
      "stop, naming the variable, and write no cache setting",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Effect.Services<typeof declarations>> {
        const exit = yield* Effect.exit(githubForStage)
        const stack = yield* Alchemy.Stack
        const words = exit.pipe(
          Exit.findError,
          Result.match({
            onFailure: () => "declared without a refusal",
            onSuccess: (refusal) => String(refusal)
          })
        )
        expect(words).toContain(variable)
        expect(A.filter(R.keys(stack.resources), Str.startsWith("TurboCache"))).toEqual([])
      })
    )
  })
}

const sharedPassword = "synthetic-shared-password"
const inventoryForStage = inventory.pipe(InfraStage.provided, refusalsAsConfig)
const localInventory = inventory.pipe(Effect.provideServiceEffect(InfraStage, InfraStage.personal), refusalsAsConfig)

for (const name of ["inventory", "inventory-preview"]) {
  layer(
    Layer.merge(
      declarationLayer({ stage: "dev_ada", env: {} }),
      Layer.succeed(Alchemy.AlchemyContext, { dev: true, dotAlchemy: ".alchemy", adopt: false })
    )
  )(`local ${name} HTTPS`, (it) => {
    it.effect(
      "the named local model Worker reads the secure cookie and both Workers name the local operator",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        RenderError,
        Effect.Services<typeof localInventory> | Alchemy.Stack | State
      > {
        const origin = "https://inventory-checkout.localhost:2443"
        yield* localInventory.pipe(
          Effect.provideService(KeptAcrossRestarts, true),
          Effect.provideService(ServeProductionBuild, name === "inventory-preview"),
          Effect.provideService(GivenLocalSettings, { AUTH_OPERATOR_EMAILS: Redacted.make("ada@example.test") }),
          Effect.provideService(
            ConfigProvider.ConfigProvider,
            ConfigProvider.fromUnknown({ PORTLESS_URL: origin, PORT: "4456", USER: "ada" })
          )
        )
        const stack = yield* Alchemy.Stack
        const path = yield* Path.Path
        const seeds = path.resolve(import.meta.dirname, "../../../apps/inventory/seeds")
        expect(resourceProps(stack, "Database")).toMatchObject({
          importFiles: [
            path.join(seeds, "organizations.sql"),
            path.join(seeds, "accounts.sql"),
            path.join(seeds, "local-memberships.sql")
          ]
        })
        const model = stack.resources.ModelWorker
        assertDefined(model)
        expect(model.Props.env.BETTER_AUTH_SECURE_COOKIES).toBe("true")
        const modelOperators = yield* readSecret(model.Props.env.AUTH_OPERATOR_EMAILS)
        const siteOperators = yield* readSecret(websiteEnv(stack).AUTH_OPERATOR_EMAILS)
        expect(modelOperators).toBe("ada@example.test")
        expect(siteOperators).toBe("ada@example.test")
        expect(websiteEnv(stack).BETTER_AUTH_URL).toBe(origin)
      })
    )
  })
}
layer(
  Layer.merge(
    declarationLayer({ stage: "dev_ada", env: {} }),
    Layer.succeed(Alchemy.AlchemyContext, { dev: true, dotAlchemy: ".alchemy", adopt: false })
  ),
  {
    // A stack keeps the first declaration of a resource, so each test's settings need their own stack.
    buildPerTest: true
  }
)("local inventory telemetry", (it) => {
  it.effect(
    "binds the collector, headers and disposable test operator to both local Workers",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      RenderError,
      Effect.Services<typeof localInventory> | Alchemy.Stack | State
    > {
      const endpoint = "http://localhost:4318/otlp"
      const headers = "authorization=Bearer%20synthetic,x-tenant=local"
      const operator = "ada@example.test"
      const result = yield* localInventory.pipe(
        Effect.provideService(GivenLocalSettings, {
          AUTH_OPERATOR_EMAILS: Redacted.make(operator),
          OTEL_EXPORTER_OTLP_ENDPOINT: Redacted.make(endpoint),
          OTEL_EXPORTER_OTLP_HEADERS: Redacted.make(headers)
        })
      )
      const stack = yield* Alchemy.Stack
      const model = stack.resources.ModelWorker
      assertDefined(model)
      const path = yield* Path.Path
      const seeds = path.resolve(import.meta.dirname, "../../../apps/inventory/seeds")
      expect(resourceProps(stack, "Database")).toMatchObject({
        importFiles: [path.join(seeds, "organizations.sql"), path.join(seeds, "accounts.sql")]
      })
      expect(resourceProps(stack, "ModelWorker")).not.toHaveProperty("env.CATALOGUE")
      const modelEndpoint = yield* readSecret(model.Props.env.OTEL_EXPORTER_OTLP_ENDPOINT)
      const modelHeaders = yield* readSecret(model.Props.env.OTEL_EXPORTER_OTLP_HEADERS)
      expect(modelEndpoint).toBe(endpoint)
      expect(modelHeaders).toBe(headers)
      expect(model.Props.env.OTEL_SERVICE_NAME).toBe("inventory-model")
      const site = websiteEnv(stack)
      const modelOperator = yield* readSecret(model.Props.env.AUTH_OPERATOR_EMAILS)
      const siteOperator = yield* readSecret(site.AUTH_OPERATOR_EMAILS)
      expect(modelOperator).toBe(operator)
      expect(siteOperator).toBe(operator)
      const siteEndpoint = yield* readSecret(site.OTEL_EXPORTER_OTLP_ENDPOINT)
      const siteHeaders = yield* readSecret(site.OTEL_EXPORTER_OTLP_HEADERS)
      expect(siteEndpoint).toBe(endpoint)
      expect(siteHeaders).toBe(headers)
      expect(A.filter(R.keys(stack.resources), Str.startsWith("Telemetry"))).toEqual([])
      expect(result.telemetry).toBe(
        "the site and model Workers send traces, logs and metrics to the configured collector"
      )
    })
  )

  it.effect(
    "names the seeded operator on both Workers of the offline preview, and gives the feed's and the sharing's settings to the site alone",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      RenderError,
      Effect.Services<typeof localInventory> | Alchemy.Stack | State
    > {
      yield* localInventory.pipe(
        Effect.provideService(ServeProductionBuild, true),
        Effect.provideService(OfflinePreview, O.some({ root: "/synthetic", port: 4456 })),
        Effect.provideService(
          GivenLocalSettings,
          offlineSettings({
            origin: "http://127.0.0.1:4456",
            feed: O.some(Redacted.make("synthetic feed")),
            sharing: O.some(Redacted.make("on"))
          })
        )
      )
      const stack = yield* Alchemy.Stack
      // The feed's secrets are the site's alone.
      const feed = yield* readSecret(websiteEnv(stack).INVENTORY_FEED)
      expect(feed).toBe("synthetic feed")
      expect(modelEnv(stack)).not.toHaveProperty("INVENTORY_FEED")
      const sharing = yield* readSecret(websiteEnv(stack).INVENTORY_SHARING)
      expect(sharing).toBe("on")
      expect(modelEnv(stack)).not.toHaveProperty("INVENTORY_SHARING")
      const modelOperators = yield* readSecret(modelEnv(stack).AUTH_OPERATOR_EMAILS)
      const siteOperators = yield* readSecret(websiteEnv(stack).AUTH_OPERATOR_EMAILS)
      expect(modelOperators).toBe("priya@example-works.test")
      expect(siteOperators).toBe("priya@example-works.test")
    })
  )

  it.effect(
    "leaves the settings of the feed and of sharing out of an offline preview that offers neither",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      RenderError,
      Effect.Services<typeof localInventory> | Alchemy.Stack | State
    > {
      yield* localInventory.pipe(
        Effect.provideService(ServeProductionBuild, true),
        Effect.provideService(OfflinePreview, O.some({ root: "/synthetic", port: 4456 })),
        Effect.provideService(
          GivenLocalSettings,
          offlineSettings({ origin: "http://127.0.0.1:4456", feed: O.none(), sharing: O.none() })
        )
      )
      const stack = yield* Alchemy.Stack
      const operators = yield* readSecret(websiteEnv(stack).AUTH_OPERATOR_EMAILS)
      expect(operators).toBe("priya@example-works.test")
      expect(websiteEnv(stack)).not.toHaveProperty("INVENTORY_FEED")
      expect(modelEnv(stack)).not.toHaveProperty("INVENTORY_FEED")
      expect(websiteEnv(stack)).not.toHaveProperty("INVENTORY_SHARING")
      expect(modelEnv(stack)).not.toHaveProperty("INVENTORY_SHARING")
    })
  )

  it.effect(
    "gives both local Workers the AI settings, and each one alone the secrets only it uses",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      RenderError,
      Effect.Services<typeof localInventory> | Alchemy.Stack | State
    > {
      const shared = {
        OPENROUTER_API_KEY: modelKeyValue,
        AI_ENABLED: "false",
        AI_MODEL: "synthetic/model",
        AI_FALLBACK_MODELS: "synthetic/fallback"
      }
      const modelOnly = { TYPESAFE_AI_API_KEY: scoreKeyValue, DISCORD_BOT_TOKEN: channelTokenValue }
      const siteOnly = { ...discordSettings, GOOGLE_CLIENT_SECRET: "synthetic-google-secret" }
      const forModel = { ...shared, ...modelOnly }
      const forSite = { ...shared, ...siteOnly }
      yield* localInventory.pipe(
        Effect.provideService(
          GivenLocalSettings,
          R.map({ ...forModel, ...siteOnly }, (value) => Redacted.make(value))
        )
      )
      const stack = yield* Alchemy.Stack
      const model = stack.resources.ModelWorker
      assertDefined(model)
      const site = websiteEnv(stack)
      const modelReads = yield* Effect.forEach(R.keys(forModel), (name) => readSecret(model.Props.env[name]), {
        concurrency: 1
      })
      const siteReads = yield* Effect.forEach(R.keys(forSite), (name) => readSecret(site[name]), { concurrency: 1 })
      expect(modelReads).toEqual(R.values(forModel))
      expect(siteReads).toEqual(R.values(forSite))
      expect(A.intersection(R.keys(model.Props.env), R.keys(siteOnly))).toEqual([])
      expect(A.intersection(R.keys(site), R.keys(modelOnly))).toEqual([])
    })
  )

  it.effect(
    "leaves local export off when only headers are given",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      Config.ConfigError,
      Effect.Services<typeof localInventory> | Alchemy.Stack
    > {
      const result = yield* localInventory.pipe(
        Effect.provideService(GivenLocalSettings, {
          OTEL_EXPORTER_OTLP_HEADERS: Redacted.make("authorization=Bearer%20synthetic")
        })
      )
      const stack = yield* Alchemy.Stack
      const model = stack.resources.ModelWorker
      assertDefined(model)
      expect(A.filter(R.keys(model.Props.env), Str.startsWith("OTEL_"))).toEqual([])
      expect(result.telemetry).toBe("local export is off")
    })
  )
})

layer(
  declarationLayer({
    stage: "auth-integration",
    env: {
      AUTH_INTEGRATION_ZONE: "example.test",
      AUTH_INTEGRATION_NEON_ORG: "org-synthetic",
      AUTH_INTEGRATION_MAILBOX: "recipient@example.test",
      AUTH_INTEGRATION_SCIM_TOKEN: "synthetic-directory-credential"
    }
  })
)("auth integration inventory", (it) => {
  it.effect(
    "declares an isolated synthetic parent, uncached store, private model and site-only sender",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      RenderError,
      Effect.Services<typeof inventoryForStage> | Alchemy.Stack | State
    > {
      const outputs = yield* inventoryForStage
      const stack = yield* Alchemy.Stack
      expect(resourceProps(stack, "Database")).toMatchObject({ importFiles: [] })
      expect(resourceProps(stack, "AuthTrialProject")).toMatchObject({
        orgId: "org-synthetic",
        defaultBranchName: "synthetic-parent"
      })
      const upstream = {
        AuthTrialProject: { defaultBranchId: "br-synthetic-parent" },
        AuthTrialBranch: { origin: "synthetic-postgres-origin" }
      }
      const branch = stack.resources.AuthTrialBranch
      const connection = stack.resources.AuthDatabase
      assertDefined(branch)
      assertDefined(connection)
      expect(branch.Props.project.LogicalId).toBe("AuthTrialProject")
      expect(branch.Props.initSource).toBe("parent-data")
      const path = yield* Path.Path
      expect(branch.Props.migrations).toBe(path.resolve(import.meta.dirname, "../auth-integration/postgres"))
      const parent = yield* Output.evaluate(branch.Props.parentBranch, upstream)
      expect(parent).toEqual({ branchId: "br-synthetic-parent" })
      const origin = yield* Output.evaluate(connection.Props.origin, upstream)
      expect(origin).toBe("synthetic-postgres-origin")
      expect(connection.Props.caching).toEqual({ disabled: true })
      const bindings = { DB: { LogicalId: "Database" }, AUTH_DATABASE: { LogicalId: "AuthDatabase" } }
      expect(resourceProps(stack, "ModelWorker")).toMatchObject({
        workersDev: false,
        env: bindings,
        observability: { enabled: true, redactQueryString: true, logs: { enabled: true, invocationLogs: true } }
      })
      expect(resourceProps(stack, "ModelWorker")).not.toHaveProperty("domain")
      expect(resourceProps(stack, "ModelWorker")).not.toHaveProperty("env.AUTH_EMAIL")
      expect(resourceProps(stack, "ModelWorker")).not.toHaveProperty("env.CATALOGUE")
      expect(resourceProps(stack, "ModelWorker")).not.toHaveProperty("env.AUTH_EMAIL_FROM")
      expect(resourceProps(stack, "AuthSender")).toMatchObject({
        name: "mail.auth-integration.example.test",
        previewEnabled: false
      })
      expect(resourceProps(stack, "Website")).toMatchObject({
        workersDev: false,
        domain: { name: "auth-integration.example.test", zoneName: "example.test" },
        env: {
          ...bindings,
          MODEL: { LogicalId: "ModelWorker" },
          BETTER_AUTH_URL: "https://auth-integration.example.test",
          AUTH_EMAIL_FROM: "noreply@mail.auth-integration.example.test",
          AUTH_EMAIL: {
            allowedSenderAddresses: ["noreply@mail.auth-integration.example.test"],
            destinationAddress: "recipient@example.test"
          }
        }
      })
      expect(websiteEnv(stack)).not.toHaveProperty("SIGN_UP")
      expect(websiteEnv(stack)).not.toHaveProperty("TEST_ACCOUNT_PASSWORD")
      const sender = { AuthSender: { subdomainId: "trial-sender", enabled: false } }
      const senderId = yield* Output.evaluate(outputs.authSenderId, sender)
      expect(senderId).toBe("trial-sender")
      const ready = yield* Output.evaluate(outputs.authSenderReady, sender)
      expect(ready).toBe(false)
    })
  )
})

layer(
  declarationLayer({
    stage: "auth-access",
    env: {
      AUTH_INTEGRATION_NEON_ORG: "org-synthetic",
      AUTH_INTEGRATION_SCIM_TOKEN: "synthetic-directory-credential",
      AUTH_INTEGRATION_OPERATOR_EMAILS: "operator@example.test"
    }
  })
)("access trial on workers.dev", (it) => {
  it.effect(
    "shares the isolated databases without configuring a domain, sender or public model",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      RenderError,
      Effect.Services<typeof inventoryForStage> | Alchemy.Stack | State
    > {
      const outputs = yield* inventoryForStage
      const stack = yield* Alchemy.Stack
      const bindings = { DB: { LogicalId: "Database" }, AUTH_DATABASE: { LogicalId: "AuthDatabase" } }
      expect(resourceProps(stack, "Website")).toMatchObject({
        workersDev: true,
        env: { ...bindings, AUTH_TRIAL_ACCESS_ONLY: "true", MODEL: { LogicalId: "ModelWorker" } }
      })
      expect(resourceProps(stack, "ModelWorker")).not.toHaveProperty("env.CATALOGUE")
      expect(resourceProps(stack, "ModelWorker")).toMatchObject({ workersDev: false, env: bindings })
      expect(resourceProps(stack, "AuthTrialProject")).toMatchObject({
        orgId: "org-synthetic",
        defaultBranchName: "synthetic-parent"
      })
      expect(resourceProps(stack, "AuthDatabase")).toMatchObject({ caching: { disabled: true } })
      expect(resourceProps(stack, "Database")).toMatchObject({ importFiles: [] })
      expect(stack.resources).not.toHaveProperty("AuthSender")
      expect(outputs).not.toHaveProperty("authSenderId")
      expect(stack.resources).not.toHaveProperty("AuthTurnstile")
      expect(websiteEnv(stack)).not.toHaveProperty("SIGN_UP")
      for (const worker of ["Website", "ModelWorker"]) {
        expect(resourceProps(stack, worker)).not.toHaveProperty("domain")
        expect(resourceProps(stack, worker)).not.toHaveProperty("env.AUTH_EMAIL")
        expect(resourceProps(stack, worker)).not.toHaveProperty("env.AUTH_EMAIL_FROM")
      }
      // Both Workers read the one operator list: the model's Worker serves the access model's admin path.
      expect(Redacted.isRedacted(websiteEnv(stack).AUTH_OPERATOR_EMAILS)).toBe(true)
      expect(Redacted.isRedacted(modelEnv(stack).AUTH_OPERATOR_EMAILS)).toBe(true)
      expect(resourceProps(stack, "ModelWorker")).not.toHaveProperty("env.AUTH_SCIM_TOKEN")
    })
  )
})

layer(
  declarationLayer({
    stage: "auth-integration",
    env: {
      AUTH_INTEGRATION_RESEND_FROM: "sender@example.test",
      AUTH_INTEGRATION_MAILBOX: "controlled@example.test",
      AUTH_INTEGRATION_RESEND_SEND_KEY: "synthetic-sender-key",
      AUTH_INTEGRATION_SCIM_TOKEN: "synthetic-directory-credential",
      AUTH_INTEGRATION_NEON_ORG: "org-synthetic",
      ...discordSettings,
      GOOGLE_CLIENT_ID: "google-client.example.test",
      GOOGLE_CLIENT_SECRET: "synthetic-google-secret",
      MICROSOFT_CLIENT_ID: "microsoft-client-id",
      MICROSOFT_CLIENT_SECRET: "synthetic-microsoft-secret"
    }
  })
)("inbox trial with an existing Resend domain", (it) => {
  it.effect(
    "binds the credential and one recipient only to the public trial site",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      Effect.Error<typeof inventoryForStage>,
      Effect.Services<typeof inventoryForStage> | Alchemy.Stack
    > {
      yield* inventoryForStage
      const stack = yield* Alchemy.Stack
      const site = resourceProps(stack, "Website")
      expect(site).toHaveProperty("vite.mode", "qa-preview")
      expect(site).toMatchObject({ workersDev: true, env: R.singleton("AUTH_EMAIL_FROM", "sender@example.test") })
      expect(site).not.toHaveProperty("domain")
      expect(stack.resources).not.toHaveProperty("AuthTurnstile")
      const bindings = websiteEnv(stack)
      expect(Redacted.isRedacted(bindings.AUTH_RESEND_KEY)).toBe(true)
      expect(Redacted.isRedacted(bindings.AUTH_RESEND_TO)).toBe(true)
      expect(stack.resources).not.toHaveProperty("AuthSender")
      for (const name of ["AUTH_RESEND_KEY", "AUTH_RESEND_TO", "AUTH_EMAIL_FROM"]) {
        expect(resourceProps(stack, "ModelWorker")).not.toHaveProperty("env." + name)
      }
    })
  )
  it.effect(
    "binds the Google and Microsoft clients to the trial's site Worker",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      Effect.Error<typeof inventoryForStage>,
      Effect.Services<typeof inventoryForStage> | Alchemy.Stack
    > {
      yield* inventoryForStage
      const stack = yield* Alchemy.Stack
      const bindings = websiteEnv(stack)
      expect(bindings).toMatchObject({
        GOOGLE_CLIENT_ID: "google-client.example.test",
        MICROSOFT_CLIENT_ID: "microsoft-client-id"
      })
      expect(bindings).not.toHaveProperty("DISCORD_CLIENT_ID")
      expect(bindings).not.toHaveProperty("DISCORD_CLIENT_SECRET")
      assertTrue(Redacted.isRedacted(bindings.GOOGLE_CLIENT_SECRET))
      assertTrue(Redacted.isRedacted(bindings.MICROSOFT_CLIENT_SECRET))
    })
  )
})

for (const phase of ["D1", "Standby", "Postgres"]) {
  layer(
    declarationLayer({
      stage: "staging",
      env: {
        STAGING_TEST_ACCOUNT_PASSWORD: repoSettings.STAGING_TEST_ACCOUNT_PASSWORD,
        STAGING_AUTH_STORE: phase,
        STAGING_AUTH_NEON_ORG: "org-synthetic"
      }
    })
  )(`staging on ${phase}`, (it) => {
    it.effect(
      "blocks removal only while the retained store is unreachable",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        Effect.Error<typeof inventoryForStage>,
        Effect.Services<typeof inventoryForStage> | Alchemy.Stack
      > {
        yield* inventoryForStage
        const stack = yield* Alchemy.Stack
        const bindings = modelEnv(stack)
        if (phase === "Standby") expect(bindings).toHaveProperty("AUTH_RETAINED_COPY", "true")
        else expect(bindings).not.toHaveProperty("AUTH_RETAINED_COPY")
        if (phase === "Postgres") expect(bindings).toHaveProperty("AUTH_DATABASE")
        else expect(bindings).not.toHaveProperty("AUTH_DATABASE")
      })
    )
  })
}

const switchNames = ["AUTH_TURNSTILE_SITE_KEY", "AUTH_TURNSTILE_SECRET", "AUTH_TRIAL_PLUGIN_ROUTES"]

layer(
  declarationLayer({
    stage: "auth-integration",
    env: {
      AUTH_INTEGRATION_RESEND_FROM: "sender@example.test",
      AUTH_INTEGRATION_MAILBOX: "controlled@example.test",
      AUTH_INTEGRATION_RESEND_SEND_KEY: "synthetic-sender-key",
      AUTH_INTEGRATION_SCIM_TOKEN: "synthetic-directory-credential",
      AUTH_INTEGRATION_NEON_ORG: "org-synthetic"
    }
  })
)("integration stage on workers.dev", (it) => {
  it.effect(
    "pins the site Worker's name and binds the test keys and the plugin routes to the site alone, with no widget",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      Effect.Error<typeof inventoryForStage>,
      Effect.Services<typeof inventoryForStage> | Alchemy.Stack
    > {
      const outputs = yield* inventoryForStage
      const stack = yield* Alchemy.Stack
      expect(stack.resources).not.toHaveProperty("AuthTurnstile")
      expect(resourceProps(stack, "Website")).toMatchObject({ name: integrationSiteWorker, workersDev: true })
      expect(stack.resources).not.toHaveProperty("AuthSender")
      const bindings = websiteEnv(stack)
      expect(bindings).toMatchObject({
        AUTH_TURNSTILE_SITE_KEY: turnstileTestKeys.siteKey,
        AUTH_TRIAL_PLUGIN_ROUTES: "on"
      })
      assertTrue(Redacted.isRedacted(bindings.AUTH_TURNSTILE_SECRET))
      expect(Redacted.value(bindings.AUTH_TURNSTILE_SECRET)).toBe(turnstileTestKeys.secret)
      for (const name of switchNames) {
        expect(resourceProps(stack, "ModelWorker")).not.toHaveProperty("env." + name)
      }
      expect(outputs).toMatchObject({ authTurnstileSiteKey: turnstileTestKeys.siteKey })
    })
  )
})

layer(declarationLayer({ stage: "prod", env: { ...senderSettings, DEPLOY_WITHOUT_MODEL_KEY: "true" } }))(
  "production without the integration switches",
  (it) => {
    it.effect(
      "binds neither the Turnstile test keys nor the plugin routes",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        Effect.Error<typeof inventoryForStage>,
        Effect.Services<typeof inventoryForStage> | Alchemy.Stack
      > {
        yield* inventoryForStage
        const stack = yield* Alchemy.Stack
        expect(resourceProps(stack, "Website")).not.toHaveProperty("vite.mode", "qa-preview")
        for (const name of switchNames) expect(websiteEnv(stack)).not.toHaveProperty(name)
        for (const name of [...R.keys(senderSettings), "AUTH_PREVIEW_RECIPIENTS"])
          expect(websiteEnv(stack)).not.toHaveProperty(name)
      })
    )
  }
)

layer(
  declarationLayer({
    stage: "staging",
    env: R.singleton("STAGING_TEST_ACCOUNT_PASSWORD", repoSettings.STAGING_TEST_ACCOUNT_PASSWORD)
  })
)("staging without the integration switches", (it) => {
  it.effect(
    "binds neither the Turnstile test keys nor the plugin routes",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      Effect.Error<typeof inventoryForStage>,
      Effect.Services<typeof inventoryForStage> | Alchemy.Stack
    > {
      yield* inventoryForStage
      const stack = yield* Alchemy.Stack
      expect(A.flatten(R.values(stack.bindings))).not.toContainEqual(
        expect.objectContaining({ sid: "purchasing-production" })
      )
      expect(resourceProps(stack, "Website")).not.toHaveProperty("vite.mode", "qa-preview")
      for (const name of switchNames) expect(websiteEnv(stack)).not.toHaveProperty(name)
    })
  )
})

for (const stage of ["pr-42", "staging"] as const) {
  layer(
    declarationLayer({
      stage,
      env: {
        PREVIEW_ACCESS: previewEmailList,
        PREVIEW_TEST_ACCOUNT_PASSWORD: sharedPassword,
        STAGING_TEST_ACCOUNT_PASSWORD: repoSettings.STAGING_TEST_ACCOUNT_PASSWORD,
        SEED_OPERATOR_EMAIL: "operator@example.test"
      }
    })
  )(`${stage} with the seed operator's address`, (it) => {
    it.effect(
      "binds the one operator list to both Workers",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        RenderError,
        Effect.Services<typeof inventoryForStage> | Alchemy.Stack | State
      > {
        yield* inventoryForStage
        const stack = yield* Alchemy.Stack
        expect(Redacted.isRedacted(websiteEnv(stack).AUTH_OPERATOR_EMAILS)).toBe(true)
        expect(Redacted.isRedacted(modelEnv(stack).AUTH_OPERATOR_EMAILS)).toBe(true)
        const siteOperators = yield* readSecret(websiteEnv(stack).AUTH_OPERATOR_EMAILS)
        const modelOperators = yield* readSecret(modelEnv(stack).AUTH_OPERATOR_EMAILS)
        expect([siteOperators, modelOperators]).toEqual(["operator@example.test", "operator@example.test"])
      })
    )
  })
}

for (const branch of ["fix/purchasing-guest-choice", "feat/qualification-sidebar"] as const) {
  layer(
    declarationLayer({
      stage: "pr-42",
      env: {
        PREVIEW_ACCESS: previewEmailList,
        PREVIEW_TEST_ACCOUNT_PASSWORD: sharedPassword,
        GITHUB_HEAD_REF: branch,
        ...reviewPair
      }
    })
  )(`${branch} with no operator list`, (it) => {
    it.effect(
      "binds no operator list to either Worker and leaves the retired preview without Purchasing",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        Effect.Error<typeof inventoryForStage>,
        Effect.Services<typeof inventoryForStage> | Alchemy.Stack
      > {
        yield* inventoryForStage
        const stack = yield* Alchemy.Stack
        expect(websiteEnv(stack)).not.toHaveProperty("DEMO_MAIL")
        expect(websiteEnv(stack)).not.toHaveProperty("AUTH_OPERATOR_EMAILS")
        expect(modelEnv(stack)).not.toHaveProperty("AUTH_OPERATOR_EMAILS")
        expect(A.flatten(R.values(stack.bindings))).not.toContainEqual(
          expect.objectContaining({ sid: "purchasing-preview" })
        )
        expect(A.flatten(R.values(stack.bindings))).not.toContainEqual(
          expect.objectContaining({ sid: "purchasing-production" })
        )
      })
    )
  })
}

layer(Layer.empty)("the integration switches outside the integration stage", (it) => {
  it("refuses a staging or production config that carries the test keys or the plugin routes", () => {
    for (const bindings of [
      { AUTH_TURNSTILE_SITE_KEY: turnstileTestKeys.siteKey },
      { AUTH_TURNSTILE_SECRET: turnstileTestKeys.secret },
      { AUTH_TRIAL_PLUGIN_ROUTES: "on" },
      integrationSwitches
    ]) {
      assertSome(
        integrationSwitchRefusal({ integration: false, bindings }),
        "Only the integration stage's own config may bind the Turnstile test keys or the plugin routes."
      )
    }
    assertNone(integrationSwitchRefusal({ integration: true, bindings: integrationSwitches }))
    assertNone(integrationSwitchRefusal({ integration: false, bindings: { SIGN_UP: "x" } }))
  })
})

layer(declarationLayer({ stage: "auth-integration", env: {} }))("unconfigured auth integration", (it) => {
  it.effect(
    "requires the dedicated settings before declaring any resources",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      never,
      Effect.Services<typeof inventoryForStage> | Alchemy.Stack
    > {
      const diagnostic = yield* Effect.match(inventoryForStage, {
        onFailure: (error) => error.message,
        onSuccess: () => "Stage declared"
      })
      expect(diagnostic).toContain("AUTH_INTEGRATION_ZONE")
      const stack = yield* Alchemy.Stack
      expect(R.isEmptyReadonlyRecord(stack.resources), A.join(R.keys(stack.resources), ", ")).toBe(true)
    })
  )
})

layer(
  declarationLayer({
    stage: "prod",
    env: {
      OPENROUTER_API_KEY: modelKeyValue,
      TYPESAFE_AI_API_KEY: scoreKeyValue,
      ...discordSettings,
      DISCORD_BOT_TOKEN: channelTokenValue,
      SIGN_UP: signUpList,
      SEED_OPERATOR_EMAIL: "operator@example.test",
      ...reviewPair,
      PROFILE_VERIFICATION_MAIL: "synthetic"
    }
  })
)("production inventory", (it) => {
  it.effect(
    "declares no seeds and answers only on its custom hostname, with its key and sign-up list",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      RenderError,
      Effect.Services<typeof inventoryForStage> | Alchemy.Stack | State
    > {
      const result = yield* inventoryForStage
      const stack = yield* Alchemy.Stack
      expect(resourceProps(stack, "Database")).toMatchObject({ importFiles: [] })
      expect(stack.resources).not.toHaveProperty("Documentation")
      expect(websiteEnv(stack)).not.toHaveProperty("APP_HISTORY")
      expect(resourceProps(stack, "Website")).toMatchObject({
        workersDev: false,
        domain: { name: "inventory.beep-effect.com", zoneName: "beep-effect.com" }
      })
      expect(resourceProps(stack, "HttpsRedirect")).toMatchObject({
        target: "http://inventory.beep-effect.com/*",
        actions: [{ id: "always_use_https" }]
      })
      const env = websiteEnv(stack)
      expect(env).not.toHaveProperty("AUTH_OPERATOR_EMAILS")
      expect(modelEnv(stack)).not.toHaveProperty("AUTH_OPERATOR_EMAILS")
      expect(env).not.toHaveProperty("DEMO_MAIL")
      const profileMail = yield* readSecret(env.PROFILE_VERIFICATION_MAIL)
      expect(profileMail).toBe("synthetic")
      expect(modelEnv(stack)).not.toHaveProperty("PROFILE_VERIFICATION_MAIL")
      const modelKey = yield* readSecret(env.OPENROUTER_API_KEY)
      expect(modelKey).toBe(modelKeyValue)
      // The model Worker scores a model fix; the website never holds the scoring key.
      const scoreKey = yield* readSecret(modelEnv(stack).TYPESAFE_AI_API_KEY)
      expect(scoreKey).toBe(scoreKeyValue)
      expect(env).not.toHaveProperty("TYPESAFE_AI_API_KEY")
      yield* expectDiscordSignIn(stack)
      // The model Worker tells the team channel; the website never holds the bot's token.
      const channelToken = yield* readSecret(modelEnv(stack).DISCORD_BOT_TOKEN)
      expect(channelToken).toBe(channelTokenValue)
      expect(env).not.toHaveProperty("DISCORD_BOT_TOKEN")
      const signUp = yield* readSecret(env.SIGN_UP)
      expect(signUp).toBe(signUpList)
      expect(env).not.toHaveProperty("TEST_ACCOUNT_PASSWORD")
      expect(result).toMatchObject({
        model: "a model answers",
        signUp: "the named emails",
        testAccountPassword: "none: this stage has no test account",
        opens: "for anyone; sign-in is the lock"
      })
    })
  )

  it.effect(
    "protects the database and model Worker from removal",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      RenderError,
      Effect.Services<typeof inventoryForStage> | Alchemy.Stack | State
    > {
      yield* inventoryForStage
      const stack = yield* Alchemy.Stack
      expect(stack.resources.Database).toHaveProperty("RemovalPolicy", "protect")
      expect(resourceProps(stack, "ModelWorker")).not.toHaveProperty("env.CATALOGUE")
      expect(stack.resources.ModelWorker).toHaveProperty("RemovalPolicy", "protect")
      expect(stack.resources.Website).toHaveProperty("RemovalPolicy", "destroy")
    })
  )
})

for (const [scenario, settings, active] of [
  ["complete", reviewPair, true],
  ["missing mailbox", { REVIEW_OPERATOR_EMAIL: reviewPair.REVIEW_OPERATOR_EMAIL }, false],
  ["missing operator", { DEMO_MAIL: reviewMail }, false],
  ["two operators", { ...reviewPair, REVIEW_OPERATOR_EMAIL: "a@example.test,b@example.test" }, false],
  [
    "wrong origin",
    { ...reviewPair, DEMO_MAIL: Str.replace(reviewMail, "inventory.beep-effect.com", "other.example.test") },
    false
  ],
  ["malformed mailbox", { ...reviewPair, DEMO_MAIL: "{}" }, false]
] as const) {
  layer(declarationLayer({ stage: "prod", env: { OPENROUTER_API_KEY: modelKeyValue, ...settings } }))(
    `production review settings: ${scenario}`,
    (it) => {
      it.effect(
        "keeps the mailbox on the website and binds one operator to both Workers only with a valid pair",
        Effect.fnUntraced(function* (): Effect.fn.Return<
          void,
          RenderError,
          Effect.Services<typeof inventoryForStage> | Alchemy.Stack | State
        > {
          yield* inventoryForStage
          const stack = yield* Alchemy.Stack
          const site = websiteEnv(stack)
          const model = modelEnv(stack)
          expect(model).not.toHaveProperty("DEMO_MAIL")
          if (!active) {
            expect(site).not.toHaveProperty("DEMO_MAIL")
            expect(site).not.toHaveProperty("AUTH_OPERATOR_EMAILS")
            expect(model).not.toHaveProperty("AUTH_OPERATOR_EMAILS")
            return
          }
          const mail = yield* readSecret(site.DEMO_MAIL)
          const websiteOperator = yield* readSecret(site.AUTH_OPERATOR_EMAILS)
          const modelOperator = yield* readSecret(model.AUTH_OPERATOR_EMAILS)
          expect(mail).toBe(reviewMail)
          expect([websiteOperator, modelOperator]).toEqual([
            reviewPair.REVIEW_OPERATOR_EMAIL,
            reviewPair.REVIEW_OPERATOR_EMAIL
          ])
        })
      )
    }
  )
}

const withoutKeys = { DEPLOY_WITHOUT_MODEL_KEY: "true", ...discordSettings, DISCORD_CLIENT_SECRET: " " }

layer(declarationLayer({ stage: "prod", env: withoutKeys }))(
  "production inventory without a model key, on purpose",
  (it) => {
    it.effect(
      "keeps the import rules local while the Website binds the private production exercise",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        RenderError,
        Effect.Services<typeof inventoryForStage> | Alchemy.Stack | State
      > {
        const result = yield* inventoryForStage
        const stack = yield* Alchemy.Stack
        expect(websiteEnv(stack)).not.toHaveProperty("OPENROUTER_API_KEY")
        expect(websiteEnv(stack)).not.toHaveProperty("DISCORD_CLIENT_ID")
        expect(websiteEnv(stack)).not.toHaveProperty("DISCORD_CLIENT_SECRET")
        // No scoring key in the environment: no model fix is scored, and the deploy goes on.
        expect(modelEnv(stack)).not.toHaveProperty("TYPESAFE_AI_API_KEY")
        expect(modelEnv(stack)).not.toHaveProperty("DISCORD_BOT_TOKEN")
        const bindings = A.flatten(R.values(stack.bindings))
        expect(bindings).toContainEqual({
          sid: "purchasing-production",
          data: { bindings: [{ type: "service", name: "PURCHASING", service: "inventory-purchasing-production" }] }
        })
        expect(bindings).not.toContainEqual(expect.objectContaining({ sid: "purchasing-preview" }))
        expect(result).toMatchObject({ model: "the rules answer" })
      })
    )
  }
)

layer(
  declarationLayer({
    stage: "pr-43",
    env: {
      PREVIEW_ACCESS: previewEmailList,
      PREVIEW_TEST_ACCOUNT_PASSWORD: sharedPassword,
      ...senderSettings,
      AUTH_PREVIEW_FROM: " ",
      ...discordSettings,
      DISCORD_CLIENT_ID: " ",
      GITHUB_HEAD_REF: "feat/demo-invitations"
    }
  })
)("purchasing preview", (it) => {
  it.effect(
    "binds only the private Purchasing preview on the invitation Website and keeps provider settings out",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      Effect.Error<typeof inventoryForStage>,
      Effect.Services<typeof inventoryForStage> | Alchemy.Stack
    > {
      yield* inventoryForStage
      const stack = yield* Alchemy.Stack
      expect(A.flatten(R.values(stack.bindings))).toContainEqual({
        sid: "purchasing-preview",
        data: { bindings: [{ type: "service", name: "PURCHASING", service: "inventory-purchasing-preview" }] }
      })
      expect(A.flatten(R.values(stack.bindings))).not.toContainEqual(
        expect.objectContaining({ sid: "purchasing-production" })
      )
      expect(websiteEnv(stack)).not.toHaveProperty("OPENROUTER_API_KEY")
      expect(websiteEnv(stack)).not.toHaveProperty("DEMO_MAIL")
      expect(websiteEnv(stack)).not.toHaveProperty("DISCORD_CLIENT_ID")
      expect(websiteEnv(stack)).not.toHaveProperty("DISCORD_CLIENT_SECRET")
      for (const name of [...R.keys(senderSettings), "AUTH_PREVIEW_RECIPIENTS"])
        expect(websiteEnv(stack)).not.toHaveProperty(name)
      expect(resourceProps(stack, "Website")).toMatchObject({
        assets: { runWorkerFirst: expect.arrayContaining(["/purchasing", "/purchasing/*"]) }
      })
    })
  )
})

layer(
  declarationLayer({
    stage: "pr-42",
    env: {
      PREVIEW_ACCESS: previewEmailList,
      PREVIEW_TEST_ACCOUNT_PASSWORD: sharedPassword,
      ...senderSettings,
      AUTH_PREVIEW_RECIPIENTS: "outsider@example.test",
      GITHUB_HEAD_REF: "feat/purchasing-demo",
      OPENROUTER_API_KEY: modelKeyValue,
      TYPESAFE_AI_API_KEY: scoreKeyValue,
      ...discordSettings,
      DISCORD_BOT_TOKEN: channelTokenValue,
      SIGN_UP: signUpList
    }
  })
)("preview inventory", (it) => {
  it.effect(
    "imports the rehearsal seeds and lets in exactly the named emails",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      RenderError,
      Effect.Services<typeof inventoryForStage> | Alchemy.Stack | State
    > {
      const result = yield* inventoryForStage
      const stack = yield* Alchemy.Stack
      const site = websiteEnv(stack)
      const previewKey = yield* readSecret(site.AUTH_PREVIEW_RESEND_KEY)
      expect(previewKey).toBe(senderSettings.AUTH_PREVIEW_RESEND_KEY)
      const previewFrom = yield* readSecret(site.AUTH_PREVIEW_FROM)
      expect(previewFrom).toBe(senderSettings.AUTH_PREVIEW_FROM)
      const recipients = yield* readSecret(site.AUTH_PREVIEW_RECIPIENTS)
      expect(recipients).toBe("ben@example.test,qa@example.test")
      const path = yield* Path.Path
      const seeds = path.resolve(import.meta.dirname, "../../../apps/inventory/seeds")
      expect(resourceProps(stack, "Database")).toMatchObject({
        importFiles: [path.join(seeds, "organizations.sql"), path.join(seeds, "accounts.sql")]
      })
      expect(stack.resources.Database).toHaveProperty("RemovalPolicy", "destroy")
      expect(resourceProps(stack, "ModelWorker")).not.toHaveProperty("env.CATALOGUE")
      expect(stack.resources.ModelWorker).toHaveProperty("RemovalPolicy", "destroy")
      expect(stack.resources).not.toHaveProperty("AuthTrialProject")
      expect(stack.resources).not.toHaveProperty("AuthDatabase")
      expect(stack.resources).not.toHaveProperty("HttpsRedirect")
      expect(stack.resources).not.toHaveProperty("Documentation")
      expect(websiteEnv(stack)).not.toHaveProperty("SIGN_UP")
      expect(stack.resources).not.toHaveProperty("AuthSender")
      expect(websiteEnv(stack)).not.toHaveProperty("AUTH_DATABASE")
      expect(websiteEnv(stack)).not.toHaveProperty("AUTH_EMAIL")
      expect(resourceProps(stack, "ModelWorker")).not.toHaveProperty("env.AUTH_DATABASE")
      expect(resourceProps(stack, "Website")).toMatchObject({ workersDev: true })
      expect(resourceProps(stack, "Website")).toHaveProperty("vite.mode", "qa-preview")
      expect(websiteEnv(stack)).toMatchObject({ APP_HISTORY: { namespace: "inventory-history-pr-42" } })
      expect(A.flatten(R.values(stack.bindings))).not.toContainEqual(
        expect.objectContaining({ sid: "purchasing-preview" })
      )
      expect(A.flatten(R.values(stack.bindings))).not.toContainEqual(
        expect.objectContaining({ sid: "purchasing-production" })
      )
      expect(websiteEnv(stack)).toHaveProperty("APP_LOADER")
      expect(resourceProps(stack, "AppLoader")).toMatchObject({
        workersDev: false,
        env: R.singleton("APP_HISTORY", { namespace: "inventory-history-pr-42" })
      })
      expect(resourceProps(stack, "AppLoader")).toHaveProperty("env.LOADER")
      expect(resourceProps(stack, "AppLoader")).toHaveProperty("env.CATALOGUE")
      expect(resourceProps(stack, "AppLoader")).not.toHaveProperty("env.DB")
      expect(resourceProps(stack, "TestCatalogue")).toMatchObject({ workersDev: false })
      expect(resourceProps(stack, "Website")).not.toHaveProperty("domain")
      expect(resourceProps(stack, "Website")).toMatchObject({
        access: {
          policies: [
            {
              decision: "allow",
              include: [{ email: "ben@example.test" }, { email: "qa@example.test" }]
            }
          ]
        }
      })
      yield* expectWebsitePassword(sharedPassword)(stack)
      const shown = yield* Output.evaluate(result.testAccountPassword, upstream)
      expect(shown).toBe("the one every preview shares; never shown")
      yield* expectDiscordSignIn(stack)
      // A preview's plan names no key and no sign-up list: what the environment holds never reaches it.
      expect(websiteEnv(stack)).not.toHaveProperty("OPENROUTER_API_KEY")
      expect(modelEnv(stack)).not.toHaveProperty("TYPESAFE_AI_API_KEY")
      expect(modelEnv(stack)).not.toHaveProperty("DISCORD_BOT_TOKEN")
      expect(websiteEnv(stack)).not.toHaveProperty("SIGN_UP")
      expect(result).toMatchObject({
        model: "the rules answer",
        signUp: "closed",
        opens: "for the named emails only, after Cloudflare Access",
        telemetry: "kept in Cloudflare"
      })
    })
  )

  it.effect(
    "the plain plan omits the allowlist and the apply renderer shows the provider's failure text",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      RenderError,
      | Effect.Services<typeof inventoryForStage>
      | Alchemy.Stack
      | State
      | Effect.Services<typeof workerProvider>
      | TestConsole.TestConsole
    > {
      yield* inventoryForStage
      const { website, plan, plain, detailed } = yield* websitePlan
      expect(detailed).toContain("DISCORD_CLIENT_ID")
      expect(detailed).toContain("DISCORD_CLIENT_SECRET")
      expect(detailed).not.toContain(discordSettings.DISCORD_CLIENT_SECRET)
      expect(plain).not.toContain(discordSettings.DISCORD_CLIENT_SECRET)
      expect(plain).toContain("Website")
      expect(plain).not.toContain("@example.test")
      expect(detailed).toContain("ben@example.test")
      const renderer = LoggingCli.pipe(
        Layer.provide(
          Layer.mergeAll(
            Path.layer,
            FileSystem.layerNoop({}),
            Layer.mock(Terminal.Terminal, { "~effect/Terminal": "~effect/Terminal" })
          )
        )
      )
      yield* Effect.scoped(
        Effect.gen(function* () {
          const context = yield* Layer.build(renderer)
          const cli = Context.get(context, Cli)
          const session = yield* cli.startApplySession(plan)
          yield* session.emit({
            type: "apply.resource.status",
            id: "Website",
            fqn: website.FQN,
            resourceType: website.Type,
            status: "fail",
            message: "Access rejected ben@example.test"
          })
          yield* session.done("failure")
        })
      )
      const lines = yield* TestConsole.logLines
      const applyOutput = A.join(A.filter(lines, Str.isString), "\n")
      expect(applyOutput).toContain("Access rejected ben@example.test")
      expect(applyOutput).toContain("1 failed")
    })
  )
})

const collectorSettings = {
  TELEMETRY_COLLECTOR_URL: " https://otel.example.test/otlp/ ",
  TELEMETRY_COLLECTOR_AUTHORIZATION: "Basic a b"
}

layer(
  declarationLayer({
    stage: "staging",
    env: {
      STAGING_TEST_ACCOUNT_PASSWORD: repoSettings.STAGING_TEST_ACCOUNT_PASSWORD,
      ...collectorSettings,
      GIT_MIRROR_TOKEN: "synthetic-staging-mirror-token-for-tests",
      ...discordSettings
    }
  })
)("staging inventory with a collector", (it) => {
  it.effect(
    "sends Cloudflare's traces and logs and the Worker's own to the collector, with its header encoded",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      RenderError,
      Effect.Services<typeof inventoryForStage> | Alchemy.Stack | State | Effect.Services<typeof websitePlan>
    > {
      const result = yield* inventoryForStage
      const stack = yield* Alchemy.Stack
      const { detailed } = yield* websitePlan
      expect(resourceProps(stack, "GitWorker")).toMatchObject({
        name: "inventory-git-staging",
        workersDev: true,
        env: { GIT_MIRROR_TOKEN: Redacted.make("synthetic-staging-mirror-token-for-tests") }
      })
      expect(detailed).not.toContain("synthetic-staging-mirror-token-for-tests")
      expect(detailed).not.toContain("DISCORD_CLIENT_ID")
      expect(detailed).not.toContain("DISCORD_CLIENT_SECRET")
      expect(resourceProps(stack, "TelemetryTraces")).toMatchObject({
        url: "https://otel.example.test/otlp/v1/traces",
        logpushDataset: "opentelemetry-traces"
      })
      expect(resourceProps(stack, "TelemetryLogs")).toMatchObject({
        url: "https://otel.example.test/otlp/v1/logs",
        logpushDataset: "opentelemetry-logs"
      })
      yield* Effect.forEach(
        ["TelemetryTraces", "TelemetryLogs"],
        (id) => {
          const destination = stack.resources[id]
          assertDefined(destination)
          return readSecret(destination.Props.headers.authorization).pipe(
            Effect.map((authorization) => expect(authorization).toBe("Basic a b"))
          )
        },
        { discard: true, concurrency: 1 }
      )
      const website = resourceProps(stack, "Website")
      expect(website).toMatchObject({
        observability: {
          redactQueryString: true,
          traces: { enabled: true },
          logs: { enabled: true, invocationLogs: true }
        }
      })
      const site = stack.resources.Website
      assertDefined(site)
      const sentTo = yield* Output.evaluate(
        [site.Props.observability.traces.destinations, site.Props.observability.logs.destinations],
        upstream
      )
      expect(sentTo).toEqual([["synthetic-traces"], ["synthetic-logs"]])
      const env = websiteEnv(stack)
      expect(env.OTEL_EXPORTER_OTLP_ENDPOINT).toBe("https://otel.example.test/otlp")
      const headers = yield* readSecret(env.OTEL_EXPORTER_OTLP_HEADERS)
      expect(headers).toBe("authorization=Basic%20a%20b")
      expect(result).toMatchObject({
        telemetry: "traces and logs go to the collector its environment names"
      })
    })
  )
})

layer(
  declarationLayer({
    stage: "staging",
    env: R.singleton("STAGING_TEST_ACCOUNT_PASSWORD", repoSettings.STAGING_TEST_ACCOUNT_PASSWORD)
  })
)("staging inventory without a collector", (it) => {
  it.effect(
    "serves the static reference only on the isolated staging workers.dev address",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      Config.ConfigError,
      Effect.Services<typeof inventoryForStage> | Alchemy.Stack
    > {
      const result = yield* inventoryForStage
      const stack = yield* Alchemy.Stack
      const docs = resourceProps(stack, "Documentation")
      expect(docs).toMatchObject({
        name: "inventory-docs-staging",
        workersDev: true,
        env: R.singleton("DOCS_WORKERS_DEV_HOSTNAME", "inventory-docs-staging.inventory-import-staging.workers.dev")
      })
      expect(docs).not.toHaveProperty("domain")
      expect(result).toHaveProperty("docs")
    })
  )

  it.effect(
    "declares a protected Git host without a public address when staging has no mirror credential",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      Config.ConfigError,
      Effect.Services<typeof inventoryForStage> | Alchemy.Stack
    > {
      yield* inventoryForStage
      const stack = yield* Alchemy.Stack
      expect(stack.resources.GitWorker).toMatchObject({ Type: Cloudflare.Worker.Type, RemovalPolicy: "protect" })
      expect(resourceProps(stack, "GitWorker")).toMatchObject({ workersDev: false, limits: { cpuMs: 300_000 } })
      expect(resourceProps(stack, "GitWorker")).not.toHaveProperty("env.GIT_MIRROR_TOKEN")
    })
  )

  it.effect(
    "protects the database and model Worker from removal",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      Config.ConfigError,
      Effect.Services<typeof inventoryForStage> | Alchemy.Stack
    > {
      yield* inventoryForStage
      const stack = yield* Alchemy.Stack
      expect(stack.resources.Database).toHaveProperty("RemovalPolicy", "protect")
      expect(stack.resources.ModelWorker).toHaveProperty("RemovalPolicy", "protect")
      expect(stack.resources).not.toHaveProperty("AppLoader")
      expect(stack.resources).not.toHaveProperty("TestCatalogue")
      expect(stack.resources.Website).toHaveProperty("RemovalPolicy", "destroy")
    })
  )

  it.effect(
    "ignores local collector settings, declares no destination and hands the Workers no collector",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      RenderError,
      Effect.Services<typeof inventoryForStage> | Alchemy.Stack | State
    > {
      const result = yield* inventoryForStage.pipe(
        Effect.provideService(GivenLocalSettings, {
          OTEL_EXPORTER_OTLP_ENDPOINT: Redacted.make("http://localhost:4318"),
          OTEL_EXPORTER_OTLP_HEADERS: Redacted.make("authorization=Bearer%20synthetic")
        })
      )
      const stack = yield* Alchemy.Stack
      expect(A.filter(R.keys(stack.resources), Str.startsWith("Telemetry"))).toEqual([])
      expect(A.filter(R.keys(websiteEnv(stack)), Str.startsWith("OTEL_"))).toEqual([])
      const model = stack.resources.ModelWorker
      assertDefined(model)
      expect(A.filter(R.keys(model.Props.env), Str.startsWith("OTEL_"))).toEqual([])
      const website = resourceProps(stack, "Website")
      expect(website).toMatchObject({ observability: { enabled: true, redactQueryString: true } })
      expect(website).not.toHaveProperty("observability.traces")
      expect(websiteEnv(stack)).not.toHaveProperty("SIGN_UP")
      expect(stack.resources).not.toHaveProperty("HttpsRedirect")
      yield* expectWebsitePassword(repoSettings.STAGING_TEST_ACCOUNT_PASSWORD)(stack)
      const shown = yield* Output.evaluate(result.testAccountPassword, upstream)
      expect(shown).toBe("the staging password; never shown")
      expect(result).toMatchObject({ telemetry: "kept in Cloudflare", signUp: "closed" })
    })
  )
})

layer(
  declarationLayer({
    stage: "staging",
    env: { STAGING_TEST_ACCOUNT_PASSWORD: repoSettings.STAGING_TEST_ACCOUNT_PASSWORD, SIGN_UP: signUpList }
  })
)("staging inventory with a sign-up list", (it) => {
  it.effect(
    "hands the Worker the named emails",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      RenderError,
      Effect.Services<typeof inventoryForStage> | Alchemy.Stack | State
    > {
      const result = yield* inventoryForStage
      const stack = yield* Alchemy.Stack
      const signUp = yield* readSecret(websiteEnv(stack).SIGN_UP)
      expect(signUp).toBe(signUpList)
      expect(result).toMatchObject({ signUp: "the named emails" })
    })
  )
})

// A stage whose plan names a setting it cannot deploy without stops before the site's Worker is declared.
for (const { stage, env, defect } of [
  {
    stage: "pr-42",
    env: R.singleton("PREVIEW_TEST_ACCOUNT_PASSWORD", sharedPassword),
    defect: MissingPreviewAccess.make({ stage: "pr-42", variable: "PREVIEW_ACCESS", reason: "Unset" })
  },
  {
    stage: "staging",
    env: R.singleton("PREVIEW_TEST_ACCOUNT_PASSWORD", sharedPassword),
    defect: MissingPreviewPassword.make({ stage: "staging", variable: "STAGING_TEST_ACCOUNT_PASSWORD" })
  },
  { stage: "prod", env: {}, defect: MissingModelKey.make({ stage: "prod", variable: "OPENROUTER_API_KEY" }) }
]) {
  layer(declarationLayer({ stage, env }))(`${stage} inventory without what its plan names`, (it) => {
    it.effect(
      "stops, and declares no Website",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        never,
        Effect.Services<typeof inventoryForStage> | Alchemy.Stack
      > {
        const exit = yield* Effect.exit(inventoryForStage)
        const stack = yield* Alchemy.Stack
        assertRefusedAsConfig(exit, defect)
        expect(stack.resources.Website).toBeUndefined()
      })
    )
  })
}

type RenderError = Config.ConfigError | Output.InvalidReferenceError | Output.MissingSourceError

const envOf = ({
  stack,
  worker
}: {
  readonly stack: Alchemy.Stack["Service"]
  readonly worker: "Website" | "ModelWorker"
}) => {
  const declared = stack.resources[worker]
  assertDefined(declared)
  return declared.Props.env
}

const websiteEnv = (stack: Alchemy.Stack["Service"]) => envOf({ stack, worker: "Website" })

const modelEnv = (stack: Alchemy.Stack["Service"]) => envOf({ stack, worker: "ModelWorker" })

const expectDiscordSignIn = Effect.fnUntraced(function* (
  stack: Alchemy.Stack["Service"]
): Effect.fn.Return<void, RenderError, State> {
  expect(websiteEnv(stack).BETTER_AUTH_URL).toBe(Cloudflare.Worker.URL)
  expect(websiteEnv(stack).DISCORD_CLIENT_ID).toBe(discordSettings.DISCORD_CLIENT_ID)
  const discordSecret = yield* readSecret(websiteEnv(stack).DISCORD_CLIENT_SECRET)
  expect(discordSecret).toBe(discordSettings.DISCORD_CLIENT_SECRET)
  expect(modelEnv(stack)).not.toHaveProperty("DISCORD_CLIENT_ID")
  expect(modelEnv(stack)).not.toHaveProperty("DISCORD_CLIENT_SECRET")
})

const expectWebsitePassword = (expected: string) =>
  Effect.fnUntraced(function* (stack: Alchemy.Stack["Service"]): Effect.fn.Return<void, RenderError, State> {
    const website = stack.resources.Website
    assertDefined(website)
    const password = yield* readSecret(website.Props.env.TEST_ACCOUNT_PASSWORD)
    expect(password).toBe(expected)
  })

for (const { env, name, displayed } of [
  { env: {}, name: "workstation", displayed: mintedPassword },
  {
    env: R.singleton("CI", "true"),
    name: "workflow",
    displayed: "minted for this stage; not shown in a workflow's log"
  },
  {
    env: R.singleton("HIDE_TEST_ACCOUNT_PASSWORD", "true"),
    name: "explicit hide flag",
    displayed: "minted for this stage; not shown in this run. Deploy the stage again yourself to read it"
  }
]) {
  layer(declarationLayer({ stage: "test_ben", env }))(`test inventory with ${name}`, (it) => {
    it.effect(
      "sets the minted website password and renders the correct stack output",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        RenderError,
        Effect.Services<typeof inventoryForStage> | Alchemy.Stack | State
      > {
        const result = yield* inventoryForStage
        const stack = yield* Alchemy.Stack
        yield* expectWebsitePassword(mintedPassword)(stack)
        const shown = yield* Output.evaluate(result.testAccountPassword, upstream)
        expect(shown).toBe(displayed)
      })
    )
  })
}
