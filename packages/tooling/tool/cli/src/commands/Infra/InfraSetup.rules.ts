/**
 * What `infra setup` reads: the files and variables it looks at, the two references files, and the words of op and
 * Alchemy. Functions that ask for no service; `InfraSetup.task.ts` runs them.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Eq from "effect/Equal"
import * as Filter from "effect/Filter"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import type { Call, ReferenceState, SetupSize } from "./InfraSetup.schema.ts"
import {
  EnvLine,
  OnePasswordFailure,
  SetupStopped,
  TakenLine,
  TestMode,
  envLinesOf,
  envTextOf
} from "./InfraSetup.schema.ts"

/**
 * The file of `op://` references, from the repository's root.
 *
 * @category constants
 */
export const opEnvFile = "packages/infra/env/op.env"

/**
 * The owner's own references, from the repository's root: a file git ignores, so the names of his vault and items
 * stay out of the repository. It may name the second account's token and id.
 *
 * @category constants
 */
export const localEnvFile = "packages/infra/env/op.env.local"

/**
 * The variable, in `op.env.local`, of an account-owned API token for the previews' account.
 *
 * @category constants
 */
export const previewTokenName = "PREVIEW_CLOUDFLARE_API_TOKEN"

/**
 * The variable, in `op.env.local`, of the previews' account id.
 *
 * @category constants
 */
export const previewAccountIdName = "PREVIEW_CLOUDFLARE_ACCOUNT_ID"

/**
 * The variable in `op.env.local` of the account-owned token for staging's Cloudflare account.
 *
 * @category constants
 */
export const stagingTokenName = "STAGING_CLOUDFLARE_API_TOKEN"

/**
 * The variable in `op.env.local` of staging's Cloudflare account id.
 *
 * @category constants
 */
export const stagingAccountIdName = "STAGING_CLOUDFLARE_ACCOUNT_ID"

/**
 * The variable in `op.env.local` of staging's own test account password.
 *
 * @category constants
 */
export const stagingPasswordName = "STAGING_TEST_ACCOUNT_PASSWORD"

/**
 * What a token must be allowed in the previews' account for a deploy there: the same list the repository's stack
 * gives the token it makes (`account` in `packages/infra/src/GitHub.stack.ts`, itself unverified until a first
 * apply). Kept in step by hand: nothing in the tooling may import the stack.
 *
 * @category constants
 */
export const previewTokenNeeds: ReadonlyArray<string> = [
  "Account Settings Read",
  "Workers Scripts Write",
  "D1 Write",
  "Secrets Store Write",
  "Workers Tail Read"
]

/**
 * The repository's stack, from the repository's root.
 *
 * @category constants
 */
export const repositoryStack = "packages/infra/src/GitHub.stack.ts"

/**
 * The variable every preview's test accounts take their password from.
 *
 * @category constants
 */
export const previewPasswordName = "PREVIEW_TEST_ACCOUNT_PASSWORD"

/**
 * The variable production's model key comes from.
 *
 * @category constants
 */
export const modelKeyName = "OPENROUTER_API_KEY"

/**
 * The variable of the emails that may open a preview, which the repository's stack writes to the `preview`
 * environment (`previewAccessVariable` in `@beep/infra`, kept in step by hand: tooling may not import it).
 *
 * @category constants
 */
export const previewAccessName = "PREVIEW_ACCESS"

/**
 * The variable of production's sign-up list, which the repository's stack writes to the `production` environment
 * and production's own stack reads (`signUpVariable` in `@beep/infra`, kept in step by hand).
 *
 * @category constants
 */
export const signUpName = "SIGN_UP"

/**
 * The repository on GitHub whose settings the repository's stack writes (`repository` in
 * `packages/infra/src/GitHub.stack.ts`; kept in step by hand, since nothing in the tooling may import the stack).
 * Every question this command puts to GitHub names it, so an answer never comes from a fork or another remote.
 *
 * @category constants
 */
export const gitHubRepository = "beep-effect/inventory-import"

/**
 * Variables that would be used in place of what this command checks and says, were they set outside it. Alchemy
 * takes a provider's credentials from the process's environment and the root `.env` before it looks at any profile
 * (its `resolveProviderConfig`: "CI or not, selected profile or not"), for `plan`, `deploy` and `state bootstrap`
 * alike, and a stack's secret set in the shell wins over the reference 1Password is asked for. A GitHub host set
 * there sends gh's questions and Alchemy's GitHub calls to another server than the one the questions name, with that
 * server's own token. So the command stops before its first tool when one is set: what it tells its owner then is
 * what its children will use, because nothing else is left to use.
 *
 * @category getters
 */
export const outranking = (sizes: ReadonlyArray<SetupSize>): ReadonlyArray<string> => [
  "CLOUDFLARE_ACCOUNT_ID",
  "CLOUDFLARE_API_TOKEN",
  "CLOUDFLARE_API_KEY",
  "CLOUDFLARE_EMAIL",
  "CLOUDFLARE_ACCOUNT_EMAIL",
  ...(A.contains(sizes, "staging") ? [stagingTokenName, stagingAccountIdName, stagingPasswordName] : []),
  ...(A.contains(sizes, "staging") || A.contains(sizes, "production")
    ? [
        modelKeyName,
        previewPasswordName,
        previewAccessName,
        signUpName,
        previewTokenName,
        previewAccountIdName,
        "OP_SERVICE_ACCOUNT_TOKEN",
        "GITHUB_ACCESS_TOKEN",
        "GITHUB_TOKEN",
        "GH_TOKEN",
        "GH_HOST",
        "GITHUB_BASE_URL",
        "GITHUB_API_URL",
        "GH_ENTERPRISE_TOKEN",
        "GITHUB_ENTERPRISE_TOKEN"
      ]
    : [])
]

/**
 * The zone production's address is on: the account that holds it is production's (decision I9).
 *
 * @category constants
 */
export const productionZone = "beep-effect.com"

/**
 * The title of the 1Password item this command makes for the previews' password.
 *
 * @category constants
 */
export const previewPasswordItem = "inventory-import PREVIEW_TEST_ACCOUNT_PASSWORD"

/**
 * Stop setup with a message explaining what the operator needs to resolve.
 *
 * @category programs
 */
export const stop = (message: string) => Effect.fail(SetupStopped.make({ message }))

/**
 * Whether the requested setup sizes include the given size.
 *
 * @category predicates
 */
export const has: {
  /**
   * Data-last. Excluding an unrequested production environment.
   *
   * **Example** (Excluding an unrequested production environment)
   *
   * ```ts
   * import { has } from "./InfraSetup.rules.ts"
   *
   * has("production")(["test-stage"]) // => false
   * ```
   */
  (size: SetupSize): (sizes: ReadonlyArray<SetupSize>) => boolean
  /**
   * Data-first. Including the requested staging environment.
   *
   * **Example** (Including the requested staging environment)
   *
   * ```ts
   * import { has } from "./InfraSetup.rules.ts"
   *
   * has(["test-stage", "staging"], "staging") // => true
   * ```
   */
  (sizes: ReadonlyArray<SetupSize>, size: SetupSize): boolean
} = dual(2, (sizes: ReadonlyArray<SetupSize>, size: SetupSize) => A.contains(sizes, size))

/**
 * Split command output into lines and trim each line before matching it.
 *
 * @category getters
 */
export const linesOf = (text: string) => A.map(Str.split("\n")(text), Str.trim)

/**
 * A 1Password reference as `op.env` writes one: `op://<vault>/<item>/<field>`, quoted when a vault's or an item's name
 * holds spaces.
 */
const OpReference = S.Union([
  S.String.check(S.isPattern(/^op:\/\/[^\s<>"/]+\/[^\s<>"/]+\/[^\s<>"]+$/)),
  S.String.check(S.isPattern(/^"op:\/\/[^<>"/]+\/[^<>"/]+\/[^<>"]+"$/))
])

/**
 * Whether a value is a valid 1Password secret reference.
 *
 * @category predicates
 */
export const isReference = S.is(OpReference)

/**
 * What `op.env` holds for one variable. A line still holding the template's `<vault>` is not a reference.
 *
 * **Example** (What op.env holds for one variable)
 *
 * ```ts
 * import { referenceState } from "./InfraSetup.rules.ts"
 *
 * referenceState({ text: "# OPENROUTER_API_KEY=op://<vault>/<item>/<field>", name: "OPENROUTER_API_KEY" }) // => "Missing"
 * ```
 *
 * @category getters
 */
export const referenceState = (input: { readonly text: string; readonly name: string }): ReferenceState => {
  const given = A.filter(linesOf(input.text), Str.startsWith(`${input.name}=`))
  if (!A.isReadonlyArrayNonEmpty(given)) return "Missing"
  return A.every(given, (line) => isReference(Str.slice(input.name.length + 1)(line))) ? "Reference" : "NotAReference"
}

/**
 * Which file gives a stack a variable's reference, and whether the line it takes is one. The stacks read `op.env`
 * and then the owner's `op.env.local` as one text and take the last line of a name, a reference or not
 * (`referencesIn` in `@beep/infra`, which tooling may not import, so its rule is written again here and held to the
 * same cases by this package's tests): a name his own file has is that file's, and within a file the last line wins
 * over the ones above it. What this command says of a reference, and what it gives a deploy beside it, is read from
 * that same line.
 *
 * **Example** (Taking the last local reference ahead of the committed one)
 *
 * ```ts
 * import { TakenLine } from "./InfraSetup.schema.ts"
 * import { referenceGiven } from "./InfraSetup.rules.ts"
 *
 * const taken = referenceGiven({
 *   name: "A", committed: "A=op://v/i/f\n", own: "A=op://<vault>/<item>/<field>\nA=op://w/j/g\n"
 * })
 * taken // => TakenLine.cases.Reference.make({ file: "packages/infra/env/op.env.local" })
 * ```
 *
 * @category getters
 */
export const referenceGiven = (input: {
  readonly committed: string
  readonly own: string
  readonly name: string
}): TakenLine => {
  const lastOf = (text: string) => A.findLast(linesOf(text), Str.startsWith(`${input.name}=`))
  const taken = O.match(lastOf(input.own), {
    onSome: (line) => O.some({ line, file: localEnvFile }),
    onNone: () => O.map(lastOf(input.committed), (line) => ({ line, file: opEnvFile }))
  })
  return O.match(taken, {
    onNone: () => TakenLine.cases.Missing.make({}),
    onSome: ({ line, file }) =>
      isReference(Str.slice(input.name.length + 1)(line))
        ? TakenLine.cases.Reference.make({ file })
        : TakenLine.cases.NotAReference.make({ file })
  })
}

/**
 * The file a sentence names for a taken line: its own, or `op.env` for a variable no file names, where its line goes.
 *
 * **Example** (Naming the committed reference file when an assignment is missing)
 *
 * ```ts
 * import { TakenLine } from "./InfraSetup.schema.ts"
 * import { fileSaid } from "./InfraSetup.rules.ts"
 *
 * fileSaid(TakenLine.cases.Missing.make({})) // => "packages/infra/env/op.env"
 * ```
 *
 * @category formatting
 */
export const fileSaid: (line: TakenLine) => string = TakenLine.match({
  Missing: () => opEnvFile,
  Reference: ({ file }) => file,
  NotAReference: ({ file }) => file
})

/**
 * Whether a taken line is a reference in the owner's own `op.env.local`.
 *
 * @category predicates
 */
export const isOwnReference = (line: TakenLine): boolean =>
  TakenLine.guards.Reference(line) && line.file === localEnvFile

/**
 * `op.env` with one variable's reference written: in place of its commented line when there is one, else at the end.
 *
 * **Example** (Activating a secret reference in an environment file)
 *
 * ```ts
 * import { withReference } from "./InfraSetup.rules.ts"
 *
 * withReference({ text: "# A=op://<vault>/<item>/<field>\n", name: "A", reference: "op://v/i/password" }) // => "A=op://v/i/password\n"
 * ```
 *
 * @category combinators
 */
export const withReference = (input: {
  readonly text: string
  readonly name: string
  readonly reference: string
}): string => {
  const lines = envLinesOf(input.text)
  const given = EnvLine.cases.Assignment.make({ name: input.name, value: Redacted.make(input.reference) })
  const at = A.findFirstIndex(lines, (one) => EnvLine.guards.Commented(one) && one.name === input.name)
  return at.pipe(
    O.match({
      // At the end, on a line of its own, the file ending with a line break: its last empty line stays last.
      onNone: () => [...(O.exists(A.last(lines), isEmptyLine) ? A.dropRight(lines, 1) : lines), given, emptyLine],
      onSome: (index) => A.map(lines, (one, i) => (i === index ? given : one))
    }),
    envTextOf
  )
}

const emptyLine = EnvLine.cases.Other.make({ text: Redacted.make("") })
const isEmptyLine = (line: EnvLine): boolean => EnvLine.guards.Other(line) && Eq.equals(line.text, emptyLine.text)

/**
 * Whether a failed call's error lines are 1Password's own: `op` writes `[ERROR] <date> <time> <what>`, and a client
 * that never reached the app says "error initializing client". Read from op's error format, not seen in a test here.
 *
 * **Example** (Recognizing an error emitted by the credential client)
 *
 * ```ts
 * import { onePasswordSaid } from "./InfraSetup.rules.ts"
 *
 * onePasswordSaid("[ERROR] 2026/11/22 10:00:00 error initializing client: connecting to desktop app: read: connection reset") // => true
 * ```
 *
 * @category predicates
 */
export const onePasswordSaid = (stderr: string): boolean =>
  A.some(
    linesOf(stderr),
    (line) =>
      Str.startsWith("[ERROR] ")(line) ||
      Str.includes("error initializing client")(line) ||
      Str.startsWith("op: no usable agent backend credential")(line)
  )

/**
 * Use the command’s error output as its refusal reason, falling back to standard output and then a generic message.
 *
 * @category formatting
 */
export const reasonOf = (answer: { readonly stdout: string; readonly stderr: string }) => {
  const said = Str.isEmpty(Str.trim(answer.stderr)) ? Str.trim(answer.stdout) : Str.trim(answer.stderr)
  return Str.isEmpty(said) ? "no reason given" : said
}

/**
 * Whether op's lines say its client never reached the 1Password app, as in Benjamin's run ("error initializing
 * client: connecting to desktop app").
 *
 * **Example** (Recognizing a disconnected credential client)
 *
 * ```ts
 * import { onePasswordUnreachable } from "./InfraSetup.rules.ts"
 *
 * onePasswordUnreachable("[ERROR] 2026/11/22 10:00:00 error initializing client: connecting to desktop app: read: connection reset") // => true
 * onePasswordUnreachable('[ERROR] 2026/11/22 10:00:00 could not read secret "op://v/i/f": no item matched') // => false
 * ```
 *
 * @category predicates
 */
export const onePasswordUnreachable = (stderr: string): boolean =>
  A.some(
    linesOf(stderr),
    (line) => Str.includes("error initializing client")(line) || Str.includes("connecting to desktop app")(line)
  )

// op's words for an app that is locked, a CLI that is not signed in, and an approval prompt dismissed or left to
// time out ("You are not currently signed in", "authorization prompt dismissed"). None was seen on this machine,
// so a line with none of these words and none of a reference's is said as either, never guessed.
const heldWords = ["not signed in", "not currently signed in", "is locked", "prompt dismissed", "timed out", "timeout"]
// op's words for a reference it read and could not fill: no such vault, item or field.
// Both lists are matched outside the names op quotes ("Cloudflare timeout token", 'op://v/i/f'): a vault, item or
// field may be named with any of these words, and its name says nothing about why op failed.
/**
 * Phrases that identify a secret reference the credential client could not resolve.
 *
 * @category constants
 */
export const refusedWords = [
  "isn't a vault",
  "isn't an item",
  "isn't a field",
  "could not resolve item",
  "no item matched",
  "invalid secret reference"
]

/**
 * Which failure op's lines say: an app never reached, one that did not let the call through (locked, signed out, a
 * prompt dismissed or timed out), a reference refused, or none of these said. The advice follows from it, so a
 * locked app is never sent to look at references that are fine.
 *
 * **Example** (Classifying a dismissed authorization prompt)
 *
 * ```ts
 * import { onePasswordFailure } from "./InfraSetup.rules.ts"
 *
 * onePasswordFailure("[ERROR] 2026/11/22 10:00:00 authorization prompt dismissed, please try again") // => "Held"
 * onePasswordFailure('[ERROR] 2026/11/22 10:00:00 "x" isn\'t an item in the "v" vault') // => "Refused"
 * onePasswordFailure('[ERROR] 2026/11/22 10:00:00 "Cloudflare timeout token" isn\'t an item in the "v" vault') // => "Refused"
 * ```
 *
 * @category converting
 */
export const onePasswordFailure = (stderr: string): OnePasswordFailure => {
  // A quoted name ends at its own kind of quote followed by what op writes after one. A double-quoted name ends at
  // a quote before a colon, a space, a comma, a full stop or the end of the line, so an apostrophe in it ("James'
  // token") does not end it. A reference ends only at an apostrophe before the colon op writes after it, or the end
  // of the line: its vault, item and field may hold an apostrophe followed by a space ('op://Ops' tokens/i/f').
  const unquoted = A.map(
    linesOf(Str.toLowerCase(stderr)),
    Str.replaceAll(/".*?"(?=[\s:,.]|$)|'op:\/\/.*?'(?=:|$)/g, '""')
  )
  const says = (words: ReadonlyArray<string>) =>
    A.some(unquoted, (line) => A.some(words, (word) => Str.includes(word)(line)))
  if (onePasswordUnreachable(stderr)) return "Unreachable"
  if (says(heldWords)) return "Held"
  if (says(refusedWords)) return "Refused"
  return "Unclear"
}

/**
 * Where to look when 1Password answered and refused: the reference a run fills, or the vault it lists or writes.
 *
 * @category formatting
 */
export const referencesRefused = `the references in ${localEnvFile} it fills (each names a vault, an item and a field that exist, with no template line left)`

/**
 * How to diagnose a failure of the workstation’s 1Password shim.
 *
 * @category constants
 */
export const diagnoseOp = "Run `op-doctor` and address the failing line before retrying."

/**
 * The stop for a call 1Password failed: what op said (its error lines carry no value) and where to look, as
 * `onePasswordFailure` reads it. Where op's words settle nothing, both places are named. Nothing about the token or
 * the account is said, since nobody asked Cloudflare anything.
 *
 * @category formatting
 */
export const onePasswordFailed: {
  /**
   * Data-last. Distinguishing an unavailable client from an access refusal.
   *
   * **Example** (Distinguishing an unavailable client from an access refusal)
   *
   * ```ts
   * import { onePasswordFailed } from "./InfraSetup.rules.ts"
   * import * as Effect from "effect/Effect"
   * import * as Str from "effect/String"
   *
   * const refusal = await onePasswordFailed("error initializing client", "vault access")("reading the profile").pipe(Effect.flip, Effect.runPromise)
   * Str.includes("was never asked")(refusal.message) // => true
   * ```
   */
  (stderr: string, refused: string): (what: string) => Effect.Effect<never, SetupStopped>
  /**
   * Data-first. Reporting a locked vault while reading a profile.
   *
   * **Example** (Reporting a locked vault while reading a profile)
   *
   * ```ts
   * import { onePasswordFailed } from "./InfraSetup.rules.ts"
   * import * as Effect from "effect/Effect"
   * import * as Str from "effect/String"
   *
   * const refusal = await onePasswordFailed("reading the profile", "vault is locked", "vault access").pipe(Effect.flip, Effect.runPromise)
   * Str.includes("did not let reading the profile through")(refusal.message) // => true
   * ```
   */
  (what: string, stderr: string, refused: string): Effect.Effect<never, SetupStopped>
} = dual(3, (what: string, stderr: string, refused: string) => {
  const words = reasonOf({ stdout: "", stderr })
  return stop(
    OnePasswordFailure.match(onePasswordFailure(stderr), {
      Unreachable: () =>
        `1Password did not answer, so ${what} was never asked: ${words}. ${diagnoseOp} Nothing was changed.`,
      Held: () => `1Password did not let ${what} through: ${words}. ${diagnoseOp} Nothing was changed.`,
      Refused: () => `1Password refused ${what}: ${words}. ${diagnoseOp} Check ${refused}. Nothing was changed.`,
      Unclear: () =>
        `1Password stopped ${what}: ${words}. ${diagnoseOp} If 1Password refused the request, check ${refused}. Nothing was changed.`
    })
  )
})

/**
 * Whether a failed call under `op` failed in 1Password: any failure of op itself, or op's lines from `op run`.
 *
 * @category predicates
 */
export const failedInOnePassword: {
  /**
   * Data-last. Leaving a child process failure with the child.
   *
   * **Example** (Leaving a child process failure with the child)
   *
   * ```ts
   * import { failedInOnePassword } from "./InfraSetup.rules.ts"
   * import { toolCall } from "./InfraSetup.schema.ts"
   *
   * const call = toolCall({ command: "op", args: ["run", "--", "build"] })
   * failedInOnePassword("Compilation failed")(call) // => false
   * ```
   */
  (stderr: string): (call: Call) => boolean
  /**
   * Data-first. Attributing a failed item lookup to the secret provider.
   *
   * **Example** (Attributing a failed item lookup to the secret provider)
   *
   * ```ts
   * import { failedInOnePassword } from "./InfraSetup.rules.ts"
   * import { toolCall } from "./InfraSetup.schema.ts"
   *
   * const call = toolCall({ command: "op", args: ["item", "get", "Example"] })
   * failedInOnePassword(call, "item missing") // => true
   * ```
   */
  (call: Call, stderr: string): boolean
} = dual(
  2,
  (call: Call, stderr: string) => call.command === "op" && (call.args[0] !== "run" || onePasswordSaid(stderr))
)

/**
 * One argument as a POSIX shell reads it back: in single quotes, each single quote inside written `'\''`.
 *
 * **Example** (Quoting a shell argument containing apostrophes)
 *
 * ```ts
 * import { shellQuoted } from "./InfraSetup.rules.ts"
 *
 * shellQuoted("printf 'a' x") // => "'printf '\\''a'\\'' x'"
 * ```
 *
 * @category formatting
 */
export const shellQuoted = (argument: string): string => `'${Str.replaceAll("'", "'\\''")(argument)}'`

/**
 * The numbers of the lines of a references file that are neither blank, nor a comment, nor `NAME=op://…`. Such a
 * line is where a value typed by mistake would sit, whatever its form (`export NAME=…`, `NAME = …`, another name).
 *
 * **Example** (Finding a literal environment assignment)
 *
 * ```ts
 * import { strayLines } from "./InfraSetup.rules.ts"
 *
 * strayLines("# a comment\nA=op://v/i/f\nexport B=hunter2\n") // => [3]
 * ```
 *
 * @category getters
 */
export const strayLines = (text: string): ReadonlyArray<number> =>
  A.flatMap(linesOf(text), (line, index) => {
    if (Str.isEmpty(line) || Str.startsWith("#")(line)) return []
    const reference = O.exists(Str.match(/^[A-Z][A-Z0-9_]*=(.*)$/)(line), (found) => isReference(`${found[1]}`))
    return reference ? [] : [index + 1]
  })

/**
 * The names a `.env` file sets, whatever it sets them to.
 *
 * **Example** (The names a .env file sets, whatever it sets them to)
 *
 * ```ts
 * import { namesIn } from "./InfraSetup.rules.ts"
 *
 * namesIn("# c\nA=1\nexport B = 2\n") // => ["A", "B"]
 * ```
 *
 * @category getters
 */
export const namesIn = (dotenv: string): ReadonlyArray<string> =>
  A.flatMap(linesOf(dotenv), (line) =>
    O.match(Str.match(/^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=/)(line), {
      onNone: () => [],
      onSome: (found) => [`${found[1]}`]
    })
  )

/**
 * The root's env files that `bun run` loads into this command's environment before it starts, as Bun 1.4 does with no
 * `env` setting in `bunfig.toml`: `.env`, the one for `NODE_ENV` (development when it is unset), and `.env.local`
 * except under test. Alchemy reads the root `.env` itself too. A variable set in the shell is kept over a file's.
 *
 * **Example** (Choosing environment files for development)
 *
 * ```ts
 * import { envFilesFor } from "./InfraSetup.rules.ts"
 *
 * envFilesFor("development") // => [".env", ".env.development", ".env.local"]
 * ```
 *
 * @category getters
 */
export const envFilesFor = (mode: string): ReadonlyArray<string> => [
  ".env",
  `.env.${mode}`,
  ...(S.is(TestMode)(mode) ? [] : [".env.local"])
]

/** The providers a profile line names, each as `<provider> (<how>)` with a comma between: their names. */
const providersIn = (said: string): ReadonlyArray<string> =>
  A.filterMap(
    Str.split(", ")(said),
    Filter.fromPredicateOption((part) => O.map(Str.match(/^(\S+) \(/)(part), (found) => `${found[1]}`))
  )

/**
 * Each profile `alchemy profile list` names, with the providers it is connected to.
 *
 * @category converting
 */
export const profilesOf = (
  listing: string
): ReadonlyArray<{ readonly name: string; readonly providers: ReadonlyArray<string> }> =>
  A.filterMap(
    linesOf(listing),
    Filter.fromPredicateOption((line) =>
      O.map(Str.match(/^[*-] ([^\s:]+)(?:: (.*))?$/)(line), (match) => ({
        name: `${match[1]}`,
        providers: A.flatMap(O.toArray(O.fromUndefinedOr(match[2])), providersIn)
      }))
    )
  )

/**
 * Whether the requested provider appears among the connected providers.
 *
 * @category predicates
 */
export const connected: {
  /**
   * Data-last. Checking for a missing provider.
   *
   * **Example** (Checking for a missing provider)
   *
   * ```ts
   * import { connected } from "./InfraSetup.rules.ts"
   *
   * connected("GitHub")(["Cloudflare"]) // => false
   * ```
   */
  (provider: string): (providers: ReadonlyArray<string>) => boolean
  /**
   * Data-first. Recognizing an installed provider.
   *
   * **Example** (Recognizing an installed provider)
   *
   * ```ts
   * import { connected } from "./InfraSetup.rules.ts"
   *
   * connected(["Cloudflare"], "Cloudflare") // => true
   * ```
   */
  (providers: ReadonlyArray<string>, provider: string): boolean
} = dual(2, (providers: ReadonlyArray<string>, provider: string) => A.contains(providers, provider))

/**
 * The Cloudflare account id `alchemy profile show` gives for a profile. Only that one line is kept: the rest of what
 * the tool prints there (part of a token among it) is dropped unread.
 *
 * **Example** (Reading the account ID from the Cloudflare profile section)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { accountIn } from "./InfraSetup.rules.ts"
 *
 * const profile = "- p\n  Cloudflare (oauth) — ok\n    accountId: 0123456789abcdef0123456789abcdef"
 * accountIn(profile) // => O.some("0123456789abcdef0123456789abcdef")
 * ```
 *
 * @category getters
 */
export const accountIn = (shown: string): O.Option<string> => {
  const lines = Str.split("\n")(shown)
  return A.findFirstIndex(lines, (line) => /^ {2}Cloudflare \(/.test(line)).pipe(
    O.map((at) => A.takeWhile(A.drop(lines, at + 1), (line) => /^ {4}/.test(line))),
    O.flatMap(A.findFirst((line) => /^ {4}accountId: \S+\s*$/.test(line))),
    O.map((line) => Str.trim(Str.replace(/^ {4}accountId: /, "")(line)))
  )
}

/**
 * What a failed `state bootstrap` says. Alchemy reports any failure to read the account's workers.dev subdomain as
 * the credentials not reaching the account, and a new account has none. By his token that is asked before step 1;
 * by a login nothing here may ask it (cf has no command for it, and the login's token is Alchemy's), so the stop
 * names it as the likely cause when Alchemy said so.
 *
 * @category formatting
 */
export const stateStoreFailed = (profile: string) =>
  `\`bunx alchemy state bootstrap --profile ${profile}\` failed; what it said is above. If it says the current credentials "can't access" the account, the account most likely has no workers.dev subdomain yet: pick one in the Cloudflare dashboard under that account, Workers & Pages, and run this again.`
