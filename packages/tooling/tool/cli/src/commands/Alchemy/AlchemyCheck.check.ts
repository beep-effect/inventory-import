/**
 * `vendor alchemy check`: the Alchemy packages kept as files are the ones the pinned source manifest names, hash
 * for hash, and the root's `overrides`, every workspace's version, the lockfile and the README's table agree with it.
 * It changes nothing and needs no network. Each problem is printed on standard error as `  wrong: …`, then the count,
 * and the run fails; otherwise one sentence says what agreed. Every sentence is the one the Python script it replaced printed for `--check`;
 * the rules are `problems` (`AlchemyPin.rules.ts`).
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Digest from "effect/crypto/Digest"
import * as Base64 from "effect/encoding/Base64"

import { RepoError } from "../../Cli.errors.ts"
import { Manifest } from "../../Repo.schema.ts"
import { Repo } from "../../Repo.service.ts"
import { readEntries, readLine } from "../../Text.schema.ts"
import { Pin } from "./Alchemy.schema.ts"
import type { KeptFile, PinState } from "./AlchemyPin.rules.ts"
import { checkedSentence, inLock, inconsistent, problems, vendorFolder } from "./AlchemyPin.rules.ts"

/**
 * The pin, as `sources.json` holds it.
 *
 * @category programs
 */
export const readPin = Effect.gen(function* () {
  const repo = yield* Repo
  return yield* repo.json(Pin)(repo.join(repo.root, vendorFolder, "sources.json"))
})

/**
 * The paths `git ls-files -z` prints for `args`, in git's order: a failure of git is a `RepoError` with its first line.
 *
 * @category programs
 */
export const gitListed = Effect.fn("Alchemy.gitListed")(function* (
  args: ReadonlyArray<string>
): Effect.fn.Return<ReadonlyArray<string>, RepoError, Repo> {
  const repo = yield* Repo
  const listed = yield* repo.run("git", ["ls-files", "-z", ...args])
  if (listed.code !== 0) {
    const said = yield* readLine(listed.stderr)
    return yield* RepoError.make({ path: "git", message: `git ls-files failed: ${said}` })
  }
  return yield* readEntries(listed.stdout)
})

/**
 * Existing manifests matched by the root workspace globs, in git's order. The scratchpad has its own install.
 *
 * @category programs
 */
export const workspaceManifests = Effect.gen(function* () {
  const repo = yield* Repo
  const root = yield* repo.json(Manifest)(repo.join(repo.root, "package.json"))
  const patterns = Manifest.workspacePathspecs(root)
  if (A.isReadonlyArrayEmpty(patterns)) return []
  const entries = yield* gitListed(["--cached", "--others", "--exclude-standard", "--", ...patterns])
  return yield* Effect.filter(entries, (path) => repo.exists(repo.join(repo.root, path)), { concurrency: 1 })
})

/**
 * The hash the lockfile names a file by: `sha512-` and the SHA-512 of its bytes in base64.
 *
 * **Example** (Writing the SHA-512 integrity of empty input)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
import * as Digest from "effect/crypto/Digest"
 * import { integrityOf } from "./AlchemyCheck.check.ts"
 *
 * const digest = await Effect.runPromise(integrityOf(new Uint8Array(0)).pipe(Effect.provide(Digest.layerWebCrypto)))
 * digest // => "sha512-z4PhNX7vuL3xVChQ1m2AB9Yg5AULVxXcg/SpIdNs6c5H0NE8XYXysP+DGNKHfuwvY7kxvUdBeoGlODJ6+SfaPg=="
 * ```
 *
 * @category programs
 */
export const integrityOf = Effect.fn("AlchemyCheck.integrityOf")(function* (
  bytes: Uint8Array
): Effect.fn.Return<string, never, Digest.Digest> {
  const digest = yield* Digest.Digest
  const hash = yield* digest.digest(Digest.sha512, bytes)
  return `sha512-${Base64.encode(hash)}`
})

/**
 * Everything the check reads, read now.
 *
 * @category programs
 */
export const pinState = Effect.fn("AlchemyCheck.pinState")(function* (
  pin: Pin
): Effect.fn.Return<PinState, RepoError, Repo | Digest.Digest> {
  const repo = yield* Repo
  const folder = repo.join(repo.root, vendorFolder)
  const manifestAt = (path: string) => repo.json(S.Unknown)(repo.join(repo.root, path))
  const entries = yield* repo.entries(folder)
  const onDisk = A.filterMap(entries, (entry) =>
    Str.endsWith(".tgz")(entry.name) ? Result.succeed(entry.name) : Result.failVoid
  )
  const kept = yield* Effect.forEach(
    A.filter(pin.packages, (source) => A.contains(onDisk, source.file)),
    Effect.fnUntraced(function* (source): Effect.fn.Return<KeptFile, RepoError, Digest.Digest> {
      const bytes = yield* repo.bytes(repo.join(folder, source.file))
      return { file: source.file, sha256: yield* repo.sha256(bytes), integrity: yield* integrityOf(bytes) }
    }),
    { concurrency: 4 }
  )
  const paths = yield* workspaceManifests
  const workspaces = yield* Effect.forEach(
    paths,
    (path) => Effect.map(manifestAt(path), (manifest) => ({ path, manifest })),
    { concurrency: 1 }
  )
  return {
    pin,
    onDisk,
    kept,
    root: yield* manifestAt("package.json"),
    workspaces,
    lock: yield* repo.text(repo.join(repo.root, "bun.lock")),
    readme: yield* repo.text(repo.join(folder, "README.md"))
  }
})

/**
 * The check of a pin: each problem said on standard error and the run failed, or the sentence that says it agrees.
 *
 * @category programs
 */
export const alchemyCheck = Effect.fn("AlchemyCheck.alchemyCheck")(function* (
  pin: Pin
): Effect.fn.Return<void, RepoError, Repo | Digest.Digest> {
  const state = yield* pinState(pin)
  const found = problems(state)
  yield* Effect.forEach(found, (line) => Console.error(`  wrong: ${line}`), { concurrency: 1, discard: true })
  if (A.isReadonlyArrayNonEmpty(found))
    return yield* RepoError.make({ path: vendorFolder, message: inconsistent(found.length) })
  yield* Console.error(checkedSentence({ pin, named: inLock({ pin, lock: state.lock }) }))
})
