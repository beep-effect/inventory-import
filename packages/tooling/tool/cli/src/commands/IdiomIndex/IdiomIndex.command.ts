/**
 * The `index [--write | --check]` subcommand shared by the generated idiom indexes: its flags and its handler, which
 * summarises, rewrites or checks one committed index folder and prints the same report lines for every index. The
 * rule not to break: `--check` fails with `CheckFailed` whenever the committed folder differs from what is generated,
 * so a stale index cannot pass `bun run check`.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Console from "effect/Console"
import * as Data from "effect/Data"
import * as Effect from "effect/Effect"
import * as Flag from "effect/cli/Flag"

import { CheckFailed } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import type { IdiomIndexDrift, IdiomIndexFile } from "./IdiomIndex.schema.ts"
import { IdiomIndexDriftChange } from "./IdiomIndex.schema.ts"

/**
 * What one generated idiom index gives the shared `index` handler. The text fields only fill the handler's fixed
 * sentences: `command` names the `beep` group (`effect-idioms`), `directory` the repository-relative index folder,
 * `entryNoun` what a summary line counts (`modules`), `committedIndex` the index as the `--check` failure names it
 * (`module index`) and `source` what it is generated from (`installed Effect packages`).
 *
 * @category models
 */
export interface IdiomIndexCommandOptions<E, R> {
  /** The `beep` command group. */
  readonly command: string
  /** The index as the `--check` failure names it. */
  readonly committedIndex: string
  /** Compares the committed folder under a root with the generated files. */
  readonly diff: {
    (files: ReadonlyArray<IdiomIndexFile>): (repoRoot: string) => Effect.Effect<ReadonlyArray<IdiomIndexDrift>, E, R>
    (repoRoot: string, files: ReadonlyArray<IdiomIndexFile>): Effect.Effect<ReadonlyArray<IdiomIndexDrift>, E, R>
  }
  /** The index folder, relative to the root. */
  readonly directory: string
  /** What a summary line counts. */
  readonly entryNoun: string
  /** Generates the index's files from what is installed under a root. */
  readonly generate: (repoRoot: string) => Effect.Effect<ReadonlyArray<IdiomIndexFile>, E, R>
  /** What the index is generated from. */
  readonly source: string
  /** Rewrites the committed folder under a root to the generated files. */
  readonly write: {
    (files: ReadonlyArray<IdiomIndexFile>): (repoRoot: string) => Effect.Effect<ReadonlyArray<IdiomIndexDrift>, E, R>
    (repoRoot: string, files: ReadonlyArray<IdiomIndexFile>): Effect.Effect<ReadonlyArray<IdiomIndexDrift>, E, R>
  }
}

const printLines = (lines: ReadonlyArray<string>) =>
  Effect.forEach(lines, (line) => Console.log(line), { concurrency: 1, discard: true })

const refuse = (message: string) => Console.error(message).pipe(Effect.andThen(CheckFailed.make({})))

/**
 * The `--write` and `--check` flags of one generated idiom index's `index` subcommand. Callers pass the result
 * straight to `Command.make("index", …)`.
 *
 * **Details**
 *
 * `options` — The index folder `--write` regenerates, and the index and source the `--check` description names.
 *
 * Returns the `write` and `check` flags.
 *
 *
 * @category constructors
 */
export const idiomIndexFlags = (
  options: Pick<IdiomIndexCommandOptions<never, never>, "committedIndex" | "directory" | "source">
) => ({
  write: Flag.Boolean("write").pipe(Flag.withDefault(false), Flag.withDescription(`Regenerate ${options.directory}`)),
  check: Flag.Boolean("check").pipe(
    Flag.withDefault(false),
    Flag.withDescription(
      `Exit non-zero when the committed ${options.committedIndex} differs from the ${options.source}`
    )
  )
})

/**
 * What the `index` flags ask for, read once: the summary (no flag), a rewrite (`--write`), a check (`--check`), or
 * both flags at once, which the handler refuses.
 */
type IndexMode = Data.TaggedEnum<{
  readonly Summary: {}
  readonly Write: {}
  readonly Check: {}
  readonly Clash: {}
}>
const IndexMode = Data.taggedEnum<IndexMode>()

/** The two flags read into the one mode they ask for. */
const indexModeOf = (flags: { readonly write: boolean; readonly check: boolean }): IndexMode =>
  flags.write && flags.check
    ? IndexMode.Clash()
    : flags.write
      ? IndexMode.Write()
      : flags.check
        ? IndexMode.Check()
        : IndexMode.Summary()

/**
 * The handler of one generated idiom index's `index [--write | --check]` subcommand.
 *
 * **Details**
 *
 * Without a flag it prints one `<file>: <n> <entryNoun>` line per generated file other than `README.md`. `--write`
 * rewrites the committed folder and prints each repaired file, and `--check` prints each drifted file and fails when
 * the folder differs from the generated files. Passing both flags fails before anything is generated.
 *
 * `options` — The index's names and its generate, diff and write programs.
 *
 * Returns the handler for `Command.make("index", idiomIndexFlags(…), …)`.
 *
 *
 * @category programs
 */
export const idiomIndexHandler = <E, R>(options: IdiomIndexCommandOptions<E, R>) => {
  const driftLine = (drift: IdiomIndexDrift): string =>
    `${IdiomIndexDriftChange.idiomIndexDriftWords(drift.change)}: ${options.directory}/${drift.file}`
  const summaryLines = (files: ReadonlyArray<IdiomIndexFile>): ReadonlyArray<string> =>
    A.map(
      A.filter(files, (file) => file.file !== "README.md"),
      (file) => `${file.file}: ${file.entries} ${options.entryNoun}`
    )
  const writeLines = (repaired: ReadonlyArray<IdiomIndexDrift>): ReadonlyArray<string> =>
    A.match(repaired, {
      onEmpty: () => [`${options.command} index: already current.`],
      onNonEmpty: (drift) => [...A.map(drift, driftLine), `${options.command} index: wrote ${A.length(drift)} file(s).`]
    })
  return Effect.fn("IdiomIndex.indexCommand")(function* (flags: {
    readonly write: boolean
    readonly check: boolean
  }): Effect.fn.Return<void, E | CheckFailed, R | Repo> {
    const mode = indexModeOf(flags)
    if (IndexMode.$is("Clash")(mode)) {
      return yield* refuse(`beep ${options.command} index: pass --write or --check, not both.`)
    }
    const repoRoot = (yield* Repo).root
    const files = yield* options.generate(repoRoot)
    if (IndexMode.$is("Write")(mode)) {
      const repaired = yield* options.write(repoRoot, files)
      return yield* printLines(writeLines(repaired))
    }
    if (IndexMode.$is("Check")(mode)) {
      const drift = yield* options.diff(repoRoot, files)
      if (A.isReadonlyArrayNonEmpty(drift)) {
        yield* printLines(A.map(drift, driftLine))
        return yield* refuse(
          `beep ${options.command} index --check: the committed ${options.committedIndex} differs from the ${options.source}; run bun run beep ${options.command} index --write`
        )
      }
      return yield* printLines([`${options.command} index: current.`])
    }
    return yield* printLines(summaryLines(files))
  })
}
