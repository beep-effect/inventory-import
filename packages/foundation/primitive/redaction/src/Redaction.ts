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
import * as Num from "effect/Number"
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

/** What a terminal's colour code begins with, the escape character as it is or written out. It ends with a letter. */
const colour = "(?:\\u001b|\\\\(?:u001[bB]|x1[bB]|033|e))\\[[0-9:;?]{0,24}"

/**
 * The places right after such an escape, a colour code and an escape in a web address. A line break in a JSON string is
 * the letter `n` behind a backslash, so a secret at the start of a line has a letter in front of it that is no part of a
 * word.
 */
const afterEscape = `(?<=\\\\${escaped}|${colour}[A-Za-z]|%[0-9A-Fa-f]{2})`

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

/** An escape behind an odd number of backslashes. The others stand for backslashes, so this one is no part of a word. */
const certain = `(?<=(?<!\\\\)(?:\\\\\\\\)*\\\\${escaped})`

/** The end of what may be an escape, where a run of token characters begins with it. */
const perhaps = `(?<=\\\\)${escaped}|(?<=${colour})[0-9]{0,4}[A-Za-z]|(?<=%)[0-9A-Fa-f]{2}`

/** A run of token characters standing alone, and in its group what may be the end of an escape at its beginning. */
const candidate = new RegExp(
  `(?:(?<![A-Za-z0-9+/=_-])(?!${escaped}${certain})|${certain})(?=(${perhaps})?)[A-Za-z0-9+/=_-]{32,262}(?![A-Za-z0-9+/=_-])`,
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

/** Whether a run reads as a secret. A run over 256 long (an image in base64) is data, and is left whole. */
const isToken = (run: string): boolean => Num.between({ minimum: 32, maximum: 256 })(run.length) && isHighEntropy(run)

/**
 * Where the secret in a run begins, or nothing when it holds none. A letter behind two backslashes ends an escape in
 * JSON that stands inside JSON, and is the secret's own after a backslash that was written out. So it is left out only
 * when what follows it reads as a secret too.
 */
const tokenIn = (match: RegExpMatchArray): O.Option<number> =>
  A.findFirst([...O.fromUndefinedOr(match[1]).pipe(O.map(Str.length), O.toArray), 0], (from) =>
    isToken(Str.slice(from)(match[0]))
  )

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

/** Where in a match the secret begins, or nothing when it is none. */
type StartOf = (match: RegExpMatchArray) => O.Option<number>

/** Replaces the secret in every match of a pattern that holds one, counting them. */
const replaceAll = (input: {
  readonly text: string
  readonly pattern: RegExp
  readonly kind: SecretKind
  readonly startOf: StartOf
}): Pass => {
  const taken = A.flatMap(A.fromIterable(Str.matchAll(input.pattern)(input.text)), (match) =>
    O.all({ at: O.fromUndefinedOr(match.index), start: input.startOf(match) }).pipe(
      O.map(({ at, start }) => ({ from: at + start, to: at + match[0].length })),
      O.toArray
    )
  )
  const done = A.reduce(taken, { text: "", at: 0 }, (acc, { from, to }) => ({
    text: acc.text + Str.slice(acc.at, from)(input.text) + placeholder(input.kind),
    at: to
  }))
  return { text: done.text + Str.slice(done.at)(input.text), count: taken.length }
}

/** All of the match is the secret. */
const whole: StartOf = () => O.some(0)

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
    readonly startOf: StartOf
  }> = [
    ...A.flatMap(options.machineSecrets, (value) =>
      A.map(A.dedupe([value, asJsonString(value)]), (form) => ({
        kind: "MachineSecret" as const,
        pattern: exactly(form),
        startOf: whole
      }))
    ),
    ...A.map(formats, (format) => ({ ...format, startOf: whole })),
    { kind: "HighEntropy", pattern: candidate, startOf: tokenIn }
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
