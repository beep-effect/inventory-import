/**
 * Secret redaction for command arguments and captured output, before either reaches an error, a log or a trace.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual, pipe } from "effect/Function"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as Redacted from "effect/Redacted"
import * as Str from "effect/String"

import { LowerCaseText } from "./internal/text.ts"

/**
 * The placeholder every redaction writes in place of a secret.
 *
 * **Example** (Read the secret placeholder)
 *
 * ```ts
 * import { REDACTED } from "@beep/commands/Redaction"
 *
 * REDACTED
 * // => "***"
 * ```
 *
 * @category constants
 */
export const REDACTED = "***"

/**
 * Argument tokens whose following positional value, or `=`-joined value, is a secret. Lower case; matching ignores
 * case.
 *
 * **Gotchas**
 *
 * This is the heuristic backstop, not the primary mechanism: it can only know the flags someone thought to list. The
 * primary mechanism is {@link Redaction.applyArgs}, which redacts by value: the caller says what its secrets are and
 * every occurrence goes, whatever flag carried it.
 *
 * **Example** (Recognize a secret flag)
 *
 * ```ts
 * import * as HashSet from "effect/HashSet"
 *
 * import { SECRET_FLAGS } from "@beep/commands/Redaction"
 *
 * HashSet.has(SECRET_FLAGS, "--token")
 * // => true
 * ```
 *
 * @category constants
 */
export const SECRET_FLAGS: HashSet.HashSet<string> = HashSet.fromIterable([
  "--access-token",
  "--api-key",
  "--auth",
  "--auth-token",
  "--otp",
  "--password",
  "--registry-token",
  "--token"
])

/** An npm auth config key, `//registry/:_authToken` or `:_password`, in any case. */
const NPM_AUTH_CONFIG_KEY = /:(?:_authtoken|_password)$/i

/** The secrets' values, without duplicates or empty ones, longest first. */
const longestFirstNonEmpty = (secrets: ReadonlyArray<Redacted.Redacted<string>>): ReadonlyArray<string> =>
  pipe(
    A.map(secrets, Redacted.value),
    A.dedupe,
    A.filter(Str.isNonEmpty),
    A.sort(Order.mapInput(Order.flip(Order.Number), Str.length))
  )

/** `text` with every occurrence of every value replaced by the placeholder, in the order given. */
const replaceLiterally: {
  (values: ReadonlyArray<string>): (text: string) => string
  (text: string, values: ReadonlyArray<string>): string
} = dual(2, (text: string, values: ReadonlyArray<string>): string =>
  A.reduce(values, text, (out, value) => A.join(Str.split(value)(out), REDACTED))
)

const apply: {
  /**
   * Data-last: the secrets first, the text after.
   *
   * **Example** (Remove a declared secret in a pipe)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import * as Redacted from "effect/Redacted"
   *
   * import { Redaction } from "@beep/commands/Redaction"
   *
   * pipe("token=abc", Redaction.apply([Redacted.make("abc")]))
   * // => "token=***"
   * ```
   */
  (secrets: ReadonlyArray<Redacted.Redacted<string>>): (text: string) => string
  /**
   * Data-first: the text, then the secrets.
   *
   * **Example** (Remove a declared secret from output)
   *
   * ```ts
   * import * as Redacted from "effect/Redacted"
   *
   * import { Redaction } from "@beep/commands/Redaction"
   *
   * Redaction.apply("token=abc", [Redacted.make("abc")])
   * // => "token=***"
   * ```
   */
  (text: string, secrets: ReadonlyArray<Redacted.Redacted<string>>): string
} = dual(2, (text: string, secrets: ReadonlyArray<Redacted.Redacted<string>>): string =>
  A.isReadonlyArrayEmpty(secrets) ? text : replaceLiterally(text, longestFirstNonEmpty(secrets))
)

const applyArgs: {
  /**
   * Data-last: the secrets first, the arguments after.
   *
   * **Example** (Remove an embedded secret in a pipe)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import * as Redacted from "effect/Redacted"
   *
   * import { Redaction } from "@beep/commands/Redaction"
   *
   * pipe(["--url=https://u:s3cr3t@host"], Redaction.applyArgs([Redacted.make("s3cr3t")]))
   * // => ["--url=https://u:***@host"]
   * ```
   */
  (secrets: ReadonlyArray<Redacted.Redacted<string>>): (args: ReadonlyArray<string>) => ReadonlyArray<string>
  /**
   * Data-first: the arguments, then the secrets.
   *
   * **Example** (Remove a secret embedded in an argument)
   *
   * ```ts
   * import * as Redacted from "effect/Redacted"
   *
   * import { Redaction } from "@beep/commands/Redaction"
   *
   * Redaction.applyArgs(["--url=https://u:s3cr3t@host"], [Redacted.make("s3cr3t")])
   * // => ["--url=https://u:***@host"]
   * ```
   */
  (args: ReadonlyArray<string>, secrets: ReadonlyArray<Redacted.Redacted<string>>): ReadonlyArray<string>
} = dual(2, (args: ReadonlyArray<string>, secrets: ReadonlyArray<Redacted.Redacted<string>>): ReadonlyArray<string> =>
  A.isReadonlyArrayEmpty(secrets) ? args : A.map(args, replaceLiterally(longestFirstNonEmpty(secrets)))
)

/** Whether a flag or config key names a secret: a known flag, an extra flag, or an npm auth key. */
const isSecretName: {
  (extra: HashSet.HashSet<string>): (name: string) => boolean
  (name: string, extra: HashSet.HashSet<string>): boolean
} = dual(
  2,
  (name: string, extra: HashSet.HashSet<string>): boolean =>
    O.exists(
      LowerCaseText.decodeOption(name),
      (lower) => HashSet.has(SECRET_FLAGS, lower) || HashSet.has(extra, lower)
    ) || NPM_AUTH_CONFIG_KEY.test(name)
)

/** One argument being scrubbed: all the arguments, the extra flags, and where it stands. */
interface Place {
  readonly args: ReadonlyArray<string>
  readonly extra: HashSet.HashSet<string>
  readonly index: number
  readonly arg: string
}

/** The secret name an inline `name=value` argument carries, when its name is a secret one. */
const inlineSecretName = (place: Place): O.Option<string> =>
  pipe(
    Str.indexOf("=")(place.arg),
    O.filter((equals) => equals > 0),
    O.map((equals) => Str.slice(0, equals)(place.arg)),
    O.filter(isSecretName(place.extra))
  )

/** What the argument at a place becomes, and the index of the next argument to read. */
const scrubbedAt = (place: Place): readonly [ReadonlyArray<string>, number] => {
  const { args, extra, index, arg } = place
  const inline = inlineSecretName(place)
  if (O.isSome(inline)) return [[`${inline.value}=${REDACTED}`], index + 1]
  const hasFollowingValue = index + 1 < args.length
  return isSecretName(arg, extra) && hasFollowingValue ? [[arg, REDACTED], index + 2] : [[arg], index + 1]
}

/** The options of {@link Redaction.scrubArgs}: extra secret-bearing flags. */
interface ScrubOptions {
  readonly flags?: ReadonlyArray<string> | undefined
}

/** One scrub: the arguments and the options, if any. */
interface Scrub {
  readonly args: ReadonlyArray<string>
  readonly options: ScrubOptions | undefined
}

/** Every argument scrubbed, with the extra flags of the options. */
const scrubAll = (scrub: Scrub): ReadonlyArray<string> => {
  const { args, options } = scrub
  const flags = O.fromUndefinedOr(options?.flags)
  const extra = HashSet.fromIterable(
    O.match(flags, { onNone: A.empty<string>, onSome: (given) => A.getSomes(A.map(given, LowerCaseText.decodeOption)) })
  )
  return A.flatten(A.unfold(0, (index) => O.map(A.get(args, index), (arg) => scrubbedAt({ args, extra, index, arg }))))
}

const scrubArgs: {
  /**
   * Data-first: the arguments, then the options.
   *
   * **Example** (Scrub separated and inline credentials)
   *
   * ```ts
   * import { Redaction } from "@beep/commands/Redaction"
   *
   * Redaction.scrubArgs(["--token", "abc", "--password=xyz"])
   * // => ["--token", "***", "--password=***"]
   * ```
   */
  (args: ReadonlyArray<string>, options?: ScrubOptions): ReadonlyArray<string>
  /**
   * Data-last: the options first, the arguments after.
   *
   * **Example** (Scrub an extra flag in a pipe)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   *
   * import { Redaction } from "@beep/commands/Redaction"
   *
   * pipe(["--session", "abc"], Redaction.scrubArgs({ flags: ["--session"] }))
   * // => ["--session", "***"]
   * ```
   */
  (options?: ScrubOptions): (args: ReadonlyArray<string>) => ReadonlyArray<string>
} = dual(
  (args) => A.isArray(args[0]),
  (args: ReadonlyArray<string>, options?: ScrubOptions): ReadonlyArray<string> => scrubAll({ args, options })
)

/**
 * Secret scrubbing for command arguments and captured output.
 *
 * **Details**
 *
 * Two mechanisms, deliberately layered. {@link Redaction.apply} and {@link Redaction.applyArgs} redact by value: the
 * caller declares its secrets as `Redacted` and every occurrence is removed wherever it appears.
 * {@link Redaction.scrubArgs} is a flag heuristic that runs in addition, for the secrets a caller forgot to declare.
 *
 * **Example** (Scrub an inline credential)
 *
 * ```ts
 * import { Redaction } from "@beep/commands/Redaction"
 *
 * Redaction.scrubArgs(["--token=abc"])
 * // => ["--token=***"]
 * ```
 *
 * @category combinators
 */
export abstract class Redaction {
  /**
   * Replaces every occurrence of every secret's value in `text` with {@link REDACTED}.
   *
   * **Gotchas**
   *
   * Exact, literal matching: no pattern compilation, no encoding-aware search. A secret that reaches the text
   * base64-encoded, URL-encoded, or split across a line break is not found; declare the encoded form as a secret too
   * if that is a real risk.
   *
   * Secrets are replaced longest first, so a shorter secret that is a prefix of a longer one never leaves a fragment
   * of it behind. An empty secret is ignored rather than inserting the placeholder between every character.
   *
   * A secret made only of the placeholder's own characters (`*`, `**`, `***`) cannot be fully removed, because the
   * replacement brings it back.
   *
   * **Example** (Remove a declared secret from output)
   *
   * ```ts
   * import * as Redacted from "effect/Redacted"
   *
   * import { Redaction } from "@beep/commands/Redaction"
   *
   * Redaction.apply("token=abc", [Redacted.make("abc")])
   * // => "token=***"
   * ```
   *
   * @category combinators
   */
  static readonly apply = apply

  /**
   * {@link Redaction.apply} over each entry of an argument list. An entry is redacted whether it is a secret or merely
   * contains one (`--url=https://u:s3cr3t@host`).
   *
   * **Example** (Remove a secret embedded in an argument)
   *
   * ```ts
   * import * as Redacted from "effect/Redacted"
   *
   * import { Redaction } from "@beep/commands/Redaction"
   *
   * Redaction.applyArgs(["--url=https://u:s3cr3t@host"], [Redacted.make("s3cr3t")])
   * // => ["--url=https://u:***@host"]
   * ```
   *
   * @category combinators
   */
  static readonly applyArgs = applyArgs

  /**
   * Heuristic backstop: redacts any argument value introduced by a known secret-bearing flag or npm auth key, in the
   * separated (`--token abc`) or the inline (`--token=abc`) form.
   *
   * **Gotchas**
   *
   * This catches secrets the caller forgot to declare; it cannot catch a flag nobody listed. Prefer
   * {@link Redaction.applyArgs} with the actual `Redacted` values: this runs in addition, never instead.
   *
   * **Example** (Scrub separated and inline credentials)
   *
   * ```ts
   * import { Redaction } from "@beep/commands/Redaction"
   *
   * Redaction.scrubArgs(["--token", "abc", "--password=xyz"])
   * // => ["--token", "***", "--password=***"]
   * ```
   *
   * @category combinators
   */
  static readonly scrubArgs = scrubArgs

  /**
   * The flags {@link Redaction.scrubArgs} treats as secret-bearing; see {@link SECRET_FLAGS}.
   *
   * **Example** (Read the secret flag set)
   *
   * ```ts
   * import * as HashSet from "effect/HashSet"
   *
   * import { Redaction } from "@beep/commands/Redaction"
   *
   * HashSet.has(Redaction.SECRET_FLAGS, "--password")
   * // => true
   * ```
   *
   * @category constants
   */
  static readonly SECRET_FLAGS = SECRET_FLAGS
}
