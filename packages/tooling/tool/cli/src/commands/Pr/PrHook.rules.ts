/**
 * What the `PreToolUse` hook on Bash refuses (DECISIONS, 2026-11-29, answer 8): a command that runs `gh pr create`,
 * or `gh pr edit` with a body (`--body`, `--body-file`, `-b`, `-F`), since either writes a body without the
 * provenance footer; and `gh pr merge`, which merges past the merge gate (`pr merge`), all but `--disable-auto`. The
 * refusal names the line to write instead.
 *
 * **Details**
 *
 * The command is split into simple commands the way a shell would at `;`, `&&`, `||`, `|`, `&`, a line break and
 * parentheses (so `$(gh pr create …)` is read too), and each into words with its quotes taken off. A simple command
 * is read when its first word, after `VAR=value` assignments and `env`, `command`, `exec`, `time` or `nohup`, is `gh`
 * (or a path ending in `/gh`). Text inside quotes is one word, so `git commit -m "gh pr create"` is not refused.
 *
 * Not caught, and said so: a command inside a string another program runs (`bash -c '…'`, `sh -c`, `eval`, `ssh`),
 * backtick substitution, an alias, a shell function or a script that calls `gh`, `xargs gh …`, a variable that holds
 * `gh`, and `gh api` writing a pull request's body. Those stay the rule text's (CLAUDE.md).
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Filter from "effect/Filter"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as Str from "effect/String"

/** A simple command's words, quotes taken off. */
type Words = ReadonlyArray<string>

interface Lexing {
  readonly commands: ReadonlyArray<Words>
  readonly words: Words
  readonly word: O.Option<string>
  readonly quote: O.Option<"'" | '"'>
  readonly escaped: boolean
}

const started: Lexing = { commands: [], words: [], word: O.none(), quote: O.none(), escaped: false }

const append: {
  (character: string): (word: O.Option<string>) => O.Option<string>
  (word: O.Option<string>, character: string): O.Option<string>
} = dual(2, (word: O.Option<string>, character: string): O.Option<string> =>
  O.some(`${O.getOrElse(word, () => "")}${character}`)
)

const endWord = (state: Lexing): Lexing =>
  O.match(state.word, {
    onNone: () => state,
    onSome: (word) => ({ ...state, words: [...state.words, word], word: O.none() })
  })

const endCommand = (state: Lexing): Lexing => {
  const ended = endWord(state)
  return A.isReadonlyArrayNonEmpty(ended.words)
    ? { ...ended, commands: [...ended.commands, ended.words], words: [] }
    : ended
}

const separators = ";&|\n()"

/** A character read: the state and the character. */
interface Read {
  readonly state: Lexing
  readonly character: string
}

/** The character taken into the word as it is. */
const taken = ({ character, state }: Read): Lexing => ({ ...state, word: append(state.word, character) })

/** One character inside quotes: the closing quote ends them, a backslash in double quotes escapes. */
const stepQuoted = ({ character, quote, state }: Read & { readonly quote: "'" | '"' }): Lexing => {
  if (character === quote) return { ...state, quote: O.none() }
  if (character === "\\" && quote === '"') return { ...state, escaped: true }
  return taken({ state, character })
}

/** One character outside quotes: an escape, an opening quote, a separator, a blank or a word's character. */
const stepBare = ({ character, state }: Read): Lexing => {
  if (character === "\\") return { ...state, escaped: true }
  if (character === "'" || character === '"')
    return { ...state, quote: O.some(character), word: append(state.word, "") }
  if (Str.includes(character)(separators)) return endCommand(state)
  if (character === " " || character === "\t") return endWord(state)
  return taken({ state, character })
}

/** One character more of the command. */
const step: {
  (character: string): (state: Lexing) => Lexing
  (state: Lexing, character: string): Lexing
} = dual(2, (state: Lexing, character: string): Lexing => {
  if (state.escaped) return { ...taken({ state, character }), escaped: false }
  return O.match(state.quote, {
    onNone: () => stepBare({ state, character }),
    onSome: (quote) => stepQuoted({ state, character, quote })
  })
})

/**
 * A shell command as its simple commands, each as its words with the quotes taken off.
 *
 * @category getters
 */
export const simpleCommands = (command: string): ReadonlyArray<Words> =>
  endCommand(A.reduce(A.fromIterable(command), started, step)).commands

const wrappers = ["env", "command", "exec", "time", "nohup"]

/**
 * The words from the program on: assignments and wrappers before it dropped.
 *
 * @category getters
 */
export const program = (words: Words): Words =>
  A.dropWhile(words, (word) => A.contains(wrappers, word) || O.isSome(Str.match(/^[A-Za-z_][A-Za-z0-9_]*=/)(word)))

const isGh = (word: string) => word === "gh" || Str.endsWith("/gh")(word)

/** A flag's value: `--name value`, `--name=value`, `-x value` or `-xvalue`. */
const flagValue: {
  (long: string, short: string): (words: Words) => O.Option<string>
  (words: Words, long: string, short: string): O.Option<string>
} = dual(3, (words: Words, long: string, short: string): O.Option<string> =>
  O.flatMap(
    A.findFirstIndex(
      words,
      (word) =>
        word === long ||
        word === short ||
        Str.startsWith(`${long}=`)(word) ||
        (Str.startsWith(short)(word) && word !== short && !Str.startsWith("--")(word))
    ),
    (index) =>
      O.flatMap(A.get(words, index), (word) =>
        word === long || word === short
          ? A.get(words, index + 1)
          : Str.startsWith(`${long}=`)(word)
            ? O.some(Str.slice(Str.length(long) + 1)(word))
            : O.some(Str.slice(Str.length(short))(word))
      )
  )
)

/** Whether the words carry a body: `--body`, `--body-file`, `-b`, `-F`, in any of their forms. */
const bodyFlags = ["--body", "--body-file"]

/** Whether a word is a short flag starting `-b` or `-F`, its value joined or not. */
const isShortBodyFlag = (word: string): boolean =>
  (Str.startsWith("-b")(word) || Str.startsWith("-F")(word)) && !Str.startsWith("--")(word)

/** Whether a word is a body flag, long or short, with or without its value joined. */
const isBodyFlag = (word: string): boolean =>
  A.some(bodyFlags, (flag) => word === flag || Str.startsWith(`${flag}=`)(word)) || isShortBodyFlag(word)

const hasBody = (words: Words): boolean => A.some(words, isBodyFlag)

/** A word for the shell, in single quotes when it needs them. */
const quoted = (word: string): string =>
  O.isSome(Str.match(/^[A-Za-z0-9_./:@%+=,-]+$/)(word)) ? word : `'${Str.replaceAll("'", `'\\''`)(word)}'`

const why =
  "Refused: a pull request's body is written with the repository's command, which ends it with the provenance footer naming the session that owns it (CLAUDE.md, \"Finished work becomes a pull request\")."

/** The body file the command names, quoted for a shell: a placeholder when it names none or reads standard input. */
const bodyFileOf = (args: Words): string =>
  O.match(flagValue(args, "--body-file", "-F"), {
    onNone: () => "<file.md>",
    onSome: (file) => (file === "-" ? "<file.md>" : quoted(file))
  })

/** The pull request number the command names: a placeholder when it names none. */
const targetOf = (args: Words): string =>
  O.getOrElse(
    A.findFirst(args, (word) => O.isSome(Str.match(/^\d+$/)(word))),
    () => "<number>"
  )

/** The refusal of `gh pr create …`, with the line that does the same through `pr open`. */
const createRefusal = (args: Words): string => {
  const title = O.match(flagValue(args, "--title", "-t"), { onNone: () => "'<title>'", onSome: quoted })
  const bodyFile = bodyFileOf(args)
  const base = O.match(flagValue(args, "--base", "-B"), {
    onNone: () => "",
    onSome: (name) => ` --base ${quoted(name)}`
  })
  const draft = A.some(args, (word) => word === "--draft" || word === "-d") ? " --draft" : ""
  const inline = O.isSome(flagValue(args, "--body", "-b"))
    ? "\nWrite the body to a Markdown file first; --body-file takes the file."
    : ""
  return `${why}\nWrite instead:\n  bun run beep pr open --title ${title} --body-file ${bodyFile}${base}${draft}${inline}\nIt pushes nothing: push the branch first (\`git push -u origin <branch>\`).`
}

/** The refusal of `gh pr edit … --body…`, with the line that does the same through `pr body`. */
const editRefusal = (args: Words): string => {
  const target = targetOf(args)
  const bodyFile = bodyFileOf(args)
  return `${why}\nWrite instead:\n  bun run beep pr body ${target} --body-file ${bodyFile}\nA title or a label is still changed with gh pr edit, without a body flag.`
}

/**
 * The refusal of `gh pr merge …` (all but `--disable-auto`, which takes a queued merge back), with the line that merges
 * through the gate instead.
 */
const mergeRefusal = (args: Words): string => {
  const target = targetOf(args)
  const auto = A.contains(args, "--auto")
    ? "\n--auto is gone for gated merges: it merges later, on a main nobody checked. --wait waits for the run instead."
    : ""
  return `Refused: a pull request merges through the gate, which refuses while main or the pull request's own run is red; main's merge queue checks its head merged with the current main before it lands, and the gate checks that merge first where main has no queue (explorations/ideal-architecture/decisions/2026-11-30-pull-requests-merge-through-a-check-at-merge.md).\nWrite instead:\n  bun run beep pr merge ${target} --wait${auto}`
}

/** The words without `-R <repo>` or `--repo <repo>`, whose value would otherwise read as the subcommand. */
const withoutRepo = (args: Words): Words => {
  const [, kept] = A.mapAccum(args, false, (skip, word): [boolean, O.Option<string>] =>
    skip ? [false, O.none()] : word === "-R" || word === "--repo" ? [true, O.none()] : [false, O.some(word)]
  )
  return A.getSomes(kept)
}

const readyRefusal = (args: Words): string => {
  const number = O.getOrElse(
    A.findFirst(args, (word) => /^[0-9]+$/.test(word)),
    () => "<number>"
  )
  return `A draft's prospective merge must pass before it is ready. Run bun run beep pr ready ${number}.`
}

/** Each `gh pr` verb the hook refuses: when its arguments make it one to refuse, and what it says instead. */
const refusedVerbs: ReadonlyArray<{
  readonly verb: string
  readonly refuses: (args: Words) => boolean
  readonly say: (args: Words) => string
}> = [
  { verb: "create", refuses: () => true, say: createRefusal },
  { verb: "edit", refuses: hasBody, say: editRefusal },
  { verb: "ready", refuses: (args) => !A.contains(args, "--undo"), say: readyRefusal },
  { verb: "merge", refuses: (args) => !A.contains(args, "--disable-auto"), say: mergeRefusal }
]

const sameWords = A.makeEquivalence(Str.Equivalence)

/** The refusal for one simple command, if it is one the hook refuses. */
const refusalOf = (words: Words): O.Option<string> => {
  const run = program(words)
  return A.head(run).pipe(
    O.filter(isGh),
    O.flatMap(() => {
      const args = A.drop(run, 1)
      const verb = A.take(
        A.filter(withoutRepo(args), (word) => !Str.startsWith("-")(word)),
        2
      )
      return A.findFirst(
        refusedVerbs,
        (refused) => sameWords(verb, ["pr", refused.verb]) && refused.refuses(args)
      ).pipe(O.map((refused) => refused.say(args)))
    })
  )
}

/**
 * The refusal for a Bash command, if any of its simple commands runs `gh pr create`, `gh pr edit` with a body, or
 * `gh pr merge` other than `--disable-auto`.
 *
 * @category getters
 */
export const refusalFor = (command: string): O.Option<string> =>
  A.head(A.filterMap(simpleCommands(command), Filter.fromPredicateOption(refusalOf)))
