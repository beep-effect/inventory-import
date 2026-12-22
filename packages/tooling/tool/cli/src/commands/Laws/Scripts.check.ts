/**
 * Every runnable thing in this repository is an effect/cli command on a CLI's `bin.main.ts`: no `.mjs` or `.sh`
 * script where an effect/cli module can stand in its place (the standard "Commands only"). The law refuses four
 * kinds of place, each counted in the file it is in:
 *
 * **Details**
 *
 * 1. A script file, among the files git would commit: a name ending `.mjs`, `.cjs`, `.js`, `.sh`, `.bash`, `.zsh`,
 *    `.py`, `.d.mts` or `.d.cts`, and every file with a folder (or a name) `scripts` on its path. Each is 1 place.
 * 2. A line of a `package.json`'s scripts that starts a command with `node`, `bash`, `sh`, `zsh`, `python` or
 *    `python3`, or with `bun` on a code file that is not a `bin.main.ts`, or with `bun -e`. `bun` on a `bin.main.ts`,
 *    `bun run <name>` and a tool's own binary pass. Each refused line is 1 place in that `package.json`.
 * 3. Inline script in a workflow (a `*.yml` or `*.yaml` of the repository's workflows folder): a step that uses `actions/github-script`, a
 *    `run:` with `node -e`, `bun -e`, `python -c` or `python3 -c`, and a `run:` block of more than 5 lines, blank
 *    lines and comments not counted. Each is 1 place in that workflow. How a workflow and a line are read, and what
 *    that reading cannot see, is in `scriptsCode.ts`.
 * 4. A script of the root `package.json` whose name is not one of `KeptScript`'s: the list is closed, and every
 *    other command is reached through `bun run beep`. Each extra name is 1 place in that `package.json`.
 *
 * One list, `scriptsExceptions`: each path that keeps its scripts on purpose, with why; each given by the repository's
 * owner, and an exception that names no file fails the run. The law has no ledger: the places it found were each ported
 * to a command and the ledger deleted empty, so every place outside the exceptions is refused.
 *
 * The same reading of a path answers Claude Code's hook on `Write` (`laws scripts-hook`): a file the law would count
 * as a script file is refused before it exists. The hook judges the file by the checkout it is in (a worktree is one),
 * never the one the command was started from.
 *
 * "Every file git would commit" is git's answer, so this asks git, and fails when git does not answer.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Stdio from "effect/Stdio"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"

import { withStatics } from "@beep/schema/SchemaUtils"

import type { RepoError } from "../../Cli.errors.ts"
import { HookRefused } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import type { Line } from "../../Report.schema.ts"
import { err, out, render } from "../../Report.schema.ts"
import { InsideCheckout, isCoveredBy, readLine, splitByExceptions } from "../../Text.schema.ts"
import { $I } from "../../internal/identity.ts"
import { KeptScript } from "../RootScripts/RootScripts.schema.ts"
import { committedFiles, unlistedCase } from "./internal/listed.ts"
import {
  ScriptsKind,
  extraRootScripts,
  runLinesAllowed,
  scriptFileKind,
  scriptLines,
  workflowPlaces
} from "./internal/scriptsCode.ts"

/** The standard the law holds, from the root: every sentence points to it. */
const standard = "docs/standards/commands-only.md"

/** The decision that closed the root's list of scripts, from the root: a new name needs one like it. */
const closedListDecision =
  "explorations/ideal-architecture/decisions/2026-12-03-the-roots-script-list-is-closed-by-a-law.md"

/**
 * One path that keeps its scripts on purpose: a file, or a folder with its closing slash, and why.
 *
 * @category models
 */
export interface ScriptsException {
  readonly path: string
  readonly why: string
}

/**
 * The paths that keep their scripts on purpose, each the repository owner's decision. Nothing else is excepted: a
 * file that is third-party or that a tool wants is refused until the owner decides.
 *
 * @category constants
 */
export const scriptsExceptions: ReadonlyArray<ScriptsException> = [
  { path: ".agents/skills/", why: "vendored skills, kept as published" },
  {
    path: "apps/inventory/public/theme-init.js",
    why: "the browser runs it before the bundle; it cannot be a command"
  }
]

/** Whether a path from the root is under an exception. */
const isExcepted =
  (exceptions: ReadonlyArray<ScriptsException>) =>
  (file: string): boolean =>
    A.some(exceptions, ({ path }) => isCoveredBy(path)(file))

/** A workflow, by its path from the root. */
const WorkflowFile = S.String.check(
  S.isPattern(/^\.github\/workflows\/[^/]+\.ya?ml$/, { expected: "a workflow of .github/workflows" })
).pipe(
  $I.annotate("WorkflowFile", { description: "A workflow, by its path from the root" }),
  withStatics((schema) => ({
    is: S.is(schema)
  }))
)

const isWorkflow = (file: string): boolean => WorkflowFile.is(file)

/** A `package.json`, wherever it is. */
const ManifestFile = S.String.check(S.isPattern(/(?:^|\/)package\.json$/, { expected: "a package.json" })).pipe(
  $I.annotate("ManifestFile", { description: "A package.json, wherever it is" }),
  withStatics((schema) => ({
    is: S.is(schema)
  }))
)

const isManifest = (file: string): boolean => ManifestFile.is(file)

/**
 * Every runnable thing is a command, or a refusal and each place that runs a script instead
 *
 * **Details**
 *
 * What `laws scripts` and its hook find: nothing; a refusal and each place, with its kind and what it runs; that git
 * could not list the files; a file or an exception it could not read; and the hook's refusal.
 *
 * @see {@link ScriptsFinding.Encoded} for the cases tagged `Clean` and `Refused` among others
 * @see {@link ScriptsKind} for the kinds of script reported in At and Hook findings
 * @see {@link ScriptsHookInput} for the input the hook checks
 * @category models
 */
export const ScriptsFinding = S.TaggedUnion({
  Clean: {},
  Refused: {
    broken: S.Boolean.pipe(
      S.annotateKey({ description: "Whether a place breaks the rule, or only what the law reads does not hold" })
    )
  },
  Unlisted: unlistedCase(),
  At: {
    place: S.String.pipe(S.annotateKey({ description: "The file, and the line where there is one, as file:line" })),
    kind: ScriptsKind.pipe(S.annotateKey({ description: "What kind of place runs a script" })),
    what: S.String.pipe(S.annotateKey({ description: "What it runs, in words; empty for a file by its name" }))
  },
  Unread: {
    place: S.String.pipe(S.annotateKey({ description: "The file the law could not read, or an exception's path" })),
    why: S.String.pipe(S.annotateKey({ description: "Why, in words" }))
  },
  Hook: {
    file: S.String.pipe(S.annotateKey({ description: "The file about to be written, from its checkout's root" })),
    kind: ScriptsKind.pipe(S.annotateKey({ description: "What kind of script file it would be" }))
  }
}).pipe(
  $I.annotate("ScriptsFinding", {
    description: "Every runnable thing is a command, or a refusal and each place that runs a script instead"
  })
)

export type ScriptsFinding = typeof ScriptsFinding.Type

export declare namespace ScriptsFinding {
  /**
   * The encoded form accepted by the `ScriptsFinding` schema.
   *
   * @see {@link ScriptsFinding} for the schema that checks the cases tagged `Clean` and `Refused` among others
   * @category models
   */
  export type Encoded =
    | { readonly _tag: "Clean" }
    | { readonly _tag: "Refused"; readonly broken: boolean }
    | { readonly _tag: "Unlisted"; readonly why: string }
    | { readonly _tag: "At"; readonly place: string; readonly kind: ScriptsKind.Encoded; readonly what: string }
    | { readonly _tag: "Unread"; readonly place: string; readonly why: string }
    | { readonly _tag: "Hook"; readonly file: string; readonly kind: ScriptsKind.Encoded }
}

/** Where a command goes, as every sentence says it. */
const writeACommand = `write a command: a *.command.ts on the owning CLI's bin.main.ts (apps/inventory/cli for the app, packages/tooling/tool/cli for the repository, the package's own src/bin.main.ts otherwise); see ${standard}`

/** What each kind of place is, and what to write instead. */
const insteadOf: (kind: ScriptsKind) => string = ScriptsKind.match({
  ScriptFile: () => `a script file: ${writeACommand}`,
  ScriptsFolder: () =>
    `a file in a scripts folder: ${writeACommand}; a module other code imports goes in the package's src/`,
  PackageScript: () =>
    `a package.json line may name only a command (bun <path>/bin.main.ts <command>), another line (bun run <name>) or a tool's own binary: ${writeACommand}`,
  GitHubScript: () =>
    `a step that uses actions/github-script: let the step run a command (bun run beep ci <step>); ${writeACommand}`,
  InlineEval: () =>
    `a run: with inline code for an interpreter: let the step run a command (bun run beep ci <step>); ${writeACommand}`,
  LongRun: () =>
    `a run: block of more than ${runLinesAllowed} lines, blank lines and comments not counted: keep at most ${runLinesAllowed} lines of glue and let them run a command (bun run beep ci <step>); ${writeACommand}`,
  RootScript: () =>
    `the root package.json keeps only the ${KeptScript.literals.length} names of its closed list (${A.join(KeptScript.literals, ", ")}); reach any other command as bun run beep <group> <command>. A new root name needs a decision of Benjamin's first, as ${closedListDecision} says`
})

/** What the law leaves, as the output names it each time. */
const notRead = (exceptions: ReadonlyArray<ScriptsException>) =>
  `${A.join(
    A.map(exceptions, ({ path }) => path),
    ", "
  )} are excepted`

/**
 * The line each finding prints, for a law with `exceptions`.
 *
 * @category formatting
 */
export const scriptsSentence = (exceptions: ReadonlyArray<ScriptsException>): ((finding: ScriptsFinding) => Line) =>
  ScriptsFinding.match({
    Clean: () =>
      out(
        `scripts:check OK  every runnable thing is a command: no script file, interpreter line or inline script, and the root keeps the ${KeptScript.literals.length} names of its closed list (${notRead(exceptions)})`
      ),
    Refused: ({ broken }) =>
      broken
        ? err(
            `scripts:check FAIL  a script is written where a command belongs. Write what each line says instead (${notRead(exceptions)}):`
          )
        : err(`scripts:check FAIL  what it reads does not hold (${notRead(exceptions)}):`),
    Unlisted: ({ why }) => err(`git could not list the files, so none was checked: ${why}`),
    At: ({ kind, place, what }) => err(`${place}  ${Str.isEmpty(what) ? "" : `${what}: `}${insteadOf(kind)}`),
    Unread: ({ place, why }) => err(`${place}  ${why}`),
    Hook: ({ file, kind }) =>
      err(
        `scripts:check  ${file} would be ${insteadOf(kind)}. If it must stay a script, ask Benjamin; an agent adds no exception`
      )
  })

/** The places in one file, each as a finding at its line; none for a file that holds none. */
const placesIn = Effect.fn("Scripts.placesIn")(function* (
  file: string
): Effect.fn.Return<ReadonlyArray<ScriptsFinding>, RepoError, Repo> {
  const repo = yield* Repo
  const named = scriptFileKind(file).pipe(
    O.map((kind) => ScriptsFinding.cases.At.make({ place: file, kind, what: "" })),
    A.fromOption
  )
  if (isManifest(file)) {
    const text = yield* repo.text(repo.join(repo.root, file))
    const extras = file === "package.json" ? O.getOrElse(extraRootScripts(text), () => []) : []
    const atRoot = A.appendAll(
      named,
      A.map(extras, ({ line, name }) =>
        ScriptsFinding.cases.At.make({ place: `${file}:${line}`, kind: "RootScript", what: `"${name}"` })
      )
    )
    return O.match(scriptLines(text), {
      onNone: () =>
        A.append(
          atRoot,
          ScriptsFinding.cases.Unread.make({ place: file, why: "is not JSON, so its scripts could not be read" })
        ),
      onSome: (lines) =>
        A.appendAll(
          atRoot,
          A.map(lines, ({ line, name, runs }) =>
            ScriptsFinding.cases.At.make({
              place: `${file}:${line}`,
              kind: ScriptsKind.Enum.PackageScript,
              what: `"${name}" runs ${runs}`
            })
          )
        )
    })
  }
  if (isWorkflow(file)) {
    const text = yield* repo.text(repo.join(repo.root, file))
    return A.appendAll(
      named,
      A.map(workflowPlaces(text), ({ kind, line }) =>
        ScriptsFinding.cases.At.make({ place: `${file}:${line}`, kind, what: "" })
      )
    )
  }
  return named
})

/** A refusal and its problems, or a clean answer when there are none. */
const answered = (problems: ReadonlyArray<ScriptsFinding>): ReadonlyArray<ScriptsFinding> =>
  A.isReadonlyArrayNonEmpty(problems)
    ? A.prepend(problems, ScriptsFinding.cases.Refused.make({ broken: A.some(problems, ScriptsFinding.guards.At) }))
    : A.of(ScriptsFinding.cases.Clean.make({}))

/**
 * Reads every file git would commit, from the repository's root, but what `exceptions` names: the command passes
 * `scriptsExceptions`, a test the ones its tree holds.
 *
 * @category programs
 */
export const scripts = Effect.fn("Scripts.scripts")(function* (
  exceptions: ReadonlyArray<ScriptsException>
): Effect.fn.Return<ReadonlyArray<ScriptsFinding>, RepoError, Repo> {
  // Every file, code or not; one git still lists but the change deleted holds no place.
  const listed = yield* committedFiles(Str.isNonEmpty)
  if (Result.isFailure(listed)) {
    return A.make(
      ScriptsFinding.cases.Refused.make({ broken: false }),
      ScriptsFinding.cases.Unlisted.make({ why: listed.failure })
    )
  }
  const { read, stale } = splitByExceptions(listed.success, exceptions)
  const found = yield* Effect.forEach(read, placesIn, { concurrency: 16 })
  return answered(
    A.appendAll(
      A.map(stale, (place) =>
        ScriptsFinding.cases.Unread.make({
          place,
          why: "is an exception of the law, but no file git would commit is there: take it off"
        })
      ),
      A.flatten(found)
    )
  )
})

/**
 * A PreToolUse payload for a Write call: its file
 *
 * **Details**
 *
 * What Claude Code's `PreToolUse` hook on `Write` reads of its payload: the file about to be written.
 *
 * @see {@link ScriptsHookInput.Encoded} for the `tool_name` and `tool_input` fields
 * @category models
 */
export class ScriptsHookInput extends S.Opaque<ScriptsHookInput, { readonly brand: unique symbol }>()(
  S.Struct({
    tool_name: S.tag("Write").pipe(S.annotateKey({ description: "The tool Claude Code is about to call" })),
    tool_input: S.Struct({
      file_path: S.String.pipe(S.annotateKey({ description: "The file it is about to write, absolute" }))
    }).pipe(S.annotateKey({ description: "The arguments of the Write call" }))
  }).pipe($I.annotate("ScriptsHookInput", { description: "A PreToolUse payload for a Write call: its file" }))
) {
  static readonly FromJson = S.fromJsonString(ScriptsHookInput).pipe(
    withStatics((codec) => ({
      decodeUnknownOption: S.decodeUnknownOption(codec)
    }))
  )
}

export declare namespace ScriptsHookInput {
  /**
   * The encoded form accepted by the `ScriptsHookInput` schema, with `tool_name`, `tool_input`, `file_path`.
   *
   * @see {@link ScriptsHookInput} for the schema that checks the `tool_name` and `tool_input` fields
   * @category models
   */
  export interface Encoded {
    readonly tool_name: "Write"
    readonly tool_input: { readonly file_path: string }
  }
}

/** The nearest folder at or above `dir` that is there: a file about to be written may be in a folder not made yet. */
const nearestFolder: (dir: string) => Effect.Effect<string, RepoError, Repo> = Effect.fn("Scripts.nearestFolder")(
  function* (dir: string): Effect.fn.Return<string, RepoError, Repo> {
    const repo = yield* Repo
    if (yield* repo.exists(dir)) return dir
    const parent = repo.dirname(dir)
    return parent === dir ? dir : yield* nearestFolder(parent)
  }
)

/**
 * The checkout a folder is in, by git's answer; none outside one.
 *
 * @category programs
 */
export const checkoutOf = Effect.fn("Scripts.checkoutOf")(function* (
  dir: string
): Effect.fn.Return<O.Option<string>, RepoError, Repo> {
  const repo = yield* Repo
  const top = yield* repo.run("git", ["-C", dir, "rev-parse", "--show-toplevel"])
  if (top.code !== 0) return O.none()
  return yield* Effect.asSome(readLine(top.stdout))
})

/**
 * What the hook says of one payload: the refusal of a file the law would count as a script file, or nothing. It says
 * nothing for a payload it cannot read, a file outside a checkout or that git ignores, or an exception; and nothing
 * when anything fails: the hook never stops a write it cannot judge.
 *
 * @category programs
 */
export const scriptsHook = Effect.fn("Scripts.scriptsHook")(
  function* (input: {
    readonly stdin: string
    readonly exceptions: ReadonlyArray<ScriptsException>
  }): Effect.fn.Return<ReadonlyArray<ScriptsFinding>, RepoError, Repo> {
    const none = A.empty<ScriptsFinding>()
    const payload = ScriptsHookInput.FromJson.decodeUnknownOption(input.stdin)
    if (O.isNone(payload)) return none
    const repo = yield* Repo
    const file = repo.resolve(payload.value.tool_input.file_path)
    const folder = yield* nearestFolder(repo.dirname(file))
    const root = yield* checkoutOf(folder)
    if (O.isNone(root)) return none
    const path = repo.relative(root.value)(file)
    if (!InsideCheckout.is(path)) return none
    const kind = scriptFileKind(path)
    if (O.isNone(kind) || isExcepted(input.exceptions)(path)) return none
    const ignored = yield* repo.run("git", ["-C", root.value, "check-ignore", "-q", "--", path])
    if (ignored.code === 0) return none
    return A.of(ScriptsFinding.cases.Hook.make({ file: path, kind: kind.value }))
  },
  Effect.catchCause(() => Effect.succeed(A.empty<ScriptsFinding>()))
)

/**
 * The hook's program: read the payload from standard input, and when the file is refused print why on standard error
 * and fail with `HookRefused`, whose exit code 2 tells Claude Code not to write it. Otherwise it prints nothing.
 *
 * @category programs
 */
export const scriptsHookMain = Effect.fn("Scripts.scriptsHookMain")(function* (
  exceptions: ReadonlyArray<ScriptsException>
): Effect.fn.Return<void, HookRefused, Repo | Stdio.Stdio> {
  const stdio = yield* Stdio.Stdio
  const stdin = yield* stdio.stdin.pipe(
    Stream.decodeText(),
    Stream.mkString,
    Effect.orElseSucceed(() => "")
  )
  const found = yield* scriptsHook({ stdin, exceptions }).pipe(Effect.orElseSucceed(() => A.empty<ScriptsFinding>()))
  if (A.isReadonlyArrayEmpty(found)) return
  const report = render(scriptsSentence(exceptions))(found)
  yield* Effect.forEach(report.lines, (line) => Console.error(line.text), { concurrency: 1, discard: true })
  return yield* HookRefused.make({})
})
