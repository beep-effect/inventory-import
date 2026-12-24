/**
 * `infra setup`: prepares a test stage, the repository deployment settings or production from the owner’s workstation.
 *
 * **Details**
 *
 * It comes in three sizes, smallest first: a test stage (one Cloudflare account, an address on workers.dev), the
 * repository's stack (what GitHub must hold so the workflow can deploy previews, staging and production), and
 * production itself. The steps of a size are data (`stepsFor`), so `--dry-run` prints exactly the commands a run
 * would start, and a run does them in that order. Each step says what it found and what it will do before it does
 * it, and a step whose work is already done says so and does nothing, so the command can be run again.
 *
 * Must not break:
 * - No secret is read, printed, logged or put in an argument list. The preview password is made by 1Password with
 *   its output thrown away, and only its `op://` reference is written to the stack’s reference file. A line of
 *   that file is never printed. The model key's line is the owner's to fill; this command only looks whether it is
 *   a reference.
 * - Every deploy is `plan`, shown on his terminal, then his yes, then `deploy`. A no deploys nothing.
 * - With no terminal, or with `CI` set, the command stops before its first step; only `--dry-run` runs without
 *   one, and it starts no tool at all. Setup uses the terminal for confirmation and omits a test stage’s minted
 *   password from deployment output.
 * - What the command tells its owner and what its children use come from one place. A variable that would outrank
 *   a profile or a 1Password reference, set in the shell or the root `.env`, stops the run before its first tool;
 *   each profile's own account is read and compared with the one named before anything is made with it; and every
 *   question that makes something names the account, by id, that it is about.
 * - A run again changes nothing it was not asked to: production's sign-up list and the emails that may open a
 *   preview are 1Password items the stacks ask for themselves, never a default, and a run without their references
 *   stops before its first step.
 * - Preview, staging and production use separate Cloudflare accounts. The repository stack checks their account
 *   IDs before writing any GitHub environment.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Config from "effect/Config"
import * as ConfigProvider from "effect/ConfigProvider"
import * as Effect from "effect/Effect"
import { dual, pipe } from "effect/Function"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import { RepoError } from "../../Cli.errors.ts"
import { gitHubRepository } from "../../Repo.schema.ts"
import { Repo } from "../../Repo.service.ts"
import { readLine } from "../../Text.schema.ts"
import { $I } from "../../internal/identity.ts"
import {
  diagnoseOp,
  envFilesFor,
  failedInOnePassword,
  fileSaid,
  has,
  isOwnReference,
  localEnvFile,
  modelKeyName,
  namesIn,
  onePasswordFailed,
  opEnvFile,
  outranking,
  previewAccessName,
  previewAccountIdName,
  previewPasswordItem,
  previewPasswordName,
  previewTokenName,
  previewTokenNeeds,
  productionTokenName,
  productionZone,
  reasonOf,
  referenceGiven,
  referencesRefused,
  signUpName,
  stagingAccountIdName,
  stagingPasswordName,
  stagingTokenName,
  stop,
  withReference
} from "./InfraSetup.rules.ts"
import type { Call, ReferenceState, SetupOptions, SetupStopped } from "./InfraSetup.schema.ts"
import { BunEnv, Found, PreviewAccount, toolCall } from "./InfraSetup.schema.ts"
import {
  Account,
  CloudflareId,
  OnePasswordId,
  Role,
  SetupSize,
  StageName,
  Step,
  TakenLine,
  Target
} from "./InfraSetup.schema.ts"
import { profile, stateStore } from "./InfraSetupProfile.task.ts"
import {
  accountSaid,
  asPreviews,
  asStaging,
  deployCall,
  dryRun,
  filesStop,
  givenFor,
  runMap,
  shown,
  stageOf,
  stepTitle,
  stepsFor,
  subdomainCall,
  zoneCall
} from "./InfraSetupSteps.rules.ts"
import { Workstation, promptChoice } from "./Workstation.service.ts"

// What the test and the other commands import from this path, which keeps serving them.
/**
 * A Cloudflare account's or token's id: 32 lower-case hex digits
 *
 * @category models
 */
export { CloudflareId } from "./InfraSetup.schema.ts"

/**
 * A 1Password vault's or item's id: 26 lower-case letters and digits
 *
 * @category models
 */
export { OnePasswordId } from "./InfraSetup.schema.ts"

/**
 * The owner’s command-line options for infrastructure setup
 *
 * @category models
 */
export { type SetupOptions } from "./InfraSetup.schema.ts"

/**
 * How much infra setup does: a test stage in one account, the repository's stack that lets the workflow deploy, or production itself
 *
 * @category models
 */
export { type SetupSize } from "./InfraSetup.schema.ts"

/**
 * One step of infra setup: what it looks for and what it may start
 *
 * @category models
 */
export { Step } from "./InfraSetup.schema.ts"
/**
 * Extract the Cloudflare account ID from a deployment profile’s output.
 *
 * @category getters
 */
export { accountIn } from "./InfraSetup.rules.ts"

/**
 * List the environment files Bun loads for the requested mode in precedence order.
 *
 * @category getters
 */
export { envFilesFor } from "./InfraSetup.rules.ts"

/**
 * The ignored environment file containing workstation-specific secret references.
 *
 * @category constants
 */
export { localEnvFile } from "./InfraSetup.rules.ts"

/**
 * Classify a credential-client failure from its diagnostic output.
 *
 * @category converting
 */
export { onePasswordFailure } from "./InfraSetup.rules.ts"

/**
 * Whether the diagnostic came from the credential client itself.
 *
 * @category predicates
 */
export { onePasswordSaid } from "./InfraSetup.rules.ts"

/**
 * Whether the credential client failed to reach the desktop application.
 *
 * @category predicates
 */
export { onePasswordUnreachable } from "./InfraSetup.rules.ts"

/**
 * The repository’s shared environment file for 1Password references.
 *
 * @category constants
 */
export { opEnvFile } from "./InfraSetup.rules.ts"

/**
 * Find environment settings that take precedence over the credentials setup is about to check.
 *
 * @category getters
 */
export { outranking } from "./InfraSetup.rules.ts"

/**
 * The name used for the preview password item in the vault.
 *
 * @category constants
 */
export { previewPasswordItem } from "./InfraSetup.rules.ts"

/**
 * The account permissions needed by the preview deployment token.
 *
 * @category constants
 */
export { previewTokenNeeds } from "./InfraSetup.rules.ts"

/**
 * Read each deployment profile and its connected providers from the profile listing.
 *
 * @category converting
 */
export { profilesOf } from "./InfraSetup.rules.ts"

/**
 * Find the effective reference for a variable across shared and local settings.
 *
 * @category getters
 */
export { referenceGiven } from "./InfraSetup.rules.ts"

/**
 * Distinguish a usable reference from a missing or unfinished template entry.
 *
 * @category getters
 */
export { referenceState } from "./InfraSetup.rules.ts"

/**
 * Quote an argument so a POSIX shell reads it as one value.
 *
 * @category formatting
 */
export { shellQuoted } from "./InfraSetup.rules.ts"

/**
 * Explain a failed state bootstrap and how to check the account’s worker subdomain.
 *
 * @category formatting
 */
export { stateStoreFailed } from "./InfraSetup.rules.ts"

/**
 * List the line numbers of entries that do not belong in a secret-reference file.
 *
 * @category getters
 */
export { strayLines } from "./InfraSetup.rules.ts"

/**
 * Replace a variable’s reference in the environment template or append it when absent.
 *
 * @category combinators
 */
export { withReference } from "./InfraSetup.rules.ts"
/**
 * Describe the planned setup steps without starting them.
 *
 * @category formatting
 */
export { dryRun } from "./InfraSetupSteps.rules.ts"

/**
 * Find the configuration problem that would stop setup before the first step.
 *
 * @category getters
 */
export { filesStop } from "./InfraSetupSteps.rules.ts"

/**
 * Render a numbered setup plan for the selected deployment targets.
 *
 * @category formatting
 */
export { runMap } from "./InfraSetupSteps.rules.ts"

/**
 * Select the ordered setup steps needed for the requested deployment targets.
 *
 * @category getters
 */
export { stepsFor } from "./InfraSetupSteps.rules.ts"

/**
 * Name a setup step and the account it operates on.
 *
 * @category formatting
 */
export { stepTitle } from "./InfraSetupSteps.rules.ts"

/**
 * Build the request for the preview account’s worker subdomain.
 *
 * @category constructors
 */
export { subdomainCall } from "./InfraSetupSteps.rules.ts"

/** Whether cf is logged in, and the accounts it then sees. */
const CfLogin = S.TaggedUnion({ LoggedIn: { accounts: S.Array(Account) }, LoggedOut: {} })
type CfLogin = typeof CfLogin.Type

// cf says it is logged in when it is authenticated and its token is not known to be invalid (`tokenValid` is left out
// when cf did not check it).
class WhoAmIAnswer extends S.Opaque<WhoAmIAnswer, { readonly brand: unique symbol }>()(
  S.Struct({
    authenticated: S.Boolean,
    tokenValid: S.optionalKey(S.Boolean),
    accounts: S.Array(Account)
  }).pipe($I.annotate("WhoAmIAnswer", { description: "What `cf auth whoami` answers, as cf writes it" }))
) {}

const WhoAmI = WhoAmIAnswer.pipe(
  S.decodeTo(S.toType(CfLogin), {
    decode: SchemaGetter.transform((answer) =>
      answer.authenticated && answer.tokenValid !== false
        ? CfLogin.cases.LoggedIn.make({ accounts: answer.accounts })
        : CfLogin.cases.LoggedOut.make({})
    ),
    encode: SchemaGetter.transform(
      CfLogin.match({
        LoggedIn: ({ accounts }) => WhoAmIAnswer.make({ authenticated: true, accounts }),
        LoggedOut: () => WhoAmIAnswer.make({ authenticated: false, accounts: [] })
      })
    )
  }),
  $I.annotate("WhoAmI", { description: "What `cf auth whoami` answers, as far as the setup reads it" })
)

// Cloudflare's published schema of a zone gives its account an id and a name, both optional; one with no id names
// no account and is not read, one with no name is called by its id.
class ZoneAccountAnswer extends S.Opaque<ZoneAccountAnswer, { readonly brand: unique symbol }>()(
  S.Struct({ id: CloudflareId, name: S.String.pipe(S.NullOr, S.optionalKey) }).pipe(
    $I.annotate("ZoneAccountAnswer", { description: "A zone's account as cf writes it: its id, maybe its name" })
  )
) {}

const ZoneAccount = ZoneAccountAnswer.pipe(
  S.decodeTo(S.toType(Account), {
    decode: SchemaGetter.transform(({ id, name }: ZoneAccountAnswer) =>
      Account.make({ id, name: P.isString(name) ? name : id })
    ),
    encode: SchemaGetter.transform(({ id, name }: Account) => ZoneAccountAnswer.make({ id, name }))
  })
)

class Zone extends S.Opaque<Zone, { readonly brand: unique symbol }>()(
  S.Struct({
    account: ZoneAccount
  }).pipe(
    $I.annotate("Zone", {
      description: "A zone as `cf zones list` names it: the account that holds it, nothing else"
    })
  )
) {}

class Named extends S.Opaque<Named, { readonly brand: unique symbol }>()(
  S.Struct({ id: OnePasswordId, name: S.String }).pipe(
    $I.annotate("Named", { description: "A 1Password vault: its id and name, nothing it holds" })
  )
) {}

class Titled extends S.Opaque<Titled, { readonly brand: unique symbol }>()(
  S.Struct({ id: OnePasswordId, title: S.String }).pipe(
    $I.annotate("Titled", { description: "A 1Password item: its id and title, none of its fields" })
  )
) {}

/**
 * A tool's JSON answer through a schema. 1Password not answering stops the run with op's words; a tool that answered
 * with an error, or with something the schema does not read, is a failure carrying a sentence that says which.
 */
/** What `heard` asks: the call, what it is called in a sentence, and what 1Password not answering may be about. */
interface Hearing {
  readonly call: Call
  readonly what: string
  /** What a 1Password refusal is said to be about; `referencesRefused` when left out. */
  readonly refused?: string
}

const heard: {
  (
    hearing: Hearing
  ): <Sch extends S.ConstraintDecoder<unknown>>(
    schema: Sch
  ) => Effect.Effect<Result.Result<Sch["Type"], string>, RepoError | SetupStopped, Workstation>
  <Sch extends S.ConstraintDecoder<unknown>>(
    schema: Sch,
    hearing: Hearing
  ): Effect.Effect<Result.Result<Sch["Type"], string>, RepoError | SetupStopped, Workstation>
} = dual(
  2,
  Effect.fn("InfraSetup.heard")(function* <Sch extends S.ConstraintDecoder<unknown>>(
    schema: Sch,
    hearing: Hearing
  ): Effect.fn.Return<Result.Result<Sch["Type"], string>, RepoError | SetupStopped, Workstation> {
    const { call, what } = hearing
    const refused = hearing.refused ?? referencesRefused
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
)

/**
 * Stops when a variable that would outrank what this command checks is set in the shell or in a root env file
 * (`outranking`). It names each variable and where it is set, and never reads a value into a line: a variable that
 * is set and empty is named too, since what a tool makes of one differs from tool to tool. A name a file sets is
 * said to be that file's, not the shell's: Bun put it in the environment, and `env -u` cannot take it out, because
 * Bun loads the file again.
 */
const outside = Effect.fn("InfraSetup.outside")(function* (
  options: SetupOptions
): Effect.fn.Return<void, RepoError | SetupStopped, Repo> {
  const repo = yield* Repo
  const names = outranking(options.sizes)
  const shell = ConfigProvider.fromEnv({ preserveEmptyStrings: true })
  const bunEnv = yield* Config.schema(BunEnv)
    .parse(shell)
    .pipe(
      Effect.mapError((cause) =>
        RepoError.make({ path: "NODE_ENV", message: `NODE_ENV could not be read: ${cause.message}` })
      )
    )
  const files = envFilesFor(bunEnv.NODE_ENV)
  const inFiles = yield* Effect.forEach(
    files,
    Effect.fnUntraced(function* (file): Effect.fn.Return<
      { readonly file: string; readonly names: ReadonlyArray<string> },
      RepoError
    > {
      const path = repo.join(repo.root, file)
      const text = (yield* repo.exists(path)) ? yield* repo.text(path) : ""
      return { file, names: namesIn(text) }
    }),
    { concurrency: 1 }
  )
  const placed = yield* Effect.forEach(
    names,
    Effect.fnUntraced(function* (name): Effect.fn.Return<ReadonlyArray<string>> {
      const where = A.flatMap(inFiles, (one) => (A.contains(one.names, name) ? [`the root ${one.file}`] : []))
      if (A.isReadonlyArrayNonEmpty(where)) return [`${name} (${A.join(where, ", ")})`]
      const inShell = yield* Config.option(Config.Redacted(name))
        .parse(shell)
        .pipe(
          Effect.map(O.isSome),
          Effect.orElseSucceed(() => false)
        )
      return inShell ? [`${name} (your shell)`] : []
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
      "infra setup requires an interactive workstation terminal outside CI. Nothing was started. `--dry-run` prints the steps."
    )
  }
})

const loggedIn = (who: O.Option<CfLogin>) => O.filter(who, CfLogin.guards.LoggedIn)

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
}): Effect.fn.Return<Account, RepoError | SetupStopped, Workstation> {
  const workstation = yield* Workstation
  const { role, wanted, accounts } = input
  const holds = (account: Account) => O.exists(input.holder, (holder) => holder.id === account.id)
  const shared = (account: Account) => Role.is.Preview(role) && holds(account)
  const note = ` It holds the zone ${productionZone}, so it is production's account: a test stage here shares it.`
  const [only, ...others] = accounts
  if (O.isNone(wanted) && !A.isReadonlyArrayNonEmpty(others)) {
    const yes = yield* workstation.confirm(
      `Use the Cloudflare account "${only.name}" for ${Role.roleWords(role)}?${shared(only) ? note : ""}`
    )
    if (!yes) return yield* stop(`Stopped: no Cloudflare account for ${Role.roleWords(role)}.`)
    return only
  }
  const chosen = yield* O.match(wanted, {
    onSome: (name) =>
      O.match(
        A.findFirst(accounts, (account) => account.id === name || account.name === name),
        {
          onNone: () =>
            stop(`No Cloudflare account named "${name}" for ${Role.roleWords(role)}: cf sees ${named(accounts)}.`),
          onSome: (account) => Effect.succeed(account)
        }
      ),
    onNone: () =>
      workstation
        .choose(
          `Which Cloudflare account is for ${Role.roleWords(role)}?`,
          A.map(accounts, (account) =>
            promptChoice({
              title: holds(account) ? `${account.name} (holds ${productionZone})` : account.name,
              value: account.id
            })
          )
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
    const yes = yield* workstation.confirm(
      `Use the Cloudflare account "${chosen.name}" for ${Role.roleWords(role)}?${note}`
    )
    if (!yes) return yield* stop(`Stopped: no Cloudflare account for ${Role.roleWords(role)}.`)
  }
  return chosen
})

// cf logged out answers with an error, so any failure here is read as not logged in, and a login is started.
const whoAmI = heard(WhoAmI, {
  call: toolCall({ command: "cf", args: ["auth", "whoami"] }),
  what: "`cf auth whoami`"
}).pipe(Effect.map(Result.getSuccess))
// Which account holds the zone, or why cf could not say: an error is shown in cf's words, not as "in no account".
const zoneAsked = Zone.pipe(S.Array, heard({ call: zoneCall, what: `\`${shown(zoneCall)}\`` }))
const holderOf = (asked: Result.Result<ReadonlyArray<Zone>, string>) =>
  pipe(
    Result.getSuccess(asked),
    O.flatMap((zones) => (zones.length === 1 ? A.head(zones) : O.none())),
    O.map(({ account }) => account)
  )
const unheard = (asked: Result.Result<ReadonlyArray<Zone>, string>) =>
  asked.pipe(Result.getFailure, O.match({ onNone: () => "", onSome: (why) => ` (${why})` }))

const zoneWithoutLogin = Effect.fn("InfraSetup.zoneWithoutLogin")(function* (
  found: Found
): Effect.fn.Return<Found, RepoError | SetupStopped, Workstation> {
  const workstation = yield* Workstation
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
        Str.isEmpty(failed)
          ? `Cloudflare: cf is not logged in to an account that holds the zone ${productionZone}, so it cannot say which account is production's.`
          : `Cloudflare: cf could not say which account holds the zone ${productionZone}${failed}.`
    })
  )
  return Struct.assign(found, { zoneHolder: holder })
})

const visibleAccounts = Effect.fn("InfraSetup.visibleAccounts")(function* (): Effect.fn.Return<
  A.NonEmptyReadonlyArray<Account>,
  RepoError | SetupStopped,
  Workstation
> {
  const workstation = yield* Workstation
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
  return accounts
})

const productionZoneHolder = Effect.fn("InfraSetup.productionZoneHolder")(function* (
  productionWanted: boolean
): Effect.fn.Return<O.Option<Account>, RepoError | SetupStopped, Workstation> {
  const workstation = yield* Workstation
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
  if (productionWanted && O.isNone(holder)) {
    return yield* stop(
      `cf cannot name the account that holds the zone ${productionZone} (\`${shown(zoneCall)}\` found it active in none of the accounts it sees, or did not answer${unheard(asked)}). That account is production's, and the setup of production or of the repository's stack does not go on without it: log cf in to the account that holds the zone (\`cf auth login\`), then run this again. Nothing was made.`
    )
  }
  return holder
})

const sameAccount =
  "Production and the previews are two Cloudflare accounts (decision I4): a preview's deploy token covers its whole account, so in one account every pull request's run could change or remove production."

const confirmAccountPair = Effect.fn("InfraSetup.confirmAccountPair")(function* ({
  production,
  preview,
  refusal
}: {
  readonly production: Account
  readonly preview: Account
  readonly refusal: string
}): Effect.fn.Return<void, SetupStopped, Workstation> {
  const workstation = yield* Workstation
  const yes = yield* workstation.confirm(
    `Use "${production.name}" for production and "${preview.name}" for previews and test stages?`
  )
  if (!yes) return yield* stop(refusal)
})

interface AccountSelection {
  readonly roles: ReadonlyArray<Role>
  readonly options: SetupOptions
  readonly found: Found
  readonly accounts: A.NonEmptyReadonlyArray<Account>
  readonly holder: O.Option<Account>
}

const chooseOtherAccount = Effect.fn("InfraSetup.chooseOtherAccount")(function* ({
  options,
  accounts,
  holder,
  found
}: AccountSelection): Effect.fn.Return<O.Option<Found>, RepoError | SetupStopped, Workstation> {
  const workstation = yield* Workstation

  if (O.isSome(options.previewAccount) || O.isSome(options.productionAccount) || O.isNone(holder)) return O.none()
  const rest = A.filter(accounts, (account) => account.id !== holder.value.id)
  if (!A.isReadonlyArrayNonEmpty(rest)) return O.none()
  const previews = yield* pick({ role: "Preview", wanted: O.none(), accounts: rest, holder })
  yield* workstation.say(
    `Cloudflare: production is "${holder.value.name}"; previews and test stages are "${previews.name}".`
  )
  yield* confirmAccountPair({
    production: holder.value,
    preview: previews,
    refusal: "Stopped: the accounts were not confirmed. Name them with `--production-account` and `--preview-account`."
  })
  return O.some(
    Struct.assign(found, {
      preview: PreviewAccount.cases.Chosen.make({ account: previews }),
      production: holder,
      zoneHolder: holder
    })
  )
})

const checkPickedAccounts = Effect.fn("InfraSetup.checkPickedAccounts")(function* ({
  preview,
  production,
  holder,
  both
}: {
  readonly preview: O.Option<Account>
  readonly production: O.Option<Account>
  readonly holder: O.Option<Account>
  readonly both: boolean
}): Effect.fn.Return<void, RepoError | SetupStopped, Workstation> {
  const pair = both ? O.all({ preview, production }) : O.none()
  if (O.isSome(pair) && pair.value.preview.id === pair.value.production.id) {
    return yield* stop(`Both roles were given the account "${pair.value.preview.name}". ${sameAccount}`)
  }
  // Production's address is on the zone, so an account named for production that does not hold it is a mistake.
  const zone = O.all({ production, holder })
  if (O.isSome(zone) && zone.value.production.id !== zone.value.holder.id) {
    return yield* stop(
      `"${zone.value.production.name}" was named for production, but "${zone.value.holder.name}" holds the zone ${productionZone}. Production's account is the one that holds it: name that one, or leave the flag out.`
    )
  }
  if (O.isSome(pair)) yield* confirmAccountPair({ ...pair.value, refusal: "Stopped: the accounts were not confirmed." })
})

const chooseRoleAccounts = Effect.fn("InfraSetup.chooseRoleAccounts")(function* (
  selection: AccountSelection
): Effect.fn.Return<Found, RepoError | SetupStopped, Workstation> {
  const { roles, options, found, accounts, holder } = selection
  const both = A.contains(roles, "Preview") && A.contains(roles, "Production")
  if (both) {
    if (accounts.length === 1) {
      return yield* stop(
        `cf sees one account. ${sameAccount} Name the second account's token and id in ${localEnvFile}: previews and test stages then go there with no login.`
      )
    }
    const automatic = yield* chooseOtherAccount(selection)
    if (O.isSome(automatic)) return automatic.value
  }
  const preview = A.contains(roles, "Preview")
    ? yield* pick({ role: "Preview", wanted: options.previewAccount, accounts, holder }).pipe(Effect.asSome)
    : PreviewAccount.previewChosen(found.preview)
  const production = A.contains(roles, "Production")
    ? yield* pick({ role: "Production", wanted: options.productionAccount, accounts, holder }).pipe(Effect.asSome)
    : found.production
  yield* checkPickedAccounts({ both, preview, production, holder })
  return Struct.assign(found, {
    preview: O.match(preview, {
      onNone: () => found.preview,
      onSome: (account) => PreviewAccount.cases.Chosen.make({ account })
    }),
    production,
    zoneHolder: holder
  })
})

const cloudflare: {
  (
    options: SetupOptions,
    found: Found
  ): (wantedRoles: ReadonlyArray<Role>) => Effect.Effect<Found, RepoError | SetupStopped, Workstation>
  (
    wantedRoles: ReadonlyArray<Role>,
    options: SetupOptions,
    found: Found
  ): Effect.Effect<Found, RepoError | SetupStopped, Workstation>
} = dual(
  3,
  Effect.fn("InfraSetup.cloudflare")(function* (
    wantedRoles: ReadonlyArray<Role>,
    options: SetupOptions,
    found: Found
  ): Effect.fn.Return<Found, RepoError | SetupStopped, Workstation> {
    const workstation = yield* Workstation
    const byToken = PreviewAccount.guards.ByToken(found.preview)
    if (byToken) {
      yield* workstation.say(
        `Cloudflare: the previews' account is the one ${localEnvFile} names a token and an id for. No login to it is needed: cf is asked only, if it is logged in, which account holds the zone ${productionZone}.`
      )
    }
    const roles = byToken ? A.filter(wantedRoles, (role) => !Role.is.Preview(role)) : wantedRoles
    if (!A.isReadonlyArrayNonEmpty(roles)) return yield* zoneWithoutLogin(found)
    const accounts = yield* visibleAccounts()
    const holder = yield* productionZoneHolder(A.contains(roles, "Production"))
    return yield* chooseRoleAccounts({ roles, options, found, accounts, holder })
  })
)

class Verified extends S.Opaque<Verified, { readonly brand: unique symbol }>()(
  S.Struct({ id: CloudflareId, status: S.String }).pipe(
    $I.annotate("Verified", { description: "What `cf accounts tokens verify` answers: the token's id and status" })
  )
) {}

/**
 * A token's status, as Cloudflare writes it. The answer is decoded as any string and asked with this kit, so a word
 * Cloudflare adds later is said as it is, not as a refusal of the whole answer.
 */
// literal-case: Cloudflare's token verify answer writes these statuses
const TokenStatus = LiteralKit(["active", "disabled", "expired"])

/**
 * What a token's policy does with its permission groups, as Cloudflare writes it. The answer is decoded as any string
 * and asked with this kit, so a word Cloudflare adds later allows nothing instead of refusing the whole answer.
 */
// literal-case: Cloudflare's token policy effects
const PolicyEffect = LiteralKit(["allow", "deny"])

class Permitted extends S.Opaque<Permitted, { readonly brand: unique symbol }>()(
  S.Struct({
    policies: S.Array(S.Struct({ effect: S.String, permission_groups: S.Array(S.Struct({ name: S.String })) }))
  }).pipe($I.annotate("Permitted", { description: "A token's policies: what each allows, by permission group" }))
) {}

/**
 * Cloudflare's answer to the workers.dev subdomain question: the subdomain, or its errors by code
 *
 * **Details**
 *
 * Cloudflare's answer to the workers.dev subdomain question.
 *
 * @see {@link Answered.Encoded} for fields such as `success` and `errors`
 * @category models
 */
export class Answered extends S.Opaque<Answered, { readonly brand: unique symbol }>()(
  S.Struct({
    success: S.Boolean,
    errors: S.Array(S.Struct({ code: S.Int, message: S.String })),
    result: S.Struct({ subdomain: S.String }).pipe(S.NullOr, S.optionalKey)
  }).pipe(
    $I.annotate("Answered", {
      description: "Cloudflare's answer to the workers.dev subdomain question: the subdomain, or its errors by code"
    })
  )
) {}

export declare namespace Answered {
  /**
   * `Answered` as it is written.
   *
   * @see {@link Answered} for the schema that checks fields such as `success` and `errors`
   * @category models
   */
  export interface Encoded {
    readonly success: boolean
    readonly errors: ReadonlyArray<{ readonly code: number; readonly message: string }>
    readonly result?: { readonly subdomain: string } | null
  }
}

/** Cloudflare's code for an account with no workers.dev subdomain yet (cf's own source reads it so). */
const noSubdomainYet = 10007
/** Cloudflare's code for a request the token is not allowed. */
const notAuthorized = 10000

const Subdomain = S.TaggedUnion({
  Named: { subdomain: S.String.pipe(S.annotateKey({ description: "The name under workers.dev" })) },
  Missing: {},
  Unauthorized: {},
  Failed: { errors: Answered.fields.errors }
}).pipe(
  $I.annotate("Subdomain", { description: "The result of asking for the previews' workers.dev subdomain" }),
  withStatics((schema) => ({
    saySubdomain: schema.match({
      Named: ({ subdomain }) => {
        const hostname = `${subdomain}.workers.dev`
        return Result.succeed({
          sentence: `Cloudflare: the previews' account has its workers.dev subdomain, ${hostname}.`,
          hostname
        })
      },
      Missing: () =>
        Result.fail(
          "The previews' account has no workers.dev subdomain yet, and Alchemy's state store and every preview and test stage live on one; without it the state store says only that the account cannot be accessed. Pick one in the Cloudflare dashboard: open the previews' account, Workers & Pages, and choose its workers.dev subdomain. Then run this again. Nothing was changed."
        ),
      Unauthorized: () =>
        Result.fail(
          `Cloudflare answered ${notAuthorized} (not authorized): the previews' token may not read the account's workers.dev subdomain, which takes the Workers Scripts permission (Read, or the Write a deploy needs) on that account. Give the token Workers Scripts Write on the previews' account in the dashboard, then run this again. Nothing was changed.`
        ),
      Failed: ({ errors }) => {
        const words = A.map(errors, (error) => `${error.code}: ${error.message}`)
        return Result.fail(
          `Cloudflare would not give the previews' account's workers.dev subdomain: ${A.isReadonlyArrayNonEmpty(words) ? A.join(words, "; ") : "no reason given"}. Nothing was changed.`
        )
      }
    })
  }))
)

const SubdomainAnswer = Answered.pipe(
  S.decodeTo(
    Subdomain,
    SchemaTransformation.transform({
      decode: ({ success, result, errors }) => {
        const subdomain = O.fromNullishOr(result)
        if (success && O.isSome(subdomain)) return Subdomain.cases.Named.make(subdomain.value)
        const codes = A.map(errors, (error) => error.code)
        if (A.contains(codes, noSubdomainYet)) return Subdomain.cases.Missing.make({})
        if (A.contains(codes, notAuthorized)) return Subdomain.cases.Unauthorized.make({})
        return Subdomain.cases.Failed.make({ errors })
      },
      encode: Subdomain.match({
        Named: ({ subdomain }) => Answered.make({ success: true, result: { subdomain }, errors: [] }),
        Missing: () => Answered.make({ success: false, errors: [{ code: noSubdomainYet, message: "" }] }),
        Unauthorized: () => Answered.make({ success: false, errors: [{ code: notAuthorized, message: "" }] }),
        Failed: ({ errors }) => Answered.make({ success: false, errors })
      })
    })
  ),
  withStatics((schema) => ({
    decodeResult: S.decodeResult(schema)
  }))
)

/**
 * What a run says of the previews' workers.dev subdomain, from Cloudflare's answer.
 *
 * @category formatting
 */
export const subdomainSaid = (answer: Answered.Encoded): Result.Result<string, string> =>
  SubdomainAnswer.decodeResult(answer).pipe(
    Result.mapError((cause) => cause.message),
    Result.flatMap(Subdomain.saySubdomain),
    Result.map(({ sentence }) => sentence)
  )

const checkPreviewPermissions: {
  (
    required: ReadonlyArray<string>
  ): (tokenId: CloudflareId) => Effect.Effect<void, RepoError | SetupStopped, Workstation>
  (tokenId: CloudflareId, required: ReadonlyArray<string>): Effect.Effect<void, RepoError | SetupStopped, Workstation>
} = dual(
  2,
  Effect.fn("InfraSetup.checkPreviewPermissions")(function* (
    tokenId: CloudflareId,
    required: ReadonlyArray<string>
  ): Effect.fn.Return<void, RepoError | SetupStopped, Workstation> {
    const workstation = yield* Workstation
    const needs = A.join(required, ", ")
    const getCall = `cf accounts tokens get ${tokenId}`
    const permitted = yield* heard(Permitted, { call: asPreviews(getCall), what: `\`${getCall}\`` })
    const lacking = Result.map(permitted, (token) => {
      const allowed = A.flatMap(token.policies, (policy) =>
        PolicyEffect.is.allow(policy.effect) ? A.map(policy.permission_groups, (group) => group.name) : []
      )
      return A.filter(required, (need) => !A.contains(allowed, need))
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
  })
)

/**
 * Whether the previews' token works and is allowed what a deploy needs, and its account has the workers.dev
 * subdomain the state store needs, said before anything is made with it. A token that cannot show its own
 * permissions, or lacks one, is his to go on with or not; an account with no subdomain stops the run.
 */
const tokenChecked = Effect.fn("InfraSetup.tokenChecked")(function* (
  options: SetupOptions
): Effect.fn.Return<O.Option<string>, RepoError | SetupStopped, Workstation> {
  const workstation = yield* Workstation
  const verified = yield* heard(Verified, {
    call: asPreviews("cf accounts tokens verify"),
    what: "`cf accounts tokens verify`"
  })
  if (Result.isFailure(verified)) {
    return yield* stop(
      `The token ${localEnvFile} names for the previews' account was not verified: ${verified.failure}. That decides nothing about the token: if cf's words are about it, check ${previewTokenName} and ${previewAccountIdName} there; if they are about the network or cf itself, run this again. Nothing was changed.`
    )
  }
  if (!TokenStatus.is.active(verified.success.status)) {
    return yield* stop(
      `cf says the token ${localEnvFile} names for the previews' account is "${verified.success.status}", not active (\`cf accounts tokens verify\`). Check ${previewTokenName} there, or the token in the dashboard. Nothing was changed.`
    )
  }
  const required = has(options.sizes, "staging")
    ? A.append(previewTokenNeeds, "Access: Apps and Policies Write")
    : previewTokenNeeds
  yield* checkPreviewPermissions(verified.success.id, required)
  const subdomain = yield* heard(SubdomainAnswer, {
    call: subdomainCall,
    what: "Cloudflare's workers.dev subdomain question"
  })
  if (Result.isFailure(subdomain)) {
    return yield* stop(
      `Cloudflare could not be asked for the previews' account's workers.dev subdomain: ${subdomain.failure}. Nothing was changed.`
    )
  }
  const said = Subdomain.saySubdomain(subdomain.success)
  if (Result.isFailure(said)) return yield* stop(said.failure)
  yield* workstation.say(said.success.sentence)
  return O.some(said.success.hostname)
})

const stagingTokenChecked = Effect.gen(function* () {
  const workstation = yield* Workstation
  const verified = yield* heard(Verified, {
    call: asStaging("cf accounts tokens verify"),
    what: "staging's `cf accounts tokens verify`"
  })
  if (Result.isFailure(verified) || !TokenStatus.is.active(verified.success.status)) {
    return yield* stop(
      `Cloudflare could not verify an active account token for staging. Check ${stagingTokenName} and ${stagingAccountIdName} in ${localEnvFile}. Nothing was changed.`
    )
  }
  yield* workstation.say("Cloudflare: the staging token is active in its configured account.")
})

const opFailed: {
  (said: string): (what: string) => Effect.Effect<never, SetupStopped, never>
  (what: string, said: string): Effect.Effect<never, SetupStopped, never>
} = dual(2, (what: string, said: string): Effect.Effect<never, SetupStopped, never> =>
  Effect.flatMap(readLine(said), (line) =>
    stop(`1Password: ${what} failed: ${line}. ${diagnoseOp} Nothing was written to ${opEnvFile}.`)
  )
)

/** The owner's own references file as it stands, or nothing when he has none. */
const ownText = Effect.gen(function* () {
  const repo = yield* Repo
  const file = repo.join(repo.root, localEnvFile)
  return (yield* repo.exists(file)) ? yield* repo.text(file) : ""
})

const passwordVault = Effect.fn("InfraSetup.passwordVault")(function* (
  wantedVault: SetupOptions["vault"]
): Effect.fn.Return<Named, RepoError | SetupStopped, Workstation> {
  const workstation = yield* Workstation
  const vaults = yield* Named.pipe(
    S.Array,
    heard({
      call: toolCall({ command: "op", args: ["vault", "list", "--format", "json"] }),
      what: "`op vault list`",
      refused: "that the service account may list its vaults"
    })
  )
  if (Result.isFailure(vaults)) return yield* opFailed("`op vault list`", vaults.failure)
  const all = vaults.success
  if (!A.isReadonlyArrayNonEmpty(all)) return yield* opFailed("`op vault list`", "no vault is visible")
  return yield* O.match(wantedVault, {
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
          A.map(all, (one) => promptChoice({ title: one.name, value: one.id }))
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
})

const passwordItem = Effect.fn("InfraSetup.passwordItem")(function* (
  vault: Named
): Effect.fn.Return<Titled, RepoError | SetupStopped, Workstation> {
  const workstation = yield* Workstation
  const items = Titled.pipe(
    S.Array,
    heard({
      call: toolCall({ command: "op", args: ["item", "list", "--vault", vault.id, "--format", "json"] }),
      what: "`op item list`",
      refused: `that the service account may read the vault "${vault.name}" (or name another with \`--vault\`)`
    }),
    Effect.flatMap(
      Result.match({
        onFailure: (why) => opFailed("`op item list`", why),
        onSuccess: (listed) => Effect.succeed(A.filter(listed, (item) => item.title === previewPasswordItem))
      })
    )
  )
  const before = yield* items
  if (before.length > 1) {
    return yield* stop(
      `1Password: the vault "${vault.name}" holds ${before.length} items titled "${previewPasswordItem}". Keep one, and run this again. Nothing was written.`
    )
  }
  if (A.isReadonlyArrayNonEmpty(before)) {
    yield* workstation.say(`1Password: the item is in the vault "${vault.name}". Using it; its password is not read.`)
    return A.headNonEmpty(before)
  }
  yield* workstation.say(
    `1Password: no such item in the vault "${vault.name}". Making it with a password 1Password generates; this command never sees it.`
  )
  const made = yield* workstation.quiet("op", [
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
      "`op item create`",
      made.stderr,
      `that the service account may make items in the vault "${vault.name}" (or name another with \`--vault\`)`
    )
  }

  const after = yield* items
  if (!A.isReadonlyArrayNonEmpty(after) || after.length !== 1)
    return yield* opFailed("`op item create`", "the item is not there afterwards")
  return A.headNonEmpty(after)
})

const previewPassword: {
  (found: Found): (options: SetupOptions) => Effect.Effect<Found, RepoError | SetupStopped, Workstation | Repo>
  (options: SetupOptions, found: Found): Effect.Effect<Found, RepoError | SetupStopped, Workstation | Repo>
} = dual(
  2,
  Effect.fn("InfraSetup.previewPassword")(function* (
    options: SetupOptions,
    found: Found
  ): Effect.fn.Return<Found, RepoError | SetupStopped, Workstation | Repo> {
    const workstation = yield* Workstation
    const repo = yield* Repo
    const file = repo.join(repo.root, opEnvFile)
    const text = yield* repo.text(file)
    const mine = yield* ownText
    const given = referenceGiven({ committed: text, own: mine, name: previewPasswordName })
    if (TakenLine.guards.Reference(given)) {
      yield* workstation.say(
        `1Password: ${given.file} already names a reference for ${previewPasswordName}, and previews take their password from it. Left as it is.`
      )
      return found
    }
    if (TakenLine.guards.NotAReference(given)) {
      return yield* stop(
        `${given.file} has a line for ${previewPasswordName} that is not an op:// reference. That file holds references only: put the line right, or remove it, and run this again. The line was not printed.`
      )
    }
    yield* workstation.say(
      `1Password: ${opEnvFile} names no ${previewPasswordName}. Looking for the item "${previewPasswordItem}" through the workstation’s op shim.`
    )
    const vault = yield* passwordVault(options.vault)
    const item = yield* passwordItem(vault)
    yield* repo.write(
      file,
      withReference({ text, name: previewPasswordName, reference: `op://${vault.id}/${item.id}/password` })
    )
    yield* workstation.say(
      `1Password: wrote the reference for ${previewPasswordName} to ${opEnvFile} (ids of the vault and the item, no value). Commit that file when you like. You sign in to a preview with the password shown in 1Password.`
    )
    return found
  })
)

const gitHubLogin: {
  (found: Found): (options: SetupOptions) => Effect.Effect<Found, RepoError | SetupStopped, Workstation>
  (options: SetupOptions, found: Found): Effect.Effect<Found, RepoError | SetupStopped, Workstation>
} = dual(
  2,
  Effect.fn("InfraSetup.gitHubLogin")(function* (
    options: SetupOptions,
    found: Found
  ): Effect.fn.Return<Found, RepoError | SetupStopped, Workstation> {
    const workstation = yield* Workstation
    const login = Effect.gen(function* () {
      const answer = yield* workstation.ask("gh", ["api", "user", "--jq", ".login"])
      const line = yield* readLine(answer.stdout)
      return answer.code === 0 && Str.isNonEmpty(line) ? O.some(line) : O.none()
    })
    const first = yield* login
    if (O.isNone(first)) {
      yield* workstation.say(
        "GitHub: gh is not logged in. Starting `gh auth login`: it needs rights over the repository's settings."
      )
      const code = yield* workstation.hand("gh", ["auth", "login"])
      if (code !== 0) return yield* stop("`gh auth login` did not finish. Run this again.")
    }
    const who = O.isSome(first) ? first : yield* login
    if (O.isNone(who)) return yield* stop("gh is still not logged in (`gh api user`). Run this again.")
    const approver = O.getOrElse(options.approver, () => who.value)
    yield* workstation.say(
      `GitHub: gh is logged in as ${who.value}. A production deploy will wait for ${approver} to approve it.`
    )
    return Struct.assign(found, { approver: O.some(approver) })
  })
)

const deployModelKey = Effect.fnUntraced(function* (
  target: Target
): Effect.fn.Return<ReferenceState, RepoError | SetupStopped, Workstation | Repo> {
  const workstation = yield* Workstation
  const repo = yield* Repo
  const onStage = Target.is.TestStage(target)
  const committed = onStage ? "" : yield* repo.text(repo.join(repo.root, opEnvFile))
  const own = onStage ? "" : yield* ownText
  const key = referenceGiven({ committed, own, name: modelKeyName })
  if (!onStage) {
    yield* workstation.say(
      TakenLine.guards.Reference(key)
        ? `Model key: ${key.file} names a reference for ${modelKeyName}. The stack asks 1Password for it at the deploy, and the app asks you to authorize; this command never reads it.`
        : `Model key: ${fileSaid(key)} names none, so this deploys with DEPLOY_WITHOUT_MODEL_KEY=true: production runs without a model and its rules answer. To use a model, write a reference for ${modelKeyName} there and run this again.`
    )
    const password = referenceGiven({ committed, own, name: previewPasswordName })
    if (Target.is.Repository(target) && !TakenLine.guards.Reference(password)) {
      return yield* stop(`${fileSaid(password)} names no reference for ${previewPasswordName}.`)
    }
  }
  return TakenLine.takenState(key)
})

const deploy: {
  (
    options: SetupOptions,
    found: Found
  ): (target: Target) => Effect.Effect<Found, RepoError | SetupStopped, Workstation | Repo>
  (
    target: Target,
    options: SetupOptions,
    found: Found
  ): Effect.Effect<Found, RepoError | SetupStopped, Workstation | Repo>
} = dual(
  3,
  Effect.fn("InfraSetup.deploy")(function* (
    target: Target,
    options: SetupOptions,
    found: Found
  ): Effect.fn.Return<Found, RepoError | SetupStopped, Workstation | Repo> {
    const workstation = yield* Workstation
    const stage = stageOf(options, target)
    const modelKey = yield* deployModelKey(target)
    const given = givenFor({ target, found, options, modelKey })
    const what = Target.match(target, {
      TestStage: () => `your test stage ${stage}`,
      Repository: () =>
        "the repository's stack (GitHub's environments, their secrets and rules; three Cloudflare credentials)",
      Production: () => "production"
    })
    const plan = deployCall(options, target, "plan")
    yield* workstation.say(`Plan for ${what}: \`${shown(plan)}\`. It changes nothing. Read it.`)
    const planned = yield* workstation.hand(plan.command, plan.args, given)
    if (planned !== 0) return yield* stop(`The plan for ${what} failed; what it said is above. Nothing was deployed.`)
    const into = Target.match(target, {
      TestStage: () => ` into ${accountSaid(found, "Preview")}`,
      Repository: () =>
        ` (to ${gitHubRepository} on GitHub, and one token in ${accountSaid(found, "Production")}; previews deploy into ${accountSaid(found, "Preview")}, and staging uses its own account and credential)`,
      Production: () => ` into ${accountSaid(found, "Production")}`
    })
    const yes = yield* workstation.confirm(`Deploy ${what}${into} as that plan says?`)
    if (!yes) return yield* stop(`Stopped: ${what} was not deployed.`)
    const call = deployCall(options, target, "deploy")
    yield* workstation.say(`Deploying ${what}: \`${shown(call)}\`.`)
    const deployed = yield* workstation.hand(call.command, call.args, given)
    if (deployed !== 0) return yield* stop(`The deploy of ${what} failed; what it said is above.`)
    yield* workstation.say(
      Target.match(target, {
        TestStage: () =>
          `Deployed ${stage}. Its address is in Alchemy's output above. Its password was left out of this run on purpose. To read it, run \`bunx alchemy deploy --stage ${stage} --profile ${options.previewProfile}\` yourself: it should change nothing, and its output shows testAccountPassword. Sign in as dana@example-works.test with it. To remove the stage: \`bunx alchemy destroy --stage ${stage} --profile ${options.previewProfile}\`, yours to run too.`,
        Repository: () =>
          "Deployed the repository's stack. A pull request can now deploy a preview. The staging workflow waits for the staging environment's STAGING_DEPLOY_ENABLED flag. Enable it after verifying the staging cutover as described in docs/operations.md.",
        Production: () =>
          `Deployed production. Open its address: an email on the sign-up list (your 1Password item for ${signUpName}) can open an account there; with \`closed\` in it, nobody can, you included.`
      })
    )
    return found
  })
)

const perform: {
  (
    options: SetupOptions
  ): (found: Found) => (step: Step) => Effect.Effect<Found, SetupStopped | RepoError, Workstation | Repo>
  (
    found: Found,
    options: SetupOptions
  ): (step: Step) => Effect.Effect<Found, SetupStopped | RepoError, Workstation | Repo>
} = dual(
  2,
  (
    found: Found,
    options: SetupOptions
  ): ((step: Step) => Effect.Effect<Found, SetupStopped | RepoError, Workstation | Repo>) =>
    Step.match({
      PreviewPassword: () => previewPassword(options, found),
      Cloudflare: (step) => cloudflare(step.roles, options, found),
      Profile: (step) => profile(step, options, found),
      StateStore: (step) => stateStore(step.role, options, found),
      GitHubLogin: () => gitHubLogin(options, found),
      Deploy: (step) => deploy(step.target, options, found)
    })
)

/** Read the effective credential references once for previewing and executing the same setup. */
const setupFiles = Effect.fn("InfraSetup.setupFiles")(function* (
  sizes: SetupOptions["sizes"]
): Effect.fn.Return<{ readonly stopsBefore: O.Option<string>; readonly previewByToken: boolean }, RepoError, Repo> {
  const repo = yield* Repo
  const local = repo.join(repo.root, localEnvFile)
  const own = (yield* repo.exists(local)) ? yield* repo.text(local) : ""
  const committed = yield* repo.text(repo.join(repo.root, opEnvFile))
  // Read as the repository's stack reads them: the last line of a name across op.env and then op.env.local.
  const token = referenceGiven({ committed, own, name: previewTokenName })
  const accountId = referenceGiven({ committed, own, name: previewAccountIdName })
  const previewByToken = isOwnReference(token) && isOwnReference(accountId)
  const access = referenceGiven({ committed, own, name: previewAccessName })
  const signUp = referenceGiven({ committed, own, name: signUpName })
  const productionToken = referenceGiven({ committed, own, name: productionTokenName })
  const stagingToken = referenceGiven({ committed, own, name: stagingTokenName })
  const stagingAccountId = referenceGiven({ committed, own, name: stagingAccountIdName })
  const stagingPassword = referenceGiven({ committed, own, name: stagingPasswordName })
  const stopsBefore = filesStop({
    committed,
    token,
    accountId,
    productionToken,
    stagingToken,
    stagingAccountId,
    stagingPassword,
    access,
    signUp,
    previewByToken,
    sizes
  })
  return { stopsBefore, previewByToken }
})

const checkedSetupOptions = Effect.fn("InfraSetup.checkedSetupOptions")(function* (
  given: SetupOptions
): Effect.fn.Return<SetupOptions, SetupStopped> {
  if (!A.isReadonlyArrayNonEmpty(given.sizes)) {
    if (given.dryRun)
      return Struct.assign(given, {
        sizes: SetupSize.literals,
        user: StageName.is(given.user) ? given.user : "<user>"
      })
    return yield* stop(
      "Say how much to set up: `--test-stage` (a test stage and its address), `--staging` (the repository's stack) or `--production`. `--dry-run` prints the steps and starts nothing."
    )
  }
  if (has(given.sizes, "test-stage") && !StageName.is(given.user)) {
    return yield* stop(
      `"test_${given.user}" is not a stage name (lower-case letters, digits, - and _). Pass \`--user <name>\`.`
    )
  }
  return given
})

/**
 * Runs the setup: a dry run prints its steps and starts nothing; a real run refuses anything but a person at a
 * terminal, then does each step in order and stops at the first one that cannot go on.
 *
 * @category programs
 */
export const setup = Effect.fn("InfraSetup.setup")(function* (
  given: SetupOptions
): Effect.fn.Return<void, RepoError | SetupStopped, Workstation | Repo> {
  const workstation = yield* Workstation
  const options = yield* checkedSetupOptions(given)
  const { stopsBefore, previewByToken } = yield* setupFiles(options.sizes)
  if (options.dryRun) {
    const said = !A.isReadonlyArrayNonEmpty(given.sizes)
      ? ["No size was given, so these are the steps of all three sizes at once."]
      : []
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
  const preview = previewByToken
    ? PreviewAccount.cases.ByToken.make({ subdomain: yield* tokenChecked(options) })
    : PreviewAccount.cases.Unchosen.make({})
  if (has(options.sizes, "staging")) yield* stagingTokenChecked
  const steps = stepsFor(options.sizes)
  yield* Effect.reduce(
    steps,
    () => Found.initial({ preview }),
    (found, step, index) =>
      workstation.say(`\nStep ${index + 1} of ${steps.length}: ${stepTitle(step)}.`).pipe(
        Effect.andThen(perform(found, options)(step)),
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
