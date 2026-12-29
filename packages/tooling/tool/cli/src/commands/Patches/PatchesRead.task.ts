/**
 * What every `patches` command reads and runs: the patches as they are kept, a package without its patches in a
 * folder of its own, and `git apply`, which says whether a patch applies there.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Filter from "effect/Filter"
import { constVoid, dual } from "effect/Function"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { withStatics } from "@beep/schema/SchemaUtils"

import { RepoError } from "../../Cli.errors.ts"
import type { ToolAnswer } from "../../Repo.service.ts"
import { Repo } from "../../Repo.service.ts"
import { jsoncOf, readLine } from "../../Text.schema.ts"
import { $I } from "../../internal/identity.ts"
import type { PatchFile, PatchHeader, PatchSet, Patches, Refused } from "./Patches.schema.ts"
import { ImportingManifest, patchHeader, patchInventory } from "./Patches.schema.ts"
import { patchesFolder, readPatch } from "./Patches.schema.ts"

/**
 * A patch file and what its text names
 *
 * @category models
 */
export type { PatchFile } from "./Patches.schema.ts"

/**
 * The ordered patches of one package
 *
 * @category models
 */
export type { PatchSet } from "./Patches.schema.ts"

/**
 * The first patch git could not apply
 *
 * @category models
 */
export type { Refused } from "./Patches.schema.ts"

const isPatch = Str.endsWith(".patch")
const byName = Order.mapInput(Order.String, (entry: { readonly name: string }) => entry.name)

/**
 * Reads the patches workspace. A folder with no patch in it is no package's patches, so a package whose last patch
 * was dropped leaves nothing behind but its folder.
 *
 * @category programs
 */
export const readPatches = Effect.fn("Patches.readPatches")(function* (): Effect.fn.Return<Patches, RepoError, Repo> {
  const repo = yield* Repo
  const home = repo.join(repo.root, patchesFolder)
  const entries = yield* repo.entries(home)
  const folders = A.sort(
    A.filter(
      entries,
      (entry) =>
        entry.directory && entry.name !== "test" && entry.name !== "node_modules" && !Str.startsWith(".")(entry.name)
    ),
    byName
  )
  const sets = yield* Effect.forEach(
    folders,
    Effect.fnUntraced(function* (folder): Effect.fn.Return<PatchSet, RepoError> {
      const inside = yield* repo.entries(folder.path)
      const files = A.sort(
        A.filter(inside, (entry) => !entry.directory && isPatch(entry.name)),
        byName
      )
      const patches = yield* Effect.forEach(
        files,
        Effect.fnUntraced(function* (entry): Effect.fn.Return<PatchFile, RepoError> {
          const text = yield* repo.text(entry.path)
          const read = yield* readPatch(text)
          return patchInventory.file({
            name: entry.name,
            file: `${patchesFolder}/${folder.name}/${entry.name}`,
            absolute: entry.path,
            text,
            read
          })
        }),
        { concurrency: 1 }
      )
      return patchInventory.set({ name: folder.name, built: `${patchesFolder}/${folder.name}.patch`, patches })
    }),
    { concurrency: 1 }
  )
  return patchInventory.read({
    sets: A.filter(sets, (set) => A.isReadonlyArrayNonEmpty(set.patches)),
    builtFiles: A.map(
      A.sort(
        A.filter(entries, (entry) => !entry.directory && isPatch(entry.name)),
        byName
      ),
      (entry) => `${patchesFolder}/${entry.name}`
    )
  })
})

/**
 * The file bun reads for a package: its patches one after another, in the order of their names, each with its
 * header. bun and `git apply` both read past the text above a diff.
 *
 * @category converting
 */
export const builtText = (set: PatchSet): string =>
  A.join(
    A.map(set.patches, (patch) => (Str.endsWith("\n")(patch.text) ? patch.text : `${patch.text}\n`)),
    ""
  )

/**
 * The header a package's patches share, when each has one and all name the same package and the same resolution.
 *
 * @category getters
 */
export const headerOf = (set: PatchSet): O.Option<PatchHeader> => {
  const headers = A.filterMap(
    set.patches,
    Filter.fromPredicateOption((patch) => patchHeader(patch.read))
  )
  const first = A.head(headers)
  return O.filter(
    first,
    (header) =>
      headers.length === set.patches.length &&
      A.every(headers, (other) => other.package === header.package && other.appliesTo === header.appliesTo)
  )
}

/**
 * Whether a resolution names a file kept in the repository (`vendor/alchemy/alchemy.run-domain-734c27a.tgz`), and
 * not a version of a registry.
 *
 * @category predicates
 */
export const isKeptFile = (appliesTo: string): boolean => Str.endsWith(".tgz")(appliesTo)

/** The packages `bun.lock` resolves: each entry's first item is the package and its resolution, `name@resolution`. */
class BunLock extends S.Opaque<BunLock, { readonly brand: unique symbol }>()(
  S.Struct({
    packages: S.Record(S.String, S.TupleWithRest(S.Tuple([S.String]), [S.Unknown])).pipe(
      S.annotateKey({ description: "Each resolved package, its entry first naming it as name@resolution" }),
      S.withDecodingDefaultKey(Effect.succeed({}))
    )
  }).pipe($I.annotate("BunLock", { description: "The packages bun.lock resolves" }))
) {}
/** `BunLock` as it is written. */
declare namespace BunLock {
  export interface Encoded {
    readonly packages?: { readonly [key: string]: readonly [string, ...ReadonlyArray<unknown>] }
  }
}

/** `bun.lock` as it is written: JSON with trailing commas. */
const BunLockText = jsoncOf(BunLock).pipe(
  withStatics((schema) => ({
    decodeOption: S.decodeOption(schema)
  }))
)

/**
 * Every resolution `bun.lock` holds for a package, from the lockfile's text: what follows `name@` in the first item
 * of a package's entry. A lockfile that does not read holds none.
 *
 * **Example** (Reading resolved versions from the Bun lockfile)
 *
 * ```ts
 * import { resolutionsOf } from "./PatchesRead.task.ts"
 *
 * resolutionsOf("effect")('{ "packages": { "effect": ["effect@4.1.5", "", {}, "sha512-…"], } }') // => ["4.1.5"]
 * ```
 *
 * @category getters
 */
export const resolutionsOf =
  (name: string) =>
  (lock: string): ReadonlyArray<string> => {
    const named = `${name}@`
    return A.dedupe(
      A.flatMap(O.toArray(BunLockText.decodeOption(lock)), ({ packages }) =>
        A.filterMap(R.values(packages), ([resolved]) =>
          Str.startsWith(named)(resolved) ? Result.succeed(Str.slice(named.length)(resolved)) : Result.failVoid
        )
      )
    )
  }

/**
 * What a tool wrote, as one line a person can read beside a path: its first line that says something.
 *
 * @category getters
 */
export const firstLine = (said: string): string =>
  O.getOrElse(A.findFirst(A.map(Str.split("\n")(said), Str.trim), Str.isNonEmpty), () => "it said nothing")

const failed: {
  (what: string): (path: string) => (said: string) => RepoError
  (path: string, what: string): (said: string) => RepoError
} = dual(
  2,
  (path: string, what: string): ((said: string) => RepoError) =>
    (said: string) =>
      RepoError.make({ path, message: `${path}: ${what}: ${firstLine(said)}` })
)

/**
 * Runs `use` with a new empty folder outside the repository, and removes the folder afterwards whatever happened.
 *
 * @category programs
 */
export const inTempFolder = Effect.fn("Patches.inTempFolder")(function* <Value, E, R>(
  use: (dir: string) => Effect.Effect<Value, E, R>
): Effect.fn.Return<Value, E | RepoError, R | Repo> {
  const repo = yield* Repo
  return yield* Effect.acquireUseRelease(
    Effect.gen(function* () {
      const made = yield* repo.run("mktemp", ["-d"])
      const dir = yield* readLine(made.stdout)
      if (made.code !== 0 || Str.isEmpty(dir)) return yield* failed("mktemp", "no temporary folder")(made.stderr)
      return dir
    }),
    use,
    (dir) => Effect.ignore(repo.remove(dir), { log: "Debug", message: "A temporary folder could not be removed" })
  )
})

/**
 * Unpacks a kept file (an npm tarball, whose files are under `package/`) into a folder, as the package's root.
 *
 * @category programs
 */
export const unpack: {
  /**
   * Data-last. Naming an unreadable archive.
   *
   * **Example** (Naming an unreadable archive)
   *
   * ```ts
   * import { unpack } from "./PatchesRead.task.ts"
   * import * as Effect from "effect/Effect"
   * import { Repo } from "../../Repo.service.ts"
   * import { inTree } from "../../../test/support/tree.ts"
   *
   * const task = Effect.gen(function* () {
   *   const repo = yield* Repo
   *   const failure = yield* Effect.flip(unpack(repo.join(repo.root, "restored"))("damaged.tgz"))
   *   return failure.path
   * })
   * const result = await Effect.runPromise(inTree({"damaged.tgz":"plain text"}, task))
   * result // => "damaged.tgz"
   * ```
   */
  (into: string): (keptFile: string) => Effect.Effect<void, RepoError, Repo>
  /**
   * Data-first. Reading a file from a kept package archive.
   *
   * **Example** (Reading a file from a kept package archive)
   *
   * ```ts
   * import { unpack } from "./PatchesRead.task.ts"
   * import * as Effect from "effect/Effect"
   * import { Repo } from "../../Repo.service.ts"
   * import { inTree } from "../../../test/support/tree.ts"
   *
   * const task = Effect.gen(function* () {
   *   const repo = yield* Repo
   *   yield* repo.run("tar", ["-czf", "sample.tgz", "package"], { cwd: repo.root })
   *   const into = repo.join(repo.root, "restored")
   *   yield* unpack("sample.tgz", into)
   *   return yield* repo.text(repo.join(into, "label.txt"))
   * })
   * const result = await Effect.runPromise(inTree({"package/label.txt":"sample"}, task))
   * result // => "sample"
   * ```
   */
  (keptFile: string, into: string): Effect.Effect<void, RepoError, Repo>
} = dual(
  2,
  Effect.fn("Patches.unpack")(function* (keptFile: string, into: string): Effect.fn.Return<void, RepoError, Repo> {
    const repo = yield* Repo
    const made = yield* repo.run("mkdir", ["-p", into])
    if (made.code !== 0) return yield* failed(into, "could not be made")(made.stderr)
    const answer = yield* repo.run("tar", ["-xzf", repo.join(repo.root, keptFile), "-C", into, "--strip-components=1"])
    if (answer.code !== 0) return yield* failed(keptFile, "could not be unpacked")(answer.stderr)
  })
)

/**
 * `git apply` in a folder that is a package's root. The folder is never read as part of a repository, the one
 * around it included: inside one, git leaves out every path it thinks is outside the folder it was started in.
 *
 * @category programs
 */
export const gitApply: {
  /**
   * Data-last. Checking whether a replacement still applies.
   *
   * **Example** (Checking whether a replacement still applies)
   *
   * ```ts
   * import { gitApply } from "./PatchesRead.task.ts"
   * import * as Effect from "effect/Effect"
   * import { Repo } from "../../Repo.service.ts"
   * import { inTree } from "../../../test/support/tree.ts"
   *
   * const patch = "--- a/label.txt\n+++ b/label.txt\n@@ -1 +1 @@\n-old\n+new\n"
   *
   * const task = Effect.gen(function* () {
   *   const repo = yield* Repo
   *   const answer = yield* gitApply(["--check"], repo.join(repo.root, "change.patch"))(repo.root)
   *   return answer.code !== 0
   * })
   * const result = await Effect.runPromise(inTree({"label.txt":"different\n","change.patch":patch}, task))
   * result // => true
   * ```
   */
  (flags: ReadonlyArray<string>, patch: string): (dir: string) => Effect.Effect<ToolAnswer, RepoError, Repo>
  /**
   * Data-first. Applying a single-line replacement.
   *
   * **Example** (Applying a single-line replacement)
   *
   * ```ts
   * import { gitApply } from "./PatchesRead.task.ts"
   * import * as Effect from "effect/Effect"
   * import { Repo } from "../../Repo.service.ts"
   * import { inTree } from "../../../test/support/tree.ts"
   *
   * const patch = "--- a/label.txt\n+++ b/label.txt\n@@ -1 +1 @@\n-old\n+new\n"
   *
   * const task = Effect.gen(function* () {
   *   const repo = yield* Repo
   *   yield* gitApply(repo.root, [], repo.join(repo.root, "change.patch"))
   *   return yield* repo.text(repo.join(repo.root, "label.txt"))
   * })
   * const result = await Effect.runPromise(inTree({"label.txt":"old\n","change.patch":patch}, task))
   * result // => "new\n"
   * ```
   */
  (dir: string, flags: ReadonlyArray<string>, patch: string): Effect.Effect<ToolAnswer, RepoError, Repo>
} = dual(
  3,
  Effect.fn("Patches.gitApply")(function* (
    dir: string,
    flags: ReadonlyArray<string>,
    patch: string
  ): Effect.fn.Return<ToolAnswer, RepoError, Repo> {
    const repo = yield* Repo
    return yield* repo.run("git", ["apply", ...flags, patch], {
      cwd: dir,
      env: R.singleton("GIT_CEILING_DIRECTORIES", repo.dirname(dir))
    })
  })
)

/**
 * Applies a package's patches in a folder, one after another, as bun does. It stops at the first that does not
 * apply and names it.
 *
 * @category programs
 */
export const applyEach: {
  /**
   * Data-last. Refusing a patch against different content.
   *
   * **Example** (Refusing a patch against different content)
   *
   * ```ts
   * import { applyEach, readPatches } from "./PatchesRead.task.ts"
   * import * as Effect from "effect/Effect"
   * import { Repo } from "../../Repo.service.ts"
   * import { inTree } from "../../../test/support/tree.ts"
   * import * as O from "effect/Option"
   * import { patchesFolder } from "./Patches.schema.ts"
   *
   * const patch = "--- a/label.txt\n+++ b/label.txt\n@@ -1 +1 @@\n-old\n+new\n"
   *
   * const task = Effect.gen(function* () {
   *   const repo = yield* Repo
   *   const inventory = yield* readPatches()
   *   const set = O.getOrThrow(O.fromUndefinedOr(inventory.sets[0]))
   *   const refused = yield* applyEach(repo.join(repo.root, "sample"))(set)
   *   return O.isSome(refused)
   * })
   * const result = await Effect.runPromise(inTree({[patchesFolder+"/sample/01.patch"]:patch,"sample/label.txt":"different\n"}, task))
   * result // => true
   * ```
   */
  (dir: string): (set: PatchSet) => Effect.Effect<O.Option<Refused>, RepoError, Repo>
  /**
   * Data-first. Applying a package’s ordered changes.
   *
   * **Example** (Applying a package’s ordered changes)
   *
   * ```ts
   * import { applyEach, readPatches } from "./PatchesRead.task.ts"
   * import * as Effect from "effect/Effect"
   * import { Repo } from "../../Repo.service.ts"
   * import { inTree } from "../../../test/support/tree.ts"
   * import * as O from "effect/Option"
   * import { patchesFolder } from "./Patches.schema.ts"
   *
   * const patch = "--- a/label.txt\n+++ b/label.txt\n@@ -1 +1 @@\n-old\n+new\n"
   *
   * const task = Effect.gen(function* () {
   *   const repo = yield* Repo
   *   const inventory = yield* readPatches()
   *   const set = O.getOrThrow(O.fromUndefinedOr(inventory.sets[0]))
   *   const refused = yield* applyEach(set, repo.join(repo.root, "sample"))
   *   return O.isNone(refused) && (yield* repo.text(repo.join(repo.root, "sample/label.txt"))) === "new\n"
   * })
   * const result = await Effect.runPromise(inTree({[patchesFolder+"/sample/01.patch"]:patch,"sample/label.txt":"old\n"}, task))
   * result // => true
   * ```
   */
  (set: PatchSet, dir: string): Effect.Effect<O.Option<Refused>, RepoError, Repo>
} = dual(
  2,
  Effect.fn("Patches.applyEach")(function* (
    set: PatchSet,
    dir: string
  ): Effect.fn.Return<O.Option<Refused>, RepoError, Repo> {
    return yield* Effect.findFirstFilter(set.patches, (patch) =>
      gitApply(dir, [], patch.absolute).pipe(
        Effect.map((answer) =>
          answer.code === 0
            ? Result.failVoid
            : Result.fromOption(patchInventory.refused({ patch, said: firstLine(answer.stderr) }), constVoid)
        )
      )
    )
  })
)

/**
 * Where a package is installed, from the root.
 *
 * @category getters
 */
export const installedAt = (name: string): string => `node_modules/${name}`

/**
 * The packages the patches' tests can import that are installed and import this one, by themselves or through one
 * another. A test run beside a changed copy of a package needs them copied there too, or they would find the
 * installed one.
 *
 * **Example** (Finding what reaches an engine through the library that calls it)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import { inTree, json } from "../../../test/support/tree.ts"
 * import { importersOf } from "./PatchesRead.task.ts"
 *
 * const tree = {
 *   "packages/patches/package.json": json({ dependencies: { engine: "1.0.0", library: "1.0.0" } }),
 *   "node_modules/engine/package.json": json({ name: "engine" }),
 *   "node_modules/library/package.json": json({ name: "library", dependencies: { engine: "1.0.0" } })
 * }
 * const importers = await Effect.runPromise(inTree(tree, importersOf("engine")))
 * importers // => ["library"]
 * ```
 *
 * @category programs
 */
export const importersOf = Effect.fn("Patches.importersOf")(function* (
  name: string
): Effect.fn.Return<ReadonlyArray<string>, RepoError, Repo> {
  const repo = yield* Repo
  const read = repo.json(ImportingManifest)
  const workspace = yield* read(repo.join(repo.root, patchesFolder, "package.json"))
  const tested = A.dedupe([...R.keys(workspace.dependencies), ...R.keys(workspace.devDependencies)])
  const installed = yield* Effect.filter(
    A.filter(tested, (other) => other !== name),
    (other) => repo.exists(repo.join(repo.root, installedAt(other), "package.json"))
  )
  const imports = yield* Effect.forEach(
    installed,
    (other) =>
      Effect.map(read(repo.join(repo.root, installedAt(other), "package.json")), (manifest) => ({
        name: other,
        imported: [...R.keys(manifest.dependencies), ...R.keys(manifest.peerDependencies)]
      })),
    { concurrency: 1 }
  )
  const reaching = (found: ReadonlyArray<string>): ReadonlyArray<string> => {
    const next = A.filter(
      imports,
      (other) =>
        !A.contains(found, other.name) &&
        A.some(other.imported, (imported) => imported === name || A.contains(found, imported))
    )
    return A.isReadonlyArrayEmpty(next) ? found : reaching([...found, ...A.map(next, (other) => other.name)])
  }
  return reaching([])
})

/**
 * Whether what is installed for a package holds every change a file bun applies writes: the file comes back out of
 * it cleanly. An install made before the file last changed does not, and neither does one bun made without it.
 *
 * @category programs
 */
export const holdsPatches: {
  /**
   * Data-last. Recognizing an installed package before patching.
   *
   * **Example** (Recognizing an installed package before patching)
   *
   * ```ts
   * import { holdsPatches } from "./PatchesRead.task.ts"
   * import * as Effect from "effect/Effect"
   * import { inTree } from "../../../test/support/tree.ts"
   *
   * const patch = "--- a/label.txt\n+++ b/label.txt\n@@ -1 +1 @@\n-old\n+new\n"
   *
   * const task = holdsPatches("change.patch")("sample")
   * const result = await Effect.runPromise(inTree({"node_modules/sample/label.txt":"old\n","change.patch":patch}, task))
   * result // => false
   * ```
   */
  (built: string): (name: string) => Effect.Effect<boolean, RepoError, Repo>
  /**
   * Data-first. Recognizing the installed patched content.
   *
   * **Example** (Recognizing the installed patched content)
   *
   * ```ts
   * import { holdsPatches } from "./PatchesRead.task.ts"
   * import * as Effect from "effect/Effect"
   * import { inTree } from "../../../test/support/tree.ts"
   *
   * const patch = "--- a/label.txt\n+++ b/label.txt\n@@ -1 +1 @@\n-old\n+new\n"
   *
   * const task = holdsPatches("sample", "change.patch")
   * const result = await Effect.runPromise(inTree({"node_modules/sample/label.txt":"new\n","change.patch":patch}, task))
   * result // => true
   * ```
   */
  (name: string, built: string): Effect.Effect<boolean, RepoError, Repo>
} = dual(
  2,
  Effect.fn("Patches.holdsPatches")(function* (
    name: string,
    built: string
  ): Effect.fn.Return<boolean, RepoError, Repo> {
    const repo = yield* Repo
    const installed = repo.join(repo.root, installedAt(name))
    if (!(yield* repo.exists(installed))) return false
    const answer = yield* gitApply(installed, ["--check", "--reverse"], repo.join(repo.root, built))
    return answer.code === 0
  })
)
