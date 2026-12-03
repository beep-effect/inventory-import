/**
 * `vendor alchemy ceiling [--installed]`: whether the newest release of each Alchemy package the code imports, as npm
 * serves it under its `latest` tag, holds every block the code imports from it (goals/reference-grade, step 12). The
 * day it does, the pin in `vendor/alchemy` can give way to npm's releases, as its README says ("The way out").
 *
 * The blocks are read from every TypeScript file git lists, `vendor/`, `scratchpad/` and the patches' tests left out (`blocksIn`,
 * `AlchemyCeiling.rules.ts`). Each release's tarball is checked against the hash npm states for it, and its
 * declarations are read in memory by TypeScript's checker (`gapsIn`). With `--installed`, the packages installed in the
 * root's `node_modules` are read instead, with no network: the code type-checks against them, so they hold every
 * block, and a gap there is the command's own mistake.
 *
 * Each block a release does not hold is said on standard error as `  not held: …`, then the count, and the run fails;
 * otherwise one sentence says every block is held and the way out is open.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as Filter from "effect/Filter"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Digest from "effect/crypto/Digest"
import * as Base64 from "effect/encoding/Base64"

import { $RepoCliId } from "@beep/identity/packages"

import { RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import { readEntries } from "../../Text.schema.ts"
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
import { AlchemyRegistry } from "./AlchemyRegistry.service.ts"
import { tarMembers } from "./AlchemyTar.rules.ts"
import { Deflate } from "./Deflate.service.ts"

const $I = $RepoCliId.create("commands/Alchemy/AlchemyCeiling.task")

/**
 * The folders whose TypeScript is not read: not the code's own (`vendor/`, `scratchpad/`, `.repos/`), and the patches'
 * tests (`packages/patches/`), which read what their patch adds. Whether a patch still applies to a release, or is no
 * longer needed, is `beep patches check` and `beep patches prove` on that release, as a move of the pin runs them.
 */
const leftOut = ["vendor/", "scratchpad/", ".repos/", "packages/patches/"]

const decoder = new TextDecoder()

/** Every block of Alchemy the code imports. */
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
      Effect.map(
        Effect.flatMap(repo.exists(repo.join(repo.root, file)), (there) =>
          there ? repo.text(repo.join(repo.root, file)) : Effect.succeed("")
        ),
        (source) => ({ file, source })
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
    $I.annoteSchema("Versioned", { description: "The part of a package's manifest that states its version" })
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

/** npm's newest release of a package (its `latest` tag), its tarball checked against npm's hash and read in memory. */
const newestRelease = Effect.fn("AlchemyCeiling.newestRelease")(function* (
  name: string
): Effect.fn.Return<ReleaseFiles, RepoError, AlchemyRegistry | Deflate | Digest.Digest> {
  const registry = yield* AlchemyRegistry
  const deflate = yield* Deflate
  const digest = yield* Digest.Digest
  const listed = yield* registry.packument(name)
  const found = O.flatMap(R.get(listed["dist-tags"], "latest"), (version) =>
    O.map(R.get(listed.versions, version), (published) => ({ version, published }))
  )
  if (O.isNone(found))
    return yield* RepoError.make({ path: name, message: `${name}: npm lists no version under the tag latest` })
  const { version, published } = found.value
  const tarball = yield* registry.download({ address: published.dist.tarball, name })
  const hash = yield* digest.digest(Digest.sha512, tarball)
  const sha512 = `sha512-${Base64.encode(hash)}`
  if (sha512 !== published.dist.integrity)
    return yield* RepoError.make({
      path: published.dist.tarball,
      message: `${name} ${version}: the tarball's hash is ${sha512}, where npm states ${published.dist.integrity}`
    })
  const tar = yield* deflate.gunzip({ bytes: tarball, what: published.dist.tarball })
  const members = yield* Result.match(tarMembers(tar), {
    onFailure: (why) =>
      Effect.fail(RepoError.make({ path: published.dist.tarball, message: `${name} ${version}: ${why}` })),
    onSuccess: Effect.succeed
  })
  const files = A.filterMap(
    members,
    Filter.fromPredicateOption((member) =>
      O.flatMap(member.content, (content) => {
        const path = Str.replace(/^[^/]+\//, "")(member.name)
        return isDeclarationFile(path) ? O.some([path, decoder.decode(content)] as const) : O.none()
      })
    )
  )
  return {
    release: AlchemyRelease.make({ name, version, from: published.dist.tarball }),
    files: R.fromEntries(files)
  }
})

/** The run: the blocks, the releases, and what they do not hold. */
export const alchemyCeiling = Effect.fn("vendor.alchemy.ceiling")(function* (options: {
  readonly installed: boolean
}): Effect.fn.Return<void, RepoError, Repo | AlchemyRegistry | Deflate | Digest.Digest> {
  const blocks = yield* codeBlocks()
  const names = packagesOf(blocks)
  const releases = yield* Effect.forEach(
    names,
    (name): Effect.Effect<ReleaseFiles, RepoError, Repo | AlchemyRegistry | Deflate | Digest.Digest> =>
      options.installed ? installedRelease(name) : newestRelease(name),
    { concurrency: 1 }
  )
  const gaps = gapsIn({ releases, blocks })
  const sentence = ceilingSentence({
    installed: options.installed,
    releases: A.map(releases, ({ release }) => release),
    blocks: blocks.length,
    gaps: gaps.length
  })
  if (A.isReadonlyArrayNonEmpty(gaps)) {
    yield* Effect.forEach(gaps, (gap) => Console.error(gapLine(gap)), { concurrency: 1, discard: true })
    return yield* RepoError.make({ path: "vendor/alchemy", message: sentence })
  }
  yield* Console.error(sentence)
})
