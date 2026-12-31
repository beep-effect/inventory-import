/**
 * Builds the deployment plan for a recognized stage. Production uses the live address and model key and has no
 * seeded accounts. Preview and test stages use Worker addresses, seeded accounts and closed sign-up.
 *
 * **Details**
 *
 * Staging rehearses a passing main build without the production model key. Only its own invitation list can open
 * sign-up. An unknown stage name stops deployment, including the default name used when the stage is omitted.
 *
 * decision: 2026-11-19-previews-use-a-separate-account
 *
 * decision: 2026-11-19-only-production-holds-a-model-key
 *
 * decision: 2026-11-19-production-signup-by-invitation
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { pipe } from "effect/Function"
import * as Hash from "effect/Hash"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { LiteralKit } from "@beep/schema/LiteralKit"

import {
  AccessEmails,
  AuthAccessPlan,
  AuthIntegrationPlan,
  CollectorAddress,
  PersonalPlan,
  PlanSource,
  PreviewPlan,
  ProductionPlan,
  StageKind,
  StageName,
  StagePlan,
  StagingPlan,
  TelemetrySource,
  TestPlan,
  VariableName,
  collectorEndpoints,
  previewAccessSource,
  previewAccessVariable,
  signUpVariable
} from "./Stage.schema.ts"
import { $I } from "./internal/identity.ts"

/**
 * Which seed files this database imports, in order
 *
 * **Details**
 *
 * During personal development the persistent stacks and the offline preview have no seed operator.
 * They link the accounts after both seed files have run. Ordinary disposable stacks use the signed-in seed.
 *
 * @category getters
 */
export const databaseSeedFiles = (input: {
  readonly plan: StagePlan
  readonly dev: boolean
  readonly kept: boolean
  readonly offlinePreview: boolean
}): ReadonlyArray<string> => {
  const files = A.map(input.plan.seeds, (seed) => `${seed}.sql`)
  return StagePlan.guards.Personal(input.plan) && input.dev && (input.kept || input.offlinePreview)
    ? A.append(files, "local-memberships.sql")
    : files
}

/**
 * The environment key holding the preview access list.
 *
 * @category constants
 */
export { previewAccessVariable } from "./Stage.schema.ts"

/**
 * The environment key controlling sign-up.
 *
 * @category constants
 */
export { signUpVariable } from "./Stage.schema.ts"

/**
 * Read the test-account password policy for a stage.
 *
 * @category getters
 */
export { testPasswordOf } from "./Stage.schema.ts"

/**
 * A stage name that is none of the six kinds
 *
 * **Details**
 *
 * The name matches none of the six named schemas in {@link StageName} or the additional `auth-access` literal.
 *
 * @see {@link UnknownStage.Encoded} for the error tag and rejected stage name
 * @category errors
 */
export class UnknownStage extends S.TaggedError<UnknownStage, { readonly brand: unique symbol }>($I.id("UnknownStage"))(
  "UnknownStage",
  { stage: S.String.pipe(S.annotateKey({ description: "The name that was given" })) },
  { description: "A stage name that is none of the six kinds" }
) {
  /** What to do about it. */
  override get message(): string {
    return `"${this.stage}" is not a stage of this app. Name one with --stage: prod, staging, auth-access, auth-integration, pr-<number>, test_<user> or dev_<user>.`
  }
}

export declare namespace UnknownStage {
  /**
   * The encoded form accepted by the `UnknownStage` schema, with `stage`.
   *
   * @see {@link UnknownStage} for the schema that checks the error tag and rejected stage name
   * @category models
   */
  export interface Encoded {
    readonly _tag: "UnknownStage"
    readonly stage: string
  }
}

/**
 * What kind of stage a name is, when it is one.
 *
 * **Example** (Recognizing a pull request stage and refusing an unknown name)
 *
 * ```ts
 * import * as Result from "effect/Result"
 * import { kindOf } from "@beep/infra/StagePlan"
 *
 * Result.getOrThrow(kindOf("pr-42")) // => "Preview"
 * const unknown = kindOf("live_ben")
 * Result.isFailure(unknown) // => true
 * ```
 *
 * @category converting
 */
export const kindOf = (stage: string): Result.Result<StageKind, UnknownStage> =>
  Result.fromOption(
    A.findFirst(StageKind.literals, (kind) => S.is(StagePlan.cases[kind].fields.stage)(stage)),
    () => UnknownStage.make({ stage })
  )

/**
 * The plan of a stage.
 *
 * **Example** (Choosing seed data and model access by stage)
 *
 * ```ts
 * import * as Result from "effect/Result"
 * import { planFor } from "@beep/infra/StagePlan"
 *
 * const prod = planFor("prod").pipe(Result.getOrThrow)
 * const preview = planFor("pr-42").pipe(Result.getOrThrow)
 * prod.seeds // => []
 * preview.seeds // => ["organizations", "accounts"]
 * prod.modelKey.from // => "Environment"
 * preview.modelKey.from // => "Nowhere"
 * ```
 *
 * @category constructors
 */
export const planFor = (stage: string): Result.Result<StagePlan, UnknownStage> =>
  Result.map(kindOf(stage), (kind): StagePlan =>
    StageKind.match(kind, {
      AuthAccess: () => AuthAccessPlan.make({}),
      AuthIntegration: () => AuthIntegrationPlan.make({}),
      Production: () => ProductionPlan.make({}),
      Preview: () => PreviewPlan.make({ stage }),
      Staging: () => StagingPlan.make({}),
      Test: () => TestPlan.make({ stage }),
      Personal: () => PersonalPlan.make({ stage })
    })
  )

/**
 * The variable a preview's deploy reads the previews' one test-account password from.
 *
 * @category constants
 */
export const previewPasswordVariable = "PREVIEW_TEST_ACCOUNT_PASSWORD"

/**
 * The password setting for staging's test accounts.
 *
 * @category constants
 */
export const stagingPasswordVariable = "STAGING_TEST_ACCOUNT_PASSWORD"

/**
 * Select the configured password and the operator-facing description for a stage with a supplied test password.
 *
 * @category getters
 */
export const givenPasswordSource = (stage: string) =>
  stage === "staging"
    ? { variable: stagingPasswordVariable, shown: "the staging password; never shown" }
    : { variable: previewPasswordVariable, shown: "the one every preview shares; never shown" }

/**
 * The stage the repository's stack names in a refusal about a setting every preview shares: it writes them for all
 * previews at once, so no one preview is meant.
 *
 * @category constants
 */
export const anyPreviewStage = "pr-<number>"

/**
 * Every preview, as the repository's stack writes their shared settings
 *
 * **Details**
 *
 * The stack uses {@link anyPreviewStage} to name every preview when it writes shared settings.
 *
 * @see {@link EveryPreview.Encoded} for the literal `pr-<number>` shared by all previews
 * @category models
 */
// literal-case: the shared preview stage name used to report deploy settings
export const EveryPreview = S.Literal(anyPreviewStage).pipe(
  $I.annotate("EveryPreview", {
    description: "Every preview, as the repository's stack writes their shared settings"
  })
)

export type EveryPreview = typeof EveryPreview.Type

export declare namespace EveryPreview {
  /**
   * The label for a setting shared by all numbered previews.
   *
   * @see {@link EveryPreview} for the schema that checks the literal `pr-<number>` shared by all previews
   * @category models
   */
  // literal-case: the shared preview stage name used to report deploy settings
  export type Encoded = "pr-<number>"
}

/**
 * One stage, or every preview at once
 *
 * **Details**
 *
 * A refusal names a single {@link StageName} or uses {@link EveryPreview} for a shared setting.
 *
 * @see {@link PreviewSettingStage.Encoded} for the individual stage names and the shared preview label
 * @category models
 */
export const PreviewSettingStage = S.Union([StageName, EveryPreview]).pipe(
  $I.annotate("PreviewSettingStage", { description: "One stage, or every preview at once" })
)

export type PreviewSettingStage = typeof PreviewSettingStage.Type

export declare namespace PreviewSettingStage {
  /**
   * The encoded form accepted by the `PreviewSettingStage` schema.
   *
   * @see {@link PreviewSettingStage} for the schema that checks the individual stage names and the shared preview label
   * @category models
   */
  export type Encoded = StageName.Encoded | EveryPreview.Encoded
}

/**
 * A preview deployed without the one password its test accounts take
 *
 * **Details**
 *
 * Carries the stage being deployed, which may be staging, and the variable that should hold the password. The message
 * points to `op.env.local` for staging or `op.env` for a preview.
 *
 * @see {@link MissingPreviewPassword.Encoded} for the error tag, stage and password variable name
 * @category errors
 */
export class MissingPreviewPassword extends S.TaggedError<MissingPreviewPassword, { readonly brand: unique symbol }>(
  $I.id("MissingPreviewPassword")
)(
  "MissingPreviewPassword",
  {
    stage: PreviewSettingStage.pipe(S.annotateKey({ description: "The stage being deployed" })),
    variable: VariableName.pipe(S.annotateKey({ description: "The variable that should hold the password" }))
  },
  {
    description: "A preview deployed without the one password its test accounts take"
  }
) {
  /** What is missing and where its reference is written. */
  override get message(): string {
    const staging = this.stage === "staging"
    const references = staging ? "packages/infra/env/op.env.local" : "packages/infra/env/op.env"
    return (
      `Stage "${this.stage}" has no password for its test accounts: ${this.variable} is not set, so nobody could ` +
      `sign in to this ${staging ? "stage" : "preview"}. Write the reference ` +
      `${this.variable}=op://<vault>/<item>/<field> in ${references} and deploy the repository's stack, ` +
      `which asks 1Password for it and gives the password to the ${staging ? "staging" : "preview"} ` +
      `environment as a secret.`
    )
  }
}

export declare namespace MissingPreviewPassword {
  /**
   * The encoded form accepted by the `MissingPreviewPassword` schema, with `stage`, `variable`.
   *
   * @see {@link MissingPreviewPassword} for the schema that checks the error tag, stage and password variable name
   * @category models
   */
  export interface Encoded {
    readonly _tag: "MissingPreviewPassword"
    readonly stage: PreviewSettingStage.Encoded
    readonly variable: VariableName.Encoded
  }
}

/**
 * The password a preview's test accounts take: the one it was given, or the deploy stops. None is ever minted for a
 * preview, because nothing could carry a minted one to its reviewer without printing it.
 *
 * **Example** (Refusing to start a preview without its test password)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import * as Result from "effect/Result"
 * import { givenTestPassword } from "@beep/infra/StagePlan"
 *
 * const decision = givenTestPassword({ stage: "pr-42", given: O.none() })
 * const reason = Result.isFailure(decision) ? decision.failure._tag : ""
 * reason // => "MissingPreviewPassword"
 * ```
 *
 * @category getters
 */
export const givenTestPassword = <Password>(input: {
  readonly stage: PreviewSettingStage
  readonly given: O.Option<Password>
}): Result.Result<Password, MissingPreviewPassword> =>
  Result.fromOption(input.given, () =>
    MissingPreviewPassword.make({
      stage: input.stage,
      variable: givenPasswordSource(input.stage).variable
    })
  )

/**
 * The settings `bun run dev` reads from the app's `.dev.vars` (documented in `.dev.vars.example`) for the site's and
 * the model's Workers: the model's key and choice, the scoring key, the team channel's bot token, the logs, sign-in's
 * switches and its Google, Microsoft and Discord credentials, the developer tools, telemetry and the offline import. The
 * stack decides which Worker is given each one. Not the sign-in secret, which the stack is given apart (`GivenSignInSecret`), and
 * not `BETTER_AUTH_URL` or `TEST_ACCOUNT_PASSWORD`, which the stack decides.
 *
 * @category constants
 */
export const localSettingNames = [
  "OPENROUTER_API_KEY",
  "AI_ENABLED",
  "AI_MODEL",
  "AI_FALLBACK_MODELS",
  "TYPESAFE_AI_API_KEY",
  "DISCORD_BOT_TOKEN",
  "LOG_LEVEL",
  "LOG_FORMAT",
  "PWNED_PASSWORD_CHECK",
  "TEST_ACCOUNTS",
  "SIGN_UP",
  "GOOGLE_CLIENT_ID",
  "GOOGLE_CLIENT_SECRET",
  "MICROSOFT_CLIENT_ID",
  "MICROSOFT_CLIENT_SECRET",
  "DISCORD_CLIENT_ID",
  "DISCORD_CLIENT_SECRET",
  "EFFECT_DEVTOOLS_URL",
  "OTEL_EXPORTER_OTLP_ENDPOINT",
  "OTEL_EXPORTER_OTLP_HEADERS",
  "TELEMETRY_TRACE_SAMPLING_RATE",
  "OTEL_SERVICE_NAME",
  "OFFLINE_IMPORT",
  "INVENTORY_FEED"
] as const

/**
 * The name a personal stage gives one of its Workers: fixed, so the Durable Objects' records `bun run dev` keeps on
 * disk, in folders named after the Worker, are found again on the next start. `-` for `_`, as Alchemy names a Worker;
 * a personal stage's name is lower case already (`PersonalStageName`).
 *
 * **Details**
 *
 * The name is also how one Worker finds another under `alchemy dev`: the site's `MODEL` binding is looked up by name in
 * Alchemy's one dev registry for the whole machine (`~/.local/state/alchemy/registry`), and the newest Worker of a
 * name takes it over. So a linked worktree (`linkedWorktree`, its folder's absolute path) adds a mark of its own: two
 * checkouts never share a name, and one checkout's site never sends its calls to another checkout's model, which
 * would read another database and another secret and refuse every call "NoSession". The primary clone keeps the
 * plain name, so the data its earlier starts kept is found again.
 *
 * **Example** (Naming a local model Worker for its stage)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { localWorkerName } from "@beep/infra/StagePlan"
 *
 * localWorkerName({ stage: "dev_ada", worker: "model", linkedWorktree: O.none() }) // => "inventory-model-dev-ada"
 * ```
 *
 * @category formatting
 */
export const localWorkerName = (input: {
  readonly stage: string
  readonly worker: string
  readonly linkedWorktree: O.Option<string>
}): string =>
  pipe(
    `inventory-${input.worker}-${input.stage}${O.match(input.linkedWorktree, {
      onNone: () => "",
      onSome: (folder) => `-${Math.abs(Hash.string(folder)).toString(36)}`
    })}`,
    Str.replaceAll("_", "-")
  )

/**
 * The repository's stack deployed without production's sign-up list
 *
 * **Details**
 *
 * The repository's stack deployed with no sign-up list for production. Stopped: writing none, or `closed` in its
 * place, would close production to everyone on a run again that only lost the line.
 *
 * @see {@link MissingSignUpList.Encoded} for the error tag and invitation list variable name
 * @category errors
 */
export class MissingSignUpList extends S.TaggedError<MissingSignUpList, { readonly brand: unique symbol }>(
  $I.id("MissingSignUpList")
)(
  "MissingSignUpList",
  { variable: VariableName.pipe(S.annotateKey({ description: "The variable that should hold the list" })) },
  {
    description: "The repository's stack deployed without production's sign-up list"
  }
) {
  /** What is missing and where its reference is written. */
  override get message(): string {
    return (
      `Production has no sign-up list: ${this.variable} is not set. Make a 1Password item whose field holds the ` +
      `emails that may open an account, separated by commas (or closed), write ` +
      `${this.variable}="op://<vault>/<item>/<field>" in packages/infra/env/op.env.local, and deploy the ` +
      `repository's stack again (bun run beep infra setup --staging).`
    )
  }
}

export declare namespace MissingSignUpList {
  /**
   * The encoded form accepted by the `MissingSignUpList` schema, with `variable`.
   *
   * @see {@link MissingSignUpList} for the schema that checks the error tag and invitation list variable name
   * @category models
   */
  export interface Encoded {
    readonly _tag: "MissingSignUpList"
    readonly variable: VariableName.Encoded
  }
}

/**
 * Production's sign-up list as the repository's stack writes it: the one it was given, or the deploy stops.
 *
 * **Example** (Detecting an unset production sign-up list)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import * as Result from "effect/Result"
 * import { givenSignUpList } from "@beep/infra/StagePlan"
 *
 * const decision = givenSignUpList(O.none())
 * const reason = Result.isFailure(decision) ? decision.failure._tag : ""
 * reason // => "MissingSignUpList"
 * ```
 *
 * @category getters
 */
export const givenSignUpList = <List>(given: O.Option<List>): Result.Result<List, MissingSignUpList> =>
  Result.fromOption(given, () => MissingSignUpList.make({ variable: signUpVariable }))

/**
 * Why a preview has no readable list of who may open it
 *
 * **Details**
 *
 * Why a preview has no list of who may open it: the variable is unset, or what it holds is no list of emails.
 *
 * @see {@link AccessRefusal.Encoded} for the `Unset` and `Unreadable` alternatives
 * @category models
 */
export const AccessRefusal = LiteralKit(["Unset", "Unreadable"]).pipe(
  $I.annotate("AccessRefusal", { description: "Why a preview has no readable list of who may open it" })
)

export type AccessRefusal = typeof AccessRefusal.Type

export declare namespace AccessRefusal {
  /**
   * `AccessRefusal` encodes as `"Unset"` or `"Unreadable"`.
   *
   * @see {@link AccessRefusal} for the schema that checks the `Unset` and `Unreadable` alternatives
   * @category models
   */
  export type Encoded = "Unset" | "Unreadable"
}

/**
 * A preview deployed without a readable list of the emails that may open it
 *
 * **Details**
 *
 * The {@link AccessRefusal} distinguishes a missing variable from an invalid email list. Deployment stops because
 * a preview without its gate would answer anyone with the shared test password.
 *
 * @see {@link MissingPreviewAccess.Encoded} for the error tag, stage, variable and reason
 * @category errors
 */
export class MissingPreviewAccess extends S.TaggedError<MissingPreviewAccess, { readonly brand: unique symbol }>(
  $I.id("MissingPreviewAccess")
)(
  "MissingPreviewAccess",
  {
    stage: PreviewSettingStage.pipe(S.annotateKey({ description: "The stage being deployed" })),
    variable: VariableName.pipe(S.annotateKey({ description: "The variable that should hold the emails" })),
    reason: AccessRefusal.pipe(
      S.annotateKey({ description: "Whether the variable was unset, or held something that is no list of emails" })
    )
  },
  {
    description: "A preview deployed without a readable list of the emails that may open it"
  }
) {
  override get message(): string {
    const what = AccessRefusal.match(this.reason, {
      Unset: () => `${this.variable} is not set`,
      Unreadable: () => `${this.variable} is not a list of emails separated by commas`
    })
    return (
      `Stage "${this.stage}" has no list of who may open it: ${what}, so the preview would answer anyone. Make a ` +
      `1Password item whose field holds the emails, separated by commas, write ` +
      `${this.variable}="op://<vault>/<item>/<field>" in packages/infra/env/op.env.local, and deploy the ` +
      `repository's stack (bun run beep infra setup --staging), which writes it to the preview environment as a secret`
    )
  }
}

export declare namespace MissingPreviewAccess {
  /**
   * The encoded form accepted by the `MissingPreviewAccess` schema, with `stage`, `variable`, `reason`.
   *
   * @see {@link MissingPreviewAccess} for the schema that checks the error tag, stage, variable and reason
   * @category models
   */
  export interface Encoded {
    readonly _tag: "MissingPreviewAccess"
    readonly stage: PreviewSettingStage.Encoded
    readonly variable: VariableName.Encoded
    readonly reason: AccessRefusal.Encoded
  }
}

/**
 * The emails a stage's Access policy lets in: none for a stage whose plan names no policy, and for a preview the
 * list it was given, or the reason the deploy stops. The message never repeats what was given.
 *
 * **Example** (Identifying an unset preview allowlist)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import * as Result from "effect/Result"
 * import { accessEmailsFor, planFor } from "@beep/infra/StagePlan"
 *
 * const preview = planFor("pr-42").pipe(Result.getOrThrow)
 * const decision = accessEmailsFor({ stage: "pr-42", source: preview.access, given: O.none() })
 * const missing = Result.isFailure(decision) ? decision.failure.variable : ""
 * missing // => "PREVIEW_ACCESS"
 * ```
 *
 * @category getters
 */
export const accessEmailsFor = (input: {
  readonly stage: PreviewSettingStage
  readonly source: StagePlan["access"]
  readonly given: O.Option<string>
}): Result.Result<O.Option<AccessEmails>, MissingPreviewAccess> =>
  PlanSource.match(input.source, {
    Nowhere: (): Result.Result<O.Option<AccessEmails>, MissingPreviewAccess> => Result.succeed(O.none()),
    Environment: ({ variable }) => {
      const stoppedError = (reason: AccessRefusal) =>
        MissingPreviewAccess.make({ stage: input.stage, variable, reason })
      return Result.fromOption(input.given, () => stoppedError("Unset")).pipe(
        Result.flatMap((text) => Result.fromOption(AccessEmails.decodeOption(text), () => stoppedError("Unreadable"))),
        Result.map(O.some)
      )
    }
  })

/**
 * The emails that may open a preview, as the repository's stack writes them to the `preview` environment: what it
 * was given, once it reads as a list of emails, or the reason it stops. Checked as a preview's deploy checks it
 * (`accessEmailsFor`), so a list that would stop every preview stops this one run instead.
 *
 * **Example** (Keeping an accepted preview list redacted)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import * as Result from "effect/Result"
 * import * as Redacted from "effect/Redacted"
 * import { givenPreviewAccess } from "@beep/infra/StagePlan"
 *
 * const given = Redacted.make("ben@example.test")
 * const approved = given.pipe(O.some, givenPreviewAccess, Result.getOrThrow)
 * approved === given // => true
 * ```
 *
 * @category getters
 */
export const givenPreviewAccess = (
  given: O.Option<Redacted.Redacted<string>>
): Result.Result<Redacted.Redacted<string>, MissingPreviewAccess> =>
  O.match(given, {
    onNone: () =>
      Result.fail(
        MissingPreviewAccess.make({ stage: anyPreviewStage, variable: previewAccessVariable, reason: "Unset" })
      ),
    onSome: (value) =>
      Result.map(
        accessEmailsFor({
          stage: anyPreviewStage,
          source: previewAccessSource,
          given: value.pipe(Redacted.value, O.some)
        }),
        () => value
      )
  })

/**
 * A collector address that is not an https address
 *
 * **Details**
 *
 * The setting failed the {@link CollectorAddress} check. Deployment stops before Cloudflare can reject the URL
 * or send traces to an unintended destination.
 *
 * @see {@link UnreadableCollector.Encoded} for the error tag, stage and collector variable name
 * @category errors
 */
export class UnreadableCollector extends S.TaggedError<UnreadableCollector, { readonly brand: unique symbol }>(
  $I.id("UnreadableCollector")
)(
  "UnreadableCollector",
  {
    stage: StageName.pipe(S.annotateKey({ description: "The stage being deployed" })),
    variable: VariableName.pipe(S.annotateKey({ description: "The variable that holds the address" }))
  },
  {
    description: "A collector address that is not an https address"
  }
) {
  override get message(): string {
    return (
      `Stage "${this.stage}" names a telemetry collector that cannot be used: ${this.variable} is not an https ` +
      `address without a query or sign-in details (for example https://otel.example.com/otlp). Correct the variable in the stage's ` +
      `environment, or remove it to send nothing.`
    )
  }
}

export declare namespace UnreadableCollector {
  /**
   * The encoded form accepted by the `UnreadableCollector` schema, with `stage`, `variable`.
   *
   * @see {@link UnreadableCollector} for the schema that checks the error tag, stage and collector variable name
   * @category models
   */
  export interface Encoded {
    readonly _tag: "UnreadableCollector"
    readonly stage: StageName.Encoded
    readonly variable: VariableName.Encoded
  }
}

/**
 * Where a stage's telemetry goes: nowhere for a stage whose plan names no collector, nowhere when the address is
 * unset, and otherwise the collector with the header it asks for, when one is given. Cloudflare sends the site's own
 * traces and logs to its two OTLP paths (`traces`, `logs`); the model's Worker sends its own spans, logs and metrics to
 * the same collector from its base address (`collector`). Each exporter adds its signal’s path.
 *
 * **Details**
 *
 * decision: 2026-11-26-model-worker-uses-the-stage-collector
 *
 * **Example** (Building the traces endpoint from the staging collector)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import * as Result from "effect/Result"
 * import { planFor, telemetryFor } from "@beep/infra/StagePlan"
 *
 * const staging = planFor("staging").pipe(Result.getOrThrow)
 * const settings = telemetryFor({
 *   stage: "staging", source: staging.telemetry, address: O.some("https://otel.example.test/"), authorization: O.none()
 * }).pipe(Result.getOrThrow, O.getOrThrow)
 * settings.traces // => "https://otel.example.test/v1/traces"
 * ```
 *
 * @category getters
 */
export const telemetryFor = <Secret>(input: {
  readonly stage: StageName
  readonly source: StagePlan["telemetry"]
  readonly address: O.Option<string>
  readonly authorization: O.Option<Secret>
}): Result.Result<
  O.Option<{
    readonly collector: string
    readonly traces: string
    readonly logs: string
    readonly authorization: O.Option<Secret>
  }>,
  UnreadableCollector
> =>
  TelemetrySource.match(input.source, {
    Nowhere: () => Result.succeed(O.none()),
    Collector: ({ address: variable }) =>
      O.match(input.address, {
        onNone: () => Result.succeed(O.none()),
        onSome: (given) =>
          CollectorAddress.decodeOption(given).pipe(
            Result.fromOption(() => UnreadableCollector.make({ stage: input.stage, variable })),
            Result.map((address) =>
              O.some({ collector: address, ...collectorEndpoints(address), authorization: input.authorization })
            )
          )
      })
  })

/**
 * Derives the model Worker’s exporter settings from the site’s telemetry destination. A configured destination
 * supplies the collector base address and optional header. An absent destination leaves the exporter disabled.
 *
 * **Details**
 *
 * decision: 2026-11-26-model-worker-uses-the-stage-collector
 *
 * **Example** (Sharing the base collector address with the model worker)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { modelCollectorFor } from "@beep/infra/StagePlan"
 *
 * const collector = "https://otel.example.test"
 * const destination = O.some({ collector, authorization: O.none() })
 * modelCollectorFor(destination) // => O.some({ url: collector, authorization: O.none() })
 * modelCollectorFor(O.none()) // => O.none()
 * ```
 *
 * @category getters
 */
export const modelCollectorFor = <Secret>(
  sendsTo: O.Option<{ readonly collector: string; readonly authorization: O.Option<Secret> }>
): O.Option<{ readonly url: string; readonly authorization: O.Option<Secret> }> =>
  O.map(sendsTo, ({ collector, authorization }) => ({ url: collector, authorization }))

/**
 * Names the account-owned credential used for preview deploys. The repository stack reads it from
 * 1Password and publishes it as a preview environment secret.
 *
 * @category constants
 */
export const previewTokenVariable = "PREVIEW_CLOUDFLARE_API_TOKEN"

/**
 * The variable of the Cloudflare Access service token's id that lets agents open a preview beside the emails of
 * `PREVIEW_ACCESS`. The repository's stack writes it to the `preview` environment when 1Password holds it; a preview's
 * deploy gives its Access application a second policy for that token. Its client id and secret stay in 1Password.
 *
 * @category constants
 */
export const previewAgentTokenVariable = "PREVIEW_AGENT_TOKEN_ID"

/**
 * The variable of the previews' Cloudflare account id, kept beside that token.
 *
 * @category constants
 */
export const previewAccountVariable = "PREVIEW_CLOUDFLARE_ACCOUNT_ID"

/**
 * The repository's stack deployed without the Cloudflare token previews deploy with
 *
 * **Details**
 *
 * The repository's stack was deployed without the token the previews' jobs deploy with.
 *
 * @see {@link MissingPreviewToken.Encoded} for the error tag and token variable name
 * @category errors
 */
export class MissingPreviewToken extends S.TaggedError<MissingPreviewToken, { readonly brand: unique symbol }>(
  $I.id("MissingPreviewToken")
)(
  "MissingPreviewToken",
  { variable: VariableName.pipe(S.annotateKey({ description: "The variable that should hold the token" })) },
  {
    description: "The repository's stack deployed without the Cloudflare token previews deploy with"
  }
) {
  /** What is missing and where its reference is written. */
  override get message(): string {
    return (
      `The repository's stack has no Cloudflare token for previews: ${this.variable} is not set, so no ` +
      `pull request could get a preview. Write the references ` +
      `${this.variable}="op://<vault>/<item>/<field>" and ${previewAccountVariable}="op://<vault>/<item>/<field>" ` +
      `in packages/infra/env/op.env.local (git ignores it) and deploy the stack again; it asks 1Password for both. ` +
      `If they are written there already, one of three things kept 1Password's answer out: CI is set in your shell ` +
      `(the stack then asks 1Password for nothing, as in a workflow: unset it), the 1Password field is empty, or ` +
      `${this.variable} is exported empty in your shell (an empty one is used before 1Password's answer: unset it).`
    )
  }
}

export declare namespace MissingPreviewToken {
  /**
   * The encoded form accepted by the `MissingPreviewToken` schema, with `variable`.
   *
   * @see {@link MissingPreviewToken} for the schema that checks the error tag and token variable name
   * @category models
   */
  export interface Encoded {
    readonly _tag: "MissingPreviewToken"
    readonly variable: VariableName.Encoded
  }
}

/**
 * The token the previews' jobs deploy with: the one the owner gave, or the stack stops. None is minted,
 * because the login this stack is deployed with does not reach the previews' account.
 *
 * **Example** (Refusing a preview without its deployment token)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import * as Result from "effect/Result"
 * import { givenPreviewToken } from "@beep/infra/StagePlan"
 *
 * const decision = givenPreviewToken(O.none())
 * const reason = Result.isFailure(decision) ? decision.failure._tag : ""
 * reason // => "MissingPreviewToken"
 * ```
 *
 * @category getters
 */
export const givenPreviewToken = <Token>(given: O.Option<Token>): Result.Result<Token, MissingPreviewToken> =>
  Result.fromOption(given, () => MissingPreviewToken.make({ variable: previewTokenVariable }))

/**
 * The variable that deploys a stage without its model key on purpose, when set to `true`.
 *
 * @category constants
 */
export const withoutModelKeyFlag = "DEPLOY_WITHOUT_MODEL_KEY"

/**
 * A stage whose plan names a model key, deployed with none and without the flag that means it
 *
 * **Details**
 *
 * A stage whose plan names a model key was deployed with none, and nobody said that was meant.
 *
 * @see {@link MissingModelKey.Encoded} for the error tag, stage and model key variable name
 * @category errors
 */
export class MissingModelKey extends S.TaggedError<MissingModelKey, { readonly brand: unique symbol }>(
  $I.id("MissingModelKey")
)(
  "MissingModelKey",
  {
    stage: StageName.pipe(S.annotateKey({ description: "The stage being deployed" })),
    variable: VariableName.pipe(S.annotateKey({ description: "The variable that should hold the key" }))
  },
  {
    description: "A stage whose plan names a model key, deployed with none and without the flag that means it"
  }
) {
  /** What is missing, where it is written, and the way to deploy without it on purpose. */
  override get message(): string {
    return (
      `Stage "${this.stage}" has no model key: ${this.variable} is not set, so every model feature would be answered ` +
      `by rules. Write the reference ${this.variable}=op://<vault>/<item>/<field> in packages/infra/env/op.env and ` +
      `deploy the repository's stack, which asks 1Password for it and gives the key to the production environment. ` +
      `To deploy without a model on purpose, set ${withoutModelKeyFlag}=true.`
    )
  }
}

export declare namespace MissingModelKey {
  /**
   * The encoded form accepted by the `MissingModelKey` schema, with `stage`, `variable`.
   *
   * @see {@link MissingModelKey} for the schema that checks the error tag, stage and model key variable name
   * @category models
   */
  export interface Encoded {
    readonly _tag: "MissingModelKey"
    readonly stage: StageName.Encoded
    readonly variable: VariableName.Encoded
  }
}

/**
 * The model key a stage is deployed with. A stage whose plan names none gets none, whatever the environment holds.
 * A stage whose plan names one stops without it (decision "infra, a missing model key"): a mistyped name would
 * otherwise show only as "answered by rules". The flag deploys without one on purpose.
 *
 * **Example** (Requiring a production model key and ignoring it for previews)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import * as Result from "effect/Result"
 * import { modelKeyFor, planFor } from "@beep/infra/StagePlan"
 *
 * const production = planFor("prod").pipe(Result.getOrThrow)
 * const missing = modelKeyFor({ stage: "prod", source: production.modelKey, key: O.none(), withoutOnPurpose: false })
 * const reason = Result.isFailure(missing) ? missing.failure._tag : ""
 * reason // => "MissingModelKey"
 * const preview = planFor("pr-42").pipe(Result.getOrThrow)
 * const unused = modelKeyFor({ stage: "pr-42", source: preview.modelKey, key: O.some("unused"), withoutOnPurpose: false })
 * unused // => Result.succeed(O.none())
 * ```
 *
 * @category getters
 */
export const modelKeyFor = <Key>(input: {
  readonly stage: StageName
  readonly source: PlanSource
  readonly key: O.Option<Key>
  readonly withoutOnPurpose: boolean
}): Result.Result<O.Option<Key>, MissingModelKey> =>
  PlanSource.match(input.source, {
    Nowhere: (): Result.Result<O.Option<Key>, MissingModelKey> => Result.succeed(O.none()),
    Environment: ({ variable }) =>
      O.isSome(input.key) || input.withoutOnPurpose
        ? Result.succeed(input.key)
        : Result.fail(MissingModelKey.make({ stage: input.stage, variable }))
  })
