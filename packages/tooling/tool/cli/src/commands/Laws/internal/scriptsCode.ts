/**
 * What the commands-only law (`Scripts.check.ts`) reads in one file, each as a pure reader over a path or a text:
 * whether a path names a script file, which lines of a `package.json` run a file or inline code through an
 * interpreter, and which steps of a workflow hold inline script.
 *
 * **Details**
 *
 * A workflow is read line by line, not parsed: no YAML parser is a dependency of this package (`yaml` is one of its
 * tests' only). A key is `name:` at the start of a line (after a list's `- `), and a block scalar (`|` or `>`, with
 * any indicator after it) holds every line below it that is blank or indented deeper than its key, so a `run:` in a
 * script's text is not read as a key. What a line reader cannot see: a step written as a flow mapping
 * (`- { run: … }`), a quoted key (`"run":`), an anchor or alias that copies a step (`*steps`, `<<:`), a `run:` whose
 * value is an expression (`${{ … }}`) that becomes script at run time, a step's `shell:` set to an interpreter
 * (`shell: python`) whose short `run:` is then inline Python or JavaScript, and a composite action or reusable
 * workflow kept anywhere but the repository's workflows folder.
 *
 * A `package.json` line is split into commands at `&&`, `||`, `;` and `|`, without regard to quotes: a quoted `;` in
 * an inline program splits it, and its first command is still the interpreter, so nothing refused passes. Each
 * command's leading `NAME=value` settings and an `env` before them are passed over, and a path's folders are dropped
 * from its first word (`vite` run from the install's `.bin` folder is `vite`). What it does not refuse: an interpreter it does not
 * name (`deno`, `tsx`, `ts-node`, `perl`), `bunx` or `bun x` running a package's binary, and a command started
 * through another (`xargs node`, `sh`'s `exec` in a file it runs).
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Iterable from "effect/Iterable"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"
import * as Str from "effect/String"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "../../../internal/identity.ts"
import { KeptScript } from "../../RootScripts/RootScripts.schema.ts"

/**
 * What kind of place runs a script instead of a command
 *
 * **Details**
 *
 * The kinds of place the law refuses: a file by its name, a file in a `scripts` folder, a `package.json` line, and
 * three kinds of step in a workflow.
 *
 * @see {@link ScriptsKind.Encoded} for the input alternatives including `"ScriptFile"` and `"ScriptsFolder"`
 * @see {@link ScriptFile} for the rule that recognizes a script by its filename
 * @category models
 */
export const ScriptsKind = LiteralKit([
  "ScriptFile",
  "ScriptsFolder",
  "PackageScript",
  "GitHubScript",
  "InlineEval",
  "LongRun",
  "RootScript"
]).pipe($I.annotate("ScriptsKind", { description: "What kind of place runs a script instead of a command" }))

export type ScriptsKind = typeof ScriptsKind.Type

export declare namespace ScriptsKind {
  /**
   * The encoded form accepted by the `ScriptsKind` schema.
   *
   * @see {@link ScriptsKind} for the schema that distinguishes the cases including `"ScriptFile"` and `"ScriptsFolder"`
   * @category models
   */
  export type Encoded =
    | "ScriptFile"
    | "ScriptsFolder"
    | "PackageScript"
    | "GitHubScript"
    | "InlineEval"
    | "LongRun"
    | "RootScript"
}

/**
 * A program for an interpreter, or a type file written for one
 *
 * **Details**
 *
 * A script file, by its ending: a program for an interpreter, or a type file written for one.
 *
 * **Example** (Accepting an `.mjs` program)
 *
 * ```ts
 * import * as S from "effect/Schema"
 * import { ScriptFile } from "./scriptsCode.ts"
 *
 * S.is(ScriptFile)("tools/x.mjs") // => true
 * ```
 *
 * @see {@link ScriptFile.Encoded} for the script file supplied as a string
 * @category models
 */
export const ScriptFile = S.String.check(
  S.isPattern(/\.(mjs|cjs|js|sh|bash|zsh|py)$|\.d\.(mts|cts)$/, { expected: "a script file, by its ending" })
).pipe(
  $I.annotate("ScriptFile", { description: "A program for an interpreter, or a type file written for one" }),
  withStatics((schema) => ({
    is: S.is(schema)
  }))
)

export type ScriptFile = typeof ScriptFile.Type

export declare namespace ScriptFile {
  /**
   * The encoded value of `ScriptFile`, written out.
   *
   * @see {@link ScriptFile} for the schema that checks the script file supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * The folder name that makes every file in it a script's.
 *
 * @category constants
 */
export const scriptsFolderName = "scripts"

/**
 * What kind of script file a path from the root names, if any: its ending first, then a `scripts` folder on its way.
 *
 * **Example** (Detecting a scripts directory from a config path)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { scriptFileKind } from "./scriptsCode.ts"
 *
 * scriptFileKind("packages/x/scripts/tsconfig.json") // => O.some("ScriptsFolder")
 * ```
 *
 * @category getters
 */
export const scriptFileKind = (path: string): O.Option<ScriptsKind> => {
  if (ScriptFile.is(path)) return O.some(ScriptsKind.Enum.ScriptFile)
  return A.contains(Str.split("/")(path), scriptsFolderName) ? O.some(ScriptsKind.Enum.ScriptsFolder) : O.none()
}

/** The interpreters a `package.json` line may not start a command with. */
const interpreters: ReadonlyArray<string> = ["node", "bash", "sh", "zsh", "python", "python3"]

/** Flags of `bun` that run the code that follows them. */
const evalFlags: ReadonlyArray<string> = ["-e", "--eval", "-p", "--print"]

/** Flags of `bun` that take the next word as their value. */
const valueFlags: ReadonlyArray<string> = [
  "--cwd",
  "--filter",
  "-F",
  "--config",
  "-c",
  "--env-file",
  "--preload",
  "-r",
  "--tsconfig-override"
]

/** A file `bun` would run itself. */
const codeEnding = /\.(ts|mts|cts|tsx|js|mjs|cjs|jsx)$/

/** The one file `bun` may run: a CLI's entry. */
const isEntry = (word: string): boolean => O.getOrElse(A.last(Str.split("/")(word)), () => word) === "bin.main.ts"

/** A setting before a command (`NAME=value`). */
const isSetting = (word: string): boolean => /^[A-Za-z_][A-Za-z0-9_]*=/.test(word)

/** How far the reader of a `bun` command moves past a flag, a flag's value or the first `run`: none at what it runs. */
const skipOf = ({
  word,
  ranSubcommand
}: {
  readonly word: string
  readonly ranSubcommand: boolean
}): O.Option<number> => {
  if (A.contains(valueFlags, word)) return O.some(2)
  if (Str.startsWith("-")(word)) return O.some(1)
  // `bun run <file>` runs the file as `bun <file>` does; `bun run <name>` runs a line of a package.json.
  return word === "run" && !ranSubcommand ? O.some(1) : O.none()
}

/** What a `bun` command's words after `bun` run: a file that is no entry, or inline code, or neither. */
const bunRuns = (words: ReadonlyArray<string>): O.Option<string> => bunRunsFrom({ words, at: 0, ranSubcommand: false })

/** What a `bun` command runs, read from the word at `at` on, after the first `run` when `ranSubcommand` is set. */
const bunRunsFrom = ({
  words,
  at,
  ranSubcommand
}: {
  readonly words: ReadonlyArray<string>
  readonly at: number
  readonly ranSubcommand: boolean
}): O.Option<string> => {
  if (at >= words.length) return O.none()
  const word = O.getOrElse(A.get(words, at), () => "")
  if (A.contains(evalFlags, word)) return O.some(`bun ${word}`)
  const skip = skipOf({ word, ranSubcommand })
  if (O.isNone(skip)) return codeEnding.test(word) && !isEntry(word) ? O.some(`bun on ${word}`) : O.none()
  return bunRunsFrom({ words, at: at + skip.value, ranSubcommand: ranSubcommand || word === "run" })
}

/** What one command of a line runs through an interpreter, in words, if anything. */
const commandRuns = (command: string): O.Option<string> => {
  const words = A.filter(Str.split(/\s+/)(Str.trim(Str.replace(/^\(+/, "")(Str.trim(command)))), Str.isNonEmpty)
  const rest = A.dropWhile(words, (word) => isSetting(word) || word === "env")
  return O.flatMap(A.head(rest), (first) => {
    const name = O.getOrElse(A.last(Str.split("/")(first)), () => first)
    if (A.contains(interpreters, name)) return O.some(name)
    return name === "bun" ? bunRuns(A.drop(rest, 1)) : O.none()
  })
}

/**
 * What a `package.json` line runs through an interpreter, in words (`node`, `bun -e`, `bun on a.ts`), if
 * anything: the first of its commands that does.
 *
 * **Example** (Detecting a Node command after a build)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { lineRuns } from "./scriptsCode.ts"
 *
 * lineRuns("vite build && node scripts/check.mjs") // => O.some("node")
 * ```
 *
 * @category getters
 */
export const lineRuns = (line: string): O.Option<string> =>
  A.findFirst(Str.split(/&&|\|\||;|\|/)(line), (command) => commandRuns(command))

/** A `package.json` as far as the law reads it: its scripts, each a name and the line it runs. */
const Manifest = S.fromJsonString(
  S.Struct({
    scripts: S.Record(S.String, S.Unknown).pipe(
      S.decodeTo(S.Record(S.String, S.String), {
        decode: SchemaGetter.transform((scripts: R.ReadonlyRecord<string, unknown>) => R.filter(scripts, P.isString)),
        encode: SchemaGetter.transform((scripts: R.ReadonlyRecord<string, string>) => scripts)
      }),
      S.withDecodingDefaultKey(Effect.succeed({})),
      S.annotateKey({
        description: "The package's scripts, name to command; a value that is not a command is left out"
      })
    )
  }).pipe($I.annotate("ScriptsManifest", { description: "The scripts of a package.json" }))
).pipe(
  withStatics((schema) => ({
    decodeOption: S.decodeOption(schema)
  }))
)

/**
 * One refused line of a `package.json`: its line in the file, its name and what it runs.
 *
 * @category models
 */
export interface ScriptLine {
  readonly line: number
  readonly name: string
  readonly runs: string
}

/** The line of a `package.json` a script's name is on, from 1; the scripts block's own line when it is not found. */
const scriptLineOf = (text: string) => {
  const lines = Str.split("\n")(text)
  const block = O.getOrElse(
    A.findFirstIndex(lines, (line) => /^\s*"scripts"\s*:/.test(line)),
    () => 0
  )
  return (name: string): number =>
    A.findFirstIndex(A.drop(lines, block), (line) => Str.startsWith(`"${name}"`)(Str.trimStart(line))).pipe(
      O.map((index) => block + index + 1),
      O.getOrElse(() => block + 1)
    )
}

/**
 * Each line of a `package.json`'s scripts that runs a file or inline code through an interpreter, with the line of
 * the file it is on; none for a file that is not JSON (`O.none()`).
 *
 * **Example** (Locating an inline Node script in a manifest)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { scriptLines } from "./scriptsCode.ts"
 *
 * scriptLines('{"scripts":{"a":"node -e 1"}}') // => O.some([{ line: 1, name: "a", runs: "node" }])
 * ```
 *
 * @category getters
 */
export const scriptLines = (text: string): O.Option<ReadonlyArray<ScriptLine>> =>
  O.map(Manifest.decodeOption(text), (manifest) => {
    const lineOf = scriptLineOf(text)
    return A.filterMap(R.toEntries(manifest.scripts), ([name, value]) =>
      O.match(lineRuns(value), {
        onNone: () => Result.failVoid,
        onSome: (runs) => Result.succeed<ScriptLine>({ line: lineOf(name), name, runs })
      })
    )
  })

/**
 * The names of a `package.json`'s scripts; none for a file that is not JSON (`O.none()`).
 *
 * **Example** (Reading the script names from a manifest)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { scriptNames } from "./scriptsCode.ts"
 *
 * scriptNames('{"scripts":{"check":"x"}}') // => O.some(["check"])
 * ```
 *
 * @category getters
 */
export const scriptNames = (text: string): O.Option<ReadonlyArray<string>> =>
  O.map(Manifest.decodeOption(text), (manifest) => R.keys(manifest.scripts))

/**
 * One name of the root `package.json` that is not on the closed list: its line in the file and its name.
 *
 * @category models
 */
export interface ExtraScript {
  readonly line: number
  readonly name: string
}

/**
 * Each script of the root `package.json` whose name is not one of `KeptScript`'s, with the line it is on; none for a
 * file that is not JSON (`O.none()`).
 *
 * **Example** (Finding an extra script on the root package)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { extraRootScripts } from "./scriptsCode.ts"
 *
 * extraRootScripts('{"scripts":{"check":"x","docs:check":"y"}}') // => O.some([{ line: 1, name: "docs:check" }])
 * ```
 *
 * @category getters
 */
export const extraRootScripts = (text: string): O.Option<ReadonlyArray<ExtraScript>> =>
  O.map(Manifest.decodeOption(text), (manifest) => {
    const lineOf = scriptLineOf(text)
    return A.filterMap(R.keys(manifest.scripts), (name) =>
      KeptScript.is(name) ? Result.failVoid : Result.succeed<ExtraScript>({ line: lineOf(name), name })
    )
  })

/**
 * One step of a workflow that holds inline script: the line it starts on, and its kind.
 *
 * @category models
 */
export interface WorkflowPlace {
  readonly line: number
  readonly kind: ScriptsKind
}

/**
 * How many lines of shell a `run:` block may hold, blank lines and comments not counted.
 *
 * @category constants
 */
export const runLinesAllowed = 5

/** Inline code handed to an interpreter on its command line. */
const inlineEval = /(^|[\s;&|(])(node|bun)\s+(-e|--eval|-p|--print)(\s|['"]|$)|(^|[\s;&|(])python3?\s+-c(\s|['"]|$)/

/** A key at the start of a line, after a list's `- `: its indent, its name and what follows it. */
const keyLine = /^(\s*)(-\s+)?([A-Za-z0-9_-]+):(?:\s+(.*))?$/

/** A block scalar's header: `|` or `>`, any indicators, and a comment. */
const blockHeader = /^[|>][-+0-9]*\s*(#.*)?$/

/** The spaces a line starts with. */
const indentOf = (line: string): number => line.length - Str.trimStart(line).length

/** Whether a line holds nothing but spaces or a comment. */
const isBlankOrComment = (line: string): boolean => {
  const trimmed = Str.trim(line)
  return Str.isEmpty(trimmed) || Str.startsWith("#")(trimmed)
}

/** A key of a workflow as a line gives it: how far it is indented, its name, what follows it, and whether a block does. */
interface WorkflowKey {
  readonly indent: number
  readonly name: string
  readonly value: string
  readonly block: boolean
}

/** The key the line at `at` starts, or none for a blank line, a comment and a line that is no key. */
const keyAt: {
  (at: number): (lines: ReadonlyArray<string>) => O.Option<WorkflowKey>
  (lines: ReadonlyArray<string>, at: number): O.Option<WorkflowKey>
} = dual(2, (lines: ReadonlyArray<string>, at: number): O.Option<WorkflowKey> => {
  const line = O.getOrElse(A.get(lines, at), () => "")
  const key = isBlankOrComment(line) ? null : keyLine.exec(line)
  if (key === null) return O.none()
  const value = key[4] ?? ""
  return O.some({
    indent: (key[1] ?? "").length + (key[2] ?? "").length,
    name: key[3] ?? "",
    value,
    block: blockHeader.test(Str.trim(value))
  })
})

/** Where what a key holds below its own line ends: the first line that is neither blank nor indented deeper than it. */
const endOfKey: {
  (key: { readonly at: number; readonly indent: number }): (lines: ReadonlyArray<string>) => number
  (lines: ReadonlyArray<string>, key: { readonly at: number; readonly indent: number }): number
} = dual(2, (lines: ReadonlyArray<string>, key: { readonly at: number; readonly indent: number }): number =>
  O.match(
    A.findFirstIndex(
      A.drop(lines, key.at + 1),
      (below) => Str.isNonEmpty(Str.trim(below)) && indentOf(below) <= key.indent
    ),
    { onNone: () => lines.length, onSome: (index) => key.at + 1 + index }
  )
)

/** The lines a key holds below its own, blank lines and comments left out. */
const bodyOf: {
  (span: { readonly at: number; readonly end: number }): (lines: ReadonlyArray<string>) => ReadonlyArray<string>
  (lines: ReadonlyArray<string>, span: { readonly at: number; readonly end: number }): ReadonlyArray<string>
} = dual(
  2,
  (lines: ReadonlyArray<string>, span: { readonly at: number; readonly end: number }): ReadonlyArray<string> =>
    A.filter(A.take(A.drop(lines, span.at + 1), span.end - span.at - 1), (below) => !isBlankOrComment(below))
)

/** The places one key holds: a long `run:` block, inline code in a `run:`, and a step that uses `github-script`. */
const placesOfKey = (
  key: WorkflowKey & { readonly line: number; readonly body: ReadonlyArray<string> }
): ReadonlyArray<WorkflowPlace> => {
  if (key.name === "uses") {
    return /^['"]?actions\/github-script(@|['"\s]|$)/.test(Str.trim(key.value))
      ? [{ line: key.line, kind: ScriptsKind.Enum.GitHubScript }]
      : []
  }
  if (key.name !== "run") return []
  const long: ReadonlyArray<WorkflowPlace> =
    key.block && key.body.length > runLinesAllowed ? [{ line: key.line, kind: ScriptsKind.Enum.LongRun }] : []
  const inline: ReadonlyArray<WorkflowPlace> = A.some(A.prepend(key.body, key.value), (part) => inlineEval.test(part))
    ? [{ line: key.line, kind: ScriptsKind.Enum.InlineEval }]
    : []
  return A.appendAll(long, inline)
}

/**
 * Each step of a workflow that holds inline script: a step that uses `actions/github-script`, a `run:` with inline
 * code for `node`, `bun` or `python`, and a `run:` block of more than {@link runLinesAllowed} lines. A `run:` that is
 * both long and holds inline code is two places, each at the `run:` line.
 *
 * **Example** (Detecting an inline script action in a workflow)
 *
 * ```ts
 * import { workflowPlaces } from "./scriptsCode.ts"
 *
 * workflowPlaces("    - uses: actions/github-script@v7\n") // => [{ line: 1, kind: "GitHubScript" }]
 * ```
 *
 * @category getters
 */
export const workflowPlaces = (text: string): ReadonlyArray<WorkflowPlace> => {
  const lines = Str.split("\n")(text)
  const groups = Iterable.unfold(0, (at): O.Option<readonly [ReadonlyArray<WorkflowPlace>, number]> => {
    if (at >= lines.length) return O.none()
    const key = keyAt(lines, at)
    if (O.isNone(key)) return O.some([[], at + 1])
    const end = endOfKey(lines, { at, indent: key.value.indent })
    // A block scalar's lines are its text, never keys; a mapping's lines below are read as keys in their turn.
    return O.some([
      placesOfKey({ ...key.value, line: at + 1, body: bodyOf(lines, { at, end }) }),
      key.value.block ? end : at + 1
    ])
  })
  return A.fromIterable(Iterable.flatten(groups))
}
