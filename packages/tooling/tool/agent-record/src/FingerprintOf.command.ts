/**
 * Print what an erase needs to know of a secret. The one thing not to break: the value comes from a hidden prompt or a
 * pipe, never from an argument, and no part of it is printed.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import type * as S from "effect/Schema"
import * as Stdio from "effect/Stdio"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"
import * as Command from "effect/cli/Command"
import * as Prompt from "effect/cli/Prompt"
import type * as Digest from "effect/crypto/Digest"

import { UnknownValue } from "@beep/schema/Wire"
import * as Utf8 from "@beep/text/Utf8"

import { RebuildStopped } from "./AgentRecordTool.errors.ts"
import { door, example } from "./Door.data.ts"
import { fingerprintOf } from "./Fingerprint.task.ts"

/** The shortest secret taken, as short as the redactor takes: a shorter one is also found inside ordinary words. */
const shortest = 8

/** Refuse the first line of a pasted key: the prompt takes one line, and that line alone is the same in every key. */
const oneLine = (typed: string): Effect.Effect<string, string> =>
  Str.startsWith("-----BEGIN ")(typed)
    ? Effect.fail("This secret has several lines. Press Ctrl+C and pipe it in.")
    : Effect.succeed(typed)

/** The secret, typed unseen at a terminal or read whole from a pipe. */
const readSecret = Effect.gen(function* () {
  const stdio = yield* Stdio.Stdio
  const typed = yield* stdio.stdinIsTerminal
  if (typed)
    return yield* Prompt.run(
      Prompt.Hidden({
        message: "The secret, on one line and not shown (pipe in one that holds a line break or a tab)",
        validate: oneLine
      })
    )
  const piped = yield* stdio.stdin.pipe(Stream.decodeText(), Stream.mkString)
  return Redacted.make(piped)
})

/** The erase command for one form of the secret, with its fingerprint. */
const eraseLine = Effect.fnUntraced(function* (text: string): Effect.fn.Return<string, never, Digest.Digest> {
  const { fingerprint, byteLength, checksum } = yield* fingerprintOf(new TextEncoder().encode(text))
  const flags = [`--fingerprint ${fingerprint}`, `--byte-length ${byteLength}`]
  const proof = checksum.pipe(
    O.map((hex) => `--checksum ${hex}`),
    O.toArray
  )
  return A.join([`${door} erase`, ...flags, ...proof, '--reason "<why>"'], " ")
})

/** What to do before the commands are used, since they say something of the secret themselves. */
const careful =
  "Change the secret first. These commands help to guess a short one, so do not run them in a session that is captured."

/**
 * The erase commands for a secret: one for its plain text and, where it differs, one for the way a transcript writes it.
 *
 * **Details**
 *
 * One newline at the end is left out, since most commands that print a secret add it. Transcripts are lines of JSON, so
 * a quote, a backslash or a newline inside the secret is stored escaped.
 *
 * **Gotchas**
 *
 * The rolling checksum lets a guess be thrown away before it is hashed, so the printed line makes a short secret quicker
 * to guess. The report says so first.
 */
const fingerprintReport = Effect.fn("agents.fingerprint")(function* (
  secret: Redacted.Redacted
): Effect.fn.Return<string, RebuildStopped | S.SchemaError, Digest.Digest> {
  const given = Redacted.value(secret)
  const text = Str.replace(/\r?\n$/, "")(given)
  if (Utf8.byteLength(text) < shortest)
    return yield* RebuildStopped.make({
      reason: `Give a secret of at least ${shortest} bytes. A shorter one is also found inside ordinary words.`
    })
  const quoted = yield* UnknownValue.FromJson.encodeEffect(text)
  const escaped = Str.slice(1, -1)(quoted)
  const plain = yield* eraseLine(text)
  const asStored = escaped === text ? A.empty<string>() : [yield* eraseLine(escaped)]
  return A.join(
    [
      careful,
      ...(given === text ? [] : ["The newline at the end was left out."]),
      A.isReadonlyArrayEmpty(asStored)
        ? "Erase it with:"
        : "Transcripts store this secret escaped. Run both. One of them may find nothing:",
      plain,
      ...asStored
    ],
    "\n"
  )
})

/**
 * Print the hash, the length and the rolling checksum of a secret as the flags of `agents erase`.
 *
 * @category programs
 */
export const fingerprintCommand = Command.make("fingerprint", {}, () =>
  readSecret.pipe(Effect.flatMap(fingerprintReport), Effect.flatMap(Console.log))
).pipe(
  Command.withDescription(
    "Print the `agents erase` command for a secret, read from a hidden prompt or a pipe and never shown"
  ),
  example({ words: "", does: "Asks for the secret and prints the command that erases it" })
)
