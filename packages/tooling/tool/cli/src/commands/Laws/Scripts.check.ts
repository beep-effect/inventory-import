/**
 * Every runnable thing in this repository is an effect/cli command on a CLI's `bin.main.ts` (Benjamin, 2026-11-29: "As
 * we do in beep-effect I want no `.mjs` or `.sh` scripts to be used where a proper effect/cli tooling module can stand
 * in its place"; `docs/standards/commands-only.md`). The law refuses three kinds of place, each counted in the file it
 * is in:
 *
 * 1. A script file, among the files git would commit: a name ending `.mjs`, `.cjs`, `.js`, `.sh`, `.bash`, `.zsh`,
 *    `.py`, `.d.mts` or `.d.cts`, and every file with a folder (or a name) `scripts` on its path. Each is 1 place.
 * 2. A line of a `package.json`'s scripts that starts a command with `node`, `bash`, `sh`, `zsh`, `python` or
 *    `python3`, or with `bun` on a code file that is not a `bin.main.ts`, or with `bun -e`. `bun <…>/bin.main.ts`,
 *    `bun run <name>` and a tool's own binary pass. Each refused line is 1 place in that `package.json`.
 * 3. Inline script in a workflow (`.github/workflows/*.yml` and `*.yaml`): a step that uses `actions/github-script`, a
 *    `run:` with `node -e`, `bun -e`, `python -c` or `python3 -c`, and a `run:` block of more than 5 lines, blank
 *    lines and comments not counted. Each is 1 place in that workflow. How a workflow and a line are read, and what
 *    that reading cannot see, is in `internal/scriptsCode.ts`.
 *
 * Two lists. `scriptsExceptions`: each path that keeps its scripts on purpose, with why; Benjamin's decisions, and an
 * exception that names no file fails the run. `ledgers/scripts.json`: the files that held places on 2026-11-29, each
 * with how many, which only falls (`internal/ledger.ts`, compared with the ledger where the branch left main); a file
 * not listed is refused for its first place. A port takes its line off in the commit that deletes the script.
 *
 * The same reading of a path answers Claude Code's hook on `Write` (`laws scripts-hook`): a file the law would count
 * as a new script file is refused before it exists. The hook resolves the checkout the file is in (a worktree is one)
 * and reads that checkout's ledger, never the one the command was started from.
 *
 * "Every file git would commit" is git's answer, so this asks git, and fails when git does not answer.
 *
 * @packageDocumentation
 */
import { $RepoCliId } from "@beep/identity/packages"
import * as A from "effect/Array"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Stdio from "effect/Stdio"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"
import { HookRefused } from "../../Cli.errors.ts"
import type { RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import { err, out, render } from "../../Report.schema.ts"
import type { Line } from "../../Report.schema.ts"
import {
  ledgerAgainst,
  ledgersFolder,
  readLedger,
  readLedgerIn,
  Standing,
  standingOf,
  standingWords
} from "./internal/ledger.ts"
import type { Ledger } from "./internal/ledger.ts"
import { runLinesAllowed, scriptFileKind, ScriptsKind, scriptLines, workflowPlaces } from "./internal/scriptsCode.ts"

const $I = $RepoCliId.create("commands/Laws/Scripts.rules")

/** The ledger's file, from the root. */
export const scriptsLedger = `${ledgersFolder}/scripts.json`

/** The standard the law holds, from the root: every sentence points to it. */
const standard = "docs/standards/commands-only.md"

/** One path that keeps its scripts on purpose: a file, or a folder with its closing slash, and why. */
export interface ScriptsException {
  readonly path: string
  readonly why: string
}

/**
 * The paths that keep their scripts on purpose, each Benjamin's decision (2026-11-29). Nothing else is excepted: a
 * file that is third-party or that a tool wants is in the ledger until he decides.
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
    A.some(exceptions, ({ path }) => (Str.endsWith("/")(path) ? Str.startsWith(path)(file) : file === path))

/** A workflow, by its path from the root. */
const isWorkflow = (file: string): boolean => /^\.github\/workflows\/[^/]+\.ya?ml$/.test(file)

/** A `package.json`, wherever it is. */
const isManifest = (file: string): boolean => file === "package.json" || Str.endsWith("/package.json")(file)

/**
 * What `laws scripts` and its hook find: nothing; a refusal and each place, with its kind and what it runs; a listed
 * file whose number moved; what the ledger says; a file or an exception it could not read; and the hook's refusal.
 *
 * @category schemas
 */
export const ScriptsFinding = S.TaggedUnion({
  Clean: {},
  Refused: {
    broken: S.Boolean.pipe(
      S.annotateKey({ description: "Whether a place breaks the rule, or only the ledger or what it reads fails" })
    )
  },
  Unlisted: {
    why: S.String.pipe(S.annotateKey({ description: "What git said when it could not list the files" }))
  },
  At: {
    place: S.String.pipe(S.annotateKey({ description: "The file, and the line where there is one, as file:line" })),
    kind: ScriptsKind.pipe(S.annotateKey({ description: "What kind of place runs a script" })),
    what: S.String.pipe(S.annotateKey({ description: "What it runs, in words; empty for a file by its name" }))
  },
  Standing: {
    file: S.String.pipe(S.annotateKey({ description: "A listed file whose number of places moved" })),
    grew: S.Boolean.pipe(
      S.annotateKey({ description: "Whether its number rose above the ledger's, which is a new place" })
    ),
    words: S.String.pipe(S.annotateKey({ description: "How it moved, and what to do" }))
  },
  Ledger: {
    said: S.String.pipe(S.annotateKey({ description: "What the ledger says against the files and against main" }))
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
  $I.annoteSchema("ScriptsFinding", {
    description: "Every runnable thing is a command, or a refusal and each place that runs a script instead"
  })
)

/**
 * The decoded value of `ScriptsFinding`.
 *
 * @category models
 */
export type ScriptsFinding = typeof ScriptsFinding.Type

/**
 * The encoded value of `ScriptsFinding`, written out.
 *
 * @category models
 */
export declare namespace ScriptsFinding {
  export type Encoded =
    | { readonly _tag: "Clean" }
    | { readonly _tag: "Refused"; readonly broken: boolean }
    | { readonly _tag: "Unlisted"; readonly why: string }
    | { readonly _tag: "At"; readonly place: string; readonly kind: ScriptsKind.Encoded; readonly what: string }
    | { readonly _tag: "Standing"; readonly file: string; readonly grew: boolean; readonly words: string }
    | { readonly _tag: "Ledger"; readonly said: string }
    | { readonly _tag: "Unread"; readonly place: string; readonly why: string }
    | { readonly _tag: "Hook"; readonly file: string; readonly kind: ScriptsKind.Encoded }
}

/** Where a command goes, as every sentence says it. */
const writeACommand = `write a command: a *.command.ts on the owning CLI's bin.main.ts (apps/inventory/cli for the app, packages/tooling/tool/cli for the repository, the package's own src/bin.main.ts otherwise); see ${standard}`

/** What each kind of place is, and what to write instead. */
const insteadOf = (kind: ScriptsKind): string => {
  switch (kind) {
    case "script-file":
      return `a script file: ${writeACommand}`
    case "scripts-folder":
      return `a file in a scripts folder: ${writeACommand}; a module other code imports goes in the package's src/`
    case "package-script":
      return `a package.json line may name only a command (bun <path>/bin.main.ts <command>), another line (bun run <name>) or a tool's own binary: ${writeACommand}`
    case "github-script":
      return `a step that uses actions/github-script: let the step run a command (bun run beep ci <step>); ${writeACommand}`
    case "inline-eval":
      return `a run: with inline code for an interpreter: let the step run a command (bun run beep ci <step>); ${writeACommand}`
    case "long-run":
      return `a run: block of more than ${runLinesAllowed} lines, blank lines and comments not counted: keep at most ${runLinesAllowed} lines of glue and let them run a command (bun run beep ci <step>); ${writeACommand}`
  }
}

/** What the law reads, and what it leaves, as the output names them each time. */
const notRead = (exceptions: ReadonlyArray<ScriptsException>) =>
  `${A.join(
    A.map(exceptions, ({ path }) => path),
    ", "
  )} are excepted; the files in ${scriptsLedger} are listed`

/**
 * The line each finding prints, for a law with `exceptions`.
 *
 * @category rendering
 */
export const scriptsSentence = (exceptions: ReadonlyArray<ScriptsException>): ((finding: ScriptsFinding) => Line) =>
  ScriptsFinding.match({
    Clean: () =>
      out(
        `scripts:check OK  every runnable thing is a command: no script file, interpreter line or inline script (${notRead(exceptions)})`
      ),
    Refused: ({ broken }) =>
      broken
        ? err(
            `scripts:check FAIL  a script is written where a command belongs. Write what each line says instead (${notRead(exceptions)}):`
          )
        : err(`scripts:check FAIL  its ledger, or what it reads, does not hold (${notRead(exceptions)}):`),
    Unlisted: ({ why }) => err(`git could not list the files, so none was checked: ${why}`),
    At: ({ kind, place, what }) => err(`${place}  ${Str.isEmpty(what) ? "" : `${what}: `}${insteadOf(kind)}`),
    Standing: ({ file, words }) => err(`${file}  ${words}`),
    Ledger: ({ said }) => err(said),
    Unread: ({ place, why }) => err(`${place}  ${why}`),
    Hook: ({ file, kind }) =>
      err(
        `scripts:check  ${file} would be ${insteadOf(kind)}. If it must stay a script, ask Benjamin; an agent adds no exception or ledger line`
      )
  })

/** The places in one file, each as a finding at its line; none for a file that holds none. */
const placesIn = Effect.fn("Scripts.placesIn")(function* (
  file: string
): Effect.fn.Return<ReadonlyArray<ScriptsFinding>, RepoError, Repo> {
  const repo = yield* Repo
  const named = A.fromOption(
    O.map(scriptFileKind(file), (kind) => ScriptsFinding.cases.At.make({ place: file, kind, what: "" }))
  )
  if (isManifest(file)) {
    const text = yield* repo.text(repo.join(repo.root, file))
    return O.match(scriptLines(text), {
      onNone: () =>
        A.append(
          named,
          ScriptsFinding.cases.Unread.make({ place: file, why: "is not JSON, so its scripts could not be read" })
        ),
      onSome: (lines) =>
        A.appendAll(
          named,
          A.map(lines, ({ line, name, runs }) =>
            ScriptsFinding.cases.At.make({
              place: `${file}:${line}`,
              kind: "package-script",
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
    ? A.prepend(
        problems,
        ScriptsFinding.cases.Refused.make({
          broken: A.some(
            problems,
            (problem) => ScriptsFinding.guards.At(problem) || (ScriptsFinding.guards.Standing(problem) && problem.grew)
          )
        })
      )
    : A.of(ScriptsFinding.cases.Clean.make({}))

/** What one file's places say against the ledger: its places when it is not listed, else how its number moved. */
const againstLedger =
  (ledger: Ledger) => (at: { readonly file: string; readonly found: ReadonlyArray<ScriptsFinding> }) =>
    O.match(standingOf(ledger, { file: at.file, now: A.length(at.found) }), {
      onNone: () => at.found,
      onSome: (standing) =>
        O.match(standingWords(standing, scriptsLedger), {
          onNone: () => A.empty<ScriptsFinding>(),
          // A file that gained a place shows them all, so the new one is found among them.
          onSome: (words) => {
            const grew = Standing.$is("Grew")(standing)
            const said = ScriptsFinding.cases.Standing.make({ file: at.file, words, grew })
            return grew ? A.prepend(at.found, said) : A.of<ScriptsFinding>(said)
          }
        })
    })

/**
 * Reads every file git would commit, from the repository's root, but what `exceptions` names: the command passes
 * `scriptsExceptions`, a test the ones its tree holds.
 *
 * @category rules
 */
export const scripts = Effect.fn("Scripts.scripts")(function* (
  exceptions: ReadonlyArray<ScriptsException>
): Effect.fn.Return<ReadonlyArray<ScriptsFinding>, RepoError, Repo> {
  const repo = yield* Repo
  const ledger = yield* readLedger(scriptsLedger)
  if (Result.isFailure(ledger)) {
    return A.make(
      ScriptsFinding.cases.Refused.make({ broken: false }),
      ScriptsFinding.cases.Ledger.make({ said: ledger.failure })
    )
  }
  const listed = yield* repo.run("git", [
    "ls-files",
    "-z",
    "--cached",
    "--others",
    "--exclude-standard",
    "--deduplicate"
  ])
  if (listed.code !== 0) {
    return A.make(
      ScriptsFinding.cases.Refused.make({ broken: false }),
      ScriptsFinding.cases.Unlisted.make({ why: Str.trim(listed.stderr) })
    )
  }
  // A file git still lists but the change deleted is not there to read, and holds no place.
  const files = yield* Effect.filter(
    A.filter(Str.split("\0")(listed.stdout), Str.isNonEmpty),
    (file) => repo.exists(repo.join(repo.root, file)),
    { concurrency: 16 }
  )
  const excepted = isExcepted(exceptions)
  const stale = A.filterMap(exceptions, ({ path }) =>
    A.some(files, (file) => isExcepted([{ path, why: "" }])(file))
      ? Result.failVoid
      : Result.succeed(
          ScriptsFinding.cases.Unread.make({
            place: path,
            why: "is an exception of the law, but no file git would commit is there: take it off"
          })
        )
  )
  const read = A.filter(files, (file) => !excepted(file))
  const found = yield* Effect.forEach(
    read,
    (file) => Effect.map(placesIn(file), (places) => ({ file, found: places })),
    { concurrency: 16 }
  )
  // An Unread is no place: it is said beside the file's places and never counted against the ledger.
  const held = A.flatMap(found, ({ file, found: all }) =>
    A.appendAll(
      againstLedger(ledger.success)({ file, found: A.filter(all, ScriptsFinding.guards.At) }),
      A.filter(all, ScriptsFinding.guards.Unread)
    )
  )
  const against = yield* ledgerAgainst({ path: scriptsLedger, now: ledger.success, files: read })
  return answered(
    A.appendAll(
      A.appendAll(
        stale,
        A.map(against, (said) => ScriptsFinding.cases.Ledger.make({ said }))
      ),
      held
    )
  )
})

/**
 * What Claude Code's `PreToolUse` hook on `Write` reads of its payload: the file about to be written.
 *
 * @category schemas
 */
export class ScriptsHookInput extends S.Opaque<ScriptsHookInput, { readonly brand: unique symbol }>()(
  S.Struct({
    tool_name: S.tag("Write").pipe(S.annotateKey({ description: "The tool Claude Code is about to call" })),
    tool_input: S.Struct({
      file_path: S.String.pipe(S.annotateKey({ description: "The file it is about to write, absolute" }))
    }).pipe(S.annotateKey({ description: "The arguments of the Write call" }))
  }).pipe($I.annoteSchema("ScriptsHookInput", { description: "A PreToolUse payload for a Write call: its file" }))
) {}

/**
 * `ScriptsHookInput` as it is written.
 *
 * @category models
 */
export declare namespace ScriptsHookInput {
  export interface Encoded {
    readonly tool_name: "Write"
    readonly tool_input: { readonly file_path: string }
  }
}

const decodeHookInput = S.decodeUnknownOption(S.fromJsonString(ScriptsHookInput))

/** The nearest folder at or above `dir` that is there: a file about to be written may be in a folder not made yet. */
const nearestFolder: (dir: string) => Effect.Effect<string, never, Repo> = Effect.fn("Scripts.nearestFolder")(
  function* (dir: string): Effect.fn.Return<string, never, Repo> {
    const repo = yield* Repo
    if (yield* repo.exists(dir)) return dir
    const parent = repo.dirname(dir)
    return parent === dir ? dir : yield* nearestFolder(parent)
  }
)

/** The checkout a folder is in, by git's answer; none outside one. */
const checkoutOf = Effect.fn("Scripts.checkoutOf")(function* (
  dir: string
): Effect.fn.Return<O.Option<string>, RepoError, Repo> {
  const repo = yield* Repo
  const top = yield* repo.run("git", ["-C", dir, "rev-parse", "--show-toplevel"])
  return top.code === 0 ? O.some(Str.trim(top.stdout)) : O.none()
})

/**
 * What the hook says of one payload: the refusal of a file the law would count as a new script file, or nothing. It
 * says nothing for a payload it cannot read, a file outside a checkout or that git ignores, an exception, a file the
 * ledger lists, or a checkout without the law's ledger; and nothing when anything fails: the hook never stops a write
 * it cannot judge.
 *
 * @category rules
 */
export const scriptsHook = Effect.fn("Scripts.scriptsHook")(
  function* (input: {
    readonly stdin: string
    readonly exceptions: ReadonlyArray<ScriptsException>
  }): Effect.fn.Return<ReadonlyArray<ScriptsFinding>, RepoError, Repo> {
    const none = A.empty<ScriptsFinding>()
    const payload = decodeHookInput(input.stdin)
    if (O.isNone(payload)) return none
    const repo = yield* Repo
    const file = repo.resolve(payload.value.tool_input.file_path)
    const folder = yield* nearestFolder(repo.dirname(file))
    const root = yield* checkoutOf(folder)
    if (O.isNone(root)) return none
    const path = repo.relative(root.value)(file)
    if (Str.startsWith("..")(path) || Str.startsWith("/")(path)) return none
    const kind = scriptFileKind(path)
    if (O.isNone(kind) || isExcepted(input.exceptions)(path)) return none
    const ignored = yield* repo.run("git", ["-C", root.value, "check-ignore", "-q", "--", path])
    if (ignored.code === 0) return none
    const ledger = yield* readLedgerIn({ root: root.value, path: scriptsLedger })
    if (Result.isFailure(ledger) || R.has(ledger.success, path)) return none
    return A.of(ScriptsFinding.cases.Hook.make({ file: path, kind: kind.value }))
  },
  Effect.catchCause(() => Effect.succeed(A.empty<ScriptsFinding>()))
)

/**
 * The hook's program: read the payload from standard input, and when the file is refused print why on standard error
 * and fail with `HookRefused`, whose exit code 2 tells Claude Code not to write it. Otherwise it prints nothing.
 *
 * @category use-cases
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
