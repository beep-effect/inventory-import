/**
 * Evaluate the deploy programs against an in-memory resource registry using synthetic settings.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import { assertDefined, assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import type * as Config from "effect/Config"
import * as ConfigProvider from "effect/ConfigProvider"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import * as R from "effect/Record"
import * as Redacted from "effect/Redacted"
import * as Result from "effect/Result"
import * as Str from "effect/String"

import * as Cloudflare from "@alchemy.run/cloudflare"
import * as GitHub from "@alchemy.run/github"
import * as Alchemy from "alchemy"
import * as Output from "alchemy/Output"
import type { State } from "alchemy/State"

import { github } from "@beep/infra/GitHub"
import { InfraStage } from "@beep/infra/InfraStage"
import { inventory } from "@beep/infra/Inventory"

import ciWorkflow from "../../../.github/workflows/ci.yml?raw"

const collections = {
  kind: "ProviderCollection",
  get: () => undefined,
  providers: {}
} satisfies Cloudflare.Providers["Service"]

const randomProvider = Context.Service<Alchemy.Provider<Alchemy.Random>, { readonly Type: string }>()(
  Alchemy.Random.Type
)

const declarationLayer = ({ stage, env }: { readonly stage: string; readonly env: Readonly<Record<string, string>> }) =>
  Layer.mergeAll(
    Layer.succeed(Alchemy.Stage, stage),
    Layer.effect(
      Alchemy.Stack,
      Effect.sync(() => ({
        name: "offline-inventory",
        stage,
        resources: {},
        bindings: {},
        actions: {}
      }))
    ),
    Layer.succeed(Cloudflare.Providers, collections),
    Layer.succeed(GitHub.Providers, collections),
    Layer.mock(randomProvider, { Type: Alchemy.Random.Type }),
    Path.layer,
    ConfigProvider.layer(ConfigProvider.fromUnknown(env)),
    Alchemy.inMemoryState()
  )

const githubForStage = github.pipe(InfraStage.provided)
const declarations = githubForStage.pipe(Effect.andThen(Alchemy.Stack))

const repoSettings = {
  PRODUCTION_CLOUDFLARE_ACCOUNT_ID: "production-account",
  PREVIEW_CLOUDFLARE_ACCOUNT_ID: "preview-account",
  PREVIEW_CLOUDFLARE_API_TOKEN: "synthetic-preview-token",
  PRODUCTION_APPROVER: "release-reviewer",
  SIGN_UP: "invite@example.test",
  PREVIEW_TEST_ACCOUNT_PASSWORD: "synthetic-preview-password",
  PREVIEW_ACCESS: "  Ben@Example.test, qa@example.test "
}

const cacheSettings = {
  TURBO_CACHE_API: "https://cache.example.test",
  TURBO_CACHE_READ_TOKEN: "synthetic-read-token",
  TURBO_CACHE_WRITE_TOKEN: "synthetic-write-token"
}

const mintedPassword = "synthetic-minted-password"
const productionToken = "synthetic-production-token"
const upstream = {
  ProductionDeployToken: { value: Redacted.make(productionToken) },
  SignInSecret: { text: Redacted.make("synthetic-sign-in") },
  TestAccountPassword: { text: Redacted.make(mintedPassword) }
}

const readSecret = (value: unknown) =>
  Output.evaluate(value, upstream).pipe(
    Effect.map((resolved) => {
      assertTrue(Redacted.isRedacted(resolved))
      return Redacted.value(resolved)
    })
  )

const mainOnly = { customBranchPolicies: ["main"] }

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
    env: { ...repoSettings, ...cacheSettings, OPENROUTER_API_KEY: "synthetic-model-key" }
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
        ["CLOUDFLARE_API_TOKEN", "Production"],
        ["SIGN_UP", "Production"],
        ["OPENROUTER_API_KEY", "Production"],
        ["CLOUDFLARE_API_TOKEN", "Preview"],
        ["PREVIEW_TEST_ACCOUNT_PASSWORD", "Preview"],
        ["PREVIEW_ACCESS", "Preview"],
        ["CLOUDFLARE_API_TOKEN", "Staging"],
        ["PREVIEW_TEST_ACCOUNT_PASSWORD", "Staging"],
        ["TURBO_CACHE_READ_TOKEN", undefined],
        ["TURBO_CACHE_WRITE_TOKEN", "TurboCacheWrite"]
      ])
      const supplied = [
        ["ProductionCloudflareToken", productionToken],
        ["PreviewCloudflareToken", repoSettings.PREVIEW_CLOUDFLARE_API_TOKEN],
        ["StagingCloudflareToken", repoSettings.PREVIEW_CLOUDFLARE_API_TOKEN],
        ["ProductionModelKey", "synthetic-model-key"],
        ["ProductionSignUpList", repoSettings.SIGN_UP],
        ["PreviewAccess", repoSettings.PREVIEW_ACCESS],
        ["PreviewTestAccountPassword", repoSettings.PREVIEW_TEST_ACCOUNT_PASSWORD],
        ["StagingTestAccountPassword", repoSettings.PREVIEW_TEST_ACCOUNT_PASSWORD],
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
        ["CLOUDFLARE_ACCOUNT_ID", "Production", "production-account"],
        ["DEPLOY_WITHOUT_MODEL_KEY", "Production", "false"],
        ["CLOUDFLARE_ACCOUNT_ID", "Preview", "preview-account"],
        ["CLOUDFLARE_ACCOUNT_ID", "Staging", "preview-account"],
        ["TURBO_CACHE_API", undefined, cacheSettings.TURBO_CACHE_API],
        ["TURBO_CACHE_TEAM", undefined, "inventory"]
      ])
      const token = stack.resources.ProductionDeployToken
      assertDefined(token)
      expect(token.Props).toMatchObject({
        accountId: "production-account",
        policies: [
          { resources: { "com.cloudflare.api.account.production-account": "*" } },
          {
            resources: {
              "com.cloudflare.api.account.production-account": { "com.cloudflare.api.account.zone.*": "*" }
            }
          }
        ]
      })
      expect(resourceProps(stack, "Repository")).toMatchObject({ deleteBranchOnMerge: true })
    })
  )

  it.effect(
    "gives only the main-only cache environment its write token",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Config.ConfigError, Effect.Services<typeof declarations>> {
      const stack = yield* declarations
      expect(resourceProps(stack, "TurboCacheApi")).toMatchObject({
        name: "TURBO_CACHE_API",
        value: cacheSettings.TURBO_CACHE_API
      })
      expect(resourceProps(stack, "TurboCacheTeam")).toMatchObject({ name: "TURBO_CACHE_TEAM", value: "inventory" })
      expect(resourceProps(stack, "TurboCacheApi")).not.toHaveProperty("environment")
      expect(resourceProps(stack, "TurboCacheTeam")).not.toHaveProperty("environment")
      expect(resourceProps(stack, "TurboCacheReadToken")).not.toHaveProperty("environment")
      expect(resourceProps(stack, "TurboCacheWriteToken")).toMatchObject({
        environment: stack.resources.TurboCacheWrite
      })
      expect(resourceProps(stack, "TurboCacheWrite")).toMatchObject({
        name: "turbo-cache-write",
        deploymentBranchPolicy: mainOnly
      })
    })
  )

  it.effect(
    "requires the CI jobs on main and protects release tags and branches",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Config.ConfigError, Effect.Services<typeof declarations>> {
      const stack = yield* declarations
      const matched = Str.match(/^  check:\r?\n    name: ([^\r\n]+)[\s\S]*?^  proofs:\r?\n    name: ([^\r\n]+)/m)(
        ciWorkflow
      )
      assertTrue(O.isSome(matched), "ci.yml must name the check and proofs jobs")
      const [, checkName, proofsName] = matched.value
      expect([checkName, proofsName]).toEqual(["Check, test and build", "Proofs and search of the model"])
      expect(resourceProps(stack, "Main")).toMatchObject({
        target: "branch",
        enforcement: "active",
        conditions: { include: ["~DEFAULT_BRANCH"] },
        bypassActors: adminBypass,
        pullRequest: { requiredApprovingReviewCount: 0 },
        requiredStatusChecks: { checks: [{ context: checkName }, { context: proofsName }] },
        deletion: true,
        nonFastForward: true
      })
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
          ["PREVIEW_ACCESS", "Preview"],
          ["CLOUDFLARE_API_TOKEN", "Staging"],
          ["PREVIEW_TEST_ACCOUNT_PASSWORD", "Staging"]
        ])
        expect(A.filter(R.keys(stack.resources), Str.startsWith("TurboCache"))).toEqual([])
      })
    )
  }
)

layer(
  declarationLayer({
    stage: "prod",
    env: { ...repoSettings, OPENROUTER_API_KEY: "synthetic-model-key", DEPLOY_WITHOUT_MODEL_KEY: "true" }
  })
)("GitHub declarations with a model key and the flag", (it) => {
  it.effect(
    "still writes the key, and tells production it has one",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RenderError, Effect.Services<typeof declarations> | State> {
      const result = yield* githubForStage
      const stack = yield* Alchemy.Stack
      expect(result).toMatchObject({ modelKey: "written to production" })
      const key = stack.resources.ProductionModelKey
      assertDefined(key)
      const written = yield* readSecret(key.Props.value)
      expect(written).toBe("synthetic-model-key")
      expect(resourceProps(stack, "ProductionWithoutModelKey")).toMatchObject({ value: "false" })
    })
  )
})

const previewEmailList = "  Ben@Example.test, qa@example.test "
const sharedPassword = "synthetic-shared-password"
const inventoryForStage = inventory.pipe(InfraStage.provided)

const signUpList = "invite@example.test"

layer(declarationLayer({ stage: "prod", env: { OPENROUTER_API_KEY: "synthetic-model-key", SIGN_UP: signUpList } }))(
  "production inventory",
  (it) => {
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
        expect(resourceProps(stack, "Website")).toMatchObject({
          workersDev: false,
          domain: { name: "inventory.beep-effect.com", zoneName: "beep-effect.com" }
        })
        const env = websiteEnv(stack)
        const modelKey = yield* readSecret(env.OPENROUTER_API_KEY)
        expect(modelKey).toBe("synthetic-model-key")
        expect(env.SIGN_UP).toBe(signUpList)
        expect(env).not.toHaveProperty("TEST_ACCOUNT_PASSWORD")
        expect(result).toMatchObject({
          model: "a model answers",
          signUp: "the named emails",
          testAccountPassword: "none: this stage has no test account",
          opens: "for anyone; sign-in is the lock"
        })
      })
    )
  }
)

layer(declarationLayer({ stage: "prod", env: { DEPLOY_WITHOUT_MODEL_KEY: "true" } }))(
  "production inventory without a model key, on purpose",
  (it) => {
    it.effect(
      "hands the Worker no key and says the rules answer",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        RenderError,
        Effect.Services<typeof inventoryForStage> | Alchemy.Stack | State
      > {
        const result = yield* inventoryForStage
        const stack = yield* Alchemy.Stack
        expect(websiteEnv(stack)).not.toHaveProperty("OPENROUTER_API_KEY")
        expect(result).toMatchObject({ model: "the rules answer" })
      })
    )
  }
)

layer(
  declarationLayer({
    stage: "pr-42",
    env: {
      PREVIEW_ACCESS: previewEmailList,
      PREVIEW_TEST_ACCOUNT_PASSWORD: sharedPassword,
      OPENROUTER_API_KEY: "synthetic-model-key",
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
      const path = yield* Path.Path
      const seeds = path.resolve(import.meta.dirname, "../../../apps/inventory/seeds")
      expect(resourceProps(stack, "Database")).toMatchObject({
        importFiles: [path.join(seeds, "organizations.sql"), path.join(seeds, "accounts.sql")]
      })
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
      // A preview's plan names no key and no sign-up list: what the environment holds never reaches it.
      expect(websiteEnv(stack)).not.toHaveProperty("OPENROUTER_API_KEY")
      expect(websiteEnv(stack)).not.toHaveProperty("SIGN_UP")
      expect(result).toMatchObject({
        model: "the rules answer",
        signUp: "closed",
        opens: "for the named emails only, after Cloudflare Access",
        telemetry: "kept in Cloudflare"
      })
    })
  )
})

const collectorSettings = {
  TELEMETRY_COLLECTOR_URL: " https://otel.example.test/otlp/ ",
  TELEMETRY_COLLECTOR_AUTHORIZATION: "Basic a b"
}

layer(
  declarationLayer({ stage: "staging", env: { PREVIEW_TEST_ACCOUNT_PASSWORD: sharedPassword, ...collectorSettings } })
)("staging inventory with a collector", (it) => {
  it.effect(
    "sends Cloudflare's traces and logs and the Worker's own to the collector, with its header encoded",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      RenderError,
      Effect.Services<typeof inventoryForStage> | Alchemy.Stack | State
    > {
      const result = yield* inventoryForStage
      const stack = yield* Alchemy.Stack
      expect(resourceProps(stack, "TelemetryTraces")).toMatchObject({
        url: "https://otel.example.test/otlp/v1/traces",
        logpushDataset: "opentelemetry-traces"
      })
      expect(resourceProps(stack, "TelemetryLogs")).toMatchObject({
        url: "https://otel.example.test/otlp/v1/logs",
        logpushDataset: "opentelemetry-logs"
      })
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

layer(declarationLayer({ stage: "staging", env: { PREVIEW_TEST_ACCOUNT_PASSWORD: sharedPassword } }))(
  "staging inventory without a collector",
  (it) => {
    it.effect(
      "declares no destination and hands the Worker no collector",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        RenderError,
        Effect.Services<typeof inventoryForStage> | Alchemy.Stack | State
      > {
        const result = yield* inventoryForStage
        const stack = yield* Alchemy.Stack
        expect(A.filter(R.keys(stack.resources), Str.startsWith("Telemetry"))).toEqual([])
        expect(A.filter(R.keys(websiteEnv(stack)), Str.startsWith("OTEL_"))).toEqual([])
        expect(result).toMatchObject({ telemetry: "kept in Cloudflare" })
      })
    )
  }
)

type RenderError = Config.ConfigError | Output.InvalidReferenceError | Output.MissingSourceError

const websiteEnv = (stack: Alchemy.Stack["Service"]) => {
  const website = stack.resources.Website
  assertDefined(website)
  return website.Props.env
}

const expectWebsitePassword = (expected: string) =>
  Effect.fnUntraced(function* (stack: Alchemy.Stack["Service"]): Effect.fn.Return<void, RenderError, State> {
    const website = stack.resources.Website
    assertDefined(website)
    const password = yield* readSecret(website.Props.env.TEST_ACCOUNT_PASSWORD)
    expect(password).toBe(expected)
  })

for (const { env, name, displayed } of [
  { env: {}, name: "workstation", displayed: mintedPassword },
  { env: { CI: "true" }, name: "workflow", displayed: "minted for this stage; not shown in a workflow's log" },
  {
    env: { HIDE_TEST_ACCOUNT_PASSWORD: "true" },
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
