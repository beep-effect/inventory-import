/**
 * The redactor capture runs with, on the machine, before a byte is kept. Three passes, in this order: the values of
 * the machine's own secrets (each environment variable whose name says it holds one), the known secret formats (API
 * keys, tokens, private keys, JSON web tokens) and high-entropy strings. Each hit is replaced by a placeholder naming
 * its kind, `[REDACTED:<kind>]`, and counted; people's names and prose are not touched. The one thing not to break:
 * no planted canary of any kind is left in what `redact` returns.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as ConfigProvider from "effect/ConfigProvider"
import * as Effect from "effect/Effect"
import * as HashMap from "effect/HashMap"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Str from "effect/String"

import type { SecretKind } from "@beep/agent-record-model/Evidence"
import { RedactionCount } from "@beep/agent-record-model/Evidence"
import type { RedactorShape } from "@beep/agent-record-model/Redactor"
import { Redacted } from "@beep/agent-record-model/Redactor"

const secretWords = {
  AnthropicKey: "anthropicKey",
  OpenAiKey: "openaiKey",
  GitHubToken: "githubToken",
  AwsAccessKey: "awsAccessKey",
  SlackToken: "slackToken",
  OnePasswordToken: "onePasswordToken",
  PrivateKey: "privateKey",
  Jwt: "jwt",
  HighEntropy: "highEntropy",
  MachineSecret: "machineSecret"
} as const satisfies Record<SecretKind, string>

/**
 * The placeholder a secret of one kind is replaced by.
 *
 * @category formatting
 */
export const placeholder = (kind: SecretKind): string => `[REDACTED:${secretWords[kind]}]`

/** A known secret format: its kind and the pattern of its text. */
interface SecretFormat {
  readonly kind: SecretKind
  readonly pattern: RegExp
}

/** What follows the backslash of an escape in a JSON string, but for a quote and a backslash, which no secret begins with. */
const escaped = "(?:[bfnrt/]|u[0-9A-Fa-f]{4})"

/**
 * The place right after such an escape. A line break in a JSON string is the letter `n` behind a backslash, so a secret
 * at the start of a line has a letter in front of it that is no part of a word.
 */
const afterEscape = `(?<=\\\\${escaped})`

/** Find a known form where a word begins, which is also right after an escape. */
const startingWord = (form: RegExp): RegExp => new RegExp(`(?:(?<![A-Za-z0-9])|${afterEscape})${form.source}`, "g")

/**
 * The known formats, most specific first, each starting where a word does (`task-` holds `sk-`): a 1Password token holds a JSON web token's prefix and an Anthropic key an
 * OpenAI key's, so each is replaced before the wider pattern sees it.
 */
const formats: ReadonlyArray<SecretFormat> = [
  {
    kind: "PrivateKey",
    pattern: /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g
  },
  { kind: "AnthropicKey", pattern: startingWord(/sk-ant-[A-Za-z0-9_-]{20,}/) },
  { kind: "OnePasswordToken", pattern: startingWord(/ops_[A-Za-z0-9_-]{20,}/) },
  { kind: "OpenAiKey", pattern: startingWord(/sk-(?:proj-|svcacct-|admin-)?[A-Za-z0-9_-]{20,}/) },
  { kind: "GitHubToken", pattern: startingWord(/(?:gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{22,})/) },
  { kind: "AwsAccessKey", pattern: startingWord(/(?:AKIA|ASIA)[A-Z0-9]{16}/) },
  { kind: "SlackToken", pattern: startingWord(/xox[abprs]-[A-Za-z0-9-]{10,}/) },
  { kind: "Jwt", pattern: startingWord(/eyJ[A-Za-z0-9_-]{8,}\.eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/) }
]

/**
 * A run of token characters standing alone, 32 to 256 long: a longer run (an image in base64) is data, not a secret,
 * and is left whole.
 */
const candidate = new RegExp(
  `(?:(?<![A-Za-z0-9+/=_\\\\-])|(?<=\\\\)(?!${escaped})|${afterEscape})[A-Za-z0-9+/=_-]{32,256}(?![A-Za-z0-9+/=_-])`,
  "g"
)

/** Bits a character above which a candidate with a digit, an upper and a lower case letter is taken as a secret. */
const entropyFloor = 4.2

/**
 * The Shannon entropy of a text, in bits a character.
 *
 * @category getters
 */
export const entropy = (text: string): number => {
  const counts = A.reduce(Str.split(text, ""), HashMap.empty<string, number>(), (acc, char) =>
    HashMap.set(acc, char, acc.pipe(HashMap.get(char), O.match({ onNone: () => 1, onSome: (count) => count + 1 })))
  )
  return counts.pipe(
    HashMap.values,
    A.fromIterable,
    A.reduce(0, (sum, count) => sum - (count / text.length) * Math.log2(count / text.length))
  )
}

/**
 * Whether a candidate reads as a secret: two digits, an upper and a lower case letter, and entropy above the floor.
 * A hexadecimal hash (at most four bits a character) and a session's UUID stay, and so do a path (a slash beside a
 * hyphen or an underscore, which no one encoding mixes) and a tool's name (a double underscore).
 *
 * @category predicates
 */
export const isHighEntropy = (text: string): boolean =>
  !(Str.includes("/")(text) && /[-_]/.test(text)) &&
  !Str.includes("__")(text) &&
  A.filter(Str.split(text, ""), (char) => /[0-9]/.test(char)).length >= 2 &&
  /[A-Z]/.test(text) &&
  /[a-z]/.test(text) &&
  entropy(text) > entropyFloor

/** An environment variable whose name says it holds a secret. */
const secretName = /(?:TOKEN|SECRET|PASSWORD|PASSWD|CREDENTIAL|API_?KEY|PRIVATE_?KEY|AUTH)/i

/** The shortest value taken as a machine secret: a shorter one would be replaced inside ordinary words. */
const shortestSecret = 8

/**
 * The machine's secret values in an environment: each variable whose name says it holds a secret and whose value is
 * at least eight characters, longest first so a value holding another is replaced whole.
 *
 * @category getters
 */
export const machineSecretsIn = (environment: R.ReadonlyRecord<string, string | undefined>): ReadonlyArray<string> =>
  A.sort(
    A.dedupe(
      A.flatMap(R.toEntries(environment), ([name, value]) =>
        P.isString(value) && secretName.test(name) && value.length >= shortestSecret ? [value] : []
      )
    ),
    (a: string, b: string) => (a.length === b.length ? 0 : a.length > b.length ? -1 : 1)
  )

/** Every variable under a path of the environment, as its full name and value. */
const variablesUnder = Effect.fnUntraced(function* (input: {
  readonly provider: ConfigProvider.ConfigProvider
  readonly path: ConfigProvider.Path
}): Effect.fn.Return<ReadonlyArray<readonly [string, string]>, ConfigProvider.SourceError> {
  const node = yield* input.provider.load(input.path)
  if (P.isUndefined(node)) return A.empty()
  const name = A.join(A.map(input.path, String), "_")
  const here: ReadonlyArray<readonly [string, string]> = P.isString(node.value) ? [[name, node.value]] : A.empty()
  const children: ReadonlyArray<string | number> = P.hasProperty(node, "keys")
    ? A.fromIterable(node.keys)
    : P.hasProperty(node, "length")
      ? A.makeBy(node.length, (index) => index)
      : A.empty()
  const below = yield* Effect.forEach(
    children,
    (child) => variablesUnder({ provider: input.provider, path: A.append(input.path, child) }),
    { concurrency: 1 }
  )
  return A.appendAll(here, A.flatten(below))
})

/**
 * The machine's secret values, read from the environment the run was given.
 *
 * @category programs
 */
export const machineSecrets: Effect.Effect<
  ReadonlyArray<string>,
  ConfigProvider.SourceError
> = ConfigProvider.ConfigProvider.pipe(
  Effect.service,
  Effect.flatMap((provider) =>
    Effect.map(variablesUnder({ provider, path: A.empty() }), (variables) => machineSecretsIn(R.fromEntries(variables)))
  )
)

/** A secret's text as it reads inside a JSON string: a backslash and a quote escaped. */
const asJsonString = (value: string): string => Str.replace(/"/g, '\\"')(Str.replace(/\\/g, "\\\\")(value))

/** A pattern that finds one exact text. */
const exactly = (value: string): RegExp => new RegExp(Str.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&")(value), "g")

/** One pass's result: the text with its hits replaced, and how many there were. */
interface Pass {
  readonly text: string
  readonly count: number
}

/** Replaces every match of a pattern the predicate takes, counting them. */
const replaceAll = (input: {
  readonly text: string
  readonly pattern: RegExp
  readonly kind: SecretKind
  readonly takes: (match: string) => boolean
}): Pass => {
  const taken = A.filter(A.fromIterable(Str.matchAll(input.pattern)(input.text)), (match) => input.takes(match[0]))
  const done = A.reduce(taken, { text: "", at: 0 }, (acc, match) => {
    const from = P.isNumber(match.index) ? match.index : acc.at
    return {
      text: acc.text + Str.slice(acc.at, from)(input.text) + placeholder(input.kind),
      at: from + match[0].length
    }
  })
  return { text: done.text + Str.slice(done.at)(input.text), count: taken.length }
}

const always = (): boolean => true

/**
 * The redactor for one machine's secret values.
 *
 * @category constructors
 */
export const makeRedactor = (options: {
  /** The machine's own secret values, replaced wherever they appear, plain or escaped inside a JSON string. */
  readonly machineSecrets: ReadonlyArray<string>
}): RedactorShape => {
  const passes: ReadonlyArray<{
    readonly kind: SecretKind
    readonly pattern: RegExp
    readonly takes: (match: string) => boolean
  }> = [
    ...A.flatMap(options.machineSecrets, (value) =>
      A.map(A.dedupe([value, asJsonString(value)]), (form) => ({
        kind: "MachineSecret" as const,
        pattern: exactly(form),
        takes: always
      }))
    ),
    ...A.map(formats, (format) => ({ ...format, takes: always })),
    { kind: "HighEntropy", pattern: candidate, takes: isHighEntropy }
  ]
  const redact: RedactorShape["redact"] = Effect.fn("Redactor.redact")((bytes: Uint8Array) => {
    const before = new TextDecoder().decode(bytes)
    const done = A.reduce(passes, { text: before, counts: HashMap.empty<SecretKind, number>() }, (acc, pass) => {
      const replaced = replaceAll({ text: acc.text, ...pass })
      return {
        text: replaced.text,
        counts:
          replaced.count === 0
            ? acc.counts
            : HashMap.set(
                acc.counts,
                pass.kind,
                acc.counts.pipe(
                  HashMap.get(pass.kind),
                  O.match({
                    onNone: () => replaced.count,
                    onSome: (count) => count + replaced.count
                  })
                )
              )
      }
    })
    const redactions = done.counts.pipe(
      A.fromIterable,
      A.map(([kind, count]) => RedactionCount.make({ kind, count }))
    )
    // Bytes with no hit are kept as read, so a file that is not valid UTF-8 is not rewritten by decoding it.
    return Effect.succeed(
      A.isReadonlyArrayEmpty(redactions)
        ? Redacted.make({ bytes, redactions })
        : Redacted.make({ bytes: new TextEncoder().encode(done.text), redactions })
    )
  })
  return { redact }
}
