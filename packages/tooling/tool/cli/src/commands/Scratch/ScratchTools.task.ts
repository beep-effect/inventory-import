/**
 * The tools the scratch commands start in the scratchpad: its type-check, the list of the files that reads, and its
 * install. A test gives its own of each.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Data from "effect/Data"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"
import * as Str from "effect/String"

import { withStatics } from "@beep/schema/SchemaUtils"

import type { RepoError } from "../../Cli.errors.ts"
import { scratchpadFolder } from "../../Repo.schema.ts"
import { Repo, toolDisplay } from "../../Repo.service.ts"
import { readerOf } from "../../Text.schema.ts"

const scratchpad = scratchpadFolder

/**
 * The install that follows a change to the scratchpad's dependencies. A test gives its own.
 *
 * @category models
 */
export type Install = Effect.Effect<{ readonly code: number; readonly output: string }, RepoError, Repo>

export type ToolOutcome = Data.TaggedEnum<{
  readonly Succeeded: {}
  readonly Failed: { readonly output: string }
}>

/**
 * The constructors and matcher of `ToolOutcome`.
 *
 * **Details**
 *
 * What a tool's run came to: it succeeded (exit 0), or it failed, with everything it said.
 *
 * @category models
 */
export const ToolOutcome = Data.taggedEnum<ToolOutcome>()

/**
 * A run's outcome, by its exit code.
 *
 * **Example** (Retaining the diagnostic output of a failed install)
 *
 * ```ts
 * import { ToolOutcome, outcomeOf } from "./ScratchTools.task.ts"
 *
 * outcomeOf({ code: 1, output: "error: no lockfile" }) // => ToolOutcome.Failed({ output: "error: no lockfile" })
 * ```
 *
 * @category getters
 */
export const outcomeOf = ({ code, output }: { readonly code: number; readonly output: string }): ToolOutcome =>
  code === 0 ? ToolOutcome.Succeeded() : ToolOutcome.Failed({ output })

/**
 * The last 12 lines of what a failed install said: the part that names why.
 *
 * **Example** (The last 12 lines of what a failed install said: the part that names why)
 *
 * ```ts
 * import { lastLines } from "./ScratchTools.task.ts"
 *
 * lastLines("a\nb") // => "a\nb"
 * ```
 *
 * @category getters
 */
export const lastLines = (output: string): string => A.join(A.takeRight(Str.split("\n")(output), 12), "\n")

/**
 * The type-check of every experiment: `tsrs -p tsconfig.json` in the scratchpad, through its `types` script.
 *
 * @category programs
 */
export const bunTypes: Install = Effect.gen(function* () {
  const repo = yield* Repo
  const answer = yield* repo.run("bun", ["run", "types"], { cwd: repo.join(repo.root, scratchpad) })
  return toolDisplay(answer)
})

/**
 * The files the type-check reads, each absolute. A test gives its own.
 *
 * @category models
 */
export type Listing = Effect.Effect<ReadonlyArray<string>, RepoError, Repo>

// An absolute path to a TypeScript file, as the compiler lists it.
const AbsoluteTsPath = S.String.check(S.isPattern(/^(?:\/|[A-Za-z]:[\\/]).*\.[cm]?tsx?$/)).pipe(
  withStatics((schema) => ({
    is: S.is(schema)
  }))
)

// What the compiler prints for `--listFilesOnly`, read as its TypeScript files; encoded, one a line.
const ProgramFiles = S.String.pipe(
  S.decodeTo(S.Array(AbsoluteTsPath), {
    decode: SchemaGetter.transform((output: string) =>
      A.filter(A.map(Str.split("\n")(output), Str.trim), AbsoluteTsPath.is)
    ),
    encode: SchemaGetter.transform((files: ReadonlyArray<string>) =>
      A.join(
        A.map(files, (file) => `${file}\n`),
        ""
      )
    )
  })
)

/**
 * The TypeScript files in what the compiler prints for `--listFilesOnly`: one absolute path a line, other lines (a
 * runner's own, an error's) left out.
 *
 * **Example** (Keeping the compiler’s listed files and discarding its command line)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import { programFiles } from "./ScratchTools.task.ts"
 *
 * const output = "$ tsrs -p tsconfig.json\n/repo/sample/vite.config.ts\n"
 * const files = await Effect.runPromise(programFiles(output))
 * files // => ["/repo/sample/vite.config.ts"]
 * ```
 *
 * @category converting
 */
export const programFiles = readerOf({ codec: ProgramFiles, name: "ProgramFiles" })

/**
 * Every file the scratchpad's type-check reads, asked of the compiler itself (`tsrs -p tsconfig.json
 * --listFilesOnly`): what its `include` matches, following a linked folder, and every file those reach by an import,
 * whatever folder it is in. Walking the folder instead would guess at both.
 *
 * **Details**
 *
 * How the command ended is not read: with a syntax error in an experiment it prints the list and ends in failure,
 * and the error is the type-check's to report. A list that is not whole is known by what it lacks ({@link
 * scratchCheck} looks for the scratchpad's own two configuration files in it).
 *
 * @category programs
 */
export const bunFiles: Listing = Effect.gen(function* () {
  const repo = yield* Repo
  const answer = yield* repo.run("bun", ["run", "types", "--listFilesOnly"], { cwd: repo.join(repo.root, scratchpad) })
  return yield* programFiles(answer.stdout)
})

/**
 * The test runner over the scratchpad, given the folder to run: every experiment's, or one's.
 *
 * @category models
 */
export type RunTests = (
  folder: string
) => Effect.Effect<{ readonly code: number; readonly output: string }, RepoError, Repo>

const installWith = Effect.fn("Scratch.installWith")(function* (
  args: ReadonlyArray<string>
): Effect.fn.Return<Effect.Success<Install>, RepoError, Repo> {
  const repo = yield* Repo
  const answer = yield* repo.run("bun", args, { cwd: repo.join(repo.root, scratchpad) })
  return toolDisplay(answer)
})

/**
 * Update the scratchpad's lockfile after changing its declared dependencies.
 *
 * @category programs
 */
export const bunInstall: Install = installWith(["install"])

/**
 * Restore the scratchpad's locked dependencies without allowing Bun to rewrite the lockfile.
 *
 * **Details**
 *
 * An install leaves a package the lockfile no longer names where it was, so a checkout used before the change would
 * hold more than a new one. After an install that succeeded, a prune removes those packages.
 *
 * @category programs
 */
export const bunFrozenInstall: Install = Effect.filterOrElse(
  installWith(["install", "--frozen-lockfile"]),
  ({ code }) => code !== 0,
  () => installWith(["prune", "--frozen-lockfile"])
)
