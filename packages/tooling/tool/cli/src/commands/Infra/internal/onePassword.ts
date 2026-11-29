// What 1Password's command line said when a call failed, read from its words: whether it spoke at all, whether its
// app was reached, and where to look. InfraSetup.task.ts makes the stop from these.
import * as A from "effect/Array"
import * as Str from "effect/String"
import { linesOf } from "./references.ts"
import type { OnePasswordFailure } from "../InfraSetup.task.ts"
import { localEnvFile } from "./names.ts"

/**
 * Whether a failed call's error lines are 1Password's own: `op` writes `[ERROR] <date> <time> <what>`, and a client
 * that never reached the app says "error initializing client". Read from op's error format, not seen in a test here.
 *
 * @example
 * onePasswordSaid("[ERROR] 2026/11/22 10:00:00 error initializing client: connecting to desktop app: read: connection reset") // true
 */
export const onePasswordSaid = (stderr: string): boolean =>
  A.some(linesOf(stderr), (line) => Str.startsWith("[ERROR] ")(line) || Str.includes("error initializing client")(line))

export const reasonOf = (answer: { readonly stdout: string; readonly stderr: string }) => {
  const said = Str.trim(answer.stderr) === "" ? Str.trim(answer.stdout) : Str.trim(answer.stderr)
  return said === "" ? "no reason given" : said
}

/**
 * Whether op's lines say its client never reached the 1Password app, as in Benjamin's run ("error initializing
 * client: connecting to desktop app").
 *
 * @example
 * onePasswordUnreachable("[ERROR] 2026/11/22 10:00:00 error initializing client: connecting to desktop app: read: connection reset") // true
 * onePasswordUnreachable('[ERROR] 2026/11/22 10:00:00 could not read secret "op://v/i/f": no item matched') // false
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
 * @example
 * onePasswordFailure("[ERROR] 2026/11/22 10:00:00 authorization prompt dismissed, please try again") // "held"
 * onePasswordFailure('[ERROR] 2026/11/22 10:00:00 "x" isn\'t an item in the "v" vault') // "refused"
 * onePasswordFailure('[ERROR] 2026/11/22 10:00:00 "Cloudflare timeout token" isn\'t an item in the "v" vault') // "refused"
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
  if (onePasswordUnreachable(stderr)) return "unreachable"
  if (says(heldWords)) return "held"
  if (says(refusedWords)) return "refused"
  return "unclear"
}

/** Where to look when 1Password answered and refused: the reference a run fills, or the vault it lists or writes. */
export const referencesRefused = `the references in ${localEnvFile} it fills (each names a vault, an item and a field that exist, with no template line left)`

/** What to do about an app op did not reach or that did not let a call through. */
export const theApp = `open the 1Password app and unlock it, approve its prompt when it asks, check that Settings, Developer, "Integrate with 1Password CLI" is on, and run this again from your own terminal`
