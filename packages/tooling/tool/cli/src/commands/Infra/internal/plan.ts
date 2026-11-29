// A run of `infra setup` as data and as words: the steps of each size in order, what a dry run prints, and a tool's
// call as it is shown.
import * as A from "effect/Array"
import * as O from "effect/Option"
import * as Str from "effect/String"
import { has, type Role, type SetupOptions, type SetupSize, Step, stepTitle } from "../InfraSetup.task.ts"
import { localEnvFile, outranking, previewAccountIdName, previewTokenName } from "./names.ts"
import { described } from "./steps.ts"

/**
 * The steps of a run, in order. 1Password comes first where it is needed at all, then Cloudflare, then each size
 * from the smallest: a test stage is deployed before anything is asked about production.
 *
 * @example
 * stepsFor(["test-stage"]) // Cloudflare (preview), Profile (preview), StateStore (preview), Deploy (test-stage)
 */
export const stepsFor = (sizes: ReadonlyArray<SetupSize>): ReadonlyArray<Step> => {
  const test = has(sizes, "test-stage")
  const staging = has(sizes, "staging")
  const production = has(sizes, "production")
  const preview = test || staging
  const prod = staging || production
  const roles: ReadonlyArray<Role> = [
    ...(preview ? ["preview" as const] : []),
    ...(prod ? ["production" as const] : [])
  ]
  return [
    ...(staging ? [Step.cases.PreviewPassword.make({})] : []),
    ...(A.isReadonlyArrayNonEmpty(roles) ? [Step.cases.Cloudflare.make({ roles })] : []),
    ...(preview
      ? [
          // A preview or staging stage run by hand from this profile asks 1Password for the previews' password.
          Step.cases.Profile.make({ role: "preview", github: false, onePassword: staging }),
          Step.cases.StateStore.make({ role: "preview" })
        ]
      : []),
    ...(test ? [Step.cases.Deploy.make({ target: "test-stage" })] : []),
    ...(prod
      ? [
          Step.cases.Profile.make({ role: "production", github: staging, onePassword: true }),
          Step.cases.StateStore.make({ role: "production" })
        ]
      : []),
    ...(staging ? [Step.cases.GitHubLogin.make({}), Step.cases.Deploy.make({ target: "repository" })] : []),
    ...(production ? [Step.cases.Deploy.make({ target: "production" })] : [])
  ]
}

/**
 * What each size a run was given reaches, said before anything else. `--staging` is the one whose name misleads:
 * it deploys no staging, it sets up what GitHub holds so the workflow can deploy, and that reaches both accounts.
 */
export const sizesSaid = (sizes: ReadonlyArray<SetupSize>): ReadonlyArray<string> => [
  ...(has(sizes, "test-stage") ? ["`--test-stage`: a test stage of your own, in the previews' account."] : []),
  ...(has(sizes, "staging")
    ? [
        "`--staging`: the repository's stack, which deploys no stage itself. It writes what GitHub must hold so the workflow can deploy previews, staging and production, and it reaches both Cloudflare accounts: the previews' (where previews and staging run) and production's (where it makes production's deploy token)."
      ]
    : []),
  ...(has(sizes, "production") ? ["`--production`: production itself, in production's account."] : [])
]

/**
 * The map a run prints before its first step: what its sizes reach, then every step by its title, numbered as the
 * headings are. Nothing is made or deployed without a yes, and the map says so.
 */
export const runMap = (sizes: ReadonlyArray<SetupSize>): ReadonlyArray<string> => {
  const steps = stepsFor(sizes)
  return [
    ...sizesSaid(sizes),
    `This run has ${steps.length} steps. Each says what it found; nothing is made or deployed without your yes.`,
    ...A.map(steps, (step, index) => `  ${index + 1}. ${stepTitle(step)}`)
  ]
}

/** A tool and its arguments, as it is started. */
export interface Call {
  readonly command: string
  readonly args: ReadonlyArray<string>
}

export const shown = (call: Call) => A.join([call.command, ...call.args], " ")

/**
 * One argument as a POSIX shell reads it back: in single quotes, each single quote inside written `'\''`.
 *
 * @example
 * shellQuoted("printf 'a' x") // "'printf '\\''a'\\'' x'"
 */
export const shellQuoted = (argument: string): string => `'${Str.replaceAll("'", "'\\''")(argument)}'`

/** What `--dry-run` prints: every step in order, and that nothing was started. */
export const dryRun = (input: {
  readonly options: SetupOptions
  /** Whether his own file names the previews' token: a run then asks cf nothing about that account. */
  readonly previewByToken: boolean
  /** The stop a run would make before step 1 on the two files as they are (`filesStop`). */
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
    ...(previewByToken
      ? [
          `Before step 1, the previews' token (${localEnvFile}) is checked, and the previews' account is asked of cf in no step:`,
          `  op-human run --env-file ${localEnvFile} -- sh -c 'CLOUDFLARE_API_TOKEN="$${previewTokenName}" CLOUDFLARE_ACCOUNT_ID="$${previewAccountIdName}" cf accounts tokens verify'`,
          `  op-human run --env-file ${localEnvFile} -- sh -c '… cf accounts tokens get <token id>'`,
          `  ${shown({ command: subdomainCall.command, args: A.take(subdomainCall.args, 6) })} ${shellQuoted(A.last(subdomainCall.args).pipe(O.getOrElse(() => "")))}   (the account's workers.dev subdomain, which Alchemy's state store needs: a run stops when there is none yet)`,
          `  and the previews' profile is connected with: op-human run --env-file ${localEnvFile} -- bunx alchemy profile edit --profile ${options.previewProfile} --add Cloudflare --method stored --set apiToken=env:${previewTokenName} --set accountId=env:${previewAccountIdName}`
        ]
      : []),
    ...A.flatMap(stepsFor(options.sizes), (step, index) => {
      const [first, ...rest] = described(options)(step)
      return [`${index + 1}. ${first ?? ""}`, ...rest]
    })
  ]
}

/**
 * The question that asks Cloudflare for the previews' account's workers.dev subdomain, the one Alchemy's state store
 * asks (`GET /accounts/{id}/workers/subdomain`, in `resolveAccountId`) before it says the account "can't" be
 * accessed whatever the cause. cf has no command for it, so curl asks, under 1Password like the other calls of that
 * account; the token goes to curl on its input through the shell's own printf, never in an argument.
 */
export const subdomainCall: Call = {
  command: "op-human",
  args: [
    "run",
    "--env-file",
    localEnvFile,
    "--",
    "sh",
    "-c",
    `printf 'Authorization: Bearer %s\\n' "$${previewTokenName}" | curl -sS -H @- "https://api.cloudflare.com/client/v4/accounts/$${previewAccountIdName}/workers/subdomain"`
  ]
}
