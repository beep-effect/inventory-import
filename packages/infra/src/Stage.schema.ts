/**
 * What one stage of the app is: its name, its kind, the address it answers at, the seed data it gets, where its
 * model key and its sign-up list come from. A plan holds names and references, never a secret's value.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Str from "effect/String"
import * as Tuple from "effect/Tuple"

import { Email } from "@beep/schema/Email"
import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "./internal/identity.ts"

/**
 * Production's stage name: prod
 *
 * **Details**
 *
 * The name of production's stage: `prod`, and no other.
 *
 * @see {@link ProductionStageName.Encoded} for the `"prod"` input for ProductionStageName
 * @category models
 */
// literal-case: the stage name people supply to Alchemy's --stage option
export const ProductionStageName = S.Literal("prod").pipe(
  $I.annotate("ProductionStageName", { description: "Production's stage name: prod" })
)

export type ProductionStageName = typeof ProductionStageName.Type

export declare namespace ProductionStageName {
  /**
   * The production stage name accepted by Alchemy.
   *
   * @see {@link ProductionStageName} for the schema that checks the `"prod"` input for ProductionStageName
   * @category models
   */
  // literal-case: the stage name people supply to Alchemy's --stage option
  export type Encoded = "prod"
}

/**
 * Staging's stage name: staging
 *
 * @see {@link StagingStageName.Encoded} for the `"staging"` input for StagingStageName
 * @category models
 */
// literal-case: the stage name people supply to Alchemy's --stage option
export const StagingStageName = S.Literal("staging").pipe(
  $I.annotate("StagingStageName", { description: "Staging's stage name: staging" }),
  withStatics((schema) => ({
    is: S.is(schema)
  }))
)

export type StagingStageName = typeof StagingStageName.Type

export declare namespace StagingStageName {
  /**
   * The shared staging name accepted by Alchemy.
   *
   * @see {@link StagingStageName} for the schema that checks the `"staging"` input for StagingStageName
   * @category models
   */
  // literal-case: the stage name people supply to Alchemy's --stage option
  export type Encoded = "staging"
}

/**
 * The isolated authentication trial.
 *
 * @see {@link AuthIntegrationStageName.Encoded} for the `"auth-integration"` input for AuthIntegrationStageName
 * @category models
 */
// literal-case: the stage name people supply to Alchemy's --stage option
export const AuthIntegrationStageName = S.Literal("auth-integration").pipe(
  $I.annotate("AuthIntegrationStageName", { description: "The isolated authentication trial." }),
  withStatics((schema) => ({
    is: S.is(schema)
  }))
)

export type AuthIntegrationStageName = typeof AuthIntegrationStageName.Type

export declare namespace AuthIntegrationStageName {
  /**
   * The stage name passed to Alchemy.
   *
   * @see {@link AuthIntegrationStageName} for the schema that checks the `"auth-integration"` input for AuthIntegrationStageName
   * @category models
   */
  // literal-case: the stage name people supply to Alchemy's --stage option
  export type Encoded = "auth-integration"
}

/**
 * A preview's stage name: pr- and the pull request's number
 *
 * **Details**
 *
 * The name of a pull request's preview: `pr-` and the pull request's number.
 *
 * @see {@link PreviewStageName.Encoded} for the preview stage name supplied as a string
 * @category models
 */
export const PreviewStageName = S.String.check(S.isPattern(/^pr-[1-9][0-9]{0,8}$/)).pipe(
  $I.annotate("PreviewStageName", { description: "A preview's stage name: pr- and the pull request's number" })
)

export type PreviewStageName = typeof PreviewStageName.Type

export declare namespace PreviewStageName {
  /**
   * The encoded form accepted by the `PreviewStageName` schema.
   *
   * @see {@link PreviewStageName} for the schema that checks the preview stage name supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * The pull request number encoded in a preview stage name
 *
 * @see {@link PreviewIssueNumber.Encoded} for the stage name it is read from
 * @category models
 */
export const PreviewIssueNumber = PreviewStageName.pipe(
  S.decodeTo(
    S.NumberFromString.check(S.isInt(), S.isBetween({ minimum: 1, maximum: 999_999_999 })),
    SchemaTransformation.transform({
      decode: Str.slice("pr-".length),
      encode: (digits: string) => `pr-${digits}`
    })
  ),
  $I.annotate("PreviewIssueNumber", { description: "The pull request number encoded in a preview stage name" }),
  withStatics((schema) => ({ decodeEffect: S.decodeEffect(schema), decodeOption: S.decodeOption(schema) }))
)

export type PreviewIssueNumber = typeof PreviewIssueNumber.Type

export declare namespace PreviewIssueNumber {
  /**
   * The preview stage name that identifies the pull request
   *
   * @see {@link PreviewIssueNumber} for the number read from it
   * @category models
   */
  export type Encoded = PreviewStageName.Encoded
}

/**
 * A test stage's name: test_ and its owner's user name
 *
 * **Details**
 *
 * The name of a test stage, deployed by hand: `test_` and its owner's user name.
 *
 * @see {@link TestStageName.Encoded} for the test stage name supplied as a string
 * @category models
 */
export const TestStageName = S.String.check(S.isPattern(/^test_[a-z0-9][-_a-z0-9]{0,40}$/)).pipe(
  $I.annotate("TestStageName", { description: "A test stage's name: test_ and its owner's user name" })
)

export type TestStageName = typeof TestStageName.Type

export declare namespace TestStageName {
  /**
   * The encoded form accepted by the `TestStageName` schema.
   *
   * @see {@link TestStageName} for the schema that checks the test stage name supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * A personal stage's name: dev_ and the user name
 *
 * **Details**
 *
 * The name of a personal stage, one developer's machine: `dev_` and the user name.
 *
 * @see {@link PersonalStageName.Encoded} for the personal stage name supplied as a string
 * @category models
 */
export const PersonalStageName = S.String.check(S.isPattern(/^dev_[a-z0-9][-_a-z0-9]{0,40}$/)).pipe(
  $I.annotate("PersonalStageName", { description: "A personal stage's name: dev_ and the user name" })
)

export type PersonalStageName = typeof PersonalStageName.Type

export declare namespace PersonalStageName {
  /**
   * The encoded form accepted by the `PersonalStageName` schema.
   *
   * @see {@link PersonalStageName} for the schema that checks the personal stage name supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * A stage's name: one of the app's six kinds of stage
 *
 * **Details**
 *
 * The six named schemas cover `prod` ({@link ProductionStageName}), `staging` ({@link StagingStageName}),
 * `auth-integration` ({@link AuthIntegrationStageName}), `pr-<number>` ({@link PreviewStageName}),
 * `test_<user>` ({@link TestStageName}) and `dev_<user>` ({@link PersonalStageName}).
 * The union also accepts the literal `auth-access` for the hosted access trial, giving seven alternatives in all.
 *
 * Alchemy accepts lowercase letters, digits, hyphens and underscores. The app rejects other names, including
 * `live_<user>`, the default for a deploy without `--stage`.
 *
 * @see {@link StageName.Encoded} for the seven accepted stage name forms
 * @category models
 */
export const StageName = S.Union([
  ProductionStageName,
  StagingStageName,
  AuthIntegrationStageName,
  // literal-case: the hosted access trial stage name
  S.Literal("auth-access"),
  PreviewStageName,
  TestStageName,
  PersonalStageName
]).pipe($I.annotate("StageName", { description: "A stage's name: one of the app's six kinds of stage" }))

export type StageName = typeof StageName.Type

export declare namespace StageName {
  /**
   * The encoded form accepted by the `StageName` schema.
   *
   * @see {@link StageName} for the schema that distinguishes the cases including `ProductionStageName.Encoded` and `StagingStageName.Encoded`
   * @category models
   */
  export type Encoded =
    | ProductionStageName.Encoded
    | StagingStageName.Encoded
    | AuthIntegrationStageName.Encoded
    // literal-case: the hosted access trial stage name
    | "auth-access"
    | PreviewStageName.Encoded
    | TestStageName.Encoded
    | PersonalStageName.Encoded
}

/**
 * A host name, lower case, without scheme or path
 *
 * **Details**
 *
 * A host name such as `inventory.beep-effect.com`.
 *
 * @see {@link Hostname.Encoded} for the hostname supplied as a string
 * @category models
 */
export const Hostname = S.String.check(S.isMaxLength(253), S.isPattern(/^([a-z0-9-]{1,63}\.)+[a-z]{2,63}$/)).pipe(
  $I.annotate("Hostname", { description: "A host name, lower case, without scheme or path" })
)

export type Hostname = typeof Hostname.Type

export declare namespace Hostname {
  /**
   * The encoded form accepted by the `Hostname` schema.
   *
   * @see {@link Hostname} for the schema that checks the hostname supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * An environment variable's name, upper case
 *
 * **Details**
 *
 * The name of an environment variable, as a deploy reads one.
 *
 * @see {@link VariableName.Encoded} for the variable name supplied as a string
 * @category models
 */
export const VariableName = S.String.check(S.isMaxLength(64), S.isPattern(/^[A-Z][A-Z0-9_]*$/)).pipe(
  $I.annotate("VariableName", { description: "An environment variable's name, upper case" })
)

export type VariableName = typeof VariableName.Type

export declare namespace VariableName {
  /**
   * The encoded form accepted by the `VariableName` schema.
   *
   * @see {@link VariableName} for the schema that checks the variable name supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * What a stage is for
 *
 * **Details**
 *
 * What a stage is for. Personal is one developer's machine; test is the deploy test's own copy; preview is a pull
 * request's; staging is main's head, deployed when its check passed (an older commit's check never puts it back);
 * production is the one people use. AuthIntegration holds the separate provider trial; AuthAccess holds the hosted access trial.
 *
 * @see {@link StageKind.Encoded} for the input alternatives including `"Personal"` and `"Test"`
 * @category models
 */
export const StageKind = LiteralKit([
  "Personal",
  "Test",
  "Preview",
  "Staging",
  "AuthIntegration",
  "AuthAccess",
  "Production"
]).pipe($I.annotate("StageKind", { description: "What a stage is for" }))

export type StageKind = typeof StageKind.Type

export declare namespace StageKind {
  /**
   * The encoded form accepted by the `StageKind` schema.
   *
   * @see {@link StageKind} for the schema that distinguishes the cases including `"Personal"` and `"Test"`
   * @category models
   */
  export type Encoded = "Personal" | "Test" | "Preview" | "Staging" | "AuthIntegration" | "AuthAccess" | "Production"
}

/**
 * A seed file: the two test organizations, or the test accounts
 *
 * **Details**
 *
 * A file of seed rows under the app's `seeds/` folder. Production never gets one.
 *
 * @see {@link Seed.Encoded} for the input alternatives `"organizations"` and `"accounts"`
 * @category models
 */
// literal-case: these members name SQL files in the seed directory
export const Seed = LiteralKit(["organizations", "accounts"]).pipe(
  $I.annotate("Seed", { description: "A seed file: the two test organizations, or the test accounts" })
)

export type Seed = typeof Seed.Type

export declare namespace Seed {
  /**
   * The dataset name used to select seed SQL.
   *
   * @see {@link Seed} for the schema that distinguishes the cases `"organizations"` and `"accounts"`
   * @category models
   */
  // literal-case: these members name SQL files in the seed directory
  export type Encoded = "organizations" | "accounts"
}

/**
 * Where a stage's test accounts get their password
 *
 * **Details**
 *
 * Where a stage's test accounts get their password. `None`: the stage has no test account, or runs on a developer's
 * machine with the password written in the repository. `Minted`: the stack makes one for the stage. `Given`: the
 * deploy is handed one, the same for every preview.
 *
 * @see {@link TestPassword.Encoded} for the input alternatives including `"None"` and `"Minted"`
 * @category models
 */
export const TestPassword = LiteralKit(["None", "Minted", "Given"]).pipe(
  $I.annotate("TestPassword", { description: "Where a stage's test accounts get their password" })
)

export type TestPassword = typeof TestPassword.Type

export declare namespace TestPassword {
  /**
   * `TestPassword` encodes as `"None"`, `"Minted"`, or `"Given"`.
   *
   * @see {@link TestPassword} for the schema that distinguishes the cases including `"None"` and `"Minted"`
   * @category models
   */
  export type Encoded = "None" | "Minted" | "Given"
}

/**
 * The Worker's own workers.dev address
 *
 * **Details**
 *
 * The stage answers at the address Cloudflare gives every Worker, on `workers.dev`.
 *
 * @see {@link OnWorkersDev.Encoded} for the `at` field
 * @category models
 */
export class OnWorkersDev extends S.Opaque<OnWorkersDev, { readonly brand: unique symbol }>()(
  S.Struct({ at: S.tag("WorkersDev") }).pipe(
    $I.annotate("OnWorkersDev", { description: "The Worker's own workers.dev address" })
  )
) {}

export declare namespace OnWorkersDev {
  /**
   * The encoded form accepted by the `OnWorkersDev` schema, with `at`.
   *
   * @see {@link OnWorkersDev} for the schema that checks the `at` field
   * @category models
   */
  export interface Encoded {
    readonly at: "WorkersDev"
  }
}

/**
 * A host name on an existing zone
 *
 * **Details**
 *
 * The stage answers at a host name on a zone the account already holds; the zone is looked up, never managed.
 *
 * @see {@link OnHostname.Encoded} for fields such as `at` and `hostname`
 * @category models
 */
export class OnHostname extends S.Opaque<OnHostname, { readonly brand: unique symbol }>()(
  S.Struct({
    at: S.tag("Hostname"),
    hostname: Hostname.pipe(S.annotateKey({ description: "The address people open" })),
    zone: Hostname.pipe(S.annotateKey({ description: "The zone the host name is on" }))
  }).pipe($I.annotate("OnHostname", { description: "A host name on an existing zone" }))
) {}

export declare namespace OnHostname {
  /**
   * The encoded form accepted by the `OnHostname` schema, with `at`, `hostname`, `zone`.
   *
   * @see {@link OnHostname} for the schema that checks fields such as `at` and `hostname`
   * @category models
   */
  export interface Encoded {
    readonly at: "Hostname"
    readonly hostname: Hostname.Encoded
    readonly zone: Hostname.Encoded
  }
}

/**
 * The trial hostname on the configured integration zone.
 *
 * @see {@link IntegrationHostname.Encoded} for the `at` field
 * @category models
 */
export class IntegrationHostname extends S.Opaque<IntegrationHostname, { readonly brand: unique symbol }>()(
  S.Struct({ at: S.tag("IntegrationHostname") }).pipe(
    $I.annotate("IntegrationHostname", { description: "The trial hostname on the configured integration zone." })
  )
) {}

export declare namespace IntegrationHostname {
  /**
   * The address policy recorded in the plan.
   *
   * @see {@link IntegrationHostname} for the schema that checks the `at` field
   * @category models
   */
  export interface Encoded {
    readonly at: "IntegrationHostname"
  }
}

/**
 * Where a stage answers
 *
 * @see {@link StageAddress.Encoded} for the input alternatives including `OnWorkersDev.Encoded` and `OnHostname.Encoded`
 * @category models
 */
export const StageAddress = LiteralKit(["WorkersDev", "Hostname", "IntegrationHostname"])
  .mapMembers(() => Tuple.make(OnWorkersDev, OnHostname, IntegrationHostname))
  .pipe(S.toTaggedUnion("at"), $I.annotate("StageAddress", { description: "Where a stage answers" }))

export type StageAddress = typeof StageAddress.Type

export declare namespace StageAddress {
  /**
   * The encoded form accepted by the `StageAddress` schema.
   *
   * @see {@link StageAddress} for the schema that distinguishes the cases including `OnWorkersDev.Encoded` and `OnHostname.Encoded`
   * @category models
   */
  export type Encoded = OnWorkersDev.Encoded | OnHostname.Encoded | IntegrationHostname.Encoded
}

/**
 * No value: the app's default holds
 *
 * **Details**
 *
 * The stage has no such value: the app's own default holds (the rules answer; sign-up is closed).
 *
 * @see {@link NotGiven.Encoded} for the `from` field
 * @category models
 */
export class NotGiven extends S.Opaque<NotGiven, { readonly brand: unique symbol }>()(
  S.Struct({ from: S.tag("Nowhere") }).pipe(
    $I.annotate("NotGiven", { description: "No value: the app's default holds" })
  )
) {}

export declare namespace NotGiven {
  /**
   * The encoded form accepted by the `NotGiven` schema, with `from`.
   *
   * @see {@link NotGiven} for the schema that checks the `from` field
   * @category models
   */
  export interface Encoded {
    readonly from: "Nowhere"
  }
}

/** Production's own address: the real host name on its zone, and no other. */
class ProductionAddress extends S.Opaque<ProductionAddress, { readonly brand: unique symbol }>()(
  S.Struct({
    at: S.tag("Hostname"),
    // literal-case: the deployed DNS name
    hostname: S.tag("inventory.beep-effect.com").pipe(S.annotateKey({ description: "The address people open" })),
    // literal-case: the deployed DNS name
    zone: S.tag("beep-effect.com").pipe(S.annotateKey({ description: "The zone the host name is on" }))
  }).pipe($I.annotate("ProductionAddress", { description: "Production's host name on its zone" }))
) {}

type DeployVariable<Name extends string> = S.withConstructorDefault<
  S.Struct<{
    readonly from: S.tag<"Environment">
    readonly variable: S.tag<Name>
  }>
>

/** A variable of the deploying process that a stage reads at deploy, named once here. */
const fromVariable: {
  (description: string): <const Name extends string>(variable: Name) => DeployVariable<Name>
  <const Name extends string>(variable: Name, description: string): DeployVariable<Name>
} = dual(2, <const Name extends string>(variable: Name, description: string): DeployVariable<Name> =>
  S.Struct({ from: S.tag("Environment"), variable: S.tag(variable) }).pipe(
    (source) => source.pipe(S.withConstructorDefault(Effect.sync(() => source.make({})))),
    S.annotateKey({ description })
  )
)

/**
 * Names the production sign-up setting. It accepts comma-separated email addresses, `closed` or `open`. Only the
 * production plan reads this list from 1Password, so a staging deployment cannot inherit it.
 *
 * **Details**
 *
 * decision: 2026-11-26-repository-stack-writes-access-lists
 *
 * @category constants
 */
export const signUpVariable = "SIGN_UP"

/**
 * Names the variable that says where staging keeps Better Auth's tables at deploy. Unset, D1.
 *
 * **Details**
 *
 * Read only by staging's plan. The protected staging environment holds it once the store moves, so a deploy from
 * GitHub keeps the phase a deploy from a workstation chose.
 *
 * @category constants
 */
export const stagingAuthStoreVariable = "STAGING_AUTH_STORE"

/**
 * Where staging keeps Better Auth's tables
 *
 * **Details**
 *
 * `D1`: as every ordinary stage, no PostgreSQL declared. `Standby`: the Neon branch and its Hyperdrive are declared
 * and protected, and both Workers stay on D1, so the tables can be copied and read back. `Postgres`: both Workers
 * also bind the Hyperdrive as `AUTH_DATABASE`, and Better Auth reads and writes there. A rollback deploys `Standby`
 * again; the store stays, protected.
 *
 * @see {@link StagingAuthStore.Encoded} for the accepted staging auth store values
 * @category models
 */
export const StagingAuthStore = LiteralKit(["D1", "Standby", "Postgres"]).pipe(
  $I.annotate("StagingAuthStore", { description: "Where staging keeps Better Auth's tables" })
)

export type StagingAuthStore = typeof StagingAuthStore.Type

export declare namespace StagingAuthStore {
  /**
   * The phase as the deploy variable holds it.
   *
   * @see {@link StagingAuthStore} for the schema that checks the accepted staging auth store values
   * @category models
   */
  export type Encoded = StagingAuthStore
}

/**
 * Names the preview environment secret that lists the emails allowed to open a preview. The repository stack reads
 * the list from 1Password to keep addresses out of public logs.
 *
 * **Details**
 *
 * decision: 2026-11-26-repository-stack-writes-access-lists
 *
 * @category constants
 */
export const previewAccessVariable = "PREVIEW_ACCESS"

/** What every stage but production is seeded with: the two test organizations, then the test accounts. */
const rehearsalSeedTuple = S.Tuple([
  // literal-case: these members name SQL files in the seed directory
  S.Literal(Seed.Enum.organizations).pipe(S.annotateKey({ description: "The test organizations loaded first" })),
  // literal-case: these members name SQL files in the seed directory
  S.Literal(Seed.Enum.accounts).pipe(
    S.annotateKey({ description: "The test accounts loaded after their organizations" })
  )
])
const rehearsalSeeds = rehearsalSeedTuple.pipe(
  S.withConstructorDefault(
    Effect.sync(() =>
      rehearsalSeedTuple.make([rehearsalSeedTuple.elements[0].literal, rehearsalSeedTuple.elements[1].literal])
    )
  ),
  S.annotateKey({ description: "The seed files applied after the migrations, in order" })
)

/**
 * No destination: the telemetry stays in Cloudflare's dashboard
 *
 * **Details**
 *
 * Cloudflare's own telemetry of a stage (its traces and logs of the Worker) leaves the account for nowhere.
 *
 * @see {@link SendsNothing.Encoded} for the `to` field
 * @category models
 */
export class SendsNothing extends S.Opaque<SendsNothing, { readonly brand: unique symbol }>()(
  S.Struct({ to: S.tag("Nowhere") }).pipe(
    $I.annotate("SendsNothing", { description: "No destination: the telemetry stays in Cloudflare's dashboard" })
  )
) {}

export declare namespace SendsNothing {
  /**
   * The encoded form accepted by the `SendsNothing` schema, with `to`.
   *
   * @see {@link SendsNothing} for the schema that checks the `to` field
   * @category models
   */
  export interface Encoded {
    readonly to: "Nowhere"
  }
}

/**
 * A collector named by the deploy's environment
 *
 * **Details**
 *
 * Two deployment variables tell Cloudflare where to send telemetry. They supply the {@link CollectorAddress} and the
 * `authorization` header it asks for. With the address unset the stack declares no destination.
 *
 * @see {@link ToCollector.Encoded} for fields such as `to` and `address`
 * @category models
 */
export class ToCollector extends S.Opaque<ToCollector, { readonly brand: unique symbol }>()(
  S.Struct({
    to: S.tag("Collector"),
    // literal-case: an environment variable name the deploy reads
    address: S.tag("TELEMETRY_COLLECTOR_URL").pipe(
      S.annotateKey({ description: "The variable that holds the collector's https address; unset, nothing is sent" })
    ),
    // literal-case: an environment variable name the deploy reads
    authorization: S.tag("TELEMETRY_COLLECTOR_AUTHORIZATION").pipe(
      S.annotateKey({ description: "The variable that holds the collector's authorization header, a secret" })
    )
  }).pipe($I.annotate("ToCollector", { description: "A collector named by the deploy's environment" }))
) {}

export declare namespace ToCollector {
  /**
   * The encoded form accepted by the `ToCollector` schema, with `to`, `address`, `authorization`.
   *
   * @see {@link ToCollector} for the schema that checks fields such as `to` and `address`
   * @category models
   */
  export interface Encoded {
    readonly to: "Collector"
    // literal-case: an environment variable name the deploy reads
    readonly address: "TELEMETRY_COLLECTOR_URL"
    // literal-case: an environment variable name the deploy reads
    readonly authorization: "TELEMETRY_COLLECTOR_AUTHORIZATION"
  }
}

/**
 * Where Cloudflare's telemetry of a stage is sent
 *
 * **Details**
 *
 * Where Cloudflare's telemetry of a stage is sent. Branch on `to`.
 *
 * @see {@link TelemetrySource.Encoded} for the input alternatives `SendsNothing.Encoded` and `ToCollector.Encoded`
 * @category models
 */
export const TelemetrySource = LiteralKit(["Nowhere", "Collector"])
  .mapMembers(() => Tuple.make(SendsNothing, ToCollector))
  .pipe(
    S.toTaggedUnion("to"),
    $I.annotate("TelemetrySource", { description: "Where Cloudflare's telemetry of a stage is sent" })
  )

export type TelemetrySource = typeof TelemetrySource.Type

export declare namespace TelemetrySource {
  /**
   * The encoded form accepted by the `TelemetrySource` schema.
   *
   * @see {@link TelemetrySource} for the schema that distinguishes the cases `SendsNothing.Encoded` and `ToCollector.Encoded`
   * @category models
   */
  export type Encoded = SendsNothing.Encoded | ToCollector.Encoded
}

// The pattern admits an address no URL has (a port of 65536, a host of 999.999.999.999): the address must also parse
// as a URL, or Cloudflare and both Workers are handed one they cannot send to. The text is kept as written.
const parsesAsUrl = S.makeFilter((address: string) => O.isSome(S.decodeOption(S.URLFromString)(address)), {
  expected: "an address that parses as a URL, its port and host among the rest"
})

/**
 * An OTLP collector's https address, without a trailing slash
 *
 * **Details**
 *
 * A collector's address as a person typed it into a variable: surrounding spaces dropped, `https` only, no userinfo or query,
 * and without the slashes at its end, so `/v1/traces` and `/v1/logs` are added to it once.
 *
 * **Example** (Normalizing an HTTPS collector address)
 *
 * ```ts
 * import * as S from "effect/Schema"
 * import * as O from "effect/Option"
 * import { CollectorAddress } from "@beep/infra/Stage"
 *
 * const read = S.decodeOption(CollectorAddress)
 * read(" https://otel.example.test/otlp/ ") // => O.some("https://otel.example.test/otlp")
 * read("http://otel.example.test") // => O.none()
 * ```
 *
 * @see {@link CollectorAddress.Encoded} for the collector address supplied as a string
 * @category models
 */
export const CollectorAddress = S.Trim.pipe(
  S.decodeTo(
    S.String.check(S.isMaxLength(2000), S.isPattern(/^https:\/\/[^\s/@?#\\]+(\/[^\s?#]*)?$/), parsesAsUrl),
    SchemaTransformation.transform({
      decode: (text: string) => Str.replace(/\/+$/, "")(text),
      encode: (address: string) => address
    })
  ),
  $I.annotate("CollectorAddress", { description: "An OTLP collector's https address, without a trailing slash" }),
  withStatics((schema) => ({
    decodeOption: S.decodeOption(schema)
  }))
)

export type CollectorAddress = typeof CollectorAddress.Type

export declare namespace CollectorAddress {
  /**
   * The encoded form accepted by the `CollectorAddress` schema.
   *
   * @see {@link CollectorAddress} for the schema that checks the collector address supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * OTLP endpoints Cloudflare uses for a normalized collector address.
 *
 * @category getters
 */
export const collectorEndpoints = (address: CollectorAddress): { readonly traces: string; readonly logs: string } => ({
  traces: `${address}/v1/traces`,
  logs: `${address}/v1/logs`
})

/** No Access policy: the address answers anyone, and the app's own sign-in is the lock. Every stage but a preview. */
const openToAnyone = NotGiven.pipe(
  S.withConstructorDefault(Effect.sync(() => NotGiven.make({}))),
  S.annotateKey({ description: "No Access policy: anyone may open the address, and sign-in is the lock" })
)

/** Telemetry to the collector the deploy's environment names. Staging and production. */
const toTheCollector = ToCollector.pipe(
  S.withConstructorDefault(Effect.sync(() => ToCollector.make({}))),
  S.annotateKey({ description: "Cloudflare's telemetry goes to the collector the deploy's environment names" })
)

/**
 * One email of a list a person typed: surrounding spaces dropped, lower case, and shaped like an address. Cloudflare
 * Access compares the address a visitor proves they own with this one.
 */
const AccessEmail = Email.pipe(
  $I.annotate("AccessEmail", { description: "One email that may open a preview, lower case" })
)
const isSignUpMode = S.is(S.String.check(S.isPattern(/^(?:open|closed)$/i)))

/**
 * The sign-up setting as supplied, with every entry validated
 *
 * **Details**
 *
 * The invitation setting, validated without changing the bytes the deploy binds.
 *
 * @see {@link SignUpSettingText.Encoded} for the sign up setting text supplied as a string
 * @category models
 */
export const SignUpSettingText = S.String.check(
  S.makeFilter((setting) => {
    const words = A.filter(Str.split(/[\s,]+/)(setting), Str.isNonEmpty)
    if (words.length === 1 && A.every(words, isSignUpMode)) return true
    const invalid = A.findFirstIndex(words, (word) => O.isNone(S.decodeOption(Email)(word)))
    return O.match(invalid, {
      onNone: () => true,
      onSome: (index) => `SIGN_UP entry ${index + 1} is not a valid email address. Correct that entry and deploy again.`
    })
  })
).pipe($I.annotate("SignUpSettingText", { description: "The sign-up setting as supplied, with every entry validated" }))

export type SignUpSettingText = typeof SignUpSettingText.Type
export declare namespace SignUpSettingText {
  /**
   * The setting as supplied by the operator.
   *
   * @see {@link SignUpSettingText} for the schema that checks the sign up setting text supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * The emails that may open a preview, from a comma-separated list
 *
 * **Details**
 *
 * The emails that may open a preview, as the preview environment's secret `PREVIEW_ACCESS` holds them: one or more,
 * separated by commas. A list with a piece that is no email is no list: a typing mistake stops the deploy, and never
 * gates a preview on fewer people than were meant.
 *
 * **Example** (Reading two addresses from the preview allowlist)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as S from "effect/Schema"
 * import * as A from "effect/Array"
 * import * as Redacted from "effect/Redacted"
 * import { AccessEmails } from "@beep/infra/Stage"
 *
 * const read = S.decodeEffect(AccessEmails)
 * const emails = await Effect.runPromise(read("Ben@Example.test, qa@example.test"))
 * A.map(emails, Redacted.value) // => ["ben@example.test", "qa@example.test"]
 * ```
 *
 * @see {@link AccessEmails.Encoded} for the access emails supplied as a string
 * @category models
 */
export const AccessEmails = S.String.check(S.isMaxLength(4000)).pipe(
  S.decodeTo(
    S.NonEmptyArray(AccessEmail.pipe(S.annotateKey({ description: "An email allowed through the preview gate" }))),
    SchemaTransformation.transform({
      decode: (text: string): A.NonEmptyReadonlyArray<string> => Str.split(",")(text),
      encode: (emails: A.NonEmptyReadonlyArray<string>) => A.join(emails, ",")
    })
  ),
  $I.annotate("AccessEmails", { description: "The emails that may open a preview, from a comma-separated list" }),
  withStatics((schema) => ({
    decodeOption: S.decodeOption(schema)
  }))
)

export type AccessEmails = typeof AccessEmails.Type

export declare namespace AccessEmails {
  /**
   * The encoded form accepted by the `AccessEmails` schema.
   *
   * @see {@link AccessEmails} for the schema that checks the access emails supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * The two environment variables a production or preview site reads together for Discord sign-in.
 *
 * @see {@link DiscordSource.Encoded} for the two variable names supplied by the stage
 * @category models
 */
export class DiscordSource extends S.Opaque<DiscordSource, { readonly brand: unique symbol }>()(
  S.Struct({
    from: S.tag("Environment"),
    // literal-case: the id variable read at deploy
    id: S.tag("DISCORD_CLIENT_ID").pipe(S.annotateKey({ description: "The Discord application id variable" })),
    // literal-case: the secret variable read at deploy
    secret: S.tag("DISCORD_CLIENT_SECRET").pipe(S.annotateKey({ description: "The Discord client secret variable" }))
  }).pipe(
    $I.annotate("DiscordSource", {
      description: "The two environment variables a production or preview site reads together for Discord sign-in."
    })
  )
) {}

export declare namespace DiscordSource {
  /**
   * The deployment variable names for this stage's Discord application.
   *
   * @see {@link DiscordSource} for the schema that checks both variable names before deployment
   * @category models
   */
  export interface Encoded {
    readonly from: "Environment"
    // literal-case: the id variable read at deploy
    readonly id: "DISCORD_CLIENT_ID"
    // literal-case: the secret variable read at deploy
    readonly secret: "DISCORD_CLIENT_SECRET"
  }
}

const discordSource = DiscordSource.pipe(
  S.withConstructorDefault(Effect.sync(() => DiscordSource.make({}))),
  S.annotateKey({ description: "The Discord client id and secret, read together at deploy" })
)

/**
 * A Git Worker with a repository registry and its own bucket.
 *
 * @see {@link GitOnWorker.Encoded} for the location tag
 * @category models
 */
export class GitOnWorker extends S.Opaque<GitOnWorker, { readonly brand: unique symbol }>()(
  S.Struct({ at: S.tag("Worker") }).pipe(
    $I.annotate("GitOnWorker", { description: "A Git Worker with a repository registry and its own bucket" })
  )
) {}

export declare namespace GitOnWorker {
  /**
   * The encoded location of the stage's Git host.
   *
   * @see {@link GitOnWorker} for the schema that checks the location tag
   * @category models
   */
  export interface Encoded {
    readonly at: "Worker"
  }
}

const gitWorker = GitOnWorker.pipe(
  S.withConstructorDefault(Effect.sync(() => GitOnWorker.make({}))),
  S.annotateKey({ description: "A Git Worker with a repository registry and its own bucket" })
)

/**
 * A stage without Git storage.
 *
 * @see {@link WithoutGit.Encoded} for the location tag
 * @category models
 */
export class WithoutGit extends S.Opaque<WithoutGit, { readonly brand: unique symbol }>()(
  S.Struct({ at: S.tag("Nowhere") }).pipe($I.annotate("WithoutGit", { description: "A stage without Git storage" }))
) {}

export declare namespace WithoutGit {
  /**
   * The encoded location of the stage's Git host.
   *
   * @see {@link WithoutGit} for the schema that checks the location tag
   * @category models
   */
  export interface Encoded {
    readonly at: "Nowhere"
  }
}

const noGit = WithoutGit.pipe(
  S.withConstructorDefault(Effect.sync(() => WithoutGit.make({}))),
  S.annotateKey({ description: "A stage without Git storage" })
)

/** The fields of a stage that is a rehearsal: on workers.dev, the test accounts, no model key, sign-up closed (staging
 * alone replaces the last with the owner's list). */
const rehearsal = {
  git: noGit,
  address: OnWorkersDev.pipe(
    S.withConstructorDefault(Effect.sync(() => OnWorkersDev.make({}))),
    S.annotateKey({ description: "Where the stage answers" })
  ),
  seeds: rehearsalSeeds,
  modelKey: NotGiven.pipe(
    S.withConstructorDefault(Effect.sync(() => NotGiven.make({}))),
    S.annotateKey({ description: "No model key: the rules answer" })
  ),
  scoreKey: NotGiven.pipe(
    S.withConstructorDefault(Effect.sync(() => NotGiven.make({}))),
    S.annotateKey({ description: "No scoring key: a model fix shows no score" })
  ),
  discord: NotGiven.pipe(
    S.withConstructorDefault(Effect.sync(() => NotGiven.make({}))),
    S.annotateKey({ description: "Discord sign-in is unavailable on this stage" })
  ),
  channelToken: NotGiven.pipe(
    S.withConstructorDefault(Effect.sync(() => NotGiven.make({}))),
    S.annotateKey({ description: "No Discord bot token: no team channel is told of an import" })
  ),
  signUp: NotGiven.pipe(
    S.withConstructorDefault(Effect.sync(() => NotGiven.make({}))),
    S.annotateKey({ description: "Sign-up is closed to everyone" })
  ),
  access: openToAnyone,
  telemetry: SendsNothing.pipe(
    S.withConstructorDefault(Effect.sync(() => SendsNothing.make({}))),
    S.annotateKey({ description: "Cloudflare's telemetry of this stage is sent nowhere: it stays in the dashboard" })
  )
}

/**
 * What production gets
 *
 * **Details**
 *
 * Production: the real address on its zone, never seeded, its model key and sign-up list read at deploy.
 *
 * @see {@link ProductionPlan.Encoded} for fields such as `kind` and `stage`
 * @category models
 */
export class ProductionPlan extends S.Opaque<ProductionPlan, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("Production"),
    git: noGit,
    // literal-case: the stage name people supply to Alchemy's --stage option
    stage: S.tag("prod").pipe(S.annotateKey({ description: "The stage's name" })),
    address: ProductionAddress.pipe(
      S.withConstructorDefault(Effect.sync(() => ProductionAddress.make({}))),
      S.annotateKey({ description: "Where the stage answers" })
    ),
    seeds: S.Tuple([]).pipe(
      S.withConstructorDefault(Effect.succeed<readonly []>([])),
      S.annotateKey({ description: "No seed file: production holds people's own data" })
    ),
    modelKey: fromVariable("OPENROUTER_API_KEY", "The model's key, read from this variable at deploy"),
    scoreKey: fromVariable(
      "TYPESAFE_AI_API_KEY",
      "The key that scores a model fix, read from this variable at deploy; unset, no score is shown"
    ),
    discord: discordSource,
    channelToken: fromVariable(
      "DISCORD_BOT_TOKEN",
      "The Discord bot's token, read from this variable at deploy; unset, no team channel is told of an import"
    ),
    signUp: fromVariable(
      signUpVariable,
      "The emails that may sign up, read from this variable at deploy; unset, closed"
    ),
    access: openToAnyone,
    telemetry: toTheCollector,
    deployed: S.tag(true)
  }).pipe($I.annotate("ProductionPlan", { description: "What production gets" }))
) {}

export declare namespace ProductionPlan {
  /**
   * The encoded form accepted by the `ProductionPlan` schema.
   *
   * @see {@link ProductionPlan} for the schema that checks fields such as `kind` and `stage`
   * @category models
   */
  export interface Encoded {
    readonly kind: "Production"
    readonly git: WithoutGit.Encoded
    // literal-case: the stage name people supply to Alchemy's --stage option
    readonly stage: "prod"
    readonly address: {
      readonly at: "Hostname"
      // literal-case: the deployed DNS name
      readonly hostname: "inventory.beep-effect.com"
      // literal-case: the deployed DNS name
      readonly zone: "beep-effect.com"
    }
    readonly seeds: readonly []
    readonly discord: DiscordSource.Encoded
    // literal-case: an environment variable name the deploy reads
    readonly modelKey: { readonly from: "Environment"; readonly variable: "OPENROUTER_API_KEY" }
    // literal-case: an environment variable name the deploy reads
    readonly scoreKey: { readonly from: "Environment"; readonly variable: "TYPESAFE_AI_API_KEY" }
    // literal-case: an environment variable name the deploy reads
    readonly channelToken: { readonly from: "Environment"; readonly variable: "DISCORD_BOT_TOKEN" }
    // literal-case: an environment variable name the deploy reads
    readonly signUp: { readonly from: "Environment"; readonly variable: "SIGN_UP" }
    readonly access: NotGiven.Encoded
    readonly telemetry: ToCollector.Encoded
    readonly deployed: true
  }
}

/**
 * The isolated provider trial.
 *
 * @see {@link AuthIntegrationPlan.Encoded} for fields such as `kind` and `stage`
 * @category models
 */
export class AuthIntegrationPlan extends S.Opaque<AuthIntegrationPlan, { readonly brand: unique symbol }>()(
  S.Struct({
    ...rehearsal,
    kind: S.tag("AuthIntegration"),
    // literal-case: the stage name people supply to Alchemy's --stage option
    stage: S.tag("auth-integration").pipe(S.annotateKey({ description: "The stage's name" })),
    address: IntegrationHostname.pipe(
      S.withConstructorDefault(Effect.sync(() => IntegrationHostname.make({}))),
      S.annotateKey({ description: "The trial's configured address" })
    ),
    seeds: S.Tuple([]).pipe(
      S.withConstructorDefault(Effect.succeed<readonly []>([])),
      S.annotateKey({ description: "Start empty before loading the trial's synthetic fixtures" })
    ),
    deployed: S.tag(true)
  }).pipe($I.annotate("AuthIntegrationPlan", { description: "The isolated provider trial." }))
) {}

export declare namespace AuthIntegrationPlan {
  /**
   * The serialized trial plan.
   *
   * @see {@link AuthIntegrationPlan} for the schema that checks fields such as `kind` and `stage`
   * @category models
   */
  export interface Encoded {
    readonly kind: "AuthIntegration"
    readonly git: WithoutGit.Encoded
    // literal-case: the stage name people supply to Alchemy's --stage option
    readonly stage: "auth-integration"
    readonly address: IntegrationHostname.Encoded
    readonly seeds: readonly []
    readonly modelKey: NotGiven.Encoded
    readonly scoreKey: NotGiven.Encoded
    readonly discord: NotGiven.Encoded
    readonly channelToken: NotGiven.Encoded
    readonly signUp: NotGiven.Encoded
    readonly access: NotGiven.Encoded
    readonly telemetry: SendsNothing.Encoded
    readonly deployed: true
  }
}

/**
 * The isolated access trial on workers.dev.
 *
 * **Details**
 *
 * The trial overrides `kind`, `stage` and `address` and takes the other fields from {@link AuthIntegrationPlan}.
 *
 * @see {@link AuthAccessPlan.Encoded} for fields such as `kind` and `stage`
 * @category models
 */
export class AuthAccessPlan extends S.Opaque<AuthAccessPlan, { readonly brand: unique symbol }>()(
  S.Struct({
    ...AuthIntegrationPlan.fields,
    kind: S.tag("AuthAccess"),
    // literal-case: the stage name passed to Alchemy
    stage: S.tag("auth-access").pipe(S.annotateKey({ description: "The dedicated access trial" })),
    address: rehearsal.address
  }).pipe($I.annotate("AuthAccessPlan", { description: "The isolated access trial on workers.dev." }))
) {
  /** Whether the stage identifies the isolated access trial. */
  static readonly isStage = S.is(this.fields.stage)
}

export declare namespace AuthAccessPlan {
  /**
   * The dedicated stage inherits all but `kind`, `stage` and `address` from {@link AuthIntegrationPlan.Encoded}.
   *
   * @see {@link AuthAccessPlan} for the schema that checks fields such as `kind` and `stage`
   * @category models
   */
  export interface Encoded extends Omit<AuthIntegrationPlan.Encoded, "kind" | "stage" | "address"> {
    readonly kind: "AuthAccess"
    // literal-case: the stage name passed to Alchemy
    readonly stage: "auth-access"
    readonly address: OnWorkersDev.Encoded
  }
}

/**
 * What staging gets
 *
 * **Details**
 *
 * Staging, main's head once its check passed: a rehearsal, deployed. Unlike the other rehearsals it reads a sign-up
 * list at deploy, so the owner can let a named person make a real account there (decision "staging, invited
 * sign-up"); with the variable unset or empty, sign-up stays closed.
 *
 * @see {@link StagingPlan.Encoded} for fields such as `kind` and `stage`
 * @category models
 */
export class StagingPlan extends S.Opaque<StagingPlan, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("Staging"),
    // literal-case: the stage name people supply to Alchemy's --stage option
    stage: S.tag("staging").pipe(S.annotateKey({ description: "The stage's name" })),
    ...rehearsal,
    git: gitWorker,
    signUp: fromVariable(signUpVariable, "The emails that may sign up, read from this variable at deploy; unset, none"),
    authStore: fromVariable(
      stagingAuthStoreVariable,
      "Where Better Auth's tables are kept, read from this variable at deploy; unset, D1"
    ),
    telemetry: toTheCollector,
    deployed: S.tag(true)
  }).pipe($I.annotate("StagingPlan", { description: "What staging gets" }))
) {}

export declare namespace StagingPlan {
  /**
   * The encoded form accepted by the `StagingPlan` schema.
   *
   * @see {@link StagingPlan} for the schema that checks fields such as `kind` and `stage`
   * @category models
   */
  export interface Encoded {
    readonly kind: "Staging"
    readonly git: GitOnWorker.Encoded
    // literal-case: the stage name people supply to Alchemy's --stage option
    readonly stage: "staging"
    readonly address: OnWorkersDev.Encoded
    readonly seeds: readonly ["organizations", "accounts"]
    readonly modelKey: NotGiven.Encoded
    readonly scoreKey: NotGiven.Encoded
    readonly discord: NotGiven.Encoded
    readonly channelToken: NotGiven.Encoded
    // literal-case: an environment variable name the deploy reads
    readonly signUp: { readonly from: "Environment"; readonly variable: "SIGN_UP" }
    // literal-case: an environment variable name the deploy reads
    readonly authStore: { readonly from: "Environment"; readonly variable: "STAGING_AUTH_STORE" }
    readonly access: NotGiven.Encoded
    readonly telemetry: ToCollector.Encoded
    readonly deployed: true
  }
}

/** Who may open a preview: the emails its deploy reads from {@link previewAccessVariable}. */
const previewAccess = fromVariable(
  previewAccessVariable,
  "The emails that may open the preview, behind Cloudflare Access, read from this variable at deploy; unset, the deploy stops"
)

/**
 * The source a preview's Access list is read from, as the preview's plan holds it.
 *
 * @category constants
 */
export const previewAccessSource: PreviewPlan["access"] = previewAccess.make({})

/**
 * What a preview gets
 *
 * **Details**
 *
 * A pull request's preview: a rehearsal, deployed.
 *
 * @see {@link PreviewPlan.Encoded} for fields such as `kind` and `stage`
 * @category models
 */
export class PreviewPlan extends S.Opaque<PreviewPlan, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("Preview"),
    stage: PreviewStageName.pipe(S.annotateKey({ description: "The stage's name" })),
    ...rehearsal,
    discord: discordSource,
    access: previewAccess,
    deployed: S.tag(true)
  }).pipe($I.annotate("PreviewPlan", { description: "What a preview gets" }))
) {}

export declare namespace PreviewPlan {
  /**
   * The encoded form accepted by the `PreviewPlan` schema.
   *
   * @see {@link PreviewPlan} for the schema that checks fields such as `kind` and `stage`
   * @category models
   */
  export interface Encoded {
    readonly kind: "Preview"
    readonly git: WithoutGit.Encoded
    readonly stage: PreviewStageName.Encoded
    readonly address: OnWorkersDev.Encoded
    readonly seeds: readonly ["organizations", "accounts"]
    readonly modelKey: NotGiven.Encoded
    readonly scoreKey: NotGiven.Encoded
    readonly discord: DiscordSource.Encoded
    readonly channelToken: NotGiven.Encoded
    readonly signUp: NotGiven.Encoded
    // literal-case: an environment variable name the deploy reads
    readonly access: { readonly from: "Environment"; readonly variable: "PREVIEW_ACCESS" }
    readonly telemetry: SendsNothing.Encoded
    readonly deployed: true
  }
}

/**
 * What a test stage gets
 *
 * **Details**
 *
 * A test stage, deployed by hand: a rehearsal, deployed.
 *
 * @see {@link TestPlan.Encoded} for fields such as `kind` and `stage`
 * @category models
 */
export class TestPlan extends S.Opaque<TestPlan, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("Test"),
    stage: TestStageName.pipe(S.annotateKey({ description: "The stage's name" })),
    ...rehearsal,
    deployed: S.tag(true)
  }).pipe($I.annotate("TestPlan", { description: "What a test stage gets" }))
) {}

export declare namespace TestPlan {
  /**
   * The encoded form accepted by the `TestPlan` schema.
   *
   * @see {@link TestPlan} for the schema that checks fields such as `kind` and `stage`
   * @category models
   */
  export interface Encoded {
    readonly kind: "Test"
    readonly git: WithoutGit.Encoded
    readonly stage: TestStageName.Encoded
    readonly address: OnWorkersDev.Encoded
    readonly seeds: readonly ["organizations", "accounts"]
    readonly modelKey: NotGiven.Encoded
    readonly scoreKey: NotGiven.Encoded
    readonly discord: NotGiven.Encoded
    readonly channelToken: NotGiven.Encoded
    readonly signUp: NotGiven.Encoded
    readonly access: NotGiven.Encoded
    readonly telemetry: SendsNothing.Encoded
    readonly deployed: true
  }
}

/**
 * What a personal stage gets
 *
 * **Details**
 *
 * A personal stage: a rehearsal on one developer's machine, never deployed.
 *
 * @see {@link PersonalPlan.Encoded} for fields such as `kind` and `stage`
 * @category models
 */
export class PersonalPlan extends S.Opaque<PersonalPlan, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("Personal"),
    stage: PersonalStageName.pipe(S.annotateKey({ description: "The stage's name" })),
    ...rehearsal,
    deployed: S.tag(false)
  }).pipe($I.annotate("PersonalPlan", { description: "What a personal stage gets" }))
) {}

export declare namespace PersonalPlan {
  /**
   * The encoded form accepted by the `PersonalPlan` schema.
   *
   * @see {@link PersonalPlan} for the schema that checks fields such as `kind` and `stage`
   * @category models
   */
  export interface Encoded {
    readonly kind: "Personal"
    readonly git: WithoutGit.Encoded
    readonly stage: PersonalStageName.Encoded
    readonly address: OnWorkersDev.Encoded
    readonly seeds: readonly ["organizations", "accounts"]
    readonly modelKey: NotGiven.Encoded
    readonly scoreKey: NotGiven.Encoded
    readonly discord: NotGiven.Encoded
    readonly channelToken: NotGiven.Encoded
    readonly signUp: NotGiven.Encoded
    readonly access: NotGiven.Encoded
    readonly telemetry: SendsNothing.Encoded
    readonly deployed: false
  }
}

/**
 * What one stage gets
 *
 * **Details**
 *
 * Everything that differs between stages, decided once from the stage's name: one case per kind, so a plan of one
 * kind cannot hold another's values (production seeded, a preview with a model key, a personal stage deployed).
 *
 * @see {@link StagePlan.Encoded} for the input alternatives including `PersonalPlan.Encoded` and `TestPlan.Encoded`
 * @category models
 */
export const StagePlan = StageKind.mapMembers(() =>
  Tuple.make(PersonalPlan, TestPlan, PreviewPlan, StagingPlan, AuthIntegrationPlan, AuthAccessPlan, ProductionPlan)
).pipe(
  S.toTaggedUnion("kind"),
  $I.annotate("StagePlan", { description: "What one stage gets" }),
  withStatics((schema) => ({
    decodeUnknownOption: S.decodeUnknownOption(schema),
    is: S.is(schema)
  }))
)

export type StagePlan = typeof StagePlan.Type

export declare namespace StagePlan {
  /**
   * The encoded form accepted by the `StagePlan` schema.
   *
   * @see {@link StagePlan} for the schema that distinguishes the cases including `PersonalPlan.Encoded` and `TestPlan.Encoded`
   * @category models
   */
  export type Encoded =
    | PersonalPlan.Encoded
    | TestPlan.Encoded
    | PreviewPlan.Encoded
    | AuthIntegrationPlan.Encoded
    | AuthAccessPlan.Encoded
    | StagingPlan.Encoded
    | ProductionPlan.Encoded
}

/**
 * Where a stage's plan reads one setting from
 *
 * **Details**
 *
 * A source a stage's plan reads a setting from: its model key, its sign-up list or its Access list. Each is nowhere,
 * or the one variable the plan names. Every plan's three sources are of this union, read with its own `match`.
 *
 * @see {@link PlanSource.Encoded} for the `Nowhere` and `Environment` alternatives
 * @category models
 */
export const PlanSource = LiteralKit(["Nowhere", "Environment"])
  .toTaggedUnion("from")({
    Nowhere: {},
    Environment: {
      variable: VariableName.pipe(S.annotateKey({ description: "The variable the setting is read from" }))
    }
  })
  .pipe(
    $I.annotate("PlanSource", { description: "Where a stage's plan reads one setting from" }),
    withStatics((schema) => ({ is: S.is(schema) }))
  )

export type PlanSource = typeof PlanSource.Type

export declare namespace PlanSource {
  /**
   * The encoded form accepted by the `PlanSource` schema, with `from`, `variable`.
   *
   * @see {@link PlanSource} for the schema that checks the `Nowhere` and `Environment` alternatives
   * @category models
   */
  export type Encoded = { readonly from: "Nowhere" } | { readonly from: "Environment"; readonly variable: string }
}

/**
 * Where the stage's test accounts get their password. A test deploy mints its own; previews are given their shared one and staging is given its own; every other stage has none.
 *
 * @category getters
 */
export const testPasswordOf = (plan: StagePlan): TestPassword =>
  StagePlan.match(plan, {
    AuthAccess: (): TestPassword => "None",
    AuthIntegration: (): TestPassword => "None",
    Personal: (): TestPassword => "None",
    Test: (): TestPassword => "Minted",
    Preview: (): TestPassword => "Given",
    Staging: (): TestPassword => "Given",
    Production: (): TestPassword => "None"
  })
