/**
 * Two steps of `infra setup`: an Alchemy profile connected and held to the account it was named for, and Alchemy's
 * state store in that account. `InfraSetup.task.ts` runs them in their turn.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Data from "effect/Data"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"

import type { RepoError } from "../../Cli.errors.ts"
import { readLine } from "../../Text.schema.ts"
import {
  accountIn,
  connected,
  diagnoseOp,
  has,
  localEnvFile,
  onePasswordFailed,
  previewAccountIdName,
  previewTokenName,
  productionZone,
  profilesOf,
  referencesRefused,
  refusedWords,
  stateStoreFailed,
  stop
} from "./InfraSetup.rules.ts"
import type { Found, SetupOptions, SetupStopped, Step } from "./InfraSetup.schema.ts"
import { PreviewAccount, Provider, Role, roleWords, updateFound } from "./InfraSetup.schema.ts"
import { accountOf, accountSaid, profileOf } from "./InfraSetupSteps.rules.ts"
import { Workstation } from "./Workstation.service.ts"

/**
 * What the comparison of a profile's account with the id `op.env` names answered. Its script exits 0 for the same
 * account or 3 for another, so any other code is 1Password's: op ran nothing, or could not fill the id.
 */
type Compared = Data.TaggedEnum<{
  readonly Same: {}
  readonly Differs: {}
  readonly OpFailed: {}
}>
const Compared = Data.taggedEnum<Compared>()

/** The comparison's answer, by the code its script exited with. */
const comparedBy = (code: number): Compared =>
  code === 0 ? Compared.Same() : code === 3 ? Compared.Differs() : Compared.OpFailed()

/**
 * What the person picks when Alchemy's login asks for a provider; the account named for Cloudflare's.
 */
const providerPick: (picked: { readonly account: string; readonly role: Role }) => (provider: Provider) => string = ({
  account,
  role
}) =>
  Provider.match({
    Cloudflare: () => `, and if Alchemy asks which account, pick${account} (the ${roleWords(role)} account)`,
    GitHub: () => "; for GitHub pick gh-cli",
    "1Password": () => ". For Alchemy’s 1Password provider, choose the configured service account"
  })
type ListedProfile = ReturnType<typeof profilesOf>[number]

const listedProfile = Effect.fn("InfraSetup.listedProfile")(function* (
  name: string
): Effect.fn.Return<O.Option<ListedProfile>, SetupStopped | RepoError, Workstation> {
  const workstation = yield* Workstation
  const answer = yield* workstation.ask("bunx", ["alchemy", "profile", "list"])
  if (answer.code !== 0) {
    const said = yield* readLine(answer.stderr)
    return yield* stop(`\`bunx alchemy profile list\` failed: ${said}.`)
  }
  return A.findFirst(profilesOf(answer.stdout), (one) => one.name === name)
})

const createProfile = Effect.fn("InfraSetup.createProfile")(function* (
  name: string
): Effect.fn.Return<void, SetupStopped | RepoError, Workstation> {
  const workstation = yield* Workstation
  yield* workstation.say(`Alchemy: no profile "${name}". Creating it (a name on this machine, nothing in the cloud).`)
  const made = yield* workstation.ask("bunx", ["alchemy", "profile", "create", name])
  if (made.code !== 0) {
    const said = yield* readLine(made.stderr)
    return yield* stop(`\`bunx alchemy profile create ${name}\` failed: ${said}.`)
  }
})

const connectStoredPreview = Effect.fn("InfraSetup.connectStoredPreview")(function* (
  name: string
): Effect.fn.Return<void, SetupStopped | RepoError, Workstation> {
  const workstation = yield* Workstation
  yield* workstation.say(
    `Alchemy: connecting profile "${name}" to the previews' account with the token and id ${localEnvFile} names. 1Password fills them for that one command; Alchemy then keeps the token in its profile store on this machine.`
  )
  const stored = yield* workstation.hand("op", [
    "run",
    "--env-file",
    localEnvFile,
    "--",
    "bunx",
    "alchemy",
    "profile",
    "edit",
    "--profile",
    name,
    "--add",
    "Cloudflare",
    "--method",
    "stored",
    "--set",
    `apiToken=env:${previewTokenName}`,
    "--set",
    `accountId=env:${previewAccountIdName}`
  ])
  if (stored !== 0) {
    return yield* stop(
      `Connecting profile "${name}" did not finish; what it said is above. If those are 1Password's lines ("[ERROR] …"), Alchemy was never started. ${diagnoseOp} When the error says ${A.join(
        A.map(refusedWords, (word) => `"${word}"`),
        ", "
      )}, 1Password refused a reference: check ${referencesRefused}. Use the reported 1Password error to guide the retry.`
    )
  }
  const now = yield* listedProfile(name)
  if (!O.exists(now, (one) => connected(one.providers, Provider.Enum.Cloudflare))) {
    return yield* stop(`Profile "${name}" is still not connected to Cloudflare. Run this again.`)
  }
})

const providersForLogin = Effect.fn("InfraSetup.providersForLogin")(function* ({
  role,
  preview,
  name,
  toConnect
}: {
  readonly role: Role
  readonly preview: Found["preview"]
  readonly name: string
  readonly toConnect: ReadonlyArray<Provider>
}): Effect.fn.Return<ReadonlyArray<Provider>, SetupStopped | RepoError, Workstation> {
  if (!Role.is.Preview(role) || !PreviewAccount.guards.ByToken(preview)) return toConnect
  if (A.contains(toConnect, Provider.Enum.Cloudflare)) yield* connectStoredPreview(name)
  return A.filter(toConnect, (provider) => !Provider.is.Cloudflare(provider))
})

const connectWithLogin = Effect.fn("InfraSetup.connectWithLogin")(function* ({
  role,
  found,
  name,
  remaining
}: {
  readonly role: Role
  readonly found: Found
  readonly name: string
  readonly remaining: ReadonlyArray<Provider>
}): Effect.fn.Return<void, SetupStopped | RepoError, Workstation> {
  const workstation = yield* Workstation
  const account = O.match(accountOf(found, role), { onNone: () => "", onSome: (one) => ` "${one.name}"` })
  yield* workstation.say(
    `Alchemy: connecting profile "${name}" to ${A.join(remaining, " and ")}. Yours to do: approve the login in the browser${A.join(
      A.map(remaining, providerPick({ account, role })),
      ""
    )}.`
  )
  const code = yield* workstation.hand("bunx", [
    "alchemy",
    "profile",
    "edit",
    "--profile",
    name,
    ...A.flatMap(remaining, (provider) => ["--add", provider])
  ])
  if (code !== 0) return yield* stop(`Connecting profile "${name}" did not finish. Run this again.`)
})

const profileConnected: {
  (
    options: SetupOptions,
    found: Found
  ): (step: Step.Profile) => Effect.Effect<Found, SetupStopped | RepoError, Workstation>
  (step: Step.Profile, options: SetupOptions, found: Found): Effect.Effect<Found, SetupStopped | RepoError, Workstation>
} = dual(
  3,
  Effect.fn("InfraSetup.profileConnected")(function* (
    step: Step.Profile,
    options: SetupOptions,
    found: Found
  ): Effect.fn.Return<Found, SetupStopped | RepoError, Workstation> {
    const { role, github } = step
    const workstation = yield* Workstation
    const name = profileOf(options, role)
    const wanted = A.filter(
      Provider.literals,
      Provider.match({
        Cloudflare: () => true,
        GitHub: () => github,
        "1Password": () => step.onePassword
      })
    )
    const missing = (profile: O.Option<{ readonly providers: ReadonlyArray<string> }>) =>
      A.filter(wanted, (provider) => !O.exists(profile, (one) => connected(one.providers, provider)))
    const before = yield* listedProfile(name)
    if (O.isNone(before)) yield* createProfile(name)
    const toConnect = missing(before)
    if (!A.isReadonlyArrayNonEmpty(toConnect)) {
      yield* workstation.say(
        `Alchemy: profile "${name}" is there and connected to ${A.join(wanted, " and ")}. Left as it is.`
      )
      return found
    }
    const remaining = yield* providersForLogin({ role, preview: found.preview, name, toConnect })
    if (!A.isReadonlyArrayNonEmpty(remaining)) return found
    yield* connectWithLogin({ role, found, name, remaining })
    const after = yield* listedProfile(name)
    const still = missing(after)
    if (A.isReadonlyArrayNonEmpty(still)) {
      return yield* stop(`Profile "${name}" is still not connected to ${A.join(still, " and ")}. Run this again.`)
    }
    return found
  })
)

const heldBy = Effect.fn("InfraSetup.heldBy")(function* (
  profileName: string
): Effect.fn.Return<O.Option<string>, RepoError, Workstation> {
  const workstation = yield* Workstation
  const answer = yield* workstation.ask("bunx", ["alchemy", "profile", "show", "--profile", profileName])
  return answer.code === 0 ? accountIn(answer.stdout) : O.none<string>()
})

const reconnect = (name: string): string =>
  `Connect it to the right one with \`bunx alchemy profile edit --profile ${name} --reconfigure Cloudflare\`, then run this again.`

// The id is compared inside the one process 1Password fills it for: this command never holds it. Alchemy keeps an
// id trimmed and in lower case, so the field is compared the same way. Exit 3 is "they differ"; anything else is
// the comparison itself failing (1Password locked or declined), which is not a wrong account.
const tokenAccountIs = Effect.fn("InfraSetup.tokenAccountIs")(function* ({
  name,
  id
}: {
  readonly name: string
  readonly id: string
}): Effect.fn.Return<boolean, SetupStopped | RepoError, Workstation> {
  const workstation = yield* Workstation
  const same = yield* workstation.ask("op", [
    "run",
    "--env-file",
    localEnvFile,
    "--",
    "sh",
    "-c",
    `v="$(printf %s "$${previewAccountIdName}" | tr '[:upper:]' '[:lower:]' | tr -d '[:space:]')"; [ "$v" = "$1" ] || exit 3`,
    "sh",
    id
  ])
  return yield* Compared.$match(comparedBy(same.code), {
    Same: () => Effect.succeed(true),
    Differs: () => Effect.succeed(false),
    OpFailed: () =>
      onePasswordFailed(
        `the comparison of profile "${name}"'s account with the id ${localEnvFile} names`,
        same.stderr,
        referencesRefused
      )
  })
})

const twoAccounts =
  "Production and the previews are two Cloudflare accounts (decision I4): a preview's deploy token covers its whole account."

type ProfileAccount = {
  readonly name: string
  readonly id: string
  readonly role: Role
  readonly found: Found
}

const checkNamedAccount = Effect.fn("InfraSetup.checkNamedAccount")(function* ({
  found,
  role,
  id,
  name
}: ProfileAccount): Effect.fn.Return<void, SetupStopped | RepoError, Workstation> {
  if (Role.is.Preview(role) && PreviewAccount.guards.ByToken(found.preview)) {
    if (!(yield* tokenAccountIs({ name, id }))) {
      return yield* stop(
        `Profile "${name}" deploys into the account ${id}, which is not the one ${localEnvFile} names for the previews. ${reconnect(name)}`
      )
    }
    return
  }
  const namedAccount = accountOf(found, role)
  if (O.isSome(namedAccount) && namedAccount.value.id !== id) {
    return yield* stop(
      `Profile "${name}" deploys into the account ${id}, not "${namedAccount.value.name}" (${namedAccount.value.id}), the one named for ${roleWords(role)}: a yes to the questions would be about one account and the deploy would go into the other. ${reconnect(name)}`
    )
  }
})

const confirmPreviewZone = Effect.fn("InfraSetup.confirmPreviewZone")(function* ({
  found,
  id
}: ProfileAccount): Effect.fn.Return<void, SetupStopped | RepoError, Workstation> {
  const workstation = yield* Workstation
  // By his token nothing asked cf about this account, so it is asked here whether it is production's.
  if (O.exists(found.zoneHolder, (holder) => holder.id === id)) {
    const yes = yield* workstation.confirm(
      `The previews' account by your token is ${id}. It holds the zone ${productionZone}, so it is production's account: a test stage here shares it. Use it?`
    )
    if (!yes) return yield* stop("Stopped: no Cloudflare account for preview.")
  }
  if (O.isNone(found.zoneHolder)) {
    yield* workstation.say(
      `Cloudflare: nothing here could say whether the account ${id} holds the zone ${productionZone}. If it is production's account, stop at the next question.`
    )
  }
})

const checkZoneAccount = Effect.fn("InfraSetup.checkZoneAccount")(function* ({
  account,
  strict
}: {
  readonly account: ProfileAccount
  readonly strict: boolean
}): Effect.fn.Return<void, SetupStopped | RepoError, Workstation> {
  const { found, role, id, name } = account
  if (!Role.is.Preview(role)) return
  // A run with `--staging` or `--production` has production's account already, the one that holds the zone (the
  // Cloudflare step stops when cf cannot name it), so the previews' profile is held against that account.
  if (strict && O.exists(found.production, (production) => production.id === id)) {
    return yield* stop(
      `Profile "${name}" deploys into the account ${id}, which is production's: it holds the zone ${productionZone}. ${twoAccounts} Give the previews an account of their own, then run this again.`
    )
  }
  if (PreviewAccount.guards.ByToken(found.preview)) yield* confirmPreviewZone(account)
})

const checkMissingProfile = Effect.fn("InfraSetup.checkMissingProfile")(function* ({
  account: { found, role, id, name },
  otherName
}: {
  readonly account: ProfileAccount
  readonly otherName: string
}): Effect.fn.Return<void, SetupStopped | RepoError, Workstation> {
  const workstation = yield* Workstation
  if (role !== "Production") return
  // Production's profile with no previews' profile beside it is held against the previews' account his own file
  // names instead: the previews' profile may be under another name, or not made yet.
  if (PreviewAccount.guards.ByToken(found.preview) && (yield* tokenAccountIs({ name, id }))) {
    return yield* stop(
      `Profile "${name}" deploys into the account ${id}, the one ${localEnvFile} names for the previews. ${twoAccounts} ${reconnect(name)}`
    )
  }
  if (!PreviewAccount.guards.ByToken(found.preview)) {
    yield* workstation.say(
      `Alchemy: no profile "${otherName}" is connected to Cloudflare and ${localEnvFile} names no previews' account, so production's account is held against no previews' account here.`
    )
  }
})

const checkOtherProfile = Effect.fn("InfraSetup.checkOtherProfile")(function* ({
  account,
  options
}: {
  readonly account: ProfileAccount
  readonly options: SetupOptions
}): Effect.fn.Return<void, SetupStopped | RepoError, Workstation> {
  const workstation = yield* Workstation
  const { role, name, id } = account
  const otherName = profileOf(options, Role.is.Preview(role) ? "Production" : "Preview")
  const listing = yield* workstation.ask("bunx", ["alchemy", "profile", "list"])
  if (listing.code !== 0) {
    return yield* stop(
      `Could not list the Alchemy profiles (\`bunx alchemy profile list\`), so "${name}"'s account cannot be told apart from profile "${otherName}"'s. ${twoAccounts}`
    )
  }
  const otherThere = A.some(
    profilesOf(listing.stdout),
    (one) => one.name === otherName && connected(one.providers, Provider.Enum.Cloudflare)
  )
  if (!otherThere) return yield* checkMissingProfile({ account, otherName })
  const other = yield* heldBy(otherName)
  if (O.isNone(other)) {
    return yield* stop(
      `Could not read which Cloudflare account profile "${otherName}" deploys into (it may need its login again: \`bunx alchemy profile show --profile ${otherName}\`), so it cannot be told apart from "${name}"'s. ${twoAccounts}`
    )
  }
  if (other.value === id) {
    return yield* stop(
      `Profiles "${options.previewProfile}" and "${options.productionProfile}" both deploy into the account ${id}. ${twoAccounts} Connect the previews' profile to the second account (its token and id in ${localEnvFile}), then run this again.`
    )
  }
})

/**
 * Stops unless the profile deploys into the account the questions name, and hands on the id it deploys into. Every
 * bootstrap and deploy runs with `--profile`, and nothing in the environment outranks the profile (`outside`), so
 * the profile's own account is the one deployed into. The previews' account must not be the one that holds
 * production's zone: a test stage alone may share it after a yes to a question that says so, and a run with
 * `--staging` or `--production` stops (decision I4), as it does when the two profiles deploy into one account or
 * the other profile's account cannot be read.
 */
const profileAccountChecked: {
  (options: SetupOptions, found: Found): (role: Role) => Effect.Effect<Found, SetupStopped | RepoError, Workstation>
  (role: Role, options: SetupOptions, found: Found): Effect.Effect<Found, SetupStopped | RepoError, Workstation>
} = dual(
  3,
  Effect.fn("InfraSetup.profileAccountChecked")(function* (
    role: Role,
    options: SetupOptions,
    found: Found
  ): Effect.fn.Return<Found, SetupStopped | RepoError, Workstation> {
    const workstation = yield* Workstation
    const name = profileOf(options, role)
    const held = yield* heldBy(name)
    if (O.isNone(held)) {
      return yield* stop(
        `Could not read which Cloudflare account profile "${name}" deploys into (\`bunx alchemy profile show --profile ${name}\`), so nothing is made with it.`
      )
    }
    const account = { role, found, name, id: held.value }
    yield* checkNamedAccount(account)
    const strict = has(options.sizes, "staging") || has(options.sizes, "production")
    yield* checkZoneAccount({ account, strict })
    if (strict) yield* checkOtherProfile({ account, options })
    const checked = updateFound(found, {
      held: Role.is.Preview(role) ? { ...found.held, preview: held } : { ...found.held, production: held }
    })
    yield* workstation.say(
      `Alchemy: profile "${name}" deploys into ${accountSaid(checked, role)}, the account named for ${Role.is.Preview(role) ? "the previews" : "production"}.`
    )
    return checked
  })
)

/**
 * Prepare the deployment profile for this setup step and retain the account information it discovers.
 *
 * @category programs
 */
export const profile: {
  /**
   * Data-last. Stopping when Alchemy cannot list profiles.
   *
   * **Example** (Stopping when Alchemy cannot list profiles)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { dual } from "effect/Function"
   * import * as Layer from "effect/Layer"
   * import { options } from "../../../test/support/infraOptions.ts"
   * import { profile } from "./InfraSetupProfile.task.ts"
   * import { initialFound, PreviewAccount, Step } from "./InfraSetup.schema.ts"
   * import { Workstation, workstationAnswer } from "./Workstation.service.ts"
   *
   * const found = initialFound({ preview: PreviewAccount.cases.Unchosen.make({}) })
   * const step = Step.cases.Profile.make({ role: "Preview", github: false, onePassword: false })
   * const response = workstationAnswer({ code: 1, stdout: "", stderr: "offline" })
   * const host = Layer.mock(Workstation)({
   *   ask: dual(2, (_tool: string, _args: ReadonlyArray<string>) => Effect.succeed(response))
   * })
   * const failure = await Effect.runPromise(profile(options(), found)(step).pipe(Effect.flip, Effect.provide(host)))
   * failure.message // => "`bunx alchemy profile list` failed: offline."
   * ```
   */
  (
    options: SetupOptions,
    found: Found
  ): (step: Step.Profile) => Effect.Effect<Found, SetupStopped | RepoError, Workstation>
  /**
   * Data-first. Rejecting a connected profile whose account is unknown.
   *
   * **Example** (Rejecting a connected profile whose account is unknown)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { dual } from "effect/Function"
   * import * as Layer from "effect/Layer"
   * import * as Str from "effect/String"
   * import { options } from "../../../test/support/infraOptions.ts"
   * import { profile } from "./InfraSetupProfile.task.ts"
   * import { initialFound, PreviewAccount, Step } from "./InfraSetup.schema.ts"
   * import { Workstation, workstationAnswer } from "./Workstation.service.ts"
   *
   * const found = initialFound({ preview: PreviewAccount.cases.Unchosen.make({}) })
   * const step = Step.cases.Profile.make({ role: "Preview", github: false, onePassword: false })
   * const host = Layer.mock(Workstation)({
   *   say: () => Effect.void,
   *   ask: dual(2, (_tool: string, args: ReadonlyArray<string>) => Effect.succeed(workstationAnswer({
   *     code: 0, stderr: "", stdout: args[2] === "list" ? "Profiles (1)\n- inventory-preview: Cloudflare (oauth)" : ""
   *   })))
   * })
   * const failure = await Effect.runPromise(profile(step, options(), found).pipe(Effect.flip, Effect.provide(host)))
   * Str.startsWith('Could not read which Cloudflare account profile "inventory-preview" deploys into')(failure.message) // => true
   * ```
   */
  (step: Step.Profile, options: SetupOptions, found: Found): Effect.Effect<Found, SetupStopped | RepoError, Workstation>
} = dual(
  3,
  Effect.fn("InfraSetup.profile")(function* (
    step: Step.Profile,
    options: SetupOptions,
    found: Found
  ): Effect.fn.Return<Found, SetupStopped | RepoError, Workstation> {
    yield* profileConnected(step, options, found)
    return yield* profileAccountChecked(step.role, options, found)
  })
)

/**
 * Prepare the state store using the deployment profile for the selected role.
 *
 * @category programs
 */
export const stateStore: {
  /**
   * Data-last. Declining the state bootstrap before running a command.
   *
   * **Example** (Declining the state bootstrap before running a command)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as Layer from "effect/Layer"
   * import { options } from "../../../test/support/infraOptions.ts"
   * import { stateStore } from "./InfraSetupProfile.task.ts"
   * import { initialFound, PreviewAccount } from "./InfraSetup.schema.ts"
   * import { Workstation } from "./Workstation.service.ts"
   *
   * const found = initialFound({ preview: PreviewAccount.cases.Unchosen.make({}) })
   * const host = Layer.mock(Workstation)({ say: () => Effect.void, confirm: () => Effect.succeed(false) })
   * const failure = await Effect.runPromise(stateStore(options(), found)("Preview").pipe(Effect.flip, Effect.provide(host)))
   * failure._tag // => "SetupStopped"
   * ```
   */
  (options: SetupOptions, found: Found): (role: Role) => Effect.Effect<Found, SetupStopped | RepoError, Workstation>
  /**
   * Data-first. Keeping the discovered accounts after a successful bootstrap.
   *
   * **Example** (Keeping the discovered accounts after a successful bootstrap)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { dual } from "effect/Function"
   * import * as Layer from "effect/Layer"
   * import * as P from "effect/Predicate"
   * import { options } from "../../../test/support/infraOptions.ts"
   * import { stateStore } from "./InfraSetupProfile.task.ts"
   * import { initialFound, PreviewAccount } from "./InfraSetup.schema.ts"
   * import { Workstation } from "./Workstation.service.ts"
   *
   * const found = initialFound({ preview: PreviewAccount.cases.Unchosen.make({}) })
   * const host = Layer.mock(Workstation)({
   *   say: () => Effect.void, confirm: () => Effect.succeed(true),
   *   hand: dual((args) => P.isString(args[0]), (tool: string, args: ReadonlyArray<string>) =>
   *     Effect.succeed(tool === "bunx" && args[1] === "state" && args[2] === "bootstrap" && args[4] === "inventory-preview" ? 0 : 1))
   * })
   * const result = await Effect.runPromise(stateStore("Preview", options(), found).pipe(Effect.provide(host)))
   * Object.is(result, found) // => true
   * ```
   */
  (role: Role, options: SetupOptions, found: Found): Effect.Effect<Found, SetupStopped | RepoError, Workstation>
} = dual(
  3,
  Effect.fn("InfraSetup.stateStore")(function* (
    role: Role,
    options: SetupOptions,
    found: Found
  ): Effect.fn.Return<Found, SetupStopped | RepoError, Workstation> {
    const workstation = yield* Workstation
    const name = profileOf(options, role)
    const account = accountSaid(found, role)
    yield* workstation.say(
      `Alchemy keeps its record of what it deployed in ${account}: a small Worker there, its state store. This step makes it the first time, or uses the one that is there, and changes nothing a person uses. (A record an older Alchemy made is moved to this one's form, which cannot be undone; the deploys it records stay as they are.)`
    )
    const yes = yield* workstation.confirm(`Make sure Alchemy's record is there in ${account}?`)
    if (!yes) return yield* stop(`Stopped before the state store in ${account}. Nothing was made there by this step.`)
    const code = yield* workstation.hand("bunx", ["alchemy", "state", "bootstrap", "--profile", name])
    if (code !== 0) return yield* stop(stateStoreFailed(name))
    return found
  })
)
