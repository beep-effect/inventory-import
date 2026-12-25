/**
 * The files and folders that a tool's input or a typed text names, however their paths are written: quoted, with a
 * space, from the home folder, from the folder a command changed to, or as one of several in braces.
 *
 * **Details**
 *
 * Two answers come back. A path that can be resolved is looked up in the list of owners, and it can place a thread. What
 * may name a client's folder in a way that nothing here can resolve, as a wildcard, a variable or a bare word does, only
 * says that it may.
 *
 * The one thing not to break: a client's folder is never passed over without a word. A name that is missed can put a
 * client's thread in the person's own store, and one that was none makes a thread wait to be sorted.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { flow, pipe } from "effect/Function"
import * as HashSet from "effect/HashSet"
import * as Num from "effect/Number"
import * as Order from "effect/Order"
import type * as Path from "effect/Path"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Regex from "effect/RegExp"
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

/** A text of a tool's input, whether its key says that it is one path from end to end, and whether it is one of a list. */
interface Given {
  readonly text: string
  readonly isPath: boolean
  readonly isListed: boolean
}
const pathKey = /path|dir|folder|cwd|root|file/i
/** One path with nothing in it that a shell or a program would read as more than a name. */
const oneClearPath = /^(?!.*\s[/~])[^"'`\\$*?{}[\]%:,;|&]*$/

/** The texts of a tool's input, wherever they stand in it, without its prose. */
const givenIn =
  (key: Omit<Given, "text">) =>
  (input: unknown): ReadonlyArray<Given> => {
    if (P.isString(input)) return [{ ...key, text: input, isPath: key.isPath && !Str.includes("\n")(input) }]
    if (A.isArray(input)) return A.flatMap(input, givenIn({ ...key, isListed: true }))
    return P.isObject(input)
      ? A.flatMap(R.toEntries(input), ([name, value]) =>
          HashSet.has(prose, name) ? [] : givenIn({ ...key, isPath: pathKey.test(name) })(value)
        )
      : []
  }

/** The groups of each place where a pattern is found. */
const matches =
  (pattern: globalThis.RegExp) =>
  (text: string): ReadonlyArray<ReadonlyArray<string | undefined>> =>
    A.map(A.fromIterable(Str.matchAll(pattern)(text)), ([, ...groups]) => groups)

/** A folder that a command changes to, or that it gives a program to work in. */
const changedTo = (text: string): ReadonlyArray<string> =>
  A.filter(
    A.flatten(matches(/(?:^|[\s;&|(])(?:cd|pushd|-C|--cwd|--directory|--prefix)[\s=]+([^\s;|&<>()]+)/g)(text)),
    P.isString
  )

/** What shells and programs write where the home folder or the folder they run in is meant. */
const homeWritten =
  /\$\{(?:process\.env\.HOME|(?:os\.)?homedir\(\))\}|\$\{HOME\}|\$HOME\b|process\.env\.HOME\b|os\.environ\[HOME\]|(?:os\.)?homedir\(\)|Path\.home\(\)/g
const hereWritten = /\$\{PWD\}|\$PWD\b|\$\(pwd\)|\$\(git rev-parse --show-toplevel\)|process\.cwd\(\)|Path\.cwd\(\)/g
const variable = /\$\{\w+\}|\$\w+|\$\([^()]*\)/g

const oneOfSeveral = /^(.*)\{([^{}]*,[^{}]*)\}(.*)$/
const between = /[\s=:,;|&<>(){}[\]@*?$#!\\]+/
/** What ends a word whose wildcards and variables are still looked at. */
const aroundPattern = /[=:,;|&<>(){}[\]@#!\\]+/
const endOfSentence = /(?<=[\p{L}\p{N}])[.,:;!?]+$/u

/** A word with braces as each word it stands for, at most as many as there is room for. The innermost pair goes first. */
const eachOf =
  (room: number) =>
  (word: string): ReadonlyArray<string> => {
    const [, before, inner, after] = Str.length(word) < 1000 ? (oneOfSeveral.exec(word) ?? []) : []
    const options = Str.split(",")(`${inner}`)
    return P.isString(before) && P.isString(after) && options.length <= room
      ? A.flatMap(options, (option) => eachOf(Math.floor(room / options.length))(`${before}${option}${after}`))
      : [word]
  }

/** Each text once. A command can hold thousands of words. */
const distinct = (texts: ReadonlyArray<string>): ReadonlyArray<string> => A.fromIterable(HashSet.fromIterable(texts))

/** A text as its names alone, one space around each, so a folder's name is found whole. */
const inNames = (text: string): string =>
  pipe(` ${Str.replace(/[^\p{L}\p{N}._-]+/gu, " ")(text)} `, Str.replace(/\.+(?= )/g, ""))

/** A text whose simple variables are written out, as `D=~/clients; ls $D/acme` is. One with two values stays as it is. */
const withValues = (text: string): string => {
  const given = pipe(
    matches(/(?:^|[\s;&(])([A-Za-z_]\w*)=([^\s;&|()]{1,500})/g)(text),
    A.flatMap(([name, value]) => (P.isString(name) && P.isString(value) ? [{ name, value }] : []))
  )
  if (A.isReadonlyArrayEmpty(given)) return text
  const values = A.flatMap(R.toEntries(A.groupBy(given, ({ name }) => name)), ([name, all]) => {
    const [value, ...others] = A.dedupe(A.map(all, (one) => one.value))
    // A dollar in a replacement would be read as a group, so it is written twice.
    return A.isReadonlyArrayEmpty(others) ? [{ name, value: Str.replaceAll("$", "$$$$")(`${value}`) }] : []
  })
  const written = (one: string) =>
    A.reduce(values, one, (rest, { name, value }) =>
      Str.replace(new globalThis.RegExp(`\\$\\{${name}\\}|\\$${name}\\b`, "g"), value)(rest)
    )
  // A value can hold another variable.
  return written(written(text))
}

/** A text with the marks that an address writes by their number, as `%20` is a space. */
const withMarks = (text: string): string =>
  A.reduce(distinct(A.flatMap(matches(/%([2-7][0-9a-f])/gi)(text), A.filter(P.isString))), text, (rest, code) =>
    Str.replaceAll(`%${code}`, String.fromCharCode(Number.parseInt(code, 16)))(rest)
  )

/** A listed folder as it is looked for: without its star, and without the quotes that a text loses too. */
interface Folder {
  readonly listed: string
  readonly written: string
  readonly isStarred: boolean
}
const quotes = /\\*["'`]/g
const asFolder = (folder: string): Folder => {
  const listed = Str.replace(/\*$/, "")(folder)
  return { listed, written: Str.replace(quotes, "")(listed), isStarred: listed !== folder }
}

/** A text, and the folders its words may start in. */
interface Written {
  readonly text: string
  readonly from: ReadonlyArray<string>
}

/**
 * What a text or a tool's input names
 *
 * @category models
 */
export interface Named {
  /** The paths that could be resolved. A word that is none may stand among them. */
  readonly paths: ReadonlyArray<string>
  /** Whether it may name a client's folder in a way that could not be resolved. */
  readonly isUnclear: boolean
}

/**
 * Make the reader of the paths that texts name.
 *
 * **Details**
 *
 * `folders` are all the listed folders and shared tools, as the list writes them, and `clients` those of them that are a
 * client's. `isListed` tells whether the list says anything about a path. What it says stands, so such a path is never
 * unclear.
 *
 * @see {@link Named} for its two answers
 * @category constructors
 */
export const makeWrittenPaths = (input: {
  readonly path: Path.Path
  readonly home: string
  readonly folders: ReadonlyArray<string>
  readonly clients: ReadonlyArray<string>
  readonly isListed: (path: string) => boolean
}) => {
  const { path, home, isListed } = input
  /** The folders whose name holds a space or another mark that ends a word. A text cut into words does not hold them. */
  const spaced = pipe(
    A.map(input.folders, asFolder),
    A.filter(({ written, listed }) => between.test(written) || written !== listed)
  )
  const lastOf = (folder: Folder) => path.basename(folder.written)
  const clients = A.map(A.map(input.clients, asFolder), (folder) => {
    const parent = path.dirname(folder.written)
    const end = (name: string) => (folder.isStarred ? Str.trimEnd(inNames(name)) : inNames(name))
    return {
      ...folder,
      parent,
      segments: Str.split(path.sep)(folder.written),
      lastName: lastOf(folder),
      name: end(lastOf(folder)),
      withParent: end(`${path.basename(parent)} ${lastOf(folder)}`)
    }
  })

  /** A text without its quotes, its escapes and the ways to write the home folder and the folder it runs in. */
  const plain = (text: string): string =>
    pipe(
      text,
      Str.replace(quotes, ""),
      Str.replace(/\\[nrt]/g, " "),
      Str.replace(/\\([^\p{L}\p{N}])/gu, "$1"),
      withMarks,
      Str.replace(/file:\/\//g, " "),
      withValues,
      Str.replace(homeWritten, ` ${home}`),
      Str.replace(/\$\{USER\}|\$USER\b/g, path.basename(home)),
      Str.replace(hereWritten, "."),
      Str.replace(/(^|[\s=:([{,<>|;&@])~(?=\/|\s|$)/g, `$1${home}`),
      // The parts of `home / "clients" / "acme"` and of `home + "/clients"` are one path.
      Str.replace(/\s+\/\s+(?=[\p{L}\p{N}._])/gu, "/"),
      Str.replace(/\s*\+\s*(?=\/)/g, ""),
      // A flag with its value right behind it, as in `-v/home/x`.
      Str.replace(/(^|\s)-{1,2}[A-Za-z]+(?=\/)/g, "$1")
    )

  /**
   * Whether a folder's name ends in a text as it was given: at a quote, at the text's end, or at a space that is not
   * escaped as the ones in the name are. Without its quotes, `My Client` and `My Client Two` begin alike.
   */
  const isEnded = (folder: Folder) => {
    const nameWith = (escapes: string) =>
      A.join(
        A.map(A.fromIterable(path.basename(folder.listed)), (mark) =>
          /[\p{L}\p{N}]/u.test(mark) ? mark : `${escapes}${Regex.escape(mark)}`
        ),
        ""
      )
    const pattern = new globalThis.RegExp(`${nameWith("\\\\*")}(?:\\\\*["'\`]|\\s*$)|${nameWith("\\\\+")}\\s`, "u")
    return (given: string): boolean => pattern.test(given)
  }

  /** The paths into a listed folder with a space that a text names, the longest folder at each place. */
  const spacedIn = ({ text, from: bases, given }: Written & { readonly given: string }): ReadonlyArray<string> => {
    const near = A.filter(spaced, (folder) => Str.includes(lastOf(folder))(text))
    if (A.isReadonlyArrayEmpty(near)) return []
    const names = pipe(
      A.flatMap(near, (folder) =>
        A.map([folder.written, ...A.map(bases, (base) => path.relative(base, folder.written))], (name) => ({
          name,
          folder
        }))
      ),
      A.filter(({ name }) => Str.isNonEmpty(name)),
      A.sort(Order.flip(Order.mapInput(Num.Order, ({ name }: { readonly name: string }) => name.length)))
    )
    const each = A.map(
      names,
      ({ name, folder }) => `(${Regex.escape(name)})${folder.isStarred ? "" : "(?=/|[.,:;!?)]*(?:\\s|$))"}`
    )
    const pattern = new globalThis.RegExp(`(?:^|[\\s=:,;|&<>(){}[\\]@])(?:${A.join(each, "|")})(\\S*)`, "g")
    return A.flatMap(matches(pattern)(text), (groups) => {
      const after = Str.replace(endOfSentence, "")(`${groups[names.length] ?? ""}`)
      return pipe(
        A.zip(names, groups),
        A.flatMap(([{ name, folder }, found]) => {
          const rest = folder.isStarred || Str.startsWith("/")(after) ? after : ""
          // A name alone, with no folder around it or file in it, may be any word.
          return P.isString(found) &&
            Str.includes("/")(`${name}${rest}`) &&
            (Str.isNonEmpty(rest) || isEnded(folder)(given))
            ? [path.resolve(`${folder.listed}${rest}`)]
            : []
        })
      )
    })
  }

  /** Whether one part of a path, written with a wildcard or a variable, can stand for a folder's name. */
  const canBe = (input: {
    readonly written: string
    readonly name: string
    readonly isBeginning: boolean
  }): boolean => {
    const { written, name, isBeginning } = input
    const [start] = Str.split(/[$*?]/)(written)
    if (start === written) return isBeginning ? Str.startsWith(name)(written) : written === name
    // A star alone names every folder there is, as a search does, and shows nothing about one.
    if (/^\*+$/.test(written)) return false
    if (isBeginning) return Str.startsWith(start)(name) || Str.startsWith(name)(start)
    const each = A.map(Str.split(/[$*?]+/)(written), (part) => Regex.escape(part))
    return new globalThis.RegExp(`^${A.join(each, ".*")}$`, "u").test(name)
  }

  /** Whether a word with a wildcard or a variable can stand for a path into a client's folder. */
  const canBeClient =
    (bases: ReadonlyArray<string>) =>
    (word: string): boolean => {
      const segmentsOf = (at: string) => Str.split(path.sep)(at)
      const [first, second] = segmentsOf(word)
      const each = path.isAbsolute(word)
        ? [segmentsOf(path.resolve(word))]
        : A.map(bases, (base) => segmentsOf(path.resolve(base, word)))
      return A.some(clients, ({ segments, isStarred, lastName }) => {
        const last = segments.length - 1
        return (
          // A variable at the beginning may hold any folder, the one around a client's too.
          (first === "$" && P.isString(second) && canBe({ written: second, name: lastName, isBeginning: isStarred })) ||
          A.some(
            each,
            (written) =>
              written.length > last &&
              A.every(segments, (name, at) =>
                canBe({ written: `${written[at]}`, name, isBeginning: isStarred && at === last })
              )
          )
        )
      })
    }

  /** Whether a text may name a client's folder in a way that was not resolved. */
  const isUnclear = (input: {
    readonly text: string
    readonly bases: ReadonlyArray<string>
    readonly near: ReadonlyArray<string>
  }): boolean => {
    const near = HashSet.fromIterable(input.near)
    // A path that the list already tells the owner of is clear, and an address on the web is no folder.
    const words = pipe(
      input.text,
      Str.replace(/\b[a-z][a-z+.-]*:\/\/\S+/gi, " "),
      Str.split(between),
      A.filter((word) => !(path.isAbsolute(word) && isListed(path.resolve(word)))),
      A.join(" "),
      inNames
    )
    const open = pipe(
      Str.split(/\s+/)(input.text),
      A.filter((word) => /[$*?[]/.test(word)),
      distinct,
      A.flatMap(
        flow(
          Str.replace(variable, "$$"),
          Str.replace(/\[[^\]\s/]+\]/g, "?"),
          eachOf(256),
          A.flatMap(Str.split(aroundPattern))
        )
      ),
      A.filter((word) => /[$*?]/.test(word) && (Str.includes("/")(word) || /^[^$*?].*[*?]/.test(word)))
    )
    return (
      A.some(
        clients,
        ({ parent, name, withParent }) =>
          Str.includes(withParent)(words) || (HashSet.has(near, parent) && Str.includes(name)(words))
      ) || A.some(open, canBeClient(input.bases))
    )
  }

  const inText = ({ text, from, isPath }: Written & { readonly isPath: boolean }): Named => {
    const words = plain(text)
    const changes = changedTo(words)
    const changed = A.flatMap(from, (base) => [
      // Each change starts from the one before it, or from where the command began.
      ...A.scan(changes, base, (at, to) => path.resolve(at, to)),
      ...A.map(changes, (to) => path.resolve(base, to))
    ])
    const bases = distinct([...from, ...changed])
    const cut = pipe(
      Str.split(/\s+/)(words),
      A.filter(Str.includes("/")),
      distinct,
      A.flatMap(eachOf(256)),
      A.flatMap(Str.split(between)),
      A.filter(Str.includes("/")),
      A.map(Str.replace(endOfSentence, "")),
      distinct
    )
    const absolute = A.map(A.filter(cut, path.isAbsolute), (word) => path.resolve(word))
    const relative = A.filter(cut, (word) => !path.isAbsolute(word))
    return {
      paths: distinct([
        ...(A.isReadonlyArrayEmpty(changes) ? [] : changed),
        ...absolute,
        ...A.flatMap(relative, (word) => A.map(bases, (base) => path.resolve(base, word))),
        // Where the key says that the text is one path, a longer name is another folder.
        ...(isPath ? [] : spacedIn({ text: words, from: bases, given: text }))
      ]),
      isUnclear: isUnclear({ text: words, bases, near: [...bases, ...absolute] })
    }
  }

  return {
    /** What a text names, its words read from one folder. */
    inText: (written: { readonly text: string; readonly from: string }): Named =>
      inText({ text: written.text, from: [written.from], isPath: false }),
    /** What a tool's input names. The value of a key such as `path` is one, and other values may start in it. */
    inInput: ({ value, from }: { readonly value: unknown; readonly from: string }): Named => {
      const given = givenIn({ isPath: false, isListed: false })(value)
      const wholeFrom = (base: string) => (one: Given) =>
        path.resolve(base, Str.replace(/^(?:~|\$HOME|\$\{HOME\})(?=\/|$)/, home)(one.text))
      const wholes = A.filter(given, ({ isPath }) => isPath)
      // One of a list is a file beside the others, not a folder that they start in.
      const bases = distinct([
        from,
        ...A.map(
          A.filter(wholes, (one) => !one.isListed),
          wholeFrom(from)
        )
      ])
      const texts = A.map(
        A.filter(given, ({ text, isPath }) => !isPath || !oneClearPath.test(text)),
        ({ text, isPath }) => inText({ text, from: bases, isPath })
      )
      return {
        paths: distinct([
          ...A.flatMap(bases, (base) => A.map(wholes, wholeFrom(base))),
          ...A.flatMap(texts, ({ paths }) => paths)
        ]),
        isUnclear: A.some(texts, (one) => one.isUnclear)
      }
    }
  }
}
