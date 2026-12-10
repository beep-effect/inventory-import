/**
 * `vendor alchemy ceiling`: whether the Alchemy release installed in the root's `node_modules` holds every block the
 * code imports from it.
 *
 * **Details**
 *
 * The blocks are read from every TypeScript file git lists, `vendor/` and the patches' tests left out (`blocksIn`,
 * `AlchemyCeiling.rules.ts`). The installed packages are read from disk, with no network: the code type-checks
 * against them, so they hold every block, and a gap there is the command's own mistake.
 *
 * Each block a release does not hold is said on standard error as `  not held: …`, then the count, and the run fails;
 * otherwise one sentence says every block is held.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as Filter from "effect/Filter"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import { readEntries } from "../../Text.schema.ts"
import { $I } from "../../internal/identity.ts"
import type { ReleaseFiles } from "./AlchemyCeiling.rules.ts"
import {
  alchemyModule,
  blocksIn,
  blocksOf,
  ceilingSentence,
  gapLine,
  gapsIn,
  isDeclarationFile
} from "./AlchemyCeiling.rules.ts"
import type { AlchemyBlock } from "./AlchemyCeiling.schema.ts"
import { AlchemyRelease } from "./AlchemyCeiling.schema.ts"

/**
 * Scan application imports and exclude vendored sources and tests of patched APIs.
 * Patch applicability and necessity are checked separately by `beep patches check` and `beep patches prove`.
 */
const leftOut = ["vendor/", ".repos/", "packages/patches/"]

/**
 * Every block of Alchemy the code imports.
 *
 * @category programs
 */
export const codeBlocks = Effect.fn("AlchemyCeiling.codeBlocks")(function* (): Effect.fn.Return<
  ReadonlyArray<AlchemyBlock>,
  RepoError,
  Repo
> {
  const repo = yield* Repo
  const git = yield* repo.run("git", [
    "ls-files",
    "-z",
    "--cached",
    "--others",
    "--exclude-standard",
    "--deduplicate",
    "--",
    "*.ts",
    "*.tsx"
  ])
  if (git.code !== 0)
    return yield* RepoError.make({ path: repo.root, message: `git ls-files failed: ${Str.trim(git.stderr)}` })
  const entries = yield* readEntries(git.stdout)
  const listed = A.filter(entries, (file) => !A.some(leftOut, (folder) => Str.startsWith(folder)(file)))
  const read = yield* Effect.forEach(
    listed,
    (file) =>
      repo.exists(repo.join(repo.root, file)).pipe(
        Effect.flatMap((there) => (there ? repo.text(repo.join(repo.root, file)) : Effect.succeed(""))),
        Effect.map((source) => ({ file, source }))
      ),
    { concurrency: 16 }
  )
  const mentioning = A.filter(
    read,
    ({ source }) => Str.includes('"alchemy')(source) || Str.includes('"@alchemy.run/')(source)
  )
  return blocksOf(A.map(mentioning, ({ file, source }) => ({ file, reads: blocksIn({ file, source }) })))
})

/** The packages the blocks come from, each once, in order. */
const packagesOf = (blocks: ReadonlyArray<AlchemyBlock>): ReadonlyArray<string> =>
  A.dedupe(
    A.filterMap(
      blocks,
      Filter.fromPredicateOption((block) => O.map(alchemyModule(block.module), ({ name }) => name))
    )
  )

/** A package's version, as its manifest states it. */
class Versioned extends S.Opaque<Versioned, { readonly brand: unique symbol }>()(
  S.Struct({ version: S.String }).pipe(
    $I.annotate("Versioned", { description: "The part of a package's manifest that states its version" })
  )
) {}

/** `Versioned` as it is written. */
declare namespace Versioned {
  export interface Encoded {
    readonly version: string
  }
}

/** The release installed in the root's `node_modules`, its files read from disk. */
const installedRelease = Effect.fn("AlchemyCeiling.installedRelease")(function* (
  name: string
): Effect.fn.Return<ReleaseFiles, RepoError, Repo> {
  const repo = yield* Repo
  const folder = repo.join(repo.root, "node_modules", name)
  const manifest = yield* repo.json(Versioned)(repo.join(folder, "package.json"))
  const tree = yield* repo.tree(folder)
  const paths = A.filter(tree, (path) => isDeclarationFile(path) && !Str.includes("node_modules/")(path))
  const texts = yield* Effect.forEach(
    paths,
    (path) => Effect.map(repo.text(repo.join(folder, path)), (text) => [path, text] as const),
    { concurrency: 16 }
  )
  return {
    release: AlchemyRelease.make({ name, version: manifest.version, from: repo.relative(folder, repo.root) }),
    files: R.fromEntries(texts)
  }
})

/**
 * The run: the blocks, the installed releases, and what they do not hold.
 *
 * @category programs
 */
export const alchemyCeiling = Effect.fn("vendor.alchemy.ceiling")(function* (): Effect.fn.Return<
  void,
  RepoError,
  Repo
> {
  const blocks = yield* codeBlocks()
  const names = packagesOf(blocks)
  const releases = yield* Effect.forEach(names, installedRelease, { concurrency: 1 })
  const gaps = gapsIn({ releases, blocks })
  const sentence = ceilingSentence({
    releases: A.map(releases, ({ release }) => release),
    blocks: blocks.length,
    gaps: gaps.length
  })
  if (A.isReadonlyArrayNonEmpty(gaps)) {
    yield* Effect.forEach(gaps, (gap) => Console.error(gapLine(gap)), { concurrency: 1, discard: true })
    return yield* RepoError.make({ path: "node_modules", message: sentence })
  }
  yield* Console.error(sentence)
})
