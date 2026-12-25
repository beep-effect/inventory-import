/**
 * The files and folders that a tool's input or a typed text names, however their paths are written: quoted, with a
 * space, from the home folder, from the folder a command changed to, or as one of several in braces.
 *
 * **Details**
 *
 * The one thing not to break: a path is rather found too often than missed. What it finds is only looked up in a list
 * of owners, so a word that is no path names nobody's folder, and a path that is missed can put a client's thread in
 * the person's own store.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { pipe } from "effect/Function"
import * as HashSet from "effect/HashSet"
import type * as Path from "effect/Path"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Str from "effect/String"

/** The keys of a tool's input that hold what is written or asked, where a path is a word and not a file opened. */
const prose = HashSet.make(
  "body",
  "content",
  "description",
  "goal",
  "html",
  "instructions",
  "markdown",
  "message",
  "new_source",
  "new_str",
  "new_string",
  "old_str",
  "old_string",
  "plan",
  "prompt",
  "script",
  "summary",
  "text",
  "title"
)

/** A text of a tool's input, and whether its key says that it is one path from end to end. */
interface Given {
  readonly text: string
  readonly isPath: boolean
}
const pathKey = /path|dir|folder|cwd|root|file/i

/** The texts of a tool's input, wherever they stand in it, without its prose. */
const givenIn =
  (isPath: boolean) =>
  (input: unknown): ReadonlyArray<Given> => {
    if (P.isString(input)) return [{ text: input, isPath: isPath && !Str.includes("\n")(input) }]
    if (A.isArray(input)) return A.flatMap(input, givenIn(isPath))
    return P.isObject(input)
      ? A.flatMap(R.toEntries(input), ([key, value]) =>
          HashSet.has(prose, key) ? [] : givenIn(pathKey.test(key))(value)
        )
      : []
  }

const groups =
  (pattern: RegExp) =>
  (text: string): ReadonlyArray<string> =>
    A.flatMap(A.fromIterable(Str.matchAll(pattern)(text)), ([, group]) => (P.isString(group) ? [group] : []))

/** A folder that a command changes to, or that it gives a program to work in. */
const changedTo = groups(/(?:^|[\s;&|(])(?:cd|pushd|-C|--cwd|--directory|--prefix)[\s=]+([^\s;|&<>()]+)/g)
const oneOfSeveral = /^([^{}]*\/[^{}]*)\{([^{}]*,[^{}]*)\}(.*)$/
const between = /[\s=:,;|&<>(){}[\]@*?$#!\\]+/
const endOfSentence = /(?<=[\p{L}\p{N}])[.,:;!?]+$/u

/** A word with braces as each word it stands for. Three pairs are enough for a path that a person or an agent wrote. */
const eachOf =
  (pairs: number) =>
  (word: string): ReadonlyArray<string> => {
    const [, before, options, after] = pairs > 0 && Str.length(word) < 1000 ? (oneOfSeveral.exec(word) ?? []) : []
    return P.isString(before) && P.isString(options) && P.isString(after)
      ? A.flatMap(Str.split(options, ","), (option) => eachOf(pairs - 1)(`${before}${option}${after}`))
      : [word]
  }

/** A text, and the folders its words may start in. */
interface Written {
  readonly text: string
  readonly from: ReadonlyArray<string>
}

/**
 * Make the reader of the paths that texts name.
 *
 * **Details**
 *
 * `spaced` are the folders to look for whose name holds a space or another mark that ends a word. Such a folder is found
 * by its whole name, because a text cut into words does not hold it.
 *
 * @category constructors
 */
export const makeWrittenPaths = (input: {
  readonly path: Path.Path
  readonly home: string
  readonly folders: ReadonlyArray<string>
}) => {
  const { path, home } = input
  const spaced = A.filter(input.folders, (folder) => between.test(folder))

  /** A text without its quotes and with the home folder written out. */
  const plain = (text: string): string =>
    pipe(
      text,
      Str.replace(/["'`]/g, ""),
      Str.replace(/\\(\s)/g, "$1"),
      Str.replace(/\\[nrt]/g, " "),
      Str.replace(/(^|[\s=:([{,<>|;&@])(?:~|\$HOME|\$\{HOME\})(?=\/|\s|$)/g, `$1${home}`)
    )

  /** The listed folders with a space that a text names, from one of the folders its words may start in. */
  const spacedIn = ({ text, from: bases }: Written): ReadonlyArray<string> =>
    A.filter(spaced, (folder) =>
      A.some(
        [folder, ...A.map(bases, (base) => path.relative(base, folder))],
        (name) => !Str.startsWith("..")(name) && Str.isNonEmpty(name) && Str.includes(name)(text)
      )
    )

  const inText = ({ text, from }: Written): ReadonlyArray<string> => {
    const words = plain(text)
    const changes = changedTo(words)
    const bases = A.dedupe([
      ...from,
      // Each change starts from the one before it, or from where the command began.
      ...A.flatMap(from, (base) => [
        ...A.scan(changes, base, (at, to) => path.resolve(at, to)),
        ...A.map(changes, (to) => path.resolve(base, to))
      ])
    ])
    const named = pipe(
      Str.split(words, /\s+/),
      A.flatMap((word) => (Str.includes("/")(word) ? eachOf(3)(word) : [])),
      A.flatMap(Str.split(between)),
      A.filter(Str.includes("/")),
      A.flatMap((word) => {
        const written = Str.replace(endOfSentence, "")(word)
        return path.isAbsolute(written) ? [path.resolve(written)] : A.map(bases, (base) => path.resolve(base, written))
      })
    )
    return [...A.drop(bases, from.length), ...named, ...spacedIn({ text: words, from: bases })]
  }

  return {
    /** The paths a text names, its words read from one folder. */
    inText: (written: { readonly text: string; readonly from: string }): ReadonlyArray<string> =>
      inText({ text: written.text, from: [written.from] }),
    /** The paths a tool's input names. The value of a key such as `path` is one, and other values may start in it. */
    inInput: ({ value, from }: { readonly value: unknown; readonly from: string }): ReadonlyArray<string> => {
      const given = givenIn(false)(value)
      const whole = pipe(
        A.filter(given, ({ text, isPath }) => isPath || /^(?:~|\/)[^\n]*$/.test(text)),
        A.map(({ text }) => path.resolve(from, Str.replace(/^(?:~|\$HOME|\$\{HOME\})(?=\/|$)/, home)(text)))
      )
      const bases = A.dedupe([from, ...whole])
      return [...whole, ...A.flatMap(given, ({ text }) => inText({ text, from: bases }))]
    }
  }
}
