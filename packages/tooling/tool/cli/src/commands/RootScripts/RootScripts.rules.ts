/**
 * The pure part of `scripts rewrite`: a text's mentions of removed root scripts, each made the line that runs its
 * command, and the sentences said.
 *
 * **Details**
 *
 * A mention is `bun run <name>` with nothing of a name after it (`bun run docs:check`, not `bun run docs:checked`).
 * A `--` that handed the script's own command its words goes (`bun run alchemy:repin -- main` is
 * `bun run beep vendor alchemy repin main`); one that the command hands on stays (`passesDashes`). Where a text named
 * the command again in brackets beside the mention, the brackets go, since the mention now says the same.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as HashMap from "effect/HashMap"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as Str from "effect/String"

import type { Line } from "../../Report.schema.ts"
import { out } from "../../Report.schema.ts"
import type { RemovedScript } from "./RootScripts.schema.ts"
import { KeptScript, RewriteFinding, Rewritten } from "./RootScripts.schema.ts"

/** A name as a pattern that matches only itself. */
const escaped = (name: string): string => Str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")(name)

/** Longer names first, so `scratch:drop` is never read as a shorter name that starts it. */
const longestFirst: Order.Order<RemovedScript> = Order.flip(
  Order.mapInput(Order.Number, (script: RemovedScript) => script.name.length)
)

/** `bun run <name>`, a `--` after it caught when one follows, and no name's character after the name. */
const mentionsOf = (removed: ReadonlyArray<RemovedScript>): RegExp =>
  new RegExp(
    `bun run (${A.join(
      A.map(A.sort(removed, longestFirst), (script) => escaped(script.name)),
      "|"
    )})(?![\\w:-])( --(?= ))?`,
    "g"
  )

/** The brackets that name the command a mention now names: `X` (`X`) and `X` (`beep …`), alone or first in a list. */
const repeats: ReadonlyArray<readonly [RegExp, string]> = [
  [/`bun run (beep [^`]+)`(\W?) \(`(?:bun run )?\1`\)/g, "`bun run $1`$2"],
  [/`bun run (beep [^`]+)`(\W?) \(`(?:bun run )?\1`[,;] /g, "`bun run $1`$2 ("],
  [/(`bun run (beep [^`]+)`[^\n|]*?) \(`\2`\)/g, "$1"]
]

/** A script beside its name, as the lookup keeps it. */
const byItsName = (script: RemovedScript): readonly [string, RemovedScript] => [script.name, script]

/**
 * A text with each mention of a removed root script made the line that runs its command.
 *
 * **Details**
 *
 * `options.text` — The text that may mention removed scripts, such as `bun run docs:check`.
 *
 * `options.removed` — The scripts that go.
 *
 * Returns the text and how many mentions it had.
 *
 * **Example** (Rewriting a removed command without matching longer names)
 *
 * ```ts
 * import { RemovedScript } from "./RootScripts.schema.ts"
 * import { rewriteMentions } from "./RootScripts.rules.ts"
 *
 * const removed = [RemovedScript.make({ name: "docs:check", command: "bun run beep docs check", passesDashes: false })]
 * rewriteMentions({ text: "bun run docs:check and bun run docs:checked", removed }).text
 * // => "bun run beep docs check and bun run docs:checked"
 * ```
 *
 * @category converting
 */
export const rewriteMentions = (options: {
  readonly text: string
  readonly removed: ReadonlyArray<RemovedScript>
}): Rewritten => {
  if (A.isReadonlyArrayEmpty(options.removed)) return Rewritten.make({ text: options.text, mentions: 0 })
  const byName = HashMap.fromIterable(A.map(options.removed, byItsName))
  const found = A.fromIterable(Str.matchAll(mentionsOf(options.removed))(options.text))
  if (A.isReadonlyArrayEmpty(found)) return Rewritten.make({ text: options.text, mentions: 0 })
  const stitched = A.reduce(found, { text: "", from: 0 }, (sofar, match) => {
    const at = O.getOrElse(O.fromUndefinedOr(match.index), () => sofar.from)
    const named = byName.pipe(
      HashMap.get(O.getOrElse(O.fromUndefinedOr(match[1]), () => "")),
      O.match({
        onNone: () => match[0],
        onSome: (script) =>
          script.passesDashes && O.isSome(O.fromUndefinedOr(match[2])) ? `${script.command} --` : script.command
      })
    )
    return { text: `${sofar.text}${Str.slice(sofar.from, at)(options.text)}${named}`, from: at + match[0].length }
  })
  const named = `${stitched.text}${Str.slice(stitched.from)(options.text)}`
  const mentions = found.length
  return Rewritten.make({
    text: A.reduce(repeats, named, (text, [pattern, replacement]) => Str.replace(pattern, replacement)(text)),
    mentions
  })
}

/** The decision that took the names from the root and set the hook to answer them, from the root. */
const oneCutDecision =
  "explorations/ideal-architecture/decisions/2026-12-03-the-root-names-go-in-one-cut-and-the-hook-redirects.md"

/**
 * The Bash hook's answer to a command that runs a root script that has left `package.json`: the command as it runs
 * now, or none. A name the `package.json` the command runs from still holds (`here`) is that package's own script,
 * so it passes.
 *
 * **Details**
 *
 * `options.command` — The command Claude Code is about to run.
 *
 * `options.removed` — The scripts that went.
 *
 * `options.here` — The names of the scripts of the `package.json` the command runs from.
 *
 * Returns the refusal, with the command to run instead, or none.
 *
 * **Example** (Letting a workspace keep a command it still defines)
 *
 * ```ts
 * import * as Str from "effect/String"
 * import * as O from "effect/Option"
 * import { RemovedScript } from "./RootScripts.schema.ts"
 * import { redirectOf } from "./RootScripts.rules.ts"
 *
 * const removed = [RemovedScript.make({ name: "docs:check", command: "bun run beep docs check", passesDashes: false })]
 * const command = "bun run docs:check"
 * const redirect = O.getOrThrow(redirectOf({ command, removed, here: ["beep"] }))
 * Str.endsWith("  bun run beep docs check")(redirect)
 * // => true
 * O.isNone(redirectOf({ command, removed, here: ["docs:check"] }))
 * // => true
 * ```
 *
 * @category getters
 */
export const redirectOf = (options: {
  readonly command: string
  readonly removed: ReadonlyArray<RemovedScript>
  readonly here: ReadonlyArray<string>
}): O.Option<string> => {
  const gone = A.filter(options.removed, (script) => !A.contains(options.here, script.name))
  const rewritten = rewriteMentions({ text: options.command, removed: gone })
  return rewritten.mentions === 0
    ? O.none()
    : O.some(
        A.join(
          [
            `This command runs a root script that has left package.json: the root keeps the ${KeptScript.literals.length} names of its closed list, and every other command is reached through beep (${oneCutDecision}).`,
            "Run instead:",
            `  ${rewritten.text}`
          ],
          "\n"
        )
      )
}

/**
 * The line each finding prints.
 *
 * @category formatting
 */
export const rewriteSentence: (finding: RewriteFinding) => Line = RewriteFinding.match({
  Wrote: ({ file, mentions }) => out(`scripts rewrite: ${file}: ${mentions} rewritten`),
  Would: ({ file, mentions }) => out(`scripts rewrite: ${file}: ${mentions} to rewrite (--write writes them)`),
  Clean: ({ files }) => out(`scripts rewrite: no mention of a removed root script in ${files} files`)
})
