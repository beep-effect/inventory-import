/**
 * The comments that turn a linter's rules off, as a law that allows none of them reads them: `oxlint-disable` or
 * `eslint-disable`, for a line, the next one or the file. Read as text, not parsed, so the same words in a string are
 * refused too: that errs on the side of the rule.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Str from "effect/String"

import type { RepoError } from "../../../Cli.errors.ts"
import { Repo } from "../../../Repo.service.ts"
import { linesOf } from "./lines.ts"

/**
 * A comment that turns rules off, at the start of a `//` comment (read to the line's end) or of a block comment (read
 * to its end, over as many lines as it has). Groups 1 and 2 are a line comment's directive and what follows it; 3 and
 * 4 a block comment's.
 *
 * The text is matched, not parsed, so the same words inside a string or after `//` in a sentence of a doc comment are
 * refused too, though oxlint ignores them there (measured on 1.93.0). That errs on the side of the rule: write the
 * words another way there, as the laws' own tests do.
 */
const directive =
  /\/\/[ \t]*((?:oxlint|eslint)-disable(?:-next-line|-line)?)(?![\w-])([^\r\n]*)|\/\*\s*((?:oxlint|eslint)-disable(?:-next-line|-line)?)(?![\w-])([\s\S]*?)\*\//g

/**
 * The rules a directive names: what follows it up to its reason, which begins at the first `--`, with or without
 * spaces around it, as oxlint reads it (measured: `typescript/no-deprecated--legacy` turns the rule off).
 *
 * **Example** (Separating a disabled lint rule from its reason)
 *
 * ```ts
 * import { namedRules } from "./directives.ts"
 *
 * namedRules(" typescript/no-deprecated -- legacy") // => ["typescript/no-deprecated"]
 * ```
 *
 * @category getters
 */
export const namedRules = (rest: string): ReadonlyArray<string> =>
  A.filter(Str.split(/[\s,]+/)(`${Str.split("--")(rest)[0]}`), Str.isNonEmpty)

/**
 * Whether a directive that names `rules` turns off a rule `rule` matches, under any plugin's spelling: it names one, or
 * names none, which turns every rule off.
 *
 * **Example** (Matching a disabled rule with its plugin prefix)
 *
 * ```ts
 * import { silencedBy } from "./directives.ts"
 *
 * silencedBy(/(?:^|\/)no-deprecated$/)(["typescript/no-deprecated"]) // => true
 * ```
 *
 * @category predicates
 */
export const silencedBy =
  (rule: RegExp) =>
  (rules: ReadonlyArray<string>): boolean =>
    A.isReadonlyArrayEmpty(rules) || A.some(rules, (name) => Str.match(rule)(name).pipe(O.isSome))

/**
 * One comment that turns a rule off: its line, from 1, and its directive as written.
 *
 * @category models
 */
export interface Silencing {
  readonly line: number
  readonly directive: string
}

/**
 * Each comment in `text` that turns off a rule `silences` says it does, given the rules the comment names (none when
 * it names no rule, which turns every rule off).
 *
 * **Example** (Ignoring a comment with no lint directive)
 *
 * ```ts
 * import * as A from "effect/Array"
 * import { silencings } from "./directives.ts"
 *
 * silencings({ text: "// a comment with no directive", silences: A.isReadonlyArrayEmpty }) // => []
 * ```
 *
 * @category getters
 */
export const silencings = (input: {
  readonly text: string
  readonly silences: (rules: ReadonlyArray<string>) => boolean
}): ReadonlyArray<Silencing> => {
  const { silences, text } = input
  const lineAt = linesOf(text)
  return A.flatMap(A.fromIterable(Str.matchAll(directive)(text)), (found) =>
    silences(namedRules(`${found[2] ?? found[4]}`))
      ? A.of<Silencing>({ line: lineAt(found.index ?? 0), directive: `${found[1] ?? found[3]}` })
      : A.empty<Silencing>()
  )
}

/**
 * Each comment in `files` that turns off a rule `silences` says it does, as the finding `silenced` makes of its place
 * (`file:line`) and its directive. The files are read from the repository's root, sixteen at a time, and the findings
 * keep the files' order.
 *
 * @category programs
 */
export const silencingsIn = Effect.fn("directives.silencingsIn")(function* <Finding>(input: {
  readonly files: ReadonlyArray<string>
  readonly silences: (rules: ReadonlyArray<string>) => boolean
  readonly silenced: (at: { readonly place: string; readonly directive: string }) => Finding
}): Effect.fn.Return<ReadonlyArray<Finding>, RepoError, Repo> {
  const repo = yield* Repo
  const found = yield* Effect.forEach(
    input.files,
    (file) =>
      Effect.map(repo.text(repo.join(repo.root, file)), (text) =>
        A.map(silencings({ text, silences: input.silences }), ({ directive, line }) =>
          input.silenced({ place: `${file}:${line}`, directive })
        )
      ),
    { concurrency: 16 }
  )
  return A.flatten(found)
})
