/**
 * The tools the scratch commands start in the scratchpad: its type-check, the list of the files that reads, and its
 * install. A test gives its own of each.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"
import * as Str from "effect/String"

import type { RepoError } from "../../Cli.errors.ts"
import { scratchpadFolder } from "../../Repo.schema.ts"
import { Repo, toolDisplay } from "../../Repo.service.ts"
import { readerOf } from "../../Text.schema.ts"

const scratchpad = scratchpadFolder

/** The install that follows a change to the scratchpad's dependencies. A test gives its own. */
export type Install = Effect.Effect<{ readonly code: number; readonly output: string }, RepoError, Repo>

/** The type-check of every experiment: `tsrs -p tsconfig.json` in the scratchpad, through its `types` script. */
export const bunTypes: Install = Effect.gen(function* () {
  const repo = yield* Repo
  const answer = yield* repo.run("bun", ["run", "types"], { cwd: repo.join(repo.root, scratchpad) })
  return toolDisplay(answer)
})

/** The files the type-check reads, each absolute. A test gives its own. */
export type Listing = Effect.Effect<ReadonlyArray<string>, RepoError, Repo>

// An absolute path to a TypeScript file, as the compiler lists it.
const AbsoluteTsPath = S.String.check(S.isPattern(/^(?:\/|[A-Za-z]:[\\/]).*\.[cm]?tsx?$/))
const isAbsoluteTsPath = S.is(AbsoluteTsPath)

// What the compiler prints for `--listFilesOnly`, read as its TypeScript files; encoded, one a line.
const ProgramFiles = S.String.pipe(
  S.decodeTo(S.Array(AbsoluteTsPath), {
    decode: SchemaGetter.transform((output: string) =>
      A.filter(A.map(Str.split("\n")(output), Str.trim), isAbsoluteTsPath)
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
 * @example
 * yield* programFiles("$ tsrs -p tsconfig.json\n/repo/scratchpad/vite.config.ts\n") // ["/repo/scratchpad/vite.config.ts"]
 *
 * @category rules
 */
export const programFiles = readerOf({ codec: ProgramFiles, name: "ProgramFiles" })

/**
 * Every file the scratchpad's type-check reads, asked of the compiler itself (`tsrs -p tsconfig.json
 * --listFilesOnly`): what its `include` matches, following a linked folder, and every file those reach by an import,
 * whatever folder it is in. Walking the folder instead would guess at both.
 *
 * How the command ended is not read: with a syntax error in an experiment it prints the list and ends in failure,
 * and the error is the type-check's to report. A list that is not whole is known by what it lacks ({@link
 * scratchCheck} looks for the scratchpad's own two configuration files in it).
 *
 * @category rules
 */
export const bunFiles: Listing = Effect.gen(function* () {
  const repo = yield* Repo
  const answer = yield* repo.run("bun", ["run", "types", "--listFilesOnly"], { cwd: repo.join(repo.root, scratchpad) })
  return yield* programFiles(answer.stdout)
})

/** The test runner over the scratchpad, given the folder to run: every experiment's, or one's. */
export type RunTests = (
  folder: string
) => Effect.Effect<{ readonly code: number; readonly output: string }, RepoError, Repo>

/** `bun install` in the scratchpad, which has its own lockfile: the root's install is never touched. */
export const bunInstall: Install = Effect.gen(function* () {
  const repo = yield* Repo
  const answer = yield* repo.run("bun", ["install"], { cwd: repo.join(repo.root, scratchpad) })
  return toolDisplay(answer)
})
