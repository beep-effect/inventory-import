/**
 * The steps of an `infra setup` run as data, and what a run and a dry run say of them: the map, each step's title,
 * the calls it may start and what a deploy is given. `InfraSetup.task.ts` runs them.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import type * as R from "effect/Record"
import * as Result from "effect/Result"

import {
  has,
  localEnvFile,
  opEnvFile,
  outranking,
  previewAccessName,
  previewAccountIdName,
  previewPasswordItem,
  previewPasswordName,
  previewTokenName,
  productionTokenName,
  productionZone,
  repositoryStack,
  shellQuoted,
  signUpName,
  stagingAccountIdName,
  stagingPasswordName,
  stagingTokenName,
  strayLines
} from "./InfraSetup.rules.ts"
import type { Account, Call, Found, SetupOptions, SetupSize } from "./InfraSetup.schema.ts"
import { PreviewAccount, toolCall } from "./InfraSetup.schema.ts"
import { ReferenceState, Role, Step, TakenLine, Target } from "./InfraSetup.schema.ts"
import type { Given } from "./Workstation.service.ts"

/** The account roles needed by the requested setup sizes. */
const setupRoles = (sizes: ReadonlyArray<SetupSize>): ReadonlyArray<Role> => [
  ...(has(sizes, "test-stage") || has(sizes, "staging") ? ["Preview" as const] : []),
  ...(has(sizes, "staging") || has(sizes, "production") ? ["Production" as const] : [])
]

/** Steps that prepare the preview account, when it is needed. */
const previewSteps = ({
  roles,
  staging
}: {
  readonly roles: ReadonlyArray<Role>
  readonly staging: boolean
}): ReadonlyArray<Step> =>
  A.contains(roles, "Preview")
    ? [
        // A preview run by hand from this profile asks 1Password for the previews' password.
        Step.cases.Profile.make({ role: "Preview", github: false, onePassword: staging }),
        Step.cases.StateStore.make({ role: "Preview" })
      ]
    : []

/**
 * The steps of a run, in order. 1Password comes first where it is needed at all, then Cloudflare, then each size
 * from the smallest: a test stage is deployed before anything is asked about production.
 *
 * **Example** (Preparing a test stage in the preview account)
 *
 * ```ts
 * import * as A from "effect/Array"
 * import { stepsFor } from "./InfraSetupSteps.rules.ts"
 *
 * const steps = stepsFor(["test-stage"])
 * A.map(steps, (step) => step._tag) // => ["Cloudflare", "Profile", "StateStore", "Deploy"]
 * ```
 *
 * @category getters
 */
export const stepsFor = (sizes: ReadonlyArray<SetupSize>): ReadonlyArray<Step> => {
  const test = has(sizes, "test-stage")
  const staging = has(sizes, "staging")
  const production = has(sizes, "production")
  const roles = setupRoles(sizes)
  return [
    ...(staging ? [Step.cases.PreviewPassword.make({})] : []),
    ...(A.isReadonlyArrayNonEmpty(roles) ? [Step.cases.Cloudflare.make({ roles })] : []),
    ...previewSteps({ roles, staging }),
    ...(test ? [Step.cases.Deploy.make({ target: "TestStage" })] : []),
    ...(A.contains(roles, "Production")
      ? [
          Step.cases.Profile.make({ role: "Production", github: staging, onePassword: true }),
          Step.cases.StateStore.make({ role: "Production" })
        ]
      : []),
    ...(staging ? [Step.cases.GitHubLogin.make({}), Step.cases.Deploy.make({ target: "Repository" })] : []),
    ...(production ? [Step.cases.Deploy.make({ target: "Production" })] : [])
  ]
}

/**
 * What a step is about, in a few words naming the account it works in: the heading a run prints above it and the
 * line the map at the start lists it by, so `Step 4 of 8` never stands alone.
 *
 * **Example** (Describing the preview deployment state store)
 *
 * ```ts
 * import { Step } from "./InfraSetup.schema.ts"
 * import { stepTitle } from "./InfraSetupSteps.rules.ts"
 *
 * stepTitle(Step.cases.StateStore.make({ role: "Preview" })) // => "Alchemy's record of what is deployed, in the previews' account"
 * ```
 *
 * @category formatting
 */
export const stepTitle: (step: Step) => string = Step.match({
  PreviewPassword: () => "the previews' password, in 1Password",
  Cloudflare: (step) =>
    step.roles.length === 2
      ? "which Cloudflare account is the previews' and which is production's"
      : `which Cloudflare account is ${A.contains(step.roles, "Preview") ? "the previews'" : "production's"}`,
  Profile: (step) => `the Alchemy profile for ${Role.whoseAccount(step.role)} account`,
  StateStore: (step) => `Alchemy's record of what is deployed, in ${Role.whoseAccount(step.role)} account`,
  GitHubLogin: () => "who approves a production deploy, on GitHub",
  Deploy: (step) =>
    Target.match(step.target, {
      TestStage: () => "deploy your test stage, in the previews' account",
      Repository: () => "deploy the repository's stack: GitHub's environments, their secrets and rules",
      Production: () => "deploy production, in production's account"
    })
})

/**
 * What each size a run was given reaches, said before anything else. `--staging` is the one whose name misleads:
 * it deploys no staging, it sets up what GitHub holds so the workflow can deploy, and that reaches three accounts.
 *
 * @category formatting
 */
export const sizesSaid = (sizes: ReadonlyArray<SetupSize>): ReadonlyArray<string> => [
  ...(has(sizes, "test-stage") ? ["`--test-stage`: a test stage of your own, in the previews' account."] : []),
  ...(has(sizes, "staging")
    ? [
        "`--staging`: the repository's stack, which deploys no stage itself. It writes what GitHub must hold so the workflow can deploy previews, staging and production. It reads separate Cloudflare credentials for previews, staging and production. Production needs an expiring user-owned token for its account and the beep-effect.com zone."
      ]
    : []),
  ...(has(sizes, "production") ? ["`--production`: production itself, in production's account."] : [])
]

/**
 * The map a run prints before its first step: what its sizes reach, then every step by its title, numbered as the
 * headings are. Nothing is made or deployed without a yes, and the map says so.
 *
 * @category formatting
 */
export const runMap = (sizes: ReadonlyArray<SetupSize>): ReadonlyArray<string> => {
  const steps = stepsFor(sizes)
  return [
    ...sizesSaid(sizes),
    `This run has ${steps.length} steps. Each says what it found; nothing is made or deployed without your yes.`,
    ...A.map(steps, (step, index) => `  ${index + 1}. ${stepTitle(step)}`)
  ]
}

const alchemy = (...args: ReadonlyArray<string>): Call => toolCall({ command: "bunx", args: ["alchemy", ...args] })

/**
 * Select the preview or production profile for a setup role.
 *
 * @category getters
 */
export const profileOf: {
  /**
   * Data-last. Selecting the production profile by role.
   *
   * **Example** (Selecting the production profile by role)
   *
   * ```ts
   * import { profileOf } from "./InfraSetupSteps.rules.ts"
   * import * as O from "effect/Option"
   * import { setupOptions } from "./InfraSetup.schema.ts"
   *
   * const options = setupOptions({ sizes: ["test-stage"], dryRun: true, user: "alex", vault: O.none(), previewAccount: O.none(), productionAccount: O.none(), previewProfile: "sandbox", productionProfile: "live", approver: O.none() })
   *
   * profileOf("Production")(options) // => "live"
   * ```
   */
  (role: Role): (options: SetupOptions) => string
  /**
   * Data-first. Using the isolated profile for previews.
   *
   * **Example** (Using the isolated profile for previews)
   *
   * ```ts
   * import { profileOf } from "./InfraSetupSteps.rules.ts"
   * import * as O from "effect/Option"
   * import { setupOptions } from "./InfraSetup.schema.ts"
   *
   * const options = setupOptions({ sizes: ["test-stage"], dryRun: true, user: "alex", vault: O.none(), previewAccount: O.none(), productionAccount: O.none(), previewProfile: "sandbox", productionProfile: "live", approver: O.none() })
   *
   * profileOf(options, "Preview") // => "sandbox"
   * ```
   */
  (options: SetupOptions, role: Role): string
} = dual(2, (options: SetupOptions, role: Role) =>
  Role.match(role, { Preview: () => options.previewProfile, Production: () => options.productionProfile })
)

/**
 * The stage a deploy step names.
 *
 * @category getters
 */
export const stageOf: {
  /**
   * Data-last. Selecting the repository stack’s fixed stage.
   *
   * **Example** (Selecting the repository stack’s fixed stage)
   *
   * ```ts
   * import { stageOf } from "./InfraSetupSteps.rules.ts"
   * import * as O from "effect/Option"
   * import { setupOptions } from "./InfraSetup.schema.ts"
   *
   * const options = setupOptions({ sizes: ["test-stage"], dryRun: true, user: "alex", vault: O.none(), previewAccount: O.none(), productionAccount: O.none(), previewProfile: "sandbox", productionProfile: "live", approver: O.none() })
   *
   * stageOf("Repository")(options) // => "prod"
   * ```
   */
  (target: Target): (options: SetupOptions) => string
  /**
   * Data-first. Giving a test stage the operator’s name.
   *
   * **Example** (Giving a test stage the operator’s name)
   *
   * ```ts
   * import { stageOf } from "./InfraSetupSteps.rules.ts"
   * import * as O from "effect/Option"
   * import { setupOptions } from "./InfraSetup.schema.ts"
   *
   * const options = setupOptions({ sizes: ["test-stage"], dryRun: true, user: "alex", vault: O.none(), previewAccount: O.none(), productionAccount: O.none(), previewProfile: "sandbox", productionProfile: "live", approver: O.none() })
   *
   * stageOf(options, "TestStage") // => "test_alex"
   * ```
   */
  (options: SetupOptions, target: Target): string
} = dual(2, (options: SetupOptions, target: Target) =>
  Target.match(target, {
    TestStage: () => `test_${options.user}`,
    Repository: () => "prod",
    Production: () => "prod"
  })
)

/**
 * The call that plans or deploys one target. A deploy carries `--yes` because the owner has just read this plan
 * and said yes to this command's question about it. The stacks resolve their own 1Password references during deployment.
 *
 * @category constructors
 */
// literal-case: the Alchemy CLI's subcommands plan and deploy
export const deployCall: {
  /**
   * Data-last. Building the approved production deploy arguments.
   *
   * **Example** (Building the approved production deploy arguments)
   *
   * ```ts
   * import { deployCall } from "./InfraSetupSteps.rules.ts"
   * import * as O from "effect/Option"
   * import { setupOptions } from "./InfraSetup.schema.ts"
   *
   * const options = setupOptions({ sizes: ["test-stage"], dryRun: true, user: "alex", vault: O.none(), previewAccount: O.none(), productionAccount: O.none(), previewProfile: "sandbox", productionProfile: "live", approver: O.none() })
   *
   * deployCall("Production", "deploy")(options).args // => ["alchemy", "deploy", "--stage", "prod", "--profile", "live", "--yes"]
   * ```
   */
  (target: Target, verb: "plan" | "deploy"): (options: SetupOptions) => Call
  /**
   * Data-first. Planning a test stage without confirmation flags.
   *
   * **Example** (Planning a test stage without confirmation flags)
   *
   * ```ts
   * import { deployCall } from "./InfraSetupSteps.rules.ts"
   * import * as O from "effect/Option"
   * import { setupOptions } from "./InfraSetup.schema.ts"
   *
   * const options = setupOptions({ sizes: ["test-stage"], dryRun: true, user: "alex", vault: O.none(), previewAccount: O.none(), productionAccount: O.none(), previewProfile: "sandbox", productionProfile: "live", approver: O.none() })
   *
   * deployCall(options, "TestStage", "plan").args // => ["alchemy", "plan", "--stage", "test_alex", "--profile", "sandbox"]
   * ```
   */
  (options: SetupOptions, target: Target, verb: "plan" | "deploy"): Call
} = dual(3, (options: SetupOptions, target: Target, verb: "plan" | "deploy"): Call => {
  const yes = verb === "deploy" ? ["--yes"] : []
  return Target.match(target, {
    TestStage: () => alchemy(verb, "--stage", stageOf(options, target), "--profile", options.previewProfile, ...yes),
    Repository: () => alchemy(verb, repositoryStack, "--stage", "prod", "--profile", options.productionProfile, ...yes),
    Production: () => alchemy(verb, "--stage", "prod", "--profile", options.productionProfile, ...yes)
  })
})

/**
 * Render a planned command and its arguments for the operator.
 *
 * @category formatting
 */
export const shown = (call: Pick<Call, "command" | "args">) => A.join([call.command, ...call.args], " ")

/**
 * The question that names production's account: the one zone of that name that is active, in any account cf sees.
 *
 * @category constants
 */
export const zoneCall = toolCall({
  command: "cf",
  args: ["zones", "list", "--name", productionZone, "--status", "active"]
})

/**
 * Select the discovered production account or the chosen preview account for a role.
 *
 * @category getters
 */
export const accountOf: {
  /**
   * Data-last. Keeping the production account unset until chosen.
   *
   * **Example** (Keeping the production account unset until chosen)
   *
   * ```ts
   * import { accountOf } from "./InfraSetupSteps.rules.ts"
   * import * as O from "effect/Option"
   * import { Account, Found, PreviewAccount } from "./InfraSetup.schema.ts"
   *
   * const account = Account.make({ id: "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa", name: "Preview" })
   * const found = Found.initial({ preview: PreviewAccount.cases.Chosen.make({ account }) })
   *
   * O.isNone(accountOf("Production")(found)) // => true
   * ```
   */
  (role: Role): (found: Found) => O.Option<Account>
  /**
   * Data-first. Reading the named preview account.
   *
   * **Example** (Reading the named preview account)
   *
   * ```ts
   * import { accountOf } from "./InfraSetupSteps.rules.ts"
   * import * as O from "effect/Option"
   * import { Account, Found, PreviewAccount } from "./InfraSetup.schema.ts"
   *
   * const account = Account.make({ id: "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa", name: "Preview" })
   * const found = Found.initial({ preview: PreviewAccount.cases.Chosen.make({ account }) })
   *
   * O.map(accountOf(found, "Preview"), (chosen) => chosen.name) // => O.some("Preview")
   * ```
   */
  (found: Found, role: Role): O.Option<Account>
} = dual(2, (found: Found, role: Role) =>
  Role.match(role, { Preview: () => PreviewAccount.previewChosen(found.preview), Production: () => found.production })
)

/**
 * The account a line is about, always the same way: its role first, then what tells it apart, its name when cf gave
 * one (for the previews' account by its token, its workers.dev subdomain) and the id its profile deploys into. Every
 * question that makes something says this, so a yes is always about an account he can tell from his others.
 *
 * @category formatting
 */
export const accountSaid: {
  /**
   * Data-last. Identifying the preview account by its worker subdomain.
   *
   * **Example** (Identifying the preview account by its worker subdomain)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { PreviewAccount, Found } from "./InfraSetup.schema.ts"
   * import { accountSaid } from "./InfraSetupSteps.rules.ts"
   *
   * const preview = PreviewAccount.cases.ByToken.make({ subdomain: O.some("sample.workers.dev") })
   * const found = Found.initial({ preview })
   * accountSaid("Preview")(found) // => "the previews' account (sample.workers.dev)"
   * ```
   */
  (role: Role): (found: Found) => string
  /**
   * Data-first. Identifying the preview account by its worker subdomain.
   *
   * **Example** (Identifying the preview account by its worker subdomain)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { PreviewAccount, Found } from "./InfraSetup.schema.ts"
   * import { accountSaid } from "./InfraSetupSteps.rules.ts"
   *
   * const preview = PreviewAccount.cases.ByToken.make({ subdomain: O.some("sample.workers.dev") })
   * const found = Found.initial({ preview })
   * accountSaid(found, "Preview") // => "the previews' account (sample.workers.dev)"
   * ```
   */
  (found: Found, role: Role): string
} = dual(2, (found: Found, role: Role): string => {
  const id = Role.match(role, { Preview: () => found.held.preview, Production: () => found.held.production })
  const named = O.map(accountOf(found, role), (account) => `"${account.name}"`)
  const name = Role.is.Preview(role) ? O.orElse(named, () => PreviewAccount.previewSubdomain(found.preview)) : named
  const which = Role.is.Preview(role) ? "the previews' account" : "production's account"
  const marks = A.getSomes([name, id])
  return A.isReadonlyArrayNonEmpty(marks) ? `${which} (${A.join(marks, ", ")})` : which
})

/**
 * Variables a deploy is given beside the references 1Password fills: names, ids and a flag, none of them secret.
 *
 * @category getters
 */
export const givenFor = (input: {
  readonly target: Target
  readonly found: Found
  readonly options: SetupOptions
  readonly modelKey: ReferenceState
}): Given => {
  const withoutKey: Given = ReferenceState.is.Reference(input.modelKey) ? {} : { DEPLOY_WITHOUT_MODEL_KEY: "true" }
  return Target.match(input.target, {
    // A terminal is not proof of a person, so this command's deploy asks the stack to leave the minted password out.
    TestStage: (): Given => ({ HIDE_TEST_ACCOUNT_PASSWORD: "true" }),
    Repository: (): Given => ({
      ...O.match(input.found.production, {
        onNone: () => ({}),
        onSome: (account) => ({ PRODUCTION_CLOUDFLARE_ACCOUNT_ID: account.id })
      }),
      ...O.match(PreviewAccount.previewChosen(input.found.preview), {
        onNone: () => ({}),
        onSome: (account) => ({ PREVIEW_CLOUDFLARE_ACCOUNT_ID: account.id })
      }),
      ...O.match(input.found.approver, { onNone: () => ({}), onSome: (login) => ({ PRODUCTION_APPROVER: login }) }),
      ...withoutKey
    }),
    Production: (): Given => withoutKey
  })
}

const givenNames: R.ReadonlyRecord<Target, ReadonlyArray<string>> = {
  TestStage: [],
  Repository: ["PRODUCTION_CLOUDFLARE_ACCOUNT_ID", "PREVIEW_CLOUDFLARE_ACCOUNT_ID", "PRODUCTION_APPROVER"],
  Production: []
}

/**
 * What `--dry-run` prints for one step: what it looks for, and each command a run may start, word for word. A
 * value only a run can find is named in angle brackets.
 *
 * @category formatting
 */
export const described = (options: SetupOptions): ((step: Step) => ReadonlyArray<string>) =>
  Step.match({
    PreviewPassword: () => [
      `1Password: the previews' password. Looks in ${opEnvFile} for ${previewPasswordName}; a reference already there is left alone.`,
      "  op vault list --format json",
      "  op item list --vault <vault id> --format json",
      `  op item create --category password --title "${previewPasswordItem}" --vault <vault id> --generate-password   (only when no item has that title; its output is thrown away)`,
      `  then writes ${previewPasswordName}=op://<vault id>/<item id>/password to ${opEnvFile}: a reference, never a value`
    ],
    Cloudflare: (step) => [
      `Cloudflare: which account is for ${A.join(step.roles, " and for ")}. Logs in only when cf is not logged in; the login is yours, in the browser.`,
      `  when ${localEnvFile} names ${previewTokenName} and ${previewAccountIdName}: the previews' account is that one, with no login; its profile is connected under \`op run --env-file ${localEnvFile}\` after \`cf accounts tokens verify\` and \`get\` say what the token allows`,
      "  cf auth whoami",
      "  cf auth login   (only when not logged in)",
      `  ${shown(zoneCall)}   (the account that holds it is production's; you are shown both roles and asked. With --staging or --production, a run stops when cf cannot name that account)`
    ],
    Profile: (step) => {
      const name = profileOf(options, step.role)
      return [
        `Alchemy profile "${name}" (${Role.roleWords(step.role)} account), connected to Cloudflare${step.github ? ", GitHub" : ""}${step.onePassword ? " and 1Password" : ""}. One that is there and connected is left alone.`,
        "  bunx alchemy profile list",
        `  bunx alchemy profile show --profile ${name}   (which account it deploys into, compared with the one named before anything is made)`,
        `  bunx alchemy profile create ${name}   (only when there is none)`,
        `  bunx alchemy profile edit --profile ${name} --add Cloudflare${step.github ? " --add GitHub" : ""}${step.onePassword ? " --add 1Password" : ""}   (only what is not connected; the browser login and the account are yours to pick)`
      ]
    },
    StateStore: (step) => [
      `The state store in the ${Role.roleWords(step.role)} account: asks first, then makes it or adopts the one that is there.`,
      `  bunx alchemy state bootstrap --profile ${profileOf(options, step.role)}   (an account with no workers.dev subdomain yet fails here; the stop says so)`
    ],
    GitHubLogin: () => [
      "GitHub: who approves a production deploy. Logs in only when gh is not logged in.",
      "  gh api user --jq .login",
      "  gh auth login   (only when not logged in)"
    ],
    Deploy: (step) => {
      const names = givenNames[step.target]
      const given = A.isReadonlyArrayNonEmpty(names)
        ? [
            `  given: ${A.join(names, ", ")}${step.target === "TestStage" ? "" : ", and DEPLOY_WITHOUT_MODEL_KEY=true when op.env names no model key"}`
          ]
        : []
      return [
        `Deploy ${Target.match(step.target, {
          TestStage: () => `your test stage, ${stageOf(options, step.target)}`,
          Repository: () => "the repository's stack (GitHub's environments, their secrets, the rules)",
          Production: () => "production"
        })}: the plan is shown, you are asked, and only a yes deploys.`,
        `  ${shown(deployCall(options, step.target, "plan"))}`,
        `  ${shown(deployCall(options, step.target, "deploy"))}   (only after your yes)`,
        ...given,
        ...(step.target === "Repository"
          ? [
              `  the stack asks 1Password itself for the previews' password, the model key, ${previewAccessName} (who may open a preview), ${signUpName} (production's sign-up list), and the separate passwords and Cloudflare credentials for previews and staging (${localEnvFile}); it writes the two lists to GitHub as secrets and keeps the staging credentials in the staging environment`
            ]
          : [])
      ]
    }
  })

/** A token and its account may both be supplied through references or both be absent. */
const validPreviewPair = (pair: readonly [TakenLine, TakenLine]): boolean =>
  A.every(pair, TakenLine.guards.Missing) || A.every(pair, TakenLine.guards.Reference)

/** Dedicated credential references belong in the ignored file. */
const misplacedCredentialsStop = (credentials: ReadonlyArray<readonly [string, TakenLine]>): O.Option<string> => {
  const misplaced = A.filterMap(credentials, ([name, given]) =>
    !TakenLine.guards.Missing(given) && given.file === opEnvFile ? Result.succeed(name) : Result.failVoid
  )
  if (!A.isReadonlyArrayNonEmpty(misplaced)) return O.none()

  const one = misplaced.length === 1
  return O.some(
    `${opEnvFile} names ${A.join(misplaced, " and ")}, and the repository's stack would take ${one ? "it" : "them"} from there. Your own credential references go in ${localEnvFile} (git ignores it): move ${one ? "that line" : "those lines"} there, then run this again. Nothing was started.`
  )
}

/** Without 1Password references a rerun could close production sign-up or leave previews open. */
const missingListsStop = ({
  access,
  signUp,
  sizes
}: {
  readonly access: TakenLine
  readonly signUp: TakenLine
  readonly sizes: ReadonlyArray<SetupSize>
}): O.Option<string> => {
  const staging = has(sizes, "staging")
  const lists = A.filter(
    [
      [previewAccessName, access, staging, "the emails that may open a preview"],
      [signUpName, signUp, staging || has(sizes, "production"), "production's sign-up list (emails, or closed)"]
    ] as const,
    ([, line, needed]) => needed && !TakenLine.guards.Reference(line)
  )
  if (!A.isReadonlyArrayNonEmpty(lists)) return O.none()

  const lines = A.join(
    A.map(lists, ([name]) => `${name}="op://<vault>/<item>/<field>"`),
    " and "
  )
  const what = A.join(
    A.map(lists, ([name, , , said]) => `${name}, ${said}`),
    "; "
  )
  return O.some(
    `The stacks ask 1Password for ${what}, on one line separated by commas. Use the PATH op shim and pass the value on stdin to create ${lists.length === 1 ? "a 1Password item for it" : "a 1Password item for each list"}. If the write fails, run op-doctor and address the failing line. Write ${lines} into ${localEnvFile} (git ignores it), then run this again. Nothing was started; no line was printed.`
  )
}

/** Refuses missing staging credentials and previews without a token. */
const stagingReferencesStop = ({
  staging,
  previewByToken,
  stagingCredentials
}: {
  readonly staging: boolean
  readonly previewByToken: boolean
  readonly stagingCredentials: ReadonlyArray<readonly [string, TakenLine]>
}): O.Option<string> => {
  if (staging && !previewByToken) {
    return O.some(
      `The repository's stack gives previews your own token for the previews' account, and makes none there. Write ${previewTokenName}="op://<vault>/<item>/<field>" and ${previewAccountIdName}="op://<vault>/<item>/<field>" into ${localEnvFile} (git ignores it), then run this again. Nothing was started.`
    )
  }
  const missing = A.filter(stagingCredentials, ([, line]) => !TakenLine.guards.Reference(line))
  if (A.isReadonlyArrayNonEmpty(missing)) {
    const lines = A.map(missing, ([name]) => `${name}="op://<vault>/<item>/<field>"`)
    return O.some(
      `The repository's stack needs separate staging credentials and a dedicated production token. Write ${A.join(lines, " and ")} into ${localEnvFile} (git ignores it), then run this again. Nothing was started; no line was printed.`
    )
  }
  return O.none()
}

/**
 * Checks the committed and local references before setup begins: a line of op.env that is
 * not a reference, his token's names taken from op.env, one of the two names without the other or not a reference,
 * and staging without them. The run stops with it and the dry run says it, so the two never differ.
 *
 * @category getters
 */
export const filesStop = (input: {
  readonly committed: string
  readonly token: TakenLine
  readonly accountId: TakenLine
  readonly productionToken: TakenLine
  readonly stagingToken: TakenLine
  readonly stagingAccountId: TakenLine
  readonly stagingPassword: TakenLine
  /** The lines the stacks take the emails that may open a preview, and production's sign-up list, from. */
  readonly access: TakenLine
  readonly signUp: TakenLine
  readonly previewByToken: boolean
  readonly sizes: ReadonlyArray<SetupSize>
}): O.Option<string> => {
  const { token, accountId } = input
  // The tracked file holds comments and references and nothing else: a value typed there in any form would be
  // committed with the reference this command writes, so any other line stops the run before it writes or says so.
  const stray = strayLines(input.committed)
  if (A.isReadonlyArrayNonEmpty(stray)) {
    return O.some(
      `${opEnvFile} is tracked by git and holds only comments and lines NAME=op://vault/item/field. Line ${A.join(A.map(stray, String), ", ")} is neither. If a value was typed there, take it out (and change it wherever it came from if the file was ever committed), then run this again. Nothing was started; no line was printed.`
    )
  }
  const staging = has(input.sizes, "staging")
  const stagingCredentials = staging
    ? ([
        [productionTokenName, input.productionToken],
        [stagingTokenName, input.stagingToken],
        [stagingAccountIdName, input.stagingAccountId],
        [stagingPasswordName, input.stagingPassword]
      ] as const)
    : []
  const misplaced = misplacedCredentialsStop([
    [previewTokenName, token],
    [previewAccountIdName, accountId],
    ...stagingCredentials
  ])
  if (O.isSome(misplaced)) return misplaced
  if (!validPreviewPair([token, accountId])) {
    return O.some(
      `${localEnvFile} must name both ${previewTokenName} and ${previewAccountIdName} as op:// references (a name with a space in quotes), or neither; the last line of each name is the one taken. Nothing was started; no line was printed.`
    )
  }
  const missing = stagingReferencesStop({ staging, previewByToken: input.previewByToken, stagingCredentials })
  if (O.isSome(missing)) return missing
  return missingListsStop(input)
}

/**
 * What `--dry-run` prints: every step in order, and that nothing was started.
 *
 * @category formatting
 */
export const dryRun = (input: {
  readonly options: SetupOptions
  /** Whether his own file names the previews' token: a run then asks cf nothing about that account. */
  readonly previewByToken: boolean
  /** Reason the current references would prevent setup from starting. */
  readonly stopsBefore?: O.Option<string>
}): ReadonlyArray<string> => {
  const { options, previewByToken } = input
  return [
    "Dry run: nothing is started and nothing is written. A run would do these steps, in this order:",
    ...sizesSaid(options.sizes),
    `A run stops before its first tool when one of these is set in your shell or named in the root .env, since a deploy would use it in place of what the run checks: ${A.join(outranking(options.sizes), ", ")}.`,
    ...O.match(input.stopsBefore ?? O.none(), {
      onNone: () => [],
      onSome: (said) => [`As things are, a run stops before step 1: ${said}`]
    }),
    ...(has(options.sizes, "staging")
      ? [
          `Before step 1, the staging token in ${localEnvFile} is checked: ${shown(asStaging("cf accounts tokens verify"))}.`
        ]
      : []),
    ...(previewByToken
      ? [
          `Before step 1, the previews' token (${localEnvFile}) is checked, and the previews' account is asked of cf in no step:`,
          `  op run --env-file ${localEnvFile} -- sh -c 'CLOUDFLARE_API_TOKEN="$${previewTokenName}" CLOUDFLARE_ACCOUNT_ID="$${previewAccountIdName}" cf accounts tokens verify'`,
          `  op run --env-file ${localEnvFile} -- sh -c '… cf accounts tokens get <token id>'`,
          `  ${shown({ command: subdomainCall.command, args: A.take(subdomainCall.args, 6) })} ${shellQuoted(A.last(subdomainCall.args).pipe(O.getOrElse(() => "")))}   (the account's workers.dev subdomain, which Alchemy's state store needs: a run stops when there is none yet)`,
          `  and the previews' profile is connected with: op run --env-file ${localEnvFile} -- bunx alchemy profile edit --profile ${options.previewProfile} --add Cloudflare --method stored --set apiToken=env:${previewTokenName} --set accountId=env:${previewAccountIdName}`
        ]
      : []),
    ...A.flatMap(stepsFor(options.sizes), (step, index) => {
      const [first, ...rest] = described(options)(step)
      return [`${index + 1}. ${first ?? ""}`, ...rest]
    })
  ]
}

const cloudflareWithReferences = (input: {
  readonly script: string
  readonly token: string
  readonly account: string
}): Call =>
  toolCall({
    command: "op",
    args: [
      "run",
      "--env-file",
      localEnvFile,
      "--",
      "sh",
      "-c",
      `CLOUDFLARE_API_TOKEN="$${input.token}" CLOUDFLARE_ACCOUNT_ID="$${input.account}" ${input.script}`
    ]
  })

/**
 * A call under 1Password with the previews' account and token under cf's names.
 *
 * @category constructors
 */
export const asPreviews = (script: string): Call =>
  cloudflareWithReferences({ script, token: previewTokenName, account: previewAccountIdName })

/**
 * A call under 1Password with staging's account and token under cf's names.
 *
 * @category constructors
 */
export const asStaging = (script: string): Call =>
  cloudflareWithReferences({ script, token: stagingTokenName, account: stagingAccountIdName })

/**
 * The question that asks Cloudflare for the previews' account's workers.dev subdomain, the one Alchemy's state store
 * asks (`GET /accounts/{id}/workers/subdomain`, in `resolveAccountId`) before it says the account "can't" be
 * accessed whatever the cause. cf has no command for it, so curl asks, under 1Password like the other calls of that
 * account; the token goes to curl on its input through the shell's own printf, never in an argument.
 *
 * @category constants
 */
export const subdomainCall = toolCall({
  command: "op",
  args: [
    "run",
    "--env-file",
    localEnvFile,
    "--",
    "sh",
    "-c",
    `printf 'Authorization: Bearer %s\\n' "$${previewTokenName}" | curl -sS -H @- "https://api.cloudflare.com/client/v4/accounts/$${previewAccountIdName}/workers/subdomain"`
  ]
})
