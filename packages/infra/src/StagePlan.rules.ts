/**
 * The plan of a stage, from its name. This is the one place that says what differs between stages, as Benjamin
 * decided it (decisions "infra I4", "I5" and "I8"): production alone answers at the real address and holds a model
 * key; it is never seeded; a preview and a test stage live on `workers.dev` with the test accounts and no sign-up, so
 * no real email is ever stored on them; production takes the owner's list. Staging, main's head once its check passed
 * (decision "releases and deploys"), is a rehearsal the same way: the test accounts and no model key, since decision
 * I5 gives one to production only; it alone among the rehearsals reads the owner's sign-up list at deploy, closed
 * when the list is unset (decision "staging, invited sign-up"). A name that is none of the five kinds is refused, `live_<user>`
 * among them, which is what a deploy without `--stage` would use.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as Result from "effect/Result"
import * as S from "effect/Schema"

import type { SettingSource, StagePlan, TestPassword } from "./Stage.schema.ts"
import {
  AccessEmails,
  CollectorAddress,
  NotGiven,
  OnWorkersDev,
  PersonalPlan,
  PersonalStageName,
  PreviewPlan,
  PreviewStageName,
  ProductionPlan,
  ProductionStageName,
  StageKind,
  StagingPlan,
  StagingStageName,
  TestPlan,
  TestStageName,
  production
} from "./Stage.schema.ts"
import { $InfraId } from "./internal/identity.ts"

const $I = $InfraId.create("StagePlan")

export { production } from "./Stage.schema.ts"

/**
 * The stage name is none of: `prod`, `staging`, `pr-<number>`, `test_<user>`, `dev_<user>`.
 *
 * @category errors
 */
export class UnknownStage extends S.TaggedError<UnknownStage, { readonly brand: unique symbol }>($I`UnknownStage`)(
  "UnknownStage",
  { stage: S.String.pipe(S.annotateKey({ description: "The name that was given" })) },
  $I.annoteError<UnknownStage>("UnknownStage", { description: "A stage name that is none of the five kinds" })
) {
  /** What to do about it. */
  override get message(): string {
    return `"${this.stage}" is not a stage of this app. Name one with --stage: prod, staging, pr-<number>, test_<user> or dev_<user>.`
  }
}

/**
 * `UnknownStage` on the wire.
 *
 * @category errors
 */
export declare namespace UnknownStage {
  export interface Encoded {
    readonly _tag: "UnknownStage"
    readonly stage: string
  }
}

// Each kind's names, as its case of the plan holds them: the schema is the one place a name pattern is written.
const kinds: ReadonlyArray<readonly [(stage: string) => boolean, StageKind]> = [
  [S.is(ProductionStageName), "production"],
  [S.is(StagingStageName), "staging"],
  [S.is(PreviewStageName), "preview"],
  [S.is(TestStageName), "test"],
  [S.is(PersonalStageName), "personal"]
]

/**
 * What kind of stage a name is, when it is one.
 *
 * @example kindOf("pr-42") // Result.succeed("preview")
 * @example kindOf("live_ben") // Result.fail(UnknownStage)
 */
export const kindOf = (stage: string): Result.Result<StageKind, UnknownStage> => {
  for (const [isOf, kind] of kinds) if (isOf(stage)) return Result.succeed(kind)
  return Result.fail(UnknownStage.make({ stage }))
}

const nowhere = NotGiven.make({})

// Decision of 2026-11-26: staging and production read a collector from their environment; unset, nothing is sent.
const collector = {
  to: "collector",
  address: "TELEMETRY_COLLECTOR_URL",
  authorization: "TELEMETRY_COLLECTOR_AUTHORIZATION"
} as const

/**
 * The plan of a stage.
 *
 * @example planFor("prod") // production: inventory.beep-effect.com, no seed, OPENROUTER_API_KEY and SIGN_UP from the environment
 * @example planFor("pr-42") // preview: workers.dev, the test organizations and accounts, sign-up closed, no model key
 */
export const planFor = (stage: string): Result.Result<StagePlan, UnknownStage> =>
  Result.map(kindOf(stage), (kind): StagePlan => {
    // A stage that is not production: the test organizations and accounts, sign-up closed, no model key.
    const rehearsal = {
      stage,
      address: OnWorkersDev.make({}),
      seeds: ["organizations", "accounts"] as const,
      modelKey: nowhere,
      signUp: nowhere,
      access: nowhere,
      telemetry: { to: "nowhere" } as const
    }
    return StageKind.match(kind, {
      production: () =>
        ProductionPlan.make({
          address: { at: "hostname", ...production },
          seeds: [],
          modelKey: { from: "environment", variable: "OPENROUTER_API_KEY" },
          signUp: { from: "environment", variable: "SIGN_UP" },
          access: nowhere,
          telemetry: collector
        }),
      // Decision of 2026-11-26: a preview answers only the emails its environment names, behind Cloudflare Access.
      preview: () =>
        PreviewPlan.make({ ...rehearsal, access: { from: "environment", variable: previewAccessVariable } }),
      staging: () =>
        StagingPlan.make({
          ...rehearsal,
          stage: "staging",
          signUp: { from: "environment", variable: "SIGN_UP" },
          telemetry: collector
        }),
      test: () => TestPlan.make(rehearsal),
      personal: () => PersonalPlan.make(rehearsal)
    })
  })

/**
 * The variable a preview's deploy reads the previews' one test-account password from.
 *
 * @category constants
 */
export const previewPasswordVariable = "PREVIEW_TEST_ACCOUNT_PASSWORD"

/**
 * Where a stage's test accounts get their password. The password written in the repository opens them only on a
 * developer's own machine (decision "infra, the test accounts' password"). A test stage, deployed by hand, mints
 * its own. A preview, deployed by a workflow whose log is public, is given the one password every preview shares,
 * which its reviewer already holds (decision "infra, a preview's password"); staging, deployed the same way, takes
 * that same password.
 *
 * @example testPasswordOf(planOfPreview) // "given"
 * @example testPasswordOf(planOfStaging) // "given"
 * @example testPasswordOf(planOfTestStage) // "minted"
 * @example testPasswordOf(planOfProduction) // "none": it has no test account
 */
export const testPasswordOf = (plan: StagePlan): TestPassword => {
  if (!plan.deployed || !A.contains(plan.seeds, "accounts")) return "none"
  return plan.kind === "preview" || plan.kind === "staging" ? "given" : "minted"
}

/**
 * A preview was deployed without the password its test accounts take.
 *
 * @category errors
 */
export class MissingPreviewPassword extends S.TaggedError<MissingPreviewPassword, { readonly brand: unique symbol }>(
  $I`MissingPreviewPassword`
)(
  "MissingPreviewPassword",
  {
    stage: S.String.pipe(S.annotateKey({ description: "The stage being deployed" })),
    variable: S.String.pipe(S.annotateKey({ description: "The variable that should hold the password" }))
  },
  $I.annoteError<MissingPreviewPassword>("MissingPreviewPassword", {
    description: "A preview deployed without the one password its test accounts take"
  })
) {
  /** What is missing and where its reference is written. */
  override get message(): string {
    return (
      `Stage "${this.stage}" has no password for its test accounts: ${this.variable} is not set, so nobody could ` +
      `sign in to this ${this.stage === "staging" ? "stage" : "preview"}. Write the reference ` +
      `${this.variable}=op://<vault>/<item>/<field> in packages/infra/env/op.env and deploy the repository's stack, ` +
      `which asks 1Password for it and gives the password to the ${this.stage === "staging" ? "staging" : "preview"} ` +
      `environment as a secret.`
    )
  }
}

/**
 * `MissingPreviewPassword` on the wire.
 *
 * @category errors
 */
export declare namespace MissingPreviewPassword {
  export interface Encoded {
    readonly _tag: "MissingPreviewPassword"
    readonly stage: string
    readonly variable: string
  }
}

/**
 * The password a preview's test accounts take: the one it was given, or the deploy stops. None is ever minted for a
 * preview, because nothing could carry a minted one to its reviewer without printing it.
 *
 * @example givenTestPassword({ stage: "pr-42", given: O.none() }) // Result.fail(MissingPreviewPassword)
 */
export const givenTestPassword = <Password>(input: {
  readonly stage: string
  readonly given: O.Option<Password>
}): Result.Result<Password, MissingPreviewPassword> =>
  O.match(input.given, {
    onNone: () => Result.fail(MissingPreviewPassword.make({ stage: input.stage, variable: previewPasswordVariable })),
    onSome: Result.succeed
  })

/**
 * The variable a preview's deploy reads the emails that may open it from: the `preview` environment's secret, which
 * the repository's stack writes from a 1Password item (Benjamin, 2026-11-26: "Repository stack"). A secret, never a
 * variable, because the repository and its logs are public.
 *
 * @category rules
 */
export const previewAccessVariable = "PREVIEW_ACCESS"

/**
 * The variable production's sign-up list is read from: emails separated by commas, `closed` or `open`. In a
 * workflow it is the `production` environment's secret, which the repository's stack writes from a 1Password item
 * (Benjamin, 2026-11-26: "Yes, both together"); on a workstation the line of this name in `env/op.env.local` is
 * production's list, and only production's plan asks 1Password for it, so staging never takes it.
 *
 * @category rules
 */
export const signUpVariable = "SIGN_UP"

/**
 * The repository's stack deployed with no sign-up list for production. Stopped: writing none, or `closed` in its
 * place, would close production to everyone on a run again that only lost the line.
 *
 * @category errors
 */
export class MissingSignUpList extends S.TaggedError<MissingSignUpList, { readonly brand: unique symbol }>(
  $I`MissingSignUpList`
)(
  "MissingSignUpList",
  { variable: S.String.pipe(S.annotateKey({ description: "The variable that should hold the list" })) },
  $I.annoteError<MissingSignUpList>("MissingSignUpList", {
    description: "The repository's stack deployed without production's sign-up list"
  })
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

/**
 * `MissingSignUpList` on the wire.
 *
 * @category errors
 */
export declare namespace MissingSignUpList {
  export interface Encoded {
    readonly _tag: "MissingSignUpList"
    readonly variable: string
  }
}

/**
 * Production's sign-up list as the repository's stack writes it: the one it was given, or the deploy stops.
 *
 * @example givenSignUpList(O.none()) // Result.fail(MissingSignUpList)
 *
 * @category rules
 */
export const givenSignUpList = <List>(given: O.Option<List>): Result.Result<List, MissingSignUpList> =>
  O.match(given, {
    onNone: () => Result.fail(MissingSignUpList.make({ variable: signUpVariable })),
    onSome: Result.succeed
  })

/**
 * A preview deployed with no list of who may open it, or with one that is no list of emails. Stopped: a preview
 * without its gate would answer anyone with the shared test password.
 *
 * @category errors
 */
export class MissingPreviewAccess extends S.TaggedError<MissingPreviewAccess, { readonly brand: unique symbol }>(
  $I`MissingPreviewAccess`
)(
  "MissingPreviewAccess",
  {
    stage: S.String.pipe(S.annotateKey({ description: "The stage being deployed" })),
    variable: S.String.pipe(S.annotateKey({ description: "The variable that should hold the emails" })),
    given: S.Boolean.pipe(S.annotateKey({ description: "Whether the variable held anything at all" }))
  },
  $I.annoteError<MissingPreviewAccess>("MissingPreviewAccess", {
    description: "A preview deployed without a readable list of the emails that may open it"
  })
) {
  override get message(): string {
    const what = this.given
      ? `${this.variable} is not a list of emails separated by commas`
      : `${this.variable} is not set`
    return (
      `Stage "${this.stage}" has no list of who may open it: ${what}, so the preview would answer anyone. Make a ` +
      `1Password item whose field holds the emails, separated by commas, write ` +
      `${this.variable}="op://<vault>/<item>/<field>" in packages/infra/env/op.env.local, and deploy the ` +
      `repository's stack (bun run beep infra setup --staging), which writes it to the preview environment as a secret`
    )
  }
}

/**
 * `MissingPreviewAccess` on the wire.
 *
 * @category errors
 */
export declare namespace MissingPreviewAccess {
  export interface Encoded {
    readonly _tag: "MissingPreviewAccess"
    readonly stage: string
    readonly variable: string
    readonly given: boolean
  }
}

/**
 * The emails a stage's Access policy lets in: none for a stage whose plan names no policy, and for a preview the
 * list it was given, or the reason the deploy stops. The message never repeats what was given.
 *
 * @example
 * accessEmailsFor({ stage: "pr-42", source: { from: "environment", variable: "PREVIEW_ACCESS" }, given: O.none() })
 * // Failure(MissingPreviewAccess): "... PREVIEW_ACCESS is not set ..."
 *
 * @category rules
 */
export const accessEmailsFor = (input: {
  readonly stage: string
  readonly source: StagePlan["access"]
  readonly given: O.Option<string>
}): Result.Result<O.Option<AccessEmails>, MissingPreviewAccess> => {
  if (input.source.from === "nowhere") return Result.succeed(O.none())
  const { variable } = input.source
  const stopped = (given: boolean) => Result.fail(MissingPreviewAccess.make({ stage: input.stage, variable, given }))
  return O.match(input.given, {
    onNone: () => stopped(false),
    onSome: (text) =>
      O.match(S.decodeOption(AccessEmails)(text), {
        onNone: () => stopped(true),
        onSome: (emails) => Result.succeed(O.some(emails))
      })
  })
}

/**
 * The emails that may open a preview, as the repository's stack writes them to the `preview` environment: what it
 * was given, once it reads as a list of emails, or the reason it stops. Checked as a preview's deploy checks it
 * (`accessEmailsFor`), so a list that would stop every preview stops this one run instead.
 *
 * @example givenPreviewAccess(O.some(Redacted.make("ben@example.test"))) // Result.succeed(that same value)
 *
 * @category rules
 */
export const givenPreviewAccess = (
  given: O.Option<Redacted.Redacted<string>>
): Result.Result<Redacted.Redacted<string>, MissingPreviewAccess> =>
  O.match(given, {
    onNone: () =>
      Result.fail(MissingPreviewAccess.make({ stage: "pr-<number>", variable: previewAccessVariable, given: false })),
    onSome: (value) =>
      value.pipe(Redacted.value, S.decodeOption(AccessEmails), O.isSome)
        ? Result.succeed(value)
        : Result.fail(MissingPreviewAccess.make({ stage: "pr-<number>", variable: previewAccessVariable, given: true }))
  })

/**
 * A stage's collector address that is not an `https` address. Stopped: Cloudflare would refuse it at the deploy, or
 * send a stage's traces somewhere a typing mistake names.
 *
 * @category errors
 */
export class UnreadableCollector extends S.TaggedError<UnreadableCollector, { readonly brand: unique symbol }>(
  $I`UnreadableCollector`
)(
  "UnreadableCollector",
  {
    stage: S.String.pipe(S.annotateKey({ description: "The stage being deployed" })),
    variable: S.String.pipe(S.annotateKey({ description: "The variable that holds the address" }))
  },
  $I.annoteError<UnreadableCollector>("UnreadableCollector", {
    description: "A collector address that is not an https address"
  })
) {
  override get message(): string {
    return (
      `Stage "${this.stage}" names a telemetry collector that cannot be used: ${this.variable} is not an https ` +
      `address without a query (for example https://otel.example.com/otlp). Correct the variable in the stage's ` +
      `environment, or remove it to send nothing.`
    )
  }
}

/**
 * `UnreadableCollector` on the wire.
 *
 * @category errors
 */
export declare namespace UnreadableCollector {
  export interface Encoded {
    readonly _tag: "UnreadableCollector"
    readonly stage: string
    readonly variable: string
  }
}

/**
 * Where a stage's telemetry goes: nowhere for a stage whose plan names no collector, nowhere when the address is
 * unset, and otherwise the collector with the header it asks for, when one is given. Cloudflare sends the site's own
 * traces and logs to its two OTLP paths (`traces`, `logs`); the model's Worker sends its own spans, logs and metrics to
 * the same collector from its base address (`collector`), each signal's path added by its exporter (Benjamin,
 * 2026-11-26, "Same rule, same collector").
 *
 * @example
 * telemetryFor({ stage: "staging", source: plan.telemetry, address: O.some("https://otel.example.test/"), authorization: O.none() })
 * // Success(Some({ collector: "https://otel.example.test", traces: "https://otel.example.test/v1/traces", ... }))
 *
 * @category rules
 */
export const telemetryFor = <Secret>(input: {
  readonly stage: string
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
> => {
  if (input.source.to === "nowhere" || O.isNone(input.address)) return Result.succeed(O.none())
  const { address: variable } = input.source
  return O.match(S.decodeOption(CollectorAddress)(input.address.value), {
    onNone: () => Result.fail(UnreadableCollector.make({ stage: input.stage, variable })),
    onSome: (address) =>
      Result.succeed(
        O.some({
          collector: address,
          traces: `${address}/v1/traces`,
          logs: `${address}/v1/logs`,
          authorization: input.authorization
        })
      )
  })
}

/**
 * What the stack hands the model's Worker for its own spans, logs and metrics (host-05): the collector's base address
 * and header wherever the stage's telemetry goes (`telemetryFor`), and none wherever it goes nowhere, so the Worker
 * binds no exporter there (Benjamin, 2026-11-26, "Same rule, same collector"). The Worker's own default is none too,
 * so a stack that handed it nothing would type-check and send nothing: the stack hands it this, and the plan guard's
 * test reads that it does (`packages/tooling/tool/cli/test/PlanCheck.test.ts`).
 *
 * @example
 * modelCollectorFor(O.some({ collector: "https://otel.example.test", traces: "...", logs: "...", authorization: O.none() }))
 * // Some({ url: "https://otel.example.test", authorization: None })
 *
 * @category rules
 */
export const modelCollectorFor = <Secret>(
  sendsTo: O.Option<{ readonly collector: string; readonly authorization: O.Option<Secret> }>
): O.Option<{ readonly url: string; readonly authorization: O.Option<Secret> }> =>
  O.map(sendsTo, ({ collector, authorization }) => ({ url: collector, authorization }))

/**
 * The variable of the Cloudflare token every preview's and staging's deploy job takes: the owner's own account-owned
 * token for the previews' account (Benjamin, 2026-11-22: "Use my own token"), which the repository's stack writes to
 * GitHub and never mints.
 *
 * @category constants
 */
export const previewTokenVariable = "PREVIEW_CLOUDFLARE_API_TOKEN"

/**
 * The variable of the previews' Cloudflare account id, kept beside that token.
 *
 * @category constants
 */
export const previewAccountVariable = "PREVIEW_CLOUDFLARE_ACCOUNT_ID"

/**
 * The repository's stack was deployed without the token the previews' and staging's jobs deploy with.
 *
 * @category errors
 */
export class MissingPreviewToken extends S.TaggedError<MissingPreviewToken, { readonly brand: unique symbol }>(
  $I`MissingPreviewToken`
)(
  "MissingPreviewToken",
  { variable: S.String.pipe(S.annotateKey({ description: "The variable that should hold the token" })) },
  $I.annoteError<MissingPreviewToken>("MissingPreviewToken", {
    description: "The repository's stack deployed without the Cloudflare token previews and staging deploy with"
  })
) {
  /** What is missing and where its reference is written. */
  override get message(): string {
    return (
      `The repository's stack has no Cloudflare token for previews and staging: ${this.variable} is not set, so no ` +
      `pull request could get a preview and main could not reach staging. Write the references ` +
      `${this.variable}="op://<vault>/<item>/<field>" and ${previewAccountVariable}="op://<vault>/<item>/<field>" ` +
      `in packages/infra/env/op.env.local (git ignores it) and deploy the stack again; it asks 1Password for both. ` +
      `If they are written there already, one of three things kept 1Password's answer out: CI is set in your shell ` +
      `(the stack then asks 1Password for nothing, as in a workflow: unset it), the 1Password field is empty, or ` +
      `${this.variable} is exported empty in your shell (an empty one is used before 1Password's answer: unset it).`
    )
  }
}

/**
 * `MissingPreviewToken` on the wire.
 *
 * @category errors
 */
export declare namespace MissingPreviewToken {
  export interface Encoded {
    readonly _tag: "MissingPreviewToken"
    readonly variable: string
  }
}

/**
 * The token the previews' and staging's jobs deploy with: the one the owner gave, or the stack stops. None is minted,
 * because the login this stack is deployed with does not reach the previews' account.
 *
 * @example givenPreviewToken(O.none()) // Result.fail(MissingPreviewToken)
 */
export const givenPreviewToken = <Token>(given: O.Option<Token>): Result.Result<Token, MissingPreviewToken> =>
  O.match(given, {
    onNone: () => Result.fail(MissingPreviewToken.make({ variable: previewTokenVariable })),
    onSome: Result.succeed
  })

/**
 * The variable that deploys a stage without its model key on purpose, when set to `true`.
 *
 * @category constants
 */
export const withoutModelKeyFlag = "DEPLOY_WITHOUT_MODEL_KEY"

/**
 * A stage whose plan names a model key was deployed with none, and nobody said that was meant.
 *
 * @category errors
 */
export class MissingModelKey extends S.TaggedError<MissingModelKey, { readonly brand: unique symbol }>(
  $I`MissingModelKey`
)(
  "MissingModelKey",
  {
    stage: S.String.pipe(S.annotateKey({ description: "The stage being deployed" })),
    variable: S.String.pipe(S.annotateKey({ description: "The variable that should hold the key" }))
  },
  $I.annoteError<MissingModelKey>("MissingModelKey", {
    description: "A stage whose plan names a model key, deployed with none and without the flag that means it"
  })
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

/**
 * `MissingModelKey` on the wire.
 *
 * @category errors
 */
export declare namespace MissingModelKey {
  export interface Encoded {
    readonly _tag: "MissingModelKey"
    readonly stage: string
    readonly variable: string
  }
}

/**
 * The model key a stage is deployed with. A stage whose plan names none gets none, whatever the environment holds.
 * A stage whose plan names one stops without it (decision "infra, a missing model key"): a mistyped name would
 * otherwise show only as "answered by rules". The flag deploys without one on purpose.
 *
 * @example modelKeyFor({ stage: "prod", source: FromEnvironment.make({ variable: "OPENROUTER_API_KEY" }), key: O.none(), withoutOnPurpose: false }) // Result.fail(MissingModelKey)
 * @example modelKeyFor({ stage: "pr-42", source: NotGiven.make({}), key: O.some(key), withoutOnPurpose: false }) // Result.succeed(O.none())
 */
export const modelKeyFor = <Key>(input: {
  readonly stage: string
  readonly source: SettingSource | StagePlan["modelKey"]
  readonly key: O.Option<Key>
  readonly withoutOnPurpose: boolean
}): Result.Result<O.Option<Key>, MissingModelKey> => {
  if (input.source.from === "nowhere") return Result.succeed(O.none())
  if (O.isSome(input.key) || input.withoutOnPurpose) return Result.succeed(input.key)
  return Result.fail(MissingModelKey.make({ stage: input.stage, variable: input.source.variable }))
}
