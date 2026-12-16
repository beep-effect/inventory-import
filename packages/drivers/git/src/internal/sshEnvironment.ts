/**
 * The environment every git run is spawned with, so git never stops to ask for a password, and the ssh command a
 * network run is pinned to, so ssh never asks either. Reading the repository's settings is the execution module's.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Str from "effect/String"

import { withStatics } from "@beep/schema/SchemaUtils/withStatics"

import { $I } from "./identity.ts"

/**
 * The environment every `Git` run is spawned with; a network member adds one more key, resolved per call.
 *
 * **Details**
 *
 * - `LC_ALL=C`: the classifier matches git's untranslated stderr (`not a git repository`, `unknown revision`); a
 *   translated message would fall through to `GitCommandError` instead of the typed domain error.
 * - `GIT_TERMINAL_PROMPT=0`: git's own credential prompt. Without it a network member against a remote that wants
 *   credentials blocks until the timeout.
 * - `GIT_ASKPASS=""`: the askpass chain, which `GIT_TERMINAL_PROMPT=0` does not close. An empty `GIT_ASKPASS` is a
 *   hard stop that also silences a configured `core.askPass` and `SSH_ASKPASS`, so this one key closes all three
 *   routes to a blocking credential dialog.
 * - `SSH_ASKPASS_REQUIRE=never`: a second guard on the ssh path, for an ssh command the batch-mode pin leaves alone.
 *
 * **Example** (Read the prompt pin)
 *
 * ```ts
 * import { BASE_ENV } from "./sshEnvironment.ts"
 *
 * BASE_ENV.GIT_TERMINAL_PROMPT
 * // => "0"
 * ```
 *
 * @category constants
 */
export const BASE_ENV = {
  LC_ALL: "C",
  GIT_TERMINAL_PROMPT: "0",
  GIT_ASKPASS: "",
  SSH_ASKPASS_REQUIRE: "never"
} as const

/** The option that stops ssh from ever asking. */
const BATCH_MODE = "-o BatchMode=yes"

/** An OpenSSH program, by its basename. */
const OPENSSH_PROGRAM = /(?:^|[\\/])ssh(?:\.exe)?$/i

/**
 * The `ssh.variant` and `GIT_SSH_VARIANT` values under which a command is treated as OpenSSH; `auto` means infer it
 * from the program's basename.
 *
 * **Details**
 *
 * The basename inference can be overridden, and the override changes the argument grammar: a program named `ssh`
 * with `ssh.variant=plink` is called with plink's `-P` and without `-o SendEnv=...`, so appending `-o BatchMode=yes`
 * would break a call that worked before.
 *
 * **Gotchas**
 *
 * It is an allow-list, narrower than git on purpose: git reads any value it does not recognize as OpenSSH. So a
 * misspelled variant declines the pin where git would accept it, and a set but empty `GIT_SSH_VARIANT` is read here
 * as absent, so a `plink` in the config can still decline it. Both forgo the pin rather than corrupt a command.
 *
 * **Example** (Decline plink)
 *
 * ```ts
 * import * as HashSet from "effect/HashSet"
 *
 * import { OPENSSH_VARIANTS } from "./sshEnvironment.ts"
 *
 * HashSet.has(OPENSSH_VARIANTS, "plink")
 * // => false
 * ```
 *
 * @category constants
 */
export const OPENSSH_VARIANTS = HashSet.make("", "auto", "ssh")

/** An ssh command that already decides `BatchMode` itself. */
const DECIDES_BATCH_MODE = /(?:^|\s)-o\s*["']?\s*BatchMode\s*[=\s]/i

/** A quoted program at the start of a command. */
const QUOTED_PROGRAM = /^(["'])([\s\S]*?)\1/

/** Whitespace at either edge of a text, line breaks included. */
const EDGE_WHITESPACE = /^\s+|\s+$/g

/** A command line without the whitespace at its two edges. */
const stripEdges = (text: string): string => Str.replace(EDGE_WHITESPACE, "")(text)

/** An ssh variant as git reads it: without the whitespace at its edges, and in lower case. */
const SshVariantText = S.String.pipe(
  S.decode(SchemaTransformation.trim()),
  S.decode(SchemaTransformation.toLowerCase()),
  $I.annotate("SshVariantText", {
    description: "An ssh variant read as git reads it, without its edge whitespace and in lower case."
  }),
  withStatics((schema) => ({ decodeOption: S.decodeOption(schema) }))
)

/**
 * Whether an ssh variant, from the environment or the config, names a grammar this package treats as OpenSSH.
 *
 * **Details**
 *
 * The variant is read without its surrounding whitespace and in lower case, as git reads it.
 *
 * **Example** (Accept the variant in any case)
 *
 * ```ts
 * import { isOpenSshVariant } from "./sshEnvironment.ts"
 *
 * isOpenSshVariant(" SSH ")
 * // => true
 * ```
 *
 * @category predicates
 */
export const isOpenSshVariant = (variant: string): boolean =>
  O.exists(SshVariantText.decodeOption(variant), (lower) => HashSet.has(OPENSSH_VARIANTS, lower))

/** The program an ssh command runs: the quoted head, or the first word. */
const sshProgram = (command: string): O.Option<string> =>
  Str.startsWith('"')(command) || Str.startsWith("'")(command)
    ? O.fromNullishOr(QUOTED_PROGRAM.exec(command)).pipe(O.flatMap((quoted) => A.get(quoted, 2)))
    : A.head(Str.split(/\s+/)(command))

/** The command with `BatchMode` pinned, when it is OpenSSH and does not decide `BatchMode` itself. */
const withBatchMode = (command: string): O.Option<string> => {
  const trimmed = stripEdges(command)
  return sshProgram(trimmed).pipe(
    O.filter((program) => OPENSSH_PROGRAM.test(program) && !DECIDES_BATCH_MODE.test(trimmed)),
    O.map(() => `${trimmed} ${BATCH_MODE}`)
  )
}

/**
 * The spawn environment of a network member: {@link BASE_ENV} plus a `GIT_SSH_COMMAND` carrying `BatchMode`, when
 * there is an ssh command worth pinning.
 *
 * **Details**
 *
 * `resolved` is the ssh command git would have used if this package pinned nothing. Resolving it first keeps the pin
 * additive: a pinned environment key wins over the parent environment and over `core.sshCommand` and `GIT_SSH`, so
 * pinning a bare `ssh` would drop a configured identity file and turn "asks for a passphrase" into "cannot reach the
 * remote".
 *
 * **Gotchas**
 *
 * `GIT_SSH` never reaches here. It is the third rung of git's order (`GIT_SSH_COMMAND`, then `core.sshCommand`, then
 * `GIT_SSH`, then a plain `ssh`) but it names a program and takes no arguments, so appending to it would make git
 * run a program of that literal name. When `GIT_SSH` decides, the layer pins nothing, as it does for plink.
 *
 * **Example** (Pin batch mode onto a configured command)
 *
 * ```ts
 * import { sshEnv } from "./sshEnvironment.ts"
 *
 * sshEnv("ssh -i key").GIT_SSH_COMMAND
 * // => "ssh -i key -o BatchMode=yes"
 * ```
 *
 * @category constructors
 */
export const sshEnv = (resolved: string): Record<string, string> =>
  O.match(withBatchMode(resolved), {
    onNone: () => ({ ...BASE_ENV }),
    onSome: (pinned) => R.set(BASE_ENV, "GIT_SSH_COMMAND", pinned)
  })
