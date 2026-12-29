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
import * as O from "effect/Option"
import * as Order from "effect/Order"
import type * as Path from "effect/Path"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Regex from "effect/RegExp"
import * as Result from "effect/Result"
import * as Str from "effect/String"

/** The keys of a tool's input that hold what is written or asked, where a path is a word and not a file opened. */
const prose = HashSet.make(
  "body",
  "content",
  "description",
  "html",
  "markdown",
  "new_source",
  "new_str",
  "new_string",
  "old_str",
  "old_string",
  "plan",
  "summary",
  "text",
  "title"
)

/**
 * The keys that hold what another agent or a program is asked to do. A client's file named there may be opened by it, or
 * be named only to say that it is not to be touched.
 */
const request = HashSet.make("goal", "instructions", "message", "prompt", "script")

/** A text of a tool's input, and what its key says of it. */
interface Given {
  readonly text: string
  /** Whether it is one path from end to end. */
  readonly isPath: boolean
  /** Whether it is one of a list. */
  readonly isListed: boolean
  /** Whether it asks another agent or a program for something. */
  readonly isRequest: boolean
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
          HashSet.has(prose, name)
            ? []
            : givenIn({
                ...key,
                isPath: pathKey.test(name),
                isRequest: key.isRequest || HashSet.has(request, name)
              })(value)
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
/** The one of those that means the repository, which can be any folder around the one it runs in. */
const topWritten = "--show-toplevel"
const variable = /\$\{[^{}]*\}|\$\w+|\$\([^()]*\)/g

/** What stands for a part of a name that is not known. */
const isOpen = /[$*?]/
const lettersIn = (written: string): number => Str.replace(/[^\p{L}\p{N}]+/gu, "")(written).length
/**
 * Whether a part of a path spells out nothing of a name, as `*`, `.*`, `?` and a variable do. It can be any folder there
 * is, as in a search, so it shows nothing about one.
 */
const isAnything = (written: string): boolean => isOpen.test(written) && lettersIn(written) === 0
/**
 * A package's name with its scope, as `@acme/site` is. It is a word of a program and no folder. A longer one with a
 * file's ending behind `=`, as in `body=@acme/site/a.md`, is how a program is given a file.
 */
const scopedPackage = /(?<![^\s"'`(=:,[{])(?!(?<==)@[\w.-]+\/[\w./-]+\/[\w-]+\.\w)@[\w.-]+\/[\w./-]+/g
/** `'s` behind a name, as in "acme's folder". Before a slash it is a part of the name. */
const possessive = /(?<=[\p{L}\p{N}]["'`”]?)['’]s(?![\p{L}\p{N}/])/gu
const beginsWithLetters = /^[^$*?]*[\p{L}\p{N}]/u

const oneOfSeveral = /^(.*)\{([^{}]*,[^{}]*)\}(.*)$/
/** What ends a word. `:-` stands before the value that a variable has by default. */
const between = /(?::-|[\s=:,;|&<>(){}[\]@*?$#!\\“”‘’«»…—])+/
/** What ends a word whose wildcards and variables are still looked at. */
const aroundPattern = /[=:,;|&<>(){}[\]@#!\\“”‘’«»…—]+/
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

/**
 * Each text once.
 *
 * **Details**
 *
 * A command can hold thousands of words and a session can open thousands of files, too many to compare each with every
 * other.
 *
 * @category combinators
 */
export const distinct = (texts: ReadonlyArray<string>): ReadonlyArray<string> =>
  A.fromIterable(HashSet.fromIterable(texts))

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

/** What a text names, and whether a path in it does what `isUnclear` says, and not a word alone. */
interface Read extends Named {
  readonly isPathUnclear: boolean
}

/**
 * Make the reader of the paths that texts name.
 *
 * **Details**
 *
 * `folders` are all the listed folders and shared tools, as the list writes them, and `clients` those of them that are a
 * client's. `isListed` tells whether the list says anything about a path, and `isClients` whether it says that it is a
 * client's. What it says of a path that is written out from the root stands, so such a path is never unclear.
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
  readonly isClients: (path: string) => boolean
}) => {
  const { path, home, isListed, isClients } = input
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
      /** The name with more of a name behind it: `acme` in `"~/clients/acme two"` or in `~/clients/acme\ two`. */
      goesOn: folder.isStarred
        ? O.none<globalThis.RegExp>()
        : O.some(
            new globalThis.RegExp(
              `["'][^"'\\s]*${Regex.escape(lastOf(folder))} [\\p{L}\\p{N}]|${Regex.escape(lastOf(folder))}\\\\+ `,
              "u"
            )
          ),
      withParent: end(`${path.basename(parent)} ${lastOf(folder)}`),
      /** The folder around it with a name behind it that is not known: `clients/$name`, or `clients/{name}` in Python. */
      leftOpen: new globalThis.RegExp(`(?<![\\p{L}\\p{N}._-])${Regex.escape(path.basename(parent))}/[$*?{]`, "u")
    }
  })

  /**
   * The names with a space of the folders around a client's. A text cut into words does not hold them, so one that names
   * such a folder may go on to the client's in a way that is not seen.
   */
  const spacedAround = pipe(
    A.flatMap(clients, ({ segments }) => A.dropRight(segments, 1)),
    A.filter((name) => between.test(name)),
    A.dedupe
  )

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
      Str.replace(/(^|[\s=:([{,<>|;&@“‘«—])~(?=[/\s;&|)”’»]|$)/g, `$1${home}`),
      // A change to no folder is one to the home folder.
      Str.replace(/(^|[\n;&|(])([ \t]*)cd(?=[ \t]*(?:$|[\n;&|)]))/g, `$1$2cd ${home}`),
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

  /**
   * The paths into a listed folder with a space that a text names, the longest folder at each place, and whether the
   * name ends there. Where it may go on, it can be another folder's.
   */
  const spacedIn = ({
    text,
    from: bases,
    given
  }: Written & { readonly given: string }): ReadonlyArray<{ readonly at: string; readonly isEnd: boolean }> => {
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
      ({ name, folder }) => `(${Regex.escape(name)})${folder.isStarred ? "" : "(?=/|[.,:;!?)”’»…—]*(?:\\s|$))"}`
    )
    const pattern = new globalThis.RegExp(`(?:^|[\\s=:,;|&<>(){}[\\]@“‘«—])(?:${A.join(each, "|")})(\\S*)`, "g")
    return A.flatMap(matches(pattern)(text), (groups) => {
      const after = Str.replace(endOfSentence, "")(`${groups[names.length] ?? ""}`)
      return pipe(
        A.zip(names, groups),
        A.flatMap(([{ name, folder }, found]) => {
          const rest = folder.isStarred || Str.startsWith("/")(after) ? after : ""
          // A name alone, with no folder around it or file in it, may be any word.
          return P.isString(found) && Str.includes("/")(`${name}${rest}`)
            ? [
                {
                  at: path.resolve(`${folder.listed}${rest}`),
                  isEnd: Str.isNonEmpty(rest) || isEnded(folder)(given)
                }
              ]
            : []
        })
      )
    })
  }

  /**
   * Whether one part of a path can stand for a folder's name. With a wildcard or a variable in it, it has to spell out
   * `least` letters of the name.
   */
  const canBe = (input: {
    readonly written: string
    readonly name: string
    readonly isBeginning: boolean
    readonly least: number
  }): boolean => {
    const { written, name, isBeginning, least } = input
    if (!isOpen.test(written)) return isBeginning ? Str.startsWith(name)(written) : written === name
    if (isAnything(written)) return false
    const fits = (pattern: string) =>
      lettersIn(pattern) >= least &&
      new globalThis.RegExp(
        `^${A.join(
          A.map(A.fromIterable(pattern), (mark) =>
            mark === "?" ? "." : isOpen.test(mark) ? ".*" : Regex.escape(mark)
          ),
          ""
        )}$`,
        "u"
      ).test(name)
    // A name that goes on can go on as the pattern does, so it is enough that a beginning of the pattern fits.
    return isBeginning
      ? A.some(A.makeBy(written.length, Num.increment), (length) => fits(Str.takeLeft(length)(written)))
      : fits(written)
  }

  /**
   * Whether names can be the end of a path to a client's folder, or lead on into it. What stands before them is not
   * known, so the first has to spell out two letters, and the beginning of a name is told by how a word begins.
   */
  const canEndIn =
    ({ segments, isStarred }: (typeof clients)[number]) =>
    (names: ReadonlyArray<string>): boolean =>
      A.some(A.makeBy(Math.min(names.length, segments.length - 1), Num.increment), (length) => {
        const isTold = !isStarred || beginsWithLetters.test(`${names[length - 1]}`)
        return (
          isTold &&
          A.every(A.zip(A.take(names, length), A.takeRight(segments, length)), ([written, name], at) =>
            canBe({ written, name, isBeginning: isStarred && at === length - 1, least: at === 0 ? 2 : 1 })
          )
        )
      })

  /** Whether a word with a wildcard or a variable can stand for a path into a client's folder. */
  const canBeClient =
    (bases: ReadonlyArray<string>) =>
    (word: string): boolean => {
      const segmentsOf = (at: string) => Str.split(path.sep)(at)
      const own = A.filter(segmentsOf(word), (one) => one !== "..")
      const each = path.isAbsolute(word)
        ? [segmentsOf(path.resolve(word))]
        : A.map(bases, (base) => segmentsOf(path.resolve(base, word)))
      /** The names that stand right behind a part that can be any folder, those around a client's too. */
      const behind = pipe(
        A.map(own, (part, at) => (isAnything(part) ? A.drop(own, at + 1) : [])),
        A.filter(A.isReadonlyArrayNonEmpty)
      )
      const isPath = Str.includes("/")(word)
      const isName = isPath || beginsWithLetters.test(word)
      // A word alone is often a pattern for text, as `s?` is, and no file's name.
      const least = isPath ? 1 : 2
      return A.some(clients, (client) => {
        const { segments, isStarred } = client
        const last = segments.length - 1
        return (
          A.some(behind, canEndIn(client)) ||
          // A pattern for a file's name, as `*.md`, says nothing about how a folder's name begins.
          ((isName || !isStarred) &&
            A.some(
              each,
              (written) =>
                written.length > last &&
                // Where every name down to the client's is written out, the path is resolved and the list tells whose
                // it is.
                A.some(A.take(written, last + 1), (part) => isOpen.test(part)) &&
                A.every(segments, (name, at) =>
                  canBe({ written: `${written[at]}`, name, isBeginning: isStarred && at === last, least })
                )
            ))
        )
      })
    }

  /** The folders around the clients' ones. A pattern given beside one of them can be searched for in it. */
  const aroundClients = HashSet.fromIterable(
    A.flatMap(clients, ({ segments }) =>
      A.map(
        A.makeBy(segments.length - 1, (at) => A.join(A.take(segments, at + 1), path.sep)),
        (folder) => path.resolve(path.sep, folder)
      )
    )
  )

  /** Whether the bare words of a text may name a client's folder, by the folders named beside them. */
  const isWordUnclear = (input: {
    readonly text: string
    readonly near: ReadonlyArray<string>
    readonly isLost: boolean
  }): boolean => {
    const near = HashSet.fromIterable(input.near)
    // A path that the list already tells the owner of is clear, and an address on the web is no folder.
    const words = pipe(
      input.text,
      Str.replace(/\b[a-z][a-z+.-]*:\/\/\S+/gi, " "),
      Str.replace(scopedPackage, " "),
      Str.split(between),
      A.filter((word) => !(path.isAbsolute(word) && isListed(path.resolve(word)))),
      A.join(" "),
      inNames
    )
    return A.some(
      clients,
      ({ parent, name, withParent, leftOpen }) =>
        Str.includes(withParent)(words) ||
        (Str.includes(name)(words) && (input.isLost || HashSet.has(near, parent) || leftOpen.test(input.text)))
    )
  }

  /** Whether a pattern or a path with a variable may name a client's folder. */
  const isPatternUnclear = (input: {
    readonly text: string
    readonly bases: ReadonlyArray<string>
    /** The folders a command changed to that are not known, and the words that may start in one of them. */
    readonly lost: ReadonlyArray<string>
    readonly relative: ReadonlyArray<string>
  }): boolean => {
    // What stands in a substitution is looked at too, and so is the word that the substitution is a part of.
    const outer = Str.replace(variable, "$$")(Str.replace(variable, "$$")(input.text))
    const written = pipe(
      A.appendAll(Str.split(/\s+/)(input.text), outer === input.text ? [] : Str.split(/\s+/)(outer)),
      A.filter((word) => /[$*?[]/.test(word)),
      distinct
    )
    const inLost = A.flatMap(input.lost, (folder) =>
      A.map(
        A.appendAll(
          input.relative,
          A.filter(written, (word) => !path.isAbsolute(word))
        ),
        (word) => `${folder}/${word}`
      )
    )
    return pipe(
      distinct(A.appendAll(written, inLost)),
      A.flatMap(
        flow(
          Str.replace(variable, "$$"),
          Str.replace(/\[[^\]\s/]+\]/g, "?"),
          eachOf(256),
          A.flatMap(Str.split(aroundPattern))
        )
      ),
      A.filter((word) => /[$*?]/.test(word) && (Str.includes("/")(word) || /^[^$]*[*?]/.test(word))),
      distinct,
      A.some(canBeClient(input.bases))
    )
  }

  /** The folders around one, up to the home folder. */
  const aroundOf = (folder: string): ReadonlyArray<string> =>
    A.unfold(path.dirname(folder), (at) =>
      at === path.dirname(at) || !Str.startsWith(home)(at) ? O.none() : O.some([at, path.dirname(at)])
    )

  /** The listed clients' folders whose name goes on in a text: `acme two` is another folder than `acme`. */
  const goneOnIn = (text: string): ReadonlyArray<string> =>
    A.map(
      A.filter(
        clients,
        ({ goesOn, lastName }) => Str.includes(lastName)(text) && O.exists(goesOn, (pattern) => pattern.test(text))
      ),
      ({ listed }) => listed
    )

  /** The folders that the words of a text may start in, and the paths they name from there. */
  const placesIn = ({ words, text, from }: Written & { readonly words: string }) => {
    const changes = changedTo(words)
    const changed = A.flatMap(from, (base) => [
      // Each change starts from the one before it, or from where the command began.
      ...A.scan(changes, base, (at, to) => path.resolve(at, to)),
      ...A.map(changes, (to) => path.resolve(base, to))
    ])
    const bases = distinct([...from, ...changed])
    const named = distinct(Str.split(/\s+/)(words))
    const cut = pipe(
      A.filter(named, Str.includes("/")),
      A.flatMap(eachOf(256)),
      A.flatMap(Str.split(between)),
      A.filter(Str.includes("/")),
      A.map(Str.replace(endOfSentence, "")),
      distinct
    )
    const absolute = A.map(A.filter(cut, path.isAbsolute), (word) => path.resolve(word))
    const relative = A.filter(cut, (word) => !path.isAbsolute(word))
    const resolvedFrom = (several: ReadonlyArray<string>) =>
      A.flatMap(relative, (word) => A.map(several, (base) => path.resolve(base, word)))
    const resolved = resolvedFrom(bases)
    // The repository's own folder is this one or one around it, and nothing in the text tells which.
    const tops = Str.includes(topWritten)(text) ? distinct(A.flatMap(from, aroundOf)) : []
    const fromTops = resolvedFrom(tops)
    const above = A.contains(named, "..") ? A.map(bases, (base) => path.dirname(base)) : []
    return {
      bases,
      relative,
      fromTops,
      paths: [...(A.isReadonlyArrayEmpty(changes) ? [] : changed), ...absolute, ...resolved],
      near: [...bases, ...absolute, ...resolved, ...above, ...tops, ...fromTops],
      /** The folders it changed to that are not known. */
      lost: distinct(A.filter(changes, (to) => isOpen.test(to)))
    }
  }

  const readText = ({ text, from, isPath }: Written & { readonly isPath: boolean }): Read => {
    const words = plain(text)
    const { bases, relative, fromTops, near, lost, ...places } = placesIn({ words, text, from })
    // Where the key says that the text is one path, a longer name is another folder.
    const goneOn = isPath ? [] : goneOnIn(text)
    const [ended, unended] = A.partition(
      isPath ? [] : spacedIn({ text: words, from: bases, given: text }),
      ({ at, isEnd }) => (isEnd ? Result.succeed(at) : Result.fail(at))
    )
    const paths = distinct([...places.paths, ...ended])
    const isPathUnclear =
      A.some(paths, (at) => A.contains(goneOn, at)) ||
      A.some([...fromTops, ...unended], isClients) ||
      isPatternUnclear({
        text: words,
        bases: distinct([...bases, ...A.filter(near, (at) => HashSet.has(aroundClients, at))]),
        lost,
        relative
      })
    return {
      paths: A.filter(paths, (at) => !A.contains(goneOn, at)),
      isPathUnclear,
      isUnclear:
        isPathUnclear ||
        A.some(spacedAround, (name) => Str.includes(name)(words)) ||
        isWordUnclear({ text: words, near, isLost: A.isReadonlyArrayNonEmpty(lost) })
    }
  }

  /** What a text names, and what it names when the `'s` behind a name is none of the name's. */
  const inText = (written: Written & { readonly isPath: boolean }): Read => {
    const own = readText(written)
    const text = Str.replace(possessive, " ")(written.text)
    if (written.isPath || text === written.text) return own
    const other = readText({ text, from: written.from, isPath: false })
    return {
      paths: distinct(A.appendAll(own.paths, other.paths)),
      isPathUnclear: own.isPathUnclear || other.isPathUnclear,
      isUnclear: own.isUnclear || other.isUnclear
    }
  }

  return {
    /** What a text names, its words read from one folder. */
    inText: (written: { readonly text: string; readonly from: string }): Named =>
      inText({ text: written.text, from: [written.from], isPath: false }),
    /** What a tool's input names. The value of a key such as `path` is one, and other values may start in it. */
    inInput: ({ value, from }: { readonly value: unknown; readonly from: string }): Named => {
      const [asked, given] = A.partition(givenIn({ isPath: false, isListed: false, isRequest: false })(value), (one) =>
        one.isRequest ? Result.succeed(one) : Result.fail(one)
      )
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
        isUnclear:
          A.some(texts, (one) => one.isUnclear) ||
          A.some(asked, ({ text }) => {
            const read = inText({ text, from: bases, isPath: false })
            return read.isPathUnclear || A.some(read.paths, isClients)
          })
      }
    }
  }
}
