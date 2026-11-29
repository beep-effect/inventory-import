// What each step says it will do, and the steps that decode no answer of a tool: a profile connected and checked
// against the account named, the state store, the GitHub login and a deploy. The steps that read a tool's JSON stay
// in InfraSetup.task.ts, beside the shapes they read it through.
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as Str from "effect/String"
import { type RepoError } from "../../../Cli.errors.ts"
import { Repo } from "../../../Repo.service.ts"
import { type Given, Workstation } from "../Workstation.service.ts"
import { type Call, shown } from "./plan.ts"
import {
  type Account,
  type Found,
  has,
  onePasswordFailed,
  ownText,
  type ReferenceState,
  Role,
  type SetupOptions,
  type SetupStopped,
  Step,
  stop,
  Target,
  zoneCall
} from "../InfraSetup.task.ts"
import {
  gitHubRepository,
  localEnvFile,
  modelKeyName,
  opEnvFile,
  previewAccessName,
  previewAccountIdName,
  previewPasswordItem,
  previewPasswordName,
  previewTokenName,
  productionZone,
  repositoryStack,
  signUpName
} from "./names.ts"
import { linesOf, referenceGiven } from "./references.ts"
import { referencesRefused, refusedWords, theApp } from "./onePassword.ts"

const alchemy = (...args: ReadonlyArray<string>): Call => ({ command: "bunx", args: ["alchemy", ...args] })

const profileOf = (options: SetupOptions, role: Role) =>
  Role.match(role, { preview: () => options.previewProfile, production: () => options.productionProfile })

/** The stage a deploy step names. */
const stageOf = (options: SetupOptions, target: Target) =>
  Target.match(target, {
    "test-stage": () => `test_${options.user}`,
    repository: () => "prod",
    production: () => "prod"
  })

/**
 * The call that plans or deploys one target. A deploy carries `--yes` because the owner has just read this plan
 * and said yes to this command's question about it. The stacks ask 1Password for their secrets themselves
 * (`packages/infra/src/OpReferences.stack.ts`), so no call is wrapped in `op run`.
 */
const deployCall = (options: SetupOptions, target: Target, verb: "plan" | "deploy"): Call => {
  const yes = verb === "deploy" ? ["--yes"] : []
  return Target.match(target, {
    "test-stage": () => alchemy(verb, "--stage", stageOf(options, target), "--profile", options.previewProfile, ...yes),
    repository: () => alchemy(verb, repositoryStack, "--stage", "prod", "--profile", options.productionProfile, ...yes),
    production: () => alchemy(verb, "--stage", "prod", "--profile", options.productionProfile, ...yes)
  })
}

const accountOf = (found: Found, role: Role) =>
  Role.match(role, { preview: () => found.preview, production: () => found.production })

/**
 * The account a line is about, always the same way: its role first, then what tells it apart, its name when cf gave
 * one (for the previews' account by its token, its workers.dev subdomain) and the id its profile deploys into. Every
 * question that makes something says this, so a yes is always about an account he can tell from his others.
 *
 * @example
 * accountSaid(found, "preview") // "the previews' account (elpresidank.workers.dev, 29979135c6a99c5286187fac6a73f005)"
 */
const accountSaid = (found: Found, role: Role): string => {
  const id = Role.match(role, { preview: () => found.held.preview, production: () => found.held.production })
  const named = O.map(accountOf(found, role), (account) => `"${account.name}"`)
  const name = role === "preview" ? O.orElse(named, () => found.previewSubdomain) : named
  const which = role === "preview" ? "the previews' account" : "production's account"
  const marks = A.getSomes([name, id])
  return A.isReadonlyArrayNonEmpty(marks) ? `${which} (${A.join(marks, ", ")})` : which
}

/** Variables a deploy is given beside the references 1Password fills: names, ids and a flag, none of them secret. */
export const givenFor = (input: {
  readonly target: Target
  readonly found: Found
  readonly options: SetupOptions
  readonly modelKey: ReferenceState
}): Given => {
  const withoutKey: Given = input.modelKey === "reference" ? {} : { DEPLOY_WITHOUT_MODEL_KEY: "true" }
  return Target.match(input.target, {
    // A terminal is not proof of a person, so this command's deploy asks the stack to leave the minted password out.
    "test-stage": (): Given => ({ HIDE_TEST_ACCOUNT_PASSWORD: "true" }),
    repository: (): Given => ({
      ...O.match(input.found.production, {
        onNone: () => ({}),
        onSome: (account) => ({ PRODUCTION_CLOUDFLARE_ACCOUNT_ID: account.id })
      }),
      ...O.match(input.found.preview, {
        onNone: () => ({}),
        onSome: (account) => ({ PREVIEW_CLOUDFLARE_ACCOUNT_ID: account.id })
      }),
      ...O.match(input.found.approver, { onNone: () => ({}), onSome: (login) => ({ PRODUCTION_APPROVER: login }) }),
      ...withoutKey
    }),
    production: (): Given => withoutKey
  })
}

const givenNames: Readonly<Record<Target, ReadonlyArray<string>>> = {
  "test-stage": [],
  repository: ["PRODUCTION_CLOUDFLARE_ACCOUNT_ID", "PREVIEW_CLOUDFLARE_ACCOUNT_ID", "PRODUCTION_APPROVER"],
  production: []
}

/**
 * What `--dry-run` prints for one step: what it looks for, and each command a run may start, word for word. A
 * value only a run can find is named in angle brackets.
 */
export const described = (options: SetupOptions): ((step: Step) => ReadonlyArray<string>) =>
  Step.match({
    PreviewPassword: () => [
      `1Password: the previews' password. Looks in ${opEnvFile} for ${previewPasswordName}; a reference already there is left alone.`,
      "  op-human vault list --format json",
      "  op-human item list --vault <vault id> --format json",
      `  op-human item create --category password --title "${previewPasswordItem}" --vault <vault id> --generate-password   (only when no item has that title; its output is thrown away)`,
      `  then writes ${previewPasswordName}=op://<vault id>/<item id>/password to ${opEnvFile}: a reference, never a value`
    ],
    Cloudflare: (step) => [
      `Cloudflare: which account is for ${A.join(step.roles, " and for ")}. Logs in only when cf is not logged in; the login is yours, in the browser.`,
      `  when ${localEnvFile} names ${previewTokenName} and ${previewAccountIdName}: the previews' account is that one, with no login; its profile is connected under \`op-human run --env-file ${localEnvFile}\` after \`cf accounts tokens verify\` and \`get\` say what the token allows`,
      "  cf auth whoami",
      "  cf auth login   (only when not logged in)",
      `  ${shown(zoneCall)}   (the account that holds it is production's; you are shown both roles and asked. With --staging or --production, a run stops when cf cannot name that account)`
    ],
    Profile: (step) => {
      const name = profileOf(options, step.role)
      return [
        `Alchemy profile "${name}" (${step.role} account), connected to Cloudflare${step.github ? ", GitHub" : ""}${step.onePassword ? " and 1Password" : ""}. One that is there and connected is left alone.`,
        "  bunx alchemy profile list",
        `  bunx alchemy profile show --profile ${name}   (which account it deploys into, compared with the one named before anything is made)`,
        `  bunx alchemy profile create ${name}   (only when there is none)`,
        `  bunx alchemy profile edit --profile ${name} --add Cloudflare${step.github ? " --add GitHub" : ""}${step.onePassword ? " --add 1Password" : ""}   (only what is not connected; the browser login and the account are yours to pick)`
      ]
    },
    StateStore: (step) => [
      `The state store in the ${step.role} account: asks first, then makes it or adopts the one that is there.`,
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
            `  given: ${A.join(names, ", ")}${step.target === "test-stage" ? "" : ", and DEPLOY_WITHOUT_MODEL_KEY=true when op.env names no model key"}`
          ]
        : []
      return [
        `Deploy ${Target.match(step.target, {
          "test-stage": () => `your test stage, ${stageOf(options, step.target)}`,
          repository: () => "the repository's stack (GitHub's environments, their secrets, the rules)",
          production: () => "production"
        })}: the plan is shown, you are asked, and only a yes deploys.`,
        `  ${shown(deployCall(options, step.target, "plan"))}`,
        `  ${shown(deployCall(options, step.target, "deploy"))}   (only after your yes)`,
        ...given,
        ...(step.target === "repository"
          ? [
              `  the stack asks 1Password itself for the previews' password, the model key, ${previewAccessName} (who may open a preview), ${signUpName} (production's sign-up list), and your own token and account id for the previews' account (${localEnvFile}); it writes the two lists to GitHub as secrets, writes that token for previews and staging, and makes none there`
            ]
          : [])
      ]
    }
  })

/** Each profile `alchemy profile list` names, with the providers it is connected to. */
export const profilesOf = (listing: string): ReadonlyArray<{ readonly name: string; readonly providers: string }> =>
  A.flatMap(linesOf(listing), (line) =>
    O.match(Str.match(/^[*-] ([^\s:]+)(?:: (.*))?$/)(line), {
      onNone: () => [],
      onSome: (match) => [{ name: `${match[1]}`, providers: match[2] ?? "" }]
    })
  )

const connected = (providers: string, provider: string) => new RegExp(`(^|, )${provider} \\(`).test(providers)

const profileConnected: {
  (
    options: SetupOptions,
    found: Found
  ): (step: {
    readonly role: Role
    readonly github: boolean
    readonly onePassword: boolean
  }) => Effect.Effect<Found, RepoError | SetupStopped, Workstation>
  (
    step: { readonly role: Role; readonly github: boolean; readonly onePassword: boolean },
    options: SetupOptions,
    found: Found
  ): Effect.Effect<Found, RepoError | SetupStopped, Workstation>
} = dual(
  3,
  Effect.fn("InfraSetup.profileConnected")(function* (
    step: { readonly role: Role; readonly github: boolean; readonly onePassword: boolean },
    options: SetupOptions,
    found: Found
  ): Effect.fn.Return<Found, RepoError | SetupStopped, Workstation> {
    const { role, github } = step
    const workstation = yield* Workstation
    const name = profileOf(options, role)
    const wanted = ["Cloudflare", ...(github ? ["GitHub"] : []), ...(step.onePassword ? ["1Password"] : [])]
    const listed = Effect.gen(function* () {
      const answer = yield* workstation.ask("bunx", ["alchemy", "profile", "list"])
      if (answer.code !== 0) {
        return yield* stop(`\`bunx alchemy profile list\` failed: ${Str.trim(answer.stderr)}.`)
      }
      return A.findFirst(profilesOf(answer.stdout), (one) => one.name === name)
    })
    const missing = (providers: string) => A.filter(wanted, (provider) => !connected(providers, provider))
    const before = yield* listed
    if (O.isNone(before)) {
      yield* workstation.say(
        `Alchemy: no profile "${name}". Creating it (a name on this machine, nothing in the cloud).`
      )
      const made = yield* workstation.ask("bunx", ["alchemy", "profile", "create", name])
      if (made.code !== 0) {
        return yield* stop(`\`bunx alchemy profile create ${name}\` failed: ${Str.trim(made.stderr)}.`)
      }
    }
    const toConnect = missing(O.match(before, { onNone: () => "", onSome: (one) => one.providers }))
    if (!A.isReadonlyArrayNonEmpty(toConnect)) {
      yield* workstation.say(
        `Alchemy: profile "${name}" is there and connected to ${A.join(wanted, " and ")}. Left as it is.`
      )
      return found
    }
    const byToken = role === "preview" && found.previewByToken
    if (byToken && A.contains(toConnect, "Cloudflare")) {
      yield* workstation.say(
        `Alchemy: connecting profile "${name}" to the previews' account with the token and id ${localEnvFile} names. 1Password fills them for that one command; Alchemy then keeps the token in its profile store on this machine.`
      )
      const stored = yield* workstation.hand("op-human", [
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
          `Connecting profile "${name}" did not finish; what it said is above. If those are 1Password's lines ("[ERROR] …"), Alchemy was never started. When they say op never reached the app ("error initializing client"), that it is locked or not signed in, or that a prompt was dismissed or timed out, ${theApp}. When they say ${A.join(
            A.map(refusedWords, (word) => `"${word}"`),
            ", "
          )}, 1Password refused a reference: check ${referencesRefused}. Any other line of 1Password's may be either: try both, then run this again.`
        )
      }
      const now = yield* listed
      if (!O.exists(now, (one) => connected(one.providers, "Cloudflare"))) {
        return yield* stop(`Profile "${name}" is still not connected to Cloudflare. Run this again.`)
      }
    }
    // By his token the profile needs no login to Cloudflare; whatever else it must reach is connected the usual way.
    const remaining = byToken ? A.filter(toConnect, (provider) => provider !== "Cloudflare") : toConnect
    if (!A.isReadonlyArrayNonEmpty(remaining)) return found
    const account = O.match(accountOf(found, role), { onNone: () => "", onSome: (one) => ` "${one.name}"` })
    yield* workstation.say(
      `Alchemy: connecting profile "${name}" to ${A.join(remaining, " and ")}. Yours to do: approve the login in the browser${
        A.contains(remaining, "Cloudflare")
          ? `, and if Alchemy asks which account, pick${account} (the ${role} account)`
          : ""
      }${A.contains(remaining, "GitHub") ? "; for GitHub pick gh-cli" : ""}${
        A.contains(remaining, "1Password")
          ? '; for 1Password pick the desktop app and your account (in the app, Settings, Developer, "Integrate with other apps" must be on)'
          : ""
      }.`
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
    const after = yield* listed
    const still = missing(O.match(after, { onNone: () => "", onSome: (one) => one.providers }))
    if (A.isReadonlyArrayNonEmpty(still)) {
      return yield* stop(`Profile "${name}" is still not connected to ${A.join(still, " and ")}. Run this again.`)
    }
    return found
  })
)

/**
 * The Cloudflare account id `alchemy profile show` gives for a profile. Only that one line is kept: the rest of what
 * the tool prints there (part of a token among it) is dropped unread.
 *
 * @example
 * accountIn("- p\n  Cloudflare (oauth) — ok\n    accountId: 0123456789abcdef0123456789abcdef") // the id
 */
export const accountIn = (shown: string): O.Option<string> => {
  const lines = Str.split("\n")(shown)
  return A.findFirstIndex(lines, (line) => /^ {2}Cloudflare \(/.test(line)).pipe(
    O.map((at) => A.takeWhile(A.drop(lines, at + 1), (line) => /^ {4}/.test(line))),
    O.flatMap(A.findFirst((line) => /^ {4}accountId: \S+\s*$/.test(line))),
    O.map((line) => Str.trim(Str.slice(15)(line)))
  )
}

/**
 * Stops unless the profile deploys into the account the questions name, and hands on the id it deploys into. Every
 * bootstrap and deploy runs with `--profile`, and nothing in the environment outranks the profile (`outside`), so
 * the profile's own account is the one deployed into. The previews' account must not be the one that holds
 * production's zone: a test stage alone may share it after a yes to a question that says so, and a run with
 * `--staging` or `--production` stops (decision I4), as it does when the two profiles deploy into one account or
 * the other profile's account cannot be read.
 */
const profileAccountChecked: {
  (options: SetupOptions, found: Found): (role: Role) => Effect.Effect<Found, RepoError | SetupStopped, Workstation>
  (role: Role, options: SetupOptions, found: Found): Effect.Effect<Found, RepoError | SetupStopped, Workstation>
} = dual(
  3,
  Effect.fn("InfraSetup.profileAccountChecked")(function* (
    role: Role,
    options: SetupOptions,
    found: Found
  ): Effect.fn.Return<Found, RepoError | SetupStopped, Workstation> {
    const workstation = yield* Workstation
    const name = profileOf(options, role)
    const heldBy = Effect.fn("InfraSetup.heldBy")(function* (
      profileName: string
    ): Effect.fn.Return<O.Option<string>, RepoError> {
      const answer = yield* workstation.ask("bunx", ["alchemy", "profile", "show", "--profile", profileName])
      return answer.code === 0 ? accountIn(answer.stdout) : O.none<string>()
    })
    const reconnect = `Connect it to the right one with \`bunx alchemy profile edit --profile ${name} --reconfigure Cloudflare\`, then run this again.`
    const held = yield* heldBy(name)
    if (O.isNone(held)) {
      return yield* stop(
        `Could not read which Cloudflare account profile "${name}" deploys into (\`bunx alchemy profile show --profile ${name}\`), so nothing is made with it.`
      )
    }
    const byToken = role === "preview" && found.previewByToken
    // The id is compared inside the one process 1Password fills it for: this command never holds it. Alchemy keeps an
    // id trimmed and in lower case, so the field is compared the same way. Exit 3 is "they differ"; anything else is
    // the comparison itself failing (1Password locked or declined), which is not a wrong account.
    const tokenAccountIs = Effect.fn("InfraSetup.tokenAccountIs")(function* (
      id: string
    ): Effect.fn.Return<boolean, RepoError | SetupStopped> {
      const same = yield* workstation.ask("op-human", [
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
      // The script exits 0 or 3 only, so any other code is 1Password's: op ran nothing, or could not fill the id.
      if (same.code !== 0 && same.code !== 3) {
        return yield* onePasswordFailed(
          `the comparison of profile "${name}"'s account with the id ${localEnvFile} names`,
          same.stderr,
          referencesRefused
        )
      }
      return same.code === 0
    })
    if (byToken && !(yield* tokenAccountIs(held.value))) {
      return yield* stop(
        `Profile "${name}" deploys into the account ${held.value}, which is not the one ${localEnvFile} names for the previews. ${reconnect}`
      )
    }
    const namedAccount = byToken ? O.none<Account>() : accountOf(found, role)
    if (O.isSome(namedAccount) && namedAccount.value.id !== held.value) {
      return yield* stop(
        `Profile "${name}" deploys into the account ${held.value}, not "${namedAccount.value.name}" (${namedAccount.value.id}), the one named for ${role}: a yes to the questions would be about one account and the deploy would go into the other. ${reconnect}`
      )
    }
    const strict = has(options.sizes, "staging") || has(options.sizes, "production")
    const twoAccounts =
      "Production and the previews are two Cloudflare accounts (decision I4): a preview's deploy token covers its whole account."
    // A run with `--staging` or `--production` has production's account already, the one that holds the zone (the
    // Cloudflare step stops when cf cannot name it), so the previews' profile is held against that account.
    if (strict && role === "preview" && O.exists(found.production, (production) => production.id === held.value)) {
      return yield* stop(
        `Profile "${name}" deploys into the account ${held.value}, which is production's: it holds the zone ${productionZone}. ${twoAccounts} Give the previews an account of their own, then run this again.`
      )
    }
    // By his token nothing asked cf about this account, so it is asked here whether it is production's.
    if (role === "preview" && O.exists(found.zoneHolder, (holder) => holder.id === held.value)) {
      if (byToken) {
        const yes = yield* workstation.confirm(
          `The previews' account by your token is ${held.value}. It holds the zone ${productionZone}, so it is production's account: a test stage here shares it. Use it?`
        )
        if (!yes) return yield* stop("Stopped: no Cloudflare account for preview.")
      }
    }
    if (byToken && O.isNone(found.zoneHolder)) {
      yield* workstation.say(
        `Cloudflare: nothing here could say whether the account ${held.value} holds the zone ${productionZone}. If it is production's account, stop at the next question.`
      )
    }
    const otherName = profileOf(options, role === "preview" ? "production" : "preview")
    if (strict) {
      const listing = yield* workstation.ask("bunx", ["alchemy", "profile", "list"])
      if (listing.code !== 0) {
        return yield* stop(
          `Could not list the Alchemy profiles (\`bunx alchemy profile list\`), so "${name}"'s account cannot be told apart from profile "${otherName}"'s. ${twoAccounts}`
        )
      }
      const otherThere = A.some(
        profilesOf(listing.stdout),
        (one) => one.name === otherName && connected(one.providers, "Cloudflare")
      )
      // Production's profile with no previews' profile beside it is held against the previews' account his own file
      // names instead: the previews' profile may be under another name, or not made yet.
      if (!otherThere && role === "production" && found.previewByToken && (yield* tokenAccountIs(held.value))) {
        return yield* stop(
          `Profile "${name}" deploys into the account ${held.value}, the one ${localEnvFile} names for the previews. ${twoAccounts} ${reconnect}`
        )
      }
      if (!otherThere && role === "production" && !found.previewByToken) {
        yield* workstation.say(
          `Alchemy: no profile "${otherName}" is connected to Cloudflare and ${localEnvFile} names no previews' account, so production's account is held against no previews' account here.`
        )
      }
      const other = otherThere ? yield* heldBy(otherName) : O.none<string>()
      if (otherThere && O.isNone(other)) {
        return yield* stop(
          `Could not read which Cloudflare account profile "${otherName}" deploys into (it may need its login again: \`bunx alchemy profile show --profile ${otherName}\`), so it cannot be told apart from "${name}"'s. ${twoAccounts}`
        )
      }
      if (O.exists(other, (id) => id === held.value)) {
        return yield* stop(
          `Profiles "${options.previewProfile}" and "${options.productionProfile}" both deploy into the account ${held.value}. ${twoAccounts} Connect the previews' profile to the second account (its token and id in ${localEnvFile}), then run this again.`
        )
      }
    }
    const checked: Found = {
      ...found,
      held: role === "preview" ? { ...found.held, preview: held } : { ...found.held, production: held }
    }
    yield* workstation.say(
      `Alchemy: profile "${name}" deploys into ${accountSaid(checked, role)}, the account named for ${role === "preview" ? "the previews" : "production"}.`
    )
    return checked
  })
)

export const profile: {
  (
    options: SetupOptions,
    found: Found
  ): (step: {
    readonly role: Role
    readonly github: boolean
    readonly onePassword: boolean
  }) => Effect.Effect<Found, RepoError | SetupStopped, Workstation>
  (
    step: { readonly role: Role; readonly github: boolean; readonly onePassword: boolean },
    options: SetupOptions,
    found: Found
  ): Effect.Effect<Found, RepoError | SetupStopped, Workstation>
} = dual(
  3,
  Effect.fn("InfraSetup.profile")(function* (
    step: { readonly role: Role; readonly github: boolean; readonly onePassword: boolean },
    options: SetupOptions,
    found: Found
  ): Effect.fn.Return<Found, RepoError | SetupStopped, Workstation> {
    yield* profileConnected(step, options, found)
    return yield* profileAccountChecked(step.role, options, found)
  })
)

/**
 * What a failed `state bootstrap` says. Alchemy reports any failure to read the account's workers.dev subdomain as
 * the credentials not reaching the account, and a new account has none. By his token that is asked before step 1;
 * by a login nothing here may ask it (cf has no command for it, and the login's token is Alchemy's), so the stop
 * names it as the likely cause when Alchemy said so.
 */
export const stateStoreFailed = (profile: string) =>
  `\`bunx alchemy state bootstrap --profile ${profile}\` failed; what it said is above. If it says the current credentials "can't access" the account, the account most likely has no workers.dev subdomain yet: pick one in the Cloudflare dashboard under that account, Workers & Pages, and run this again.`

export const stateStore: {
  (options: SetupOptions, found: Found): (role: Role) => Effect.Effect<Found, RepoError | SetupStopped, Workstation>
  (role: Role, options: SetupOptions, found: Found): Effect.Effect<Found, RepoError | SetupStopped, Workstation>
} = dual(
  3,
  Effect.fn("InfraSetup.stateStore")(function* (
    role: Role,
    options: SetupOptions,
    found: Found
  ): Effect.fn.Return<Found, RepoError | SetupStopped, Workstation> {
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

export const gitHubLogin: {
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
      return answer.code === 0 && Str.isNonEmpty(Str.trim(answer.stdout)) ? O.some(Str.trim(answer.stdout)) : O.none()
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
    return { ...found, approver: O.some(approver) }
  })
)

export const deploy: {
  (
    options: SetupOptions,
    found: Found
  ): (target: Target) => Effect.Effect<Found, RepoError | SetupStopped, Repo | Workstation>
  (
    target: Target,
    options: SetupOptions,
    found: Found
  ): Effect.Effect<Found, RepoError | SetupStopped, Repo | Workstation>
} = dual(
  3,
  Effect.fn("InfraSetup.deploy")(function* (
    target: Target,
    options: SetupOptions,
    found: Found
  ): Effect.fn.Return<Found, RepoError | SetupStopped, Repo | Workstation> {
    const workstation = yield* Workstation
    const repo = yield* Repo
    const stage = stageOf(options, target)
    const committed = target === "test-stage" ? "" : yield* repo.text(repo.join(repo.root, opEnvFile))
    const own = target === "test-stage" ? "" : yield* ownText
    const key = referenceGiven({ committed, own, name: modelKeyName })
    const modelKey = key.state
    if (target !== "test-stage") {
      yield* workstation.say(
        modelKey === "reference"
          ? `Model key: ${key.file} names a reference for ${modelKeyName}. The stack asks 1Password for it at the deploy, and the app asks you to authorize; this command never reads it.`
          : `Model key: ${key.file} names none, so this deploys with DEPLOY_WITHOUT_MODEL_KEY=true: production runs without a model and its rules answer. To use a model, write a reference for ${modelKeyName} there and run this again.`
      )
      const password = referenceGiven({ committed, own, name: previewPasswordName })
      if (target === "repository" && password.state !== "reference") {
        return yield* stop(`${password.file} names no reference for ${previewPasswordName}.`)
      }
    }
    const given = givenFor({ target, found, options, modelKey })
    const what = Target.match(target, {
      "test-stage": () => `your test stage ${stage}`,
      repository: () =>
        "the repository's stack (GitHub's environments, their secrets and rules; two Cloudflare tokens)",
      production: () => "production"
    })
    const plan = deployCall(options, target, "plan")
    yield* workstation.say(`Plan for ${what}: \`${shown(plan)}\`. It changes nothing. Read it.`)
    const planned = yield* workstation.hand(plan.command, plan.args, given)
    if (planned !== 0) return yield* stop(`The plan for ${what} failed; what it said is above. Nothing was deployed.`)
    const into = Target.match(target, {
      "test-stage": () => ` into ${accountSaid(found, "preview")}`,
      repository: () =>
        ` (to ${gitHubRepository} on GitHub, and one token in ${accountSaid(found, "production")}; previews and staging then deploy into ${accountSaid(found, "preview")} with your token)`,
      production: () => ` into ${accountSaid(found, "production")}`
    })
    const yes = yield* workstation.confirm(`Deploy ${what}${into} as that plan says?`)
    if (!yes) return yield* stop(`Stopped: ${what} was not deployed.`)
    const call = deployCall(options, target, "deploy")
    yield* workstation.say(`Deploying ${what}: \`${shown(call)}\`.`)
    const deployed = yield* workstation.hand(call.command, call.args, given)
    if (deployed !== 0) return yield* stop(`The deploy of ${what} failed; what it said is above.`)
    yield* workstation.say(
      Target.match(target, {
        "test-stage": () =>
          `Deployed ${stage}. Its address is in Alchemy's output above. Its password was left out of this run on purpose. To read it, run \`bunx alchemy deploy --stage ${stage} --profile ${options.previewProfile}\` yourself: it should change nothing, and its output shows testAccountPassword. Sign in as dana@example-works.test with it. To remove the stage: \`bunx alchemy destroy --stage ${stage} --profile ${options.previewProfile}\`, yours to run too.`,
        repository: () =>
          "Deployed the repository's stack. The next push to main that passes CI deploys staging; a pull request gets a preview. Both deploy with your own token: to rotate it, make a new one in the previews' account, put it in your 1Password item, and run this again.",
        production: () =>
          `Deployed production. Open its address: an email on the sign-up list (your 1Password item for ${signUpName}) can open an account there; with \`closed\` in it, nobody can, you included.`
      })
    )
    return found
  })
)
