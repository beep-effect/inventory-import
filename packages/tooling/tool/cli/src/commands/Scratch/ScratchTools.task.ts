/**
 * The tools the scratch commands start in the scratchpad: its type-check, the list of the files that reads, and its
 * install. A test gives its own of each.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Str from "effect/String"

import type { RepoError } from "../../Cli.errors.ts"
import { scratchpadFolder } from "../../Repo.schema.ts"
import { Repo } from "../../Repo.service.ts"

const scratchpad = scratchpadFolder

/** The install that follows a change to the scratchpad's dependencies. A test gives its own. */
export type Install = Effect.Effect<{ readonly code: number; readonly output: string }, RepoError, Repo>

/** The type-check of every experiment: `tsrs -p tsconfig.json` in the scratchpad, through its `types` script. */
export const bunTypes: Install = Effect.gen(function* () {
  const repo = yield* Repo
  const answer = yield* repo.run("bun", ["run", "types"], { cwd: repo.join(repo.root, scratchpad) })
  return { code: answer.code, output: Str.trim(`${answer.stdout}\n${answer.stderr}`) }
})

/** The files the type-check reads, each absolute. A test gives its own. */
export type Listing = Effect.Effect<ReadonlyArray<string>, RepoError, Repo>

/**
 * The TypeScript files in what the compiler prints for `--listFilesOnly`: one absolute path a line, other lines (a
 * runner's own, an error's) left out.
 *
 * @example
 * programFiles("$ tsrs -p tsconfig.json\n/repo/scratchpad/vite.config.ts\n") // ["/repo/scratchpad/vite.config.ts"]
 *
 * @category rules
 */
export const programFiles = (output: string): ReadonlyArray<string> =>
  A.filter(A.map(Str.split("\n")(output), Str.trim), (line) => /^(?:\/|[A-Za-z]:[\\/]).*\.[cm]?tsx?$/.test(line))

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
  return programFiles(answer.stdout)
})

/** The test runner over the scratchpad, given the folder to run: every experiment's, or one's. */
export type RunTests = (
  folder: string
) => Effect.Effect<{ readonly code: number; readonly output: string }, RepoError, Repo>

/** `bun install` in the scratchpad, which has its own lockfile: the root's install is never touched. */
export const bunInstall: Install = Effect.gen(function* () {
  const repo = yield* Repo
  const answer = yield* repo.run("bun", ["install"], { cwd: repo.join(repo.root, scratchpad) })
  return { code: answer.code, output: Str.trim(`${answer.stdout}\n${answer.stderr}`) }
})
