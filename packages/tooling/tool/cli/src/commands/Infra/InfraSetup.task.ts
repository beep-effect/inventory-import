/**
 * `infra setup`: the steps the repository's owner used to do by hand before anything is deployed
 * (`goals/infra/PLAN.md`, "What Benjamin does by hand"), as one command he runs on his workstation.
 *
 * It comes in three sizes, smallest first: a test stage (one Cloudflare account, an address on workers.dev), the
 * repository's stack (what GitHub must hold so the workflow can deploy previews, staging and production), and
 * production itself. The steps of a size are data (`stepsFor`), so `--dry-run` prints exactly the commands a run
 * would start, and a run does them in that order. Each step says what it found and what it will do before it does
 * it, and a step whose work is already done says so and does nothing, so the command can be run again.
 *
 * Must not break:
 * - No secret is read, printed, logged or put in an argument list. The preview password is made by 1Password with
 *   its output thrown away, and only its `op://` reference is written to `packages/infra/env/op.env`. A line of
 *   that file is never printed. The model key's line is the owner's to fill; this command only looks whether it is
 *   a reference.
 * - Every deploy is `plan`, shown on his terminal, then his yes, then `deploy`. A no deploys nothing.
 * - With no terminal, or with `CI` set, the command stops before its first step; only `--dry-run` runs without
 *   one, and it starts no tool at all. That keeps a workflow and a plain agent shell out. It does not prove a
 *   person: a program given a terminal passes it. So the rule that no agent runs this is a rule for agents, the
 *   command shows nothing secret itself (a test stage's minted password is left out of its deploy), and everything
 *   it makes waits for a yes.
 * - What the command tells its owner and what its children use come from one place. A variable that would outrank
 *   a profile or a 1Password reference, set in the shell or the root `.env`, stops the run before its first tool;
 *   each profile's own account is read and compared with the one named before anything is made with it; and every
 *   question that makes something names the account, by id, that it is about.
 * - A run again changes nothing it was not asked to: production's sign-up list and the emails that may open a
 *   preview are 1Password items the stacks ask for themselves (Benjamin, 2026-11-26), never a default, and a run
 *   without their references stops before step 1.
 * - Decision I4 holds until the owner says otherwise: production and the previews are two Cloudflare accounts, and
 *   a run that would give both roles to one account stops.
 *
 * @packageDocumentation
 */
import { $RepoCliId } from "@beep/identity/packages"
import { LiteralKit } from "@beep/schema/LiteralKit"
import * as A from "effect/Array"
import * as Config from "effect/Config"
import * as ConfigProvider from "effect/ConfigProvider"
import * as Effect from "effect/Effect"
import { dual, pipe } from "effect/Function"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import { RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import { Workstation } from "./Workstation.service.ts"
import { type Call, dryRun, runMap, shown, stepsFor, subdomainCall } from "./internal/plan.ts"
import {
  localEnvFile,
  opEnvFile,
  outranking,
  previewAccessName,
  previewAccountIdName,
  previewPasswordItem,
  previewPasswordName,
  previewTokenName,
  previewTokenNeeds,
  productionZone,
  signUpName
} from "./internal/names.ts"
import { onePasswordFailure, onePasswordSaid, reasonOf, referencesRefused, theApp } from "./internal/onePassword.ts"
import { envFilesFor, filesStop, namesIn, referenceGiven, withReference } from "./internal/references.ts"
import { deploy, gitHubLogin, profile, stateStore } from "./internal/steps.ts"
export {
  gitHubRepository,
  localEnvFile,
  modelKeyName,
  opEnvFile,
  outranking,
  previewAccessName,
  previewAccountIdName,
  previewPasswordItem,
  previewPasswordName,
  previewTokenName,
  previewTokenNeeds,
  productionZone,
  repositoryStack,
  signUpName
} from "./internal/names.ts"
export {
  envFilesFor,
  filesStop,
  namesIn,
  referenceGiven,
  referenceState,
  strayLines,
  withReference
} from "./internal/references.ts"
export { onePasswordFailure, onePasswordSaid, onePasswordUnreachable } from "./internal/onePassword.ts"
export type { Call } from "./internal/plan.ts"
export { dryRun, runMap, shellQuoted, sizesSaid, stepsFor, subdomainCall } from "./internal/plan.ts"
export { accountIn, described, givenFor, profilesOf, stateStoreFailed } from "./internal/steps.ts"

const $I = $RepoCliId.create("commands/Infra/InfraSetup.rules")

/**
 * How much to set up, smallest first.
 *
 * @category schemas
 */
export const SetupSize = LiteralKit(["test-stage", "staging", "production"]).pipe(
  $I.annoteSchema("SetupSize", {
    description:
      "How much infra setup does: a test stage in one account, the repository's stack that lets the workflow deploy, or production itself"
  })
)
export type SetupSize = typeof SetupSize.Type

/**
 * Which of the two Cloudflare accounts a step is about (decision I4).
 *
 * @category schemas
 */
export const Role = LiteralKit(["preview", "production"]).pipe(
  $I.annoteSchema("Role", {
    description: "The account that holds previews, test stages and staging, or the one that holds production"
  })
)
export type Role = typeof Role.Type

/**
 * What one deploy step deploys.
 *
 * @category schemas
 */
export const Target = LiteralKit(["test-stage", "repository", "production"]).pipe(
  $I.annoteSchema("Target", {
    description: "The owner's test stage, the repository's settings on GitHub, or the production stage"
  })
)
export type Target = typeof Target.Type

/**
 * One step of the setup, in the order `stepsFor` gives them.
 *
 * @category schemas
 */
export const Step = S.TaggedUnion({
  PreviewPassword: {},
  Cloudflare: {
    roles: S.Array(Role).pipe(S.annotateKey({ description: "The accounts this run needs an id for" }))
  },
  Profile: {
    role: Role.pipe(S.annotateKey({ description: "The account the Alchemy profile is for" })),
    github: S.Boolean.pipe(
      S.annotateKey({ description: "Whether the profile must also reach GitHub: the repository's stack does" })
    ),
    onePassword: S.Boolean.pipe(
      S.annotateKey({
        description:
          "Whether the profile must also reach 1Password: a stage whose plan reads a secret asks it through the profile"
      })
    )
  },
  StateStore: { role: Role.pipe(S.annotateKey({ description: "The account whose state store is made sure of" })) },
  GitHubLogin: {},
  Deploy: { target: Target.pipe(S.annotateKey({ description: "What is planned, shown, asked about and deployed" })) }
}).pipe($I.annoteSchema("Step", { description: "One step of infra setup: what it looks for and what it may start" }))
export type Step = typeof Step.Type

/** What the owner asked for on the command line. */
export interface SetupOptions {
  readonly sizes: ReadonlyArray<SetupSize>
  readonly dryRun: boolean
  /** The name in his test stage, `test_<user>`. */
  readonly user: string
  /** The 1Password vault for a new item, by name or id; asked when there are several and none is given. */
  readonly vault: O.Option<string>
  /** The Cloudflare account for each role, by name or id; asked when none is given. */
  readonly previewAccount: O.Option<string>
  readonly productionAccount: O.Option<string>
  /** The Alchemy profile for each role. */
  readonly previewProfile: string
  readonly productionProfile: string
  /** The GitHub login that approves a production deploy; his own when none is given. */
  readonly approver: O.Option<string>
}

/**
 * A setup that stopped, with the sentence that says why and what to do.
 *
 * @category errors
 */
export class SetupStopped extends S.TaggedError<SetupStopped, { readonly brand: unique symbol }>($I`SetupStopped`)(
  "SetupStopped",
  { message: S.String.pipe(S.annotateKey({ description: "Why the setup stopped and what the owner does next" })) },
  $I.annoteError<SetupStopped>("SetupStopped", { description: "An infra setup that stopped before finishing" })
) {}

export const stop = (message: string) => Effect.fail(SetupStopped.make({ message }))

export const has: {
  (size: SetupSize): (sizes: ReadonlyArray<SetupSize>) => boolean
  (sizes: ReadonlyArray<SetupSize>, size: SetupSize): boolean
} = dual(2, (sizes: ReadonlyArray<SetupSize>, size: SetupSize) => A.contains(sizes, size))

/**
 * What a step is about, in a few words naming the account it works in: the heading a run prints above it and the
 * line the map at the start lists it by, so "Step 4 of 8" never stands alone.
 *
 * @example
 * stepTitle(Step.cases.StateStore.make({ role: "preview" })) // "Alchemy's record of what is deployed, in the previews' account"
 */
export const stepTitle: (step: Step) => string = Step.match({
  PreviewPassword: () => "the previews' password, in 1Password",
  Cloudflare: (step) =>
    step.roles.length === 2
      ? "which Cloudflare account is the previews' and which is production's"
      : `which Cloudflare account is ${A.contains(step.roles, "preview") ? "the previews'" : "production's"}`,
  Profile: (step) => `the Alchemy profile for ${step.role === "preview" ? "the previews'" : "production's"} account`,
  StateStore: (step) =>
    `Alchemy's record of what is deployed, in ${step.role === "preview" ? "the previews'" : "production's"} account`,
  GitHubLogin: () => "who approves a production deploy, on GitHub",
  Deploy: (step) =>
    Target.match(step.target, {
      "test-stage": () => "deploy your test stage, in the previews' account",
      repository: () => "deploy the repository's stack: GitHub's environments, their secrets and rules",
      production: () => "deploy production, in production's account"
    })
})

/**
 * Whether a variable of `op.env` is given, without ever handing back what its line holds.
 *
 * @category schemas
 */
export const ReferenceState = LiteralKit(["missing", "reference", "not-a-reference"]).pipe(
  $I.annoteSchema("ReferenceState", {
    description:
      "A variable of op.env: no line that is not a comment, a line that is an op:// reference, or a line that is something else"
  })
)
export type ReferenceState = typeof ReferenceState.Type

/**
 * An id Cloudflare gives an account or a token: 32 lower-case hexadecimal digits. Read from cf's answers and written
 * into `op.env` lines and GitHub variables, so nothing but those digits may pass: a newline, a `/` or a quote in one
 * would add a line or redirect a reference.
 *
 * @category schemas
 */
export const CloudflareId = S.String.check(S.isPattern(/^[0-9a-f]{32}$/)).pipe(
  $I.annoteSchema("CloudflareId", { description: "A Cloudflare account's or token's id: 32 lower-case hex digits" })
)

/**
 * An id 1Password gives a vault or an item: 26 lower-case letters and digits. A reference this command writes is
 * built from two of them (`op://<vault>/<item>/password`), so nothing else may pass.
 *
 * @category schemas
 */
export const OnePasswordId = S.String.check(S.isPattern(/^[a-z0-9]{26}$/)).pipe(
  $I.annoteSchema("OnePasswordId", {
    description: "A 1Password vault's or item's id: 26 lower-case letters and digits"
  })
)

/**
 * A Cloudflare account as `cf auth whoami` names it.
 *
 * @category schemas
 */
export class Account extends S.Class<Account, { readonly brand: unique symbol }>($I`Account`)(
  {
    id: CloudflareId.pipe(S.annotateKey({ description: "The account's id, which a stack and a token name it by" })),
    name: S.String.pipe(S.annotateKey({ description: "The account's name, as its owner reads it" }))
  },
  $I.annote("Account", { description: "One Cloudflare account the logged-in person can use" })
) {}

const WhoAmI = S.Struct({
  authenticated: S.Boolean,
  tokenValid: S.optionalKey(S.Boolean),
  accounts: S.Array(Account)
}).pipe($I.annoteSchema("WhoAmI", { description: "What `cf auth whoami` answers, as far as the setup reads it" }))

// Cloudflare's published schema of a zone gives its account an id and a name, both optional; one with no id names
// no account and is not read, one with no name is called by its id.
const Zone = S.Struct({
  account: S.Struct({ id: CloudflareId, name: S.String.pipe(S.NullOr, S.optionalKey) })
}).pipe(
  $I.annoteSchema("Zone", {
    description: "A zone as `cf zones list` names it: the account that holds it, nothing else"
  })
)

/** The question that names production's account: the one zone of that name that is active, in any account cf sees. */
export const zoneCall: Call = { command: "cf", args: ["zones", "list", "--name", productionZone, "--status", "active"] }

const Named = S.Struct({ id: OnePasswordId, name: S.String }).pipe(
  $I.annoteSchema("Named", { description: "A 1Password vault: its id and name, nothing it holds" })
)

const Titled = S.Struct({ id: OnePasswordId, title: S.String }).pipe(
  $I.annoteSchema("Titled", { description: "A 1Password item: its id and title, none of its fields" })
)

/** How a failure of op reads: the app never reached, the app reached and not letting the call through, a reference
 * it refused, or words that settle none of them. */
export const OnePasswordFailure = LiteralKit(["unreachable", "held", "refused", "unclear"]).pipe(
  $I.annoteSchema("OnePasswordFailure", {
    description:
      "How a failure of op reads: the app never reached, the app not letting the call through, a reference refused, or none of these said"
  })
)
export type OnePasswordFailure = typeof OnePasswordFailure.Type

/**
 * The stop for a call 1Password failed: what op said (its error lines carry no value) and where to look, as
 * `onePasswordFailure` reads it. Where op's words settle nothing, both places are named. Nothing about the token or
 * the account is said, since nobody asked Cloudflare anything.
 */
export const onePasswordFailed: {
  (stderr: string, refused: string): (what: string) => Effect.Effect<never, SetupStopped>
  (what: string, stderr: string, refused: string): Effect.Effect<never, SetupStopped>
} = dual(3, (what: string, stderr: string, refused: string) => {
  const words = reasonOf({ stdout: "", stderr })
  return stop(
    OnePasswordFailure.match(onePasswordFailure(stderr), {
      unreachable: () =>
        `1Password did not answer, so ${what} was never asked: ${words}. To fix it, ${theApp}. Nothing was changed.`,
      held: () => `1Password did not let ${what} through: ${words}. To fix it, ${theApp}. Nothing was changed.`,
      refused: () => `1Password refused ${what}: ${words}. Check ${refused}, then run this again. Nothing was changed.`,
      unclear: () =>
        `1Password stopped ${what}: ${words}. Either the app was locked or its prompt went unanswered (${theApp}), or it refused (check ${refused}). Nothing was changed.`
    })
  )
})

/** Whether a failed call under `op-human` failed in 1Password: any failure of op itself, or op's lines from `op run`. */
const failedInOnePassword = (call: Call, stderr: string) =>
  call.command === "op-human" && (call.args[0] !== "run" || onePasswordSaid(stderr))

/**
 * A tool's JSON answer through a schema. 1Password not answering stops the run with op's words; a tool that answered
 * with an error, or with something the schema does not read, is a failure carrying a sentence that says which.
 */
const heard = Effect.fn("InfraSetup.heard")(function* <Sch extends S.ConstraintDecoder<unknown>>(
  schema: Sch,
  call: Call,
  what: string,
  refused: string = referencesRefused
) {
  const workstation = yield* Workstation
  const answer = yield* workstation.ask(call.command, call.args)
  const failure = (why: string): Result.Result<Sch["Type"], string> => Result.fail(why)
  if (answer.code !== 0) {
    if (failedInOnePassword(call, answer.stderr)) return yield* onePasswordFailed(what, answer.stderr, refused)
    return failure(`${what} failed: ${reasonOf(answer)}`)
  }
  return O.match(S.decodeOption(S.fromJsonString(schema))(answer.stdout), {
    onNone: () => failure(`${what} answered something this command cannot read`),
    onSome: (value): Result.Result<Sch["Type"], string> => Result.succeed(value)
  })
})

/** What the steps before one found, for the steps after it. */
export interface Found {
  readonly preview: O.Option<Account>
  readonly production: O.Option<Account>
  readonly approver: O.Option<string>
  /** Whether `op.env.local` names a token and an id for the previews' account: no login to it is then needed. */
  readonly previewByToken: boolean
  /** The account that holds production's zone, when cf could tell: production's, whoever is asked. */
  readonly zoneHolder: O.Option<Account>
  /** The previews' workers.dev subdomain, when Cloudflare gave it: the name that account goes by when cf gives none. */
  readonly previewSubdomain: O.Option<string>
  /** The id of the account each role's profile deploys into, once read from the profile itself. */
  readonly held: { readonly preview: O.Option<string>; readonly production: O.Option<string> }
}

const nothingFound: Found = {
  preview: O.none(),
  production: O.none(),
  approver: O.none(),
  previewByToken: false,
  previewSubdomain: O.none(),
  zoneHolder: O.none(),
  held: { preview: O.none(), production: O.none() }
}

/**
 * Stops when a variable that would outrank what this command checks is set in the shell or in a root env file
 * (`outranking`). It names each variable and where it is set, and never reads a value into a line: a variable that
 * is set and empty is named too, since what a tool makes of one differs from tool to tool. A name a file sets is
 * said to be that file's, not the shell's: Bun put it in the environment, and `env -u` cannot take it out, because
 * Bun loads the file again.
 */
const outside = Effect.fn("InfraSetup.outside")(function* (options: SetupOptions) {
  const repo = yield* Repo
  const names = outranking(options.sizes)
  const shell = ConfigProvider.fromEnv({ preserveEmptyStrings: true })
  const variable = (name: string) =>
    Config.String(name)
      .pipe(Config.option)
      .parse(shell)
      .pipe(Effect.orElseSucceed(() => O.none<string>()))
  const nodeEnv = yield* variable("NODE_ENV")
  const files = envFilesFor(nodeEnv)
  const inFiles = yield* Effect.forEach(
    files,
    (file) =>
      Effect.gen(function* () {
        const path = repo.join(repo.root, file)
        const text = (yield* repo.exists(path)) ? yield* repo.text(path) : ""
        return { file, names: namesIn(text) }
      }),
    { concurrency: 1 }
  )
  const placed = yield* Effect.forEach(
    names,
    (name) =>
      Effect.gen(function* () {
        const where = A.flatMap(inFiles, (one) => (A.contains(one.names, name) ? [`the root ${one.file}`] : []))
        if (A.isReadonlyArrayNonEmpty(where)) return [`${name} (${A.join(where, ", ")})`]
        const inShell = yield* variable(name)
        return O.isSome(inShell) ? [`${name} (your shell)`] : []
      }),
    { concurrency: 1 }
  )
  const set = A.flatten(placed)
  if (A.isReadonlyArrayNonEmpty(set)) {
    return yield* stop(
      `Set outside this command: ${A.join(set, ", ")}. Alchemy uses credentials from the environment and the root .env before any profile, and a secret set there before the one 1Password is asked for, so the deploy would not use what this command checks and tells you. Take ${set.length === 1 ? "it" : "them"} out of the file named (Bun loads a root env file into every \`bun run\`, so \`env -u\` cannot), or unset ${set.length === 1 ? "it" : "them"} in your shell for this run (\`env -u NAME ... bun run beep infra setup ...\`), then run this again. Nothing was started; no value was printed.`
    )
  }
})

/**
 * Stops unless the command is at a terminal with `CI` unset. This keeps a workflow and a plain agent shell out. It
 * is not proof of a person: a program given a terminal passes it, so nothing secret is shown through this command
 * (a test stage's minted password is left out of its deploy), and every thing made waits for a yes.
 */
const ownerOnly = Effect.gen(function* () {
  const workstation = yield* Workstation
  const terminal = yield* workstation.hand("sh", ["-c", 'test -t 0 && test -t 1 && test -z "${CI:-}"'])
  if (terminal !== 0) {
    return yield* stop(
      "infra setup is run by the repository's owner at a terminal: this is not one, or CI is set. Nothing was started. `--dry-run` prints the steps."
    )
  }
})

const loggedIn = (who: O.Option<typeof WhoAmI.Type>) =>
  O.filter(who, (answer) => answer.authenticated && answer.tokenValid !== false)

const named = (accounts: ReadonlyArray<Account>) =>
  A.join(
    A.map(accounts, (account) => `"${account.name}"`),
    ", "
  )

/**
 * The account for one role: the one the flag names, the only one after a yes, or the one he picks. However it was
 * come by, an account that holds production's zone is used for previews only after a yes to a question that says so.
 */
const pick = Effect.fn("InfraSetup.pick")(function* (input: {
  readonly role: Role
  readonly wanted: O.Option<string>
  readonly accounts: A.NonEmptyReadonlyArray<Account>
  /** The account that holds production's zone, when cf could tell. */
  readonly holder: O.Option<Account>
}) {
  const workstation = yield* Workstation
  const { role, wanted, accounts } = input
  const holds = (account: Account) => O.exists(input.holder, (holder) => holder.id === account.id)
  const shared = (account: Account) => role === "preview" && holds(account)
  const note = ` It holds the zone ${productionZone}, so it is production's account: a test stage here shares it.`
  const [only, ...others] = accounts
  if (O.isNone(wanted) && !A.isReadonlyArrayNonEmpty(others)) {
    const yes = yield* workstation.confirm(
      `Use the Cloudflare account "${only.name}" for ${role}?${shared(only) ? note : ""}`
    )
    if (!yes) return yield* stop(`Stopped: no Cloudflare account for ${role}.`)
    return only
  }
  const chosen = yield* O.match(wanted, {
    onSome: (name) =>
      O.match(
        A.findFirst(accounts, (account) => account.id === name || account.name === name),
        {
          onNone: () => stop(`No Cloudflare account named "${name}" for ${role}: cf sees ${named(accounts)}.`),
          onSome: (account) => Effect.succeed(account)
        }
      ),
    onNone: () =>
      workstation
        .choose(
          `Which Cloudflare account is for ${role}?`,
          A.map(accounts, (account) => ({
            title: holds(account) ? `${account.name} (holds ${productionZone})` : account.name,
            value: account.id
          }))
        )
        .pipe(
          Effect.map((id) =>
            O.getOrElse(
              A.findFirst(accounts, (account) => account.id === id),
              () => only
            )
          )
        )
  })
  if (shared(chosen)) {
    const yes = yield* workstation.confirm(`Use the Cloudflare account "${chosen.name}" for ${role}?${note}`)
    if (!yes) return yield* stop(`Stopped: no Cloudflare account for ${role}.`)
  }
  return chosen
})

const cloudflare = Effect.fn("InfraSetup.cloudflare")(function* (
  wantedRoles: ReadonlyArray<Role>,
  options: SetupOptions,
  found: Found
) {
  const workstation = yield* Workstation
  if (found.previewByToken) {
    yield* workstation.say(
      `Cloudflare: the previews' account is the one ${localEnvFile} names a token and an id for. No login to it is needed: cf is asked only, if it is logged in, which account holds the zone ${productionZone}.`
    )
  }
  const roles = found.previewByToken ? A.filter(wantedRoles, (role) => role !== "preview") : wantedRoles
  // cf logged out answers with an error, so any failure here is read as not logged in, and a login is started.
  const whoAmI = heard(WhoAmI, { command: "cf", args: ["auth", "whoami"] }, "`cf auth whoami`").pipe(
    Effect.map(Result.getSuccess)
  )
  // Which account holds the zone, or why cf could not say: an error is shown in cf's words, not as "in no account".
  const zoneAsked = heard(S.Array(Zone), zoneCall, `\`${shown(zoneCall)}\``)
  const holderOf = (asked: Result.Result<ReadonlyArray<typeof Zone.Type>, string>) =>
    pipe(
      Result.getSuccess(asked),
      O.flatMap((zones) => (zones.length === 1 ? A.head(zones) : O.none())),
      O.map(({ account }) =>
        Account.make({ id: account.id, name: O.getOrElse(O.fromNullishOr(account.name), () => account.id) })
      )
    )
  const unheard = (asked: Result.Result<ReadonlyArray<typeof Zone.Type>, string>) =>
    O.match(Result.getFailure(asked), { onNone: () => "", onSome: (why) => ` (${why})` })
  if (!A.isReadonlyArrayNonEmpty(roles)) {
    // No account is asked of cf here, and no login is started for it. If cf happens to be logged in, though, it can
    // say which account holds production's zone, which is what the token's account is then held against.
    const looked = yield* whoAmI
    const zone = pipe(looked, loggedIn, O.isSome) ? yield* Effect.asSome(zoneAsked) : O.none()
    const holder = O.flatMap(zone, holderOf)
    const failed = O.match(zone, { onNone: () => "", onSome: unheard })
    yield* workstation.say(
      O.match(holder, {
        onSome: (account) =>
          `Cloudflare: cf says "${account.name}" (${account.id}) holds the zone ${productionZone}: that one is production's account.`,
        onNone: () =>
          failed === ""
            ? `Cloudflare: cf is not logged in to an account that holds the zone ${productionZone}, so it cannot say which account is production's.`
            : `Cloudflare: cf could not say which account holds the zone ${productionZone}${failed}.`
      })
    )
    return { ...found, zoneHolder: holder }
  }
  const looked = yield* whoAmI
  const first = loggedIn(looked)
  if (O.isNone(first)) {
    yield* workstation.say("Cloudflare: cf is not logged in. Starting `cf auth login`: approve it in the browser.")
    const code = yield* workstation.hand("cf", ["auth", "login"])
    if (code !== 0) return yield* stop("`cf auth login` did not finish. Run this again.")
  }
  const again = O.isSome(first) ? first : yield* whoAmI
  const who = loggedIn(again)
  if (O.isNone(who)) {
    return yield* stop("cf is still not logged in (`cf auth whoami`). Run this again.")
  }
  const accounts = who.value.accounts
  if (!A.isReadonlyArrayNonEmpty(accounts)) {
    return yield* stop("cf is logged in and sees no Cloudflare account.")
  }
  yield* workstation.say(
    `Cloudflare: cf is logged in and sees ${accounts.length === 1 ? "one account" : `${accounts.length} accounts`}: ${named(accounts)}.`
  )
  const asked = yield* zoneAsked
  const holder = holderOf(asked)
  yield* workstation.say(
    O.match(holder, {
      onSome: (account) =>
        `Cloudflare: "${account.name}" holds the zone ${productionZone}, so it is production's account.`,
      onNone: () => `Cloudflare: cf could not tell which account holds the zone ${productionZone}${unheard(asked)}.`
    })
  )
  // Production's address is on the zone, so production's account is the one that holds it. When cf cannot name that
  // account (logged in to another one, or the zone is active in none it sees), nothing here can tell production's
  // account from the previews', and decision I4 rests on telling them apart: the run stops instead of guessing.
  if (A.contains(roles, "production") && O.isNone(holder)) {
    return yield* stop(
      `cf cannot name the account that holds the zone ${productionZone} (\`${shown(zoneCall)}\` found it active in none of the accounts it sees, or did not answer${unheard(asked)}). That account is production's, and the setup of production or of the repository's stack does not go on without it: log cf in to the account that holds the zone (\`cf auth login\`), then run this again. Nothing was made.`
    )
  }
  const both = A.contains(roles, "preview") && A.contains(roles, "production")
  const sameAccount =
    "Production and the previews are two Cloudflare accounts (decision I4): a preview's deploy token covers its whole account, so in one account every pull request's run could change or remove production."
  if (both && accounts.length === 1) {
    return yield* stop(
      `cf sees one account. ${sameAccount} Name the second account's token and id in ${localEnvFile}: previews and test stages then go there with no login.`
    )
  }
  const unnamed = O.isNone(options.previewAccount) && O.isNone(options.productionAccount)
  const rest = O.match(holder, {
    onNone: () => A.empty<Account>(),
    onSome: (held) => A.filter(accounts, (account) => account.id !== held.id)
  })
  // The zone settles production's account; the previews' is the other one, or his pick among the others.
  if (both && unnamed && O.isSome(holder) && A.isReadonlyArrayNonEmpty(rest)) {
    const previews = yield* pick({ role: "preview", wanted: O.none(), accounts: rest, holder })
    yield* workstation.say(
      `Cloudflare: production is "${holder.value.name}"; previews, test stages and staging are "${previews.name}".`
    )
    const yes = yield* workstation.confirm(
      `Use "${holder.value.name}" for production and "${previews.name}" for previews, test stages and staging?`
    )
    if (!yes) {
      return yield* stop(
        "Stopped: the accounts were not confirmed. Name them with `--production-account` and `--preview-account`."
      )
    }
    return { ...found, preview: O.some(previews), production: holder, zoneHolder: holder }
  }
  const preview = A.contains(roles, "preview")
    ? yield* pick({ role: "preview", wanted: options.previewAccount, accounts, holder }).pipe(Effect.asSome)
    : found.preview
  const production = A.contains(roles, "production")
    ? yield* pick({ role: "production", wanted: options.productionAccount, accounts, holder }).pipe(Effect.asSome)
    : found.production
  if (both && O.isSome(preview) && O.isSome(production) && preview.value.id === production.value.id) {
    return yield* stop(`Both roles were given the account "${preview.value.name}". ${sameAccount}`)
  }
  // Production's address is on the zone, so an account named for production that does not hold it is a mistake.
  if (O.isSome(production) && O.isSome(holder) && production.value.id !== holder.value.id) {
    return yield* stop(
      `"${production.value.name}" was named for production, but "${holder.value.name}" holds the zone ${productionZone}. Production's account is the one that holds it: name that one, or leave the flag out.`
    )
  }
  if (both && O.isSome(preview) && O.isSome(production)) {
    const yes = yield* workstation.confirm(
      `Use "${production.value.name}" for production and "${preview.value.name}" for previews, test stages and staging?`
    )
    if (!yes) return yield* stop("Stopped: the accounts were not confirmed.")
  }
  return { ...found, preview, production, zoneHolder: holder }
})

/** A call under 1Password with the owner's own references filled, the two of the previews' account under cf's names. */
const asPreviews = (script: string): Call => ({
  command: "op-human",
  args: [
    "run",
    "--env-file",
    localEnvFile,
    "--",
    "sh",
    "-c",
    `CLOUDFLARE_API_TOKEN="$${previewTokenName}" CLOUDFLARE_ACCOUNT_ID="$${previewAccountIdName}" ${script}`
  ]
})

const Verified = S.Struct({ id: CloudflareId, status: S.String }).pipe(
  $I.annoteSchema("Verified", { description: "What `cf accounts tokens verify` answers: the token's id and status" })
)

const Permitted = S.Struct({
  policies: S.Array(S.Struct({ effect: S.String, permission_groups: S.Array(S.Struct({ name: S.String })) }))
}).pipe($I.annoteSchema("Permitted", { description: "A token's policies: what each allows, by permission group" }))

const Answered = S.Struct({
  success: S.Boolean,
  errors: S.Array(S.Struct({ code: S.Int, message: S.String })),
  result: S.Struct({ subdomain: S.String }).pipe(S.NullOr, S.optionalKey)
}).pipe(
  $I.annoteSchema("Answered", {
    description: "Cloudflare's answer to the workers.dev subdomain question: the subdomain, or its errors by code"
  })
)

/** Cloudflare's code for an account with no workers.dev subdomain yet (cf's own source reads it so). */
const noSubdomainYet = 10007
/** Cloudflare's code for a request the token is not allowed. */
const notAuthorized = 10000

/**
 * What a run says of the previews' workers.dev subdomain, from Cloudflare's answer: none yet, a token not allowed to
 * ask, or Cloudflare's own words. A new account has none until he picks one, and Alchemy then reports only that the
 * account cannot be accessed.
 *
 * @example
 * subdomainSaid({ success: false, errors: [{ code: 10007, message: "workers.api.error.subdomain_not_found" }] }) // Result.fail("… no workers.dev subdomain yet …")
 */
export const subdomainSaid = (answer: typeof Answered.Type): Result.Result<string, string> => {
  const subdomain = O.map(O.fromNullishOr(answer.result), (result) => result.subdomain)
  if (answer.success && O.isSome(subdomain)) {
    return Result.succeed(
      `Cloudflare: the previews' account has its workers.dev subdomain, ${subdomain.value}.workers.dev.`
    )
  }
  const codes = A.map(answer.errors, (error) => error.code)
  if (A.contains(codes, noSubdomainYet)) {
    return Result.fail(
      "The previews' account has no workers.dev subdomain yet, and Alchemy's state store and every preview and test stage live on one; without it the state store says only that the account cannot be accessed. Pick one in the Cloudflare dashboard: open the previews' account, Workers & Pages, and choose its workers.dev subdomain. Then run this again. Nothing was changed."
    )
  }
  if (A.contains(codes, notAuthorized)) {
    return Result.fail(
      `Cloudflare answered ${notAuthorized} (not authorized): the previews' token may not read the account's workers.dev subdomain, which takes the Workers Scripts permission (Read, or the Write a deploy needs) on that account. Give the token Workers Scripts Write on the previews' account in the dashboard, then run this again. Nothing was changed.`
    )
  }
  const words = A.map(answer.errors, (error) => `${error.code}: ${error.message}`)
  return Result.fail(
    `Cloudflare would not give the previews' account's workers.dev subdomain: ${A.isReadonlyArrayNonEmpty(words) ? A.join(words, "; ") : "no reason given"}. Nothing was changed.`
  )
}

/**
 * Whether the previews' token works and is allowed what a deploy needs, and its account has the workers.dev
 * subdomain the state store needs, said before anything is made with it. A token that cannot show its own
 * permissions, or lacks one, is his to go on with or not; an account with no subdomain stops the run.
 */
const tokenChecked = Effect.gen(function* () {
  const workstation = yield* Workstation
  const verified = yield* heard(Verified, asPreviews("cf accounts tokens verify"), "`cf accounts tokens verify`")
  if (Result.isFailure(verified)) {
    return yield* stop(
      `The token ${localEnvFile} names for the previews' account was not verified: ${verified.failure}. That decides nothing about the token: if cf's words are about it, check ${previewTokenName} and ${previewAccountIdName} there; if they are about the network or cf itself, run this again. Nothing was changed.`
    )
  }
  if (verified.success.status !== "active") {
    return yield* stop(
      `cf says the token ${localEnvFile} names for the previews' account is "${verified.success.status}", not active (\`cf accounts tokens verify\`). Check ${previewTokenName} there, or the token in the dashboard. Nothing was changed.`
    )
  }
  // The token's id is a CloudflareId by the time it is read: one that is not was refused as unreadable above.
  const needs = A.join(previewTokenNeeds, ", ")
  const getCall = `cf accounts tokens get ${verified.success.id}`
  const permitted = yield* heard(Permitted, asPreviews(getCall), `\`${getCall}\``)
  const lacking = Result.map(permitted, (token) => {
    const allowed = A.flatMap(token.policies, (policy) =>
      policy.effect === "allow" ? A.map(policy.permission_groups, (group) => group.name) : []
    )
    return A.filter(previewTokenNeeds, (need) => !A.contains(allowed, need))
  })
  if (Result.isSuccess(lacking) && !A.isReadonlyArrayNonEmpty(lacking.success)) {
    yield* workstation.say(`Cloudflare: the previews' token is active and allows what a deploy needs (${needs}).`)
  } else {
    yield* workstation.say(
      Result.match(lacking, {
        onFailure: (why) =>
          `Cloudflare: the previews' token is active, but its permissions were not shown (${why}), so they were not checked. A deploy needs: ${needs}.`,
        onSuccess: (missing) =>
          `Cloudflare: the previews' token is active and lacks: ${A.join(missing, ", ")}. A deploy needs: ${needs}. Add them to the token in the dashboard, or go on if the names differ there.`
      })
    )
    const yes = yield* workstation.confirm("Go on with this token?")
    if (!yes) return yield* stop("Stopped at the previews' token. Nothing was changed.")
  }
  const subdomain = yield* heard(Answered, subdomainCall, "Cloudflare's workers.dev subdomain question")
  if (Result.isFailure(subdomain)) {
    return yield* stop(
      `Cloudflare could not be asked for the previews' account's workers.dev subdomain: ${subdomain.failure}. Nothing was changed.`
    )
  }
  const said = subdomainSaid(subdomain.success)
  if (Result.isFailure(said)) return yield* stop(said.failure)
  yield* workstation.say(said.success)
  return O.map(O.fromNullishOr(subdomain.success.result), (result) => `${result.subdomain}.workers.dev`)
})

const opFailed = (what: string, said: string) =>
  stop(`1Password: ${what} failed: ${Str.trim(said)}. Nothing was written to ${opEnvFile}.`)

/** The owner's own references file as it stands, or nothing when he has none. */
export const ownText = Effect.gen(function* () {
  const repo = yield* Repo
  const file = repo.join(repo.root, localEnvFile)
  return (yield* repo.exists(file)) ? yield* repo.text(file) : ""
})

const previewPassword = Effect.fn("InfraSetup.previewPassword")(function* (options: SetupOptions, found: Found) {
  const workstation = yield* Workstation
  const repo = yield* Repo
  const file = repo.join(repo.root, opEnvFile)
  const text = yield* repo.text(file)
  const mine = yield* ownText
  const given = referenceGiven({ committed: text, own: mine, name: previewPasswordName })
  if (given.state === "reference") {
    yield* workstation.say(
      `1Password: ${given.file} already names a reference for ${previewPasswordName}, and previews and staging take their password from it. Left as it is.`
    )
    return found
  }
  if (given.state === "not-a-reference") {
    return yield* stop(
      `${given.file} has a line for ${previewPasswordName} that is not an op:// reference. That file holds references only: put the line right, or remove it, and run this again. The line was not printed.`
    )
  }
  yield* workstation.say(
    `1Password: ${opEnvFile} names no ${previewPasswordName}. Looking for the item "${previewPasswordItem}"; 1Password may ask you to unlock.`
  )
  const vaults = yield* heard(
    S.Array(Named),
    { command: "op-human", args: ["vault", "list", "--format", "json"] },
    "`op-human vault list`",
    "that your 1Password account is signed in and may see its vaults"
  )
  if (Result.isFailure(vaults)) return yield* opFailed("`op-human vault list`", vaults.failure)
  const all = vaults.success
  if (!A.isReadonlyArrayNonEmpty(all)) return yield* opFailed("`op-human vault list`", "no vault is visible")
  const vault = yield* O.match(options.vault, {
    onSome: (wanted) =>
      O.match(
        A.findFirst(all, (one) => one.id === wanted || one.name === wanted),
        {
          onNone: () => stop(`1Password has no vault "${wanted}". Nothing was written.`),
          onSome: (one) => Effect.succeed(one)
        }
      ),
    onNone: () => {
      const [only, ...others] = all
      if (!A.isReadonlyArrayNonEmpty(others)) return Effect.succeed(only)
      return workstation
        .choose(
          "Which 1Password vault holds the previews' password?",
          A.map(all, (one) => ({ title: one.name, value: one.id }))
        )
        .pipe(
          Effect.map((id) =>
            O.getOrElse(
              A.findFirst(all, (one) => one.id === id),
              () => only
            )
          )
        )
    }
  })
  const items = heard(
    S.Array(Titled),
    { command: "op-human", args: ["item", "list", "--vault", vault.id, "--format", "json"] },
    "`op-human item list`",
    `that your account may read the vault "${vault.name}" (or name another with \`--vault\`)`
  ).pipe(
    Effect.flatMap(
      Result.match({
        onFailure: (why) => opFailed("`op-human item list`", why),
        onSuccess: (listed) => Effect.succeedSome(A.filter(listed, (item) => item.title === previewPasswordItem))
      })
    )
  )
  const before = yield* items
  if (O.isNone(before)) return yield* opFailed("`op-human item list`", "it gave no list of items")
  if (before.value.length > 1) {
    return yield* stop(
      `1Password: the vault "${vault.name}" holds ${before.value.length} items titled "${previewPasswordItem}". Keep one, and run this again. Nothing was written.`
    )
  }
  if (before.value.length === 0) {
    yield* workstation.say(
      `1Password: no such item in the vault "${vault.name}". Making it with a password 1Password generates; this command never sees it.`
    )
    const made = yield* workstation.quiet("op-human", [
      "item",
      "create",
      "--category",
      "password",
      "--title",
      previewPasswordItem,
      "--vault",
      vault.id,
      "--generate-password"
    ])
    if (made.code !== 0) {
      return yield* onePasswordFailed(
        "`op-human item create`",
        made.stderr,
        `that your account may make items in the vault "${vault.name}" (or name another with \`--vault\`)`
      )
    }
  } else {
    yield* workstation.say(`1Password: the item is in the vault "${vault.name}". Using it; its password is not read.`)
  }
  const after = before.value.length === 1 ? before : yield* items
  const item = O.flatMap(after, A.head)
  if (O.isNone(item) || O.exists(after, (list) => list.length !== 1)) {
    return yield* opFailed("`op-human item create`", "the item is not there afterwards")
  }
  yield* repo.write(
    file,
    withReference({ text, name: previewPasswordName, reference: `op://${vault.id}/${item.value.id}/password` })
  )
  yield* workstation.say(
    `1Password: wrote the reference for ${previewPasswordName} to ${opEnvFile} (ids of the vault and the item, no value). Commit that file when you like. You sign in to a preview with the password shown in 1Password.`
  )
  return found
})

const perform = (
  options: SetupOptions,
  found: Found
): ((step: Step) => Effect.Effect<Found, SetupStopped | RepoError, Workstation | Repo>) =>
  Step.match({
    PreviewPassword: () => previewPassword(options, found),
    Cloudflare: (step) => cloudflare(step.roles, options, found),
    Profile: (step) => profile(step, options, found),
    StateStore: (step) => stateStore(step.role, options, found),
    GitHubLogin: () => gitHubLogin(options, found),
    Deploy: (step) => deploy(step.target, options, found)
  })

/**
 * Runs the setup: a dry run prints its steps and starts nothing; a real run refuses anything but a person at a
 * terminal, then does each step in order and stops at the first one that cannot go on.
 */
export const setup = Effect.fn("InfraSetup.setup")(function* (given: SetupOptions) {
  const workstation = yield* Workstation
  // A dry run with no size prints the steps of all three, so the command the agents' rule names prints steps.
  const unsized = !A.isReadonlyArrayNonEmpty(given.sizes)
  const stageName = /^[a-z0-9][-_a-z0-9]*$/
  // Nobody asked for a test stage, so a name this machine's user does not make is shown as the placeholder.
  const options: SetupOptions =
    unsized && given.dryRun
      ? { ...given, sizes: SetupSize.literals, user: stageName.test(given.user) ? given.user : "<user>" }
      : given
  if (!A.isReadonlyArrayNonEmpty(options.sizes)) {
    return yield* stop(
      "Say how much to set up: `--test-stage` (a test stage and its address), `--staging` (the repository's stack) or `--production`. `--dry-run` prints the steps and starts nothing."
    )
  }
  if (has(options.sizes, "test-stage") && !stageName.test(options.user) && !(unsized && options.dryRun)) {
    return yield* stop(
      `"test_${options.user}" is not a stage name (lower-case letters, digits, - and _). Pass \`--user <name>\`.`
    )
  }
  const repo = yield* Repo
  const local = repo.join(repo.root, localEnvFile)
  const own = (yield* repo.exists(local)) ? yield* repo.text(local) : ""
  const committed = yield* repo.text(repo.join(repo.root, opEnvFile))
  // Read as the repository's stack reads them: the last line of a name across op.env and then op.env.local.
  const token = referenceGiven({ committed, own, name: previewTokenName })
  const accountId = referenceGiven({ committed, own, name: previewAccountIdName })
  const previewByToken =
    token.state === "reference" &&
    accountId.state === "reference" &&
    token.file === localEnvFile &&
    accountId.file === localEnvFile
  const access = referenceGiven({ committed, own, name: previewAccessName })
  const signUp = referenceGiven({ committed, own, name: signUpName })
  const stopsBefore = filesStop({ committed, token, accountId, access, signUp, previewByToken, sizes: options.sizes })
  if (options.dryRun) {
    const said = unsized ? ["No size was given, so these are the steps of all three sizes at once."] : []
    return yield* Effect.forEach([...said, ...dryRun({ options, previewByToken, stopsBefore })], workstation.say, {
      concurrency: 1,
      discard: true
    })
  }
  yield* ownerOnly
  yield* outside(options)
  if (O.isSome(stopsBefore)) return yield* stop(stopsBefore.value)
  yield* Effect.forEach(runMap(options.sizes), workstation.say, { concurrency: 1, discard: true })
  // Before the first step, so a token that will not do is said before anything is made with it or beside it.
  const previewSubdomain = previewByToken ? yield* tokenChecked : O.none<string>()
  const steps = stepsFor(options.sizes)
  yield* Effect.reduce(
    steps,
    (): Found => ({ ...nothingFound, previewByToken, previewSubdomain }),
    (found, step, index) =>
      workstation.say(`\nStep ${index + 1} of ${steps.length}: ${stepTitle(step)}.`).pipe(
        Effect.andThen(perform(options, found)(step)),
        // A stop inside a step says what stopped it; what the steps before it made is still there.
        Effect.catchTag("SetupStopped", (stopped) =>
          stop(
            index === 0
              ? stopped.message
              : `${stopped.message} Steps 1 to ${index} of this run are done and stay as they are; a run again goes on from them.`
          )
        )
      )
  )
  yield* workstation.say("\nDone. Nothing else was started.")
})
