/**
 * Copies the used subset of beep-effect's private kit packages (`@beep/types`, `@beep/schema`,
 * `@beep/utils`) into the foundation packages' folder, from one beep-effect commit, and records every file's source hash in
 * the package's `vendor.json`. `vendor check` then fails whenever a vendored file stops matching its source.
 *
 * **Details**
 *
 * The subset is computed, not hand-listed: the import closure of the entries in `VendorSubset.data.ts`, plus the
 * tests named there. Source files are copied byte for byte under a one-line provenance header. Test files get the
 * import rewrites listed there, recorded per file. A source or test file is patched only by a listed patch, each with
 * its reason, recorded in `vendor.json` and named in the file's provenance line (a test's patches apply after its
 * rewrites). Run it again, pointed at a newer commit, to refresh.
 *
 * The words written into the kit (the provenance line, each README, the comment in `vendor.json`) name this command
 * and `vendor check`. A run at the recorded commit changes no file.
 *
 * A file listed under `local` in a package's `vendor.json` is inventory-import's own, written there and not copied:
 * the sync keeps it, its export in `package.json` and its `local` entry, and refuses, before removing anything, a
 * local file or export that the copy would also write.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Chunk from "effect/Chunk"
import * as Effect from "effect/Effect"
import * as Filter from "effect/Filter"
import * as Formatter from "effect/Formatter"
import { dual } from "effect/Function"
import * as Iterable from "effect/Iterable"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { withStatics } from "@beep/schema/SchemaUtils"

import { RepoError, Unencodable } from "../../Cli.errors.ts"
import { Manifest } from "../../Repo.schema.ts"
import type { RepoShape, ToolAnswer } from "../../Repo.service.ts"
import { Repo } from "../../Repo.service.ts"
import { out } from "../../Report.schema.ts"
import { ModuleSpecifierParts, packageNameOf, readModuleSpecifier } from "../../Specifier.schema.ts"
import { entriesOf, objectOf } from "../../Sync.rules.ts"
import { readLine } from "../../Text.schema.ts"
import { $I } from "../../internal/identity.ts"
import { readImports } from "../Laws/internal/importsCode.ts"
import type { VendorFile } from "./Vendor.schema.ts"
import { ExportsOnly, SourcePatch, VendorRecord } from "./Vendor.schema.ts"
import type { KitPackage } from "./VendorSubset.data.ts"
import {
  RewriteTarget,
  allowedOutside,
  entries,
  fcRuns,
  npmDependencies,
  packages,
  sourcePatches,
  testRewrites,
  testWorkspaceImports,
  tests
} from "./VendorSubset.data.ts"

/**
 * A package that was vendored, or the commit it came from
 *
 * **Details**
 *
 * What `vendor sync` says: each package it wrote, then the commit it copied from.
 *
 * @see {@link VendorSyncFinding.Encoded} for the input alternatives `Vendored.Encoded` and `From.Encoded`
 * @category models
 */
export const VendorSyncFinding = S.TaggedUnion({
  Vendored: {
    name: S.String.pipe(S.annotateKey({ description: "The kit package" })),
    sources: S.Int.pipe(S.annotateKey({ description: "How many source files were copied" })),
    tests: S.Int.pipe(S.annotateKey({ description: "How many tests were copied" }))
  },
  From: { commit: S.String.pipe(S.annotateKey({ description: "The beep-effect commit the files were copied at" })) }
}).pipe(
  $I.annotate("VendorSyncFinding", { description: "A package that was vendored, or the commit it came from" }),
  withStatics((schema) => ({
    /**
     * The line each finding prints.
     *
     * @category rendering
     */
    vendorSyncSentence: schema.match({
      Vendored: ({ name, sources, tests: copied }) => out(`${name}: ${sources} source files, ${copied} tests`),
      From: ({ commit }) => out(`from beep-effect ${commit}`)
    })
  }))
)

export type VendorSyncFinding = typeof VendorSyncFinding.Type
export declare namespace VendorSyncFinding {
  /**
   * Narrows `VendorSyncFinding` to records whose `_tag` is `"Vendored"`.
   *
   * @category models
   */
  export type Vendored = Extract<VendorSyncFinding, { readonly _tag: "Vendored" }>
  /**
   * The wire representation of the `Vendored` case of `VendorSyncFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Vendored {
    /**
     * The `Vendored` case of `VendorSyncFinding` in its serialized form, with `name`, `sources`, `tests`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Vendored"
      readonly name: string
      readonly sources: number
      readonly tests: number
    }
  }
  /**
   * Narrows `VendorSyncFinding` to records whose `_tag` is `"From"`. Read the decoded payload from `commit`.
   *
   * @category models
   */
  export type From = Extract<VendorSyncFinding, { readonly _tag: "From" }>
  /**
   * The wire representation of the `From` case of `VendorSyncFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace From {
    /**
     * The `From` case of `VendorSyncFinding` in its serialized form, with `commit`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "From"
      readonly commit: string
    }
  }
  /**
   * The encoded form accepted by the `VendorSyncFinding` schema.
   *
   * @see {@link VendorSyncFinding} for the schema that distinguishes the cases `Vendored.Encoded` and `From.Encoded`
   * @category models
   */
  export type Encoded = Vendored.Encoded | From.Encoded
}

const decoder = new TextDecoder()
const encoder = new TextEncoder()
const pretty = S.encodeEffect(S.fromJsonString(S.Unknown, { space: 2 }))

/**
 * The names of the root's `catalog`, read from its package.json's text: the dependencies whose version is written
 * once, there. None when the root has no catalog.
 *
 * **Example** (Reading the names managed by the dependency catalog)
 *
 * ```ts
 * import { cataloguedIn } from "./VendorSync.task.ts"
 *
 * cataloguedIn('{ "catalog": { "effect": "4.1.5" } }') // => ["effect"]
 * ```
 *
 * @category getters
 */
export const cataloguedIn = (rootPackage: string): ReadonlyArray<string> =>
  O.match(objectOf("catalog")(rootPackage), {
    onNone: () => A.empty<string>(),
    onSome: (block) => A.map(entriesOf(block)(rootPackage), ([name]) => name.value)
  })

/**
 * What a vendored package's package.json asks for a dependency: `catalog:` when the root's catalog names it, so the
 * version stays written once, and otherwise the version given.
 *
 * **Example** (Using a catalog reference for a vendored dependency)
 *
 * ```ts
 * import { vendoredSpec } from "./VendorSync.task.ts"
 *
 * vendoredSpec(["effect"])("effect", "4.1.5") // => "catalog:"
 * vendoredSpec(["effect"])("yaml", "^2.9.1") // => "^2.9.1"
 * ```
 *
 * @category converting
 */
export const vendoredSpec =
  (catalogued: ReadonlyArray<string>) =>
  (name: string, version: string): string =>
    A.contains(catalogued, name) ? "catalog:" : version

const stop = (message: string) => RepoError.make({ path: "beep-effect", message })

/** A file of one package, by the package's name and the file's path inside it. */
interface Chosen {
  readonly pkg: string
  readonly file: string
}

/** The local file the sync writes itself, when a copied test needs it: never kept from before, always written fresh. */
const runsFile = "test/support/fcRuns.ts"

/** A package's own files from before a sync: each local file's bytes, and the exports that name one. */
interface KeptLocal {
  readonly files: ReadonlyArray<{ readonly path: string; readonly bytes: Uint8Array }>
  readonly exports: ReadonlyArray<readonly [string, string]>
}

const byKey = Order.mapInput(Order.String, (entry: readonly [string, string]) => entry[0])

/**
 * What a vendored package's own `package.json` at beep-effect's commit gives the copy: its version and description,
 * its `beep` block as it is, and its exports map. An export's target is read one entry at a time: a target that is no
 * string (null, or an object of conditions) names no file, and stays a miss of the specifier asked, never a decode
 * failure of the whole manifest.
 */
class UpstreamManifest extends S.Opaque<UpstreamManifest, { readonly brand: unique symbol }>()(
  S.Struct({
    version: S.String.pipe(S.annotateKey({ description: "The package's version at the commit" })),
    description: S.String.pipe(S.annotateKey({ description: "What the package says it is" })),
    beep: S.Unknown.pipe(S.annotateKey({ description: "The package's beep block, copied as it is" }), S.optionalKey),
    exports: S.Record(S.String, S.Unknown).pipe(
      S.annotateKey({ description: "The exports map; a target that is no string names no file" }),
      S.withDecodingDefaultKey(Effect.succeed({}))
    )
  }).pipe($I.annotate("UpstreamManifest", { description: "What a vendored package's package.json gives the copy" }))
) {
  static readonly FromJson = S.fromJsonString(UpstreamManifest).pipe(
    withStatics((codec) => ({
      decodeEffect: S.decodeEffect(codec)
    }))
  )
}

const importsOf = (text: string): ReadonlyArray<string> =>
  A.map(
    A.fromIterable(Str.matchAll(/(?:^|\n)\s*(?:import|export)\b[^"';]*?\bfrom\s+["']([^"']+)["']/g)(text)),
    (match) => match[1] ?? ""
  )

const byLocale = Order.make<readonly [string, string]>((a, b) => Str.localeCompare(b[0])(a[0]))

const upstreamManifests = Effect.fnUntraced(function* ({
  show,
  commit
}: {
  readonly show: (file: string) => Effect.Effect<Uint8Array, RepoError>
  readonly commit: string
}): Effect.fn.Return<Record<string, UpstreamManifest>, RepoError> {
  const manifestEntries = yield* Effect.forEach(
    packages,
    (pkg) =>
      show(`${pkg.dir}/package.json`).pipe(
        Effect.flatMap((bytes) => UpstreamManifest.FromJson.decodeEffect(decoder.decode(bytes))),
        Effect.mapBoth({
          onFailure: (cause) =>
            stop(`${pkg.dir}/package.json at ${commit} could not be read: ${Formatter.format(cause)}`),
          onSuccess: (manifest): readonly [string, UpstreamManifest] => [pkg.name, manifest]
        })
      ),
    { concurrency: 1 }
  )
  return R.fromEntries(manifestEntries)
})

const resolveImport: {
  (
    resolveSpecifier: (specifier: string) => Effect.Effect<O.Option<Chosen>, RepoError>
  ): (repo: RepoShape) => (from: Chosen, specifier: string) => Effect.Effect<O.Option<Chosen>, RepoError>
  (
    repo: RepoShape,
    resolveSpecifier: (specifier: string) => Effect.Effect<O.Option<Chosen>, RepoError>
  ): (from: Chosen, specifier: string) => Effect.Effect<O.Option<Chosen>, RepoError>
} = dual(
  2,
  (
    repo: RepoShape,
    resolveSpecifier: (specifier: string) => Effect.Effect<O.Option<Chosen>, RepoError>
  ): ((from: Chosen, specifier: string) => Effect.Effect<O.Option<Chosen>, RepoError>) =>
    (from: Chosen, specifier: string): Effect.Effect<O.Option<Chosen>, RepoError> => {
      if (Str.startsWith(".")(specifier)) {
        return Effect.succeedSome({
          pkg: from.pkg,
          file: repo.normalize(repo.join(repo.dirname(from.file), specifier))
        })
      }
      return Str.startsWith("@beep/")(specifier) ? resolveSpecifier(specifier) : Effect.succeedNone
    }
)

interface PatchImport extends Chosen {
  readonly specifier: string
}

/** Follow the selected upstream imports, and record any additional imports the patches introduce. */
const vendorClosure = Effect.fnUntraced(function* ({
  show,
  byName,
  resolveSpecifier
}: {
  readonly show: (file: string) => Effect.Effect<Uint8Array, RepoError>
  readonly byName: R.ReadonlyRecord<string, KitPackage>
  readonly resolveSpecifier: (specifier: string) => Effect.Effect<O.Option<Chosen>, RepoError>
}): Effect.fn.Return<
  { readonly chosen: ReadonlyArray<Chosen>; readonly introduced: ReadonlyArray<PatchImport> },
  RepoError,
  Repo
> {
  const repo = yield* Repo
  const resolve = resolveImport(repo, resolveSpecifier)
  const first = yield* Effect.forEach(entries, resolveSpecifier, { concurrency: 1 })
  type Closure = {
    readonly queue: ReadonlyArray<Chosen>
    readonly chosen: Chunk.Chunk<Chosen>
    readonly introduced: Chunk.Chunk<PatchImport>
  }
  const step = Effect.fnUntraced(function* ({
    state,
    pending
  }: {
    readonly state: Closure
    readonly pending: A.NonEmptyReadonlyArray<Chosen>
  }): Effect.fn.Return<Closure, RepoError> {
    const next = A.lastNonEmpty(pending)
    const queue = A.initNonEmpty(pending)
    if (Iterable.some(state.chosen, ({ pkg, file }) => pkg === next.pkg && file === next.file)) {
      return { ...state, queue }
    }
    const bytes = yield* show(`${byName[next.pkg]?.dir ?? ""}/${next.file}`)
    const source = decoder.decode(bytes)
    const patches = A.filter(sourcePatches, (patch) => patch.pkg === next.pkg && patch.file === next.file)
    // A `$` in a patch's text is literal, as `SourcePatch.applyAll` reads it.
    const patched = A.reduce(patches, source, (text, patch) =>
      Str.replace(patch.from, Str.replaceAll("$", "$$$$")(patch.to))(text)
    )
    const patchImports = () => {
      if (patched === source) return state.introduced
      const before = readImports({ file: next.file, source })
      const after = readImports({ file: next.file, source: patched })
      return Chunk.appendAll(
        state.introduced,
        Chunk.fromIterable(A.map(A.dedupe(A.difference(after, before)), (specifier) => ({ ...next, specifier })))
      )
    }
    const introduced = patchImports()
    const retained = importsOf(patched)
    const upstream = A.filter(
      importsOf(source),
      (specifier) => !isEffectImport(specifier) && (!Str.startsWith(".")(specifier) || A.contains(retained, specifier))
    )
    const reached = yield* Effect.forEach(
      upstream,
      (specifier) =>
        Effect.filterOrFail(
          resolve(next, specifier),
          (resolved) =>
            O.isSome(resolved) || !A.contains(retained, specifier) || allowedOutside[specifier] === "External",
          () => stop(`the closure reaches ${specifier}, which is not vendored`)
        ),
      { concurrency: 1 }
    )
    return {
      queue: A.appendAll(queue, A.getSomes(reached)),
      chosen: Chunk.append(state.chosen, next),
      introduced
    }
  })
  const visit = (state: Closure): Effect.Effect<Closure, RepoError> =>
    A.isReadonlyArrayNonEmpty(state.queue)
      ? Effect.flatMap(step({ state, pending: state.queue }), visit)
      : Effect.succeed(state)
  const { chosen, introduced } = yield* visit({
    queue: A.getSomes(first),
    chosen: Chunk.empty(),
    introduced: Chunk.empty()
  })
  return { chosen: A.fromIterable(chosen), introduced: A.fromIterable(introduced) }
})

/** Every vendored manifest has Effect as a dependency. */
const isEffectImport = (specifier: string): boolean => specifier === "effect" || Str.startsWith("effect/")(specifier)

/**
 * Vendors the subset from the checkout at `from`, at the revision `wanted` (its `HEAD` when none is given).
 *
 * @category programs
 */
export const vendorSync: {
  /**
   * Data-last. Reporting a missing revision in an upstream checkout.
   *
   * **Example** (Reporting a missing revision in an upstream checkout)
   *
   * ```ts
   * import * as Str from "effect/String"
   * import { vendorSync } from "./VendorSync.task.ts"
   * import * as Effect from "effect/Effect"
   * import { Repo } from "../../Repo.service.ts"
   * import { inTree } from "../../../test/support/tree.ts"
   * import * as O from "effect/Option"
   *
   * const task = Effect.gen(function* () {
   *   const repo = yield* Repo
   *   yield* repo.run("git", ["init", "-q", repo.root])
   *   const failure = yield* Effect.flip(vendorSync(O.some("missing-revision"))(repo.root))
   *   return Str.includes(failure.message, "git rev-parse missing-revision failed")
   * })
   * const result = await Effect.runPromise(inTree({}, task))
   * result // => true
   * ```
   */
  (wanted: O.Option<string>): (from: string) => Effect.Effect<ReadonlyArray<VendorSyncFinding>, RepoError, Repo>
  /**
   * Data-first. Reporting an absent upstream checkout.
   *
   * **Example** (Reporting an absent upstream checkout)
   *
   * ```ts
   * import * as Str from "effect/String"
   * import { vendorSync } from "./VendorSync.task.ts"
   * import * as Effect from "effect/Effect"
   * import { Repo } from "../../Repo.service.ts"
   * import { inTree } from "../../../test/support/tree.ts"
   * import * as O from "effect/Option"
   *
   * const task = Effect.gen(function* () {
   *   const repo = yield* Repo
   *   const from = repo.join(repo.root, "absent")
   *   const failure = yield* Effect.flip(vendorSync(from, O.none()))
   *   return Str.includes(failure.message, "git rev-parse HEAD failed")
   * })
   * const result = await Effect.runPromise(inTree({}, task))
   * result // => true
   * ```
   */
  (from: string, wanted: O.Option<string>): Effect.Effect<ReadonlyArray<VendorSyncFinding>, RepoError, Repo>
} = dual(
  2,
  Effect.fn("VendorSync.vendorSync")(function* (
    from: string,
    wanted: O.Option<string>
  ): Effect.fn.Return<ReadonlyArray<VendorSyncFinding>, RepoError, Repo> {
    const repo = yield* Repo
    const git = Effect.fn("VendorSync.git")(function* (
      ...args: ReadonlyArray<string>
    ): Effect.fn.Return<ToolAnswer, RepoError> {
      const answer = yield* repo.run("git", ["-C", from, ...args])
      if (answer.code !== 0) {
        const said = yield* readLine(answer.stderr)
        return yield* stop(`git ${A.join(args, " ")} failed in ${from}: ${said}`)
      }
      return answer
    })
    const head = yield* git(
      "rev-parse",
      O.getOrElse(wanted, () => "HEAD")
    )
    const commit = yield* readLine(head.stdout)
    const short = Str.slice(0, 12)(commit)
    const show = (file: string) => Effect.map(git("show", `${commit}:${file}`), (answer) => answer.bytes)
    const posixDir = (file: string) => repo.dirname(file)

    const relativeTo: {
      (target: string): (testFile: string) => string
      (testFile: string, target: string): string
    } = dual(2, (testFile: string, target: string): string => {
      const relative = repo.relative(target, posixDir(testFile))
      return Str.startsWith(".")(relative) ? relative : `./${relative}`
    })
    const header: {
      (file: string, patched: boolean): (pkgDir: string) => string
      (pkgDir: string, file: string, patched: boolean): string
    } = dual(
      3,
      (pkgDir: string, file: string, patched: boolean): string =>
        `// Vendored from beep-effect ${short}:${pkgDir}/${file} (MIT, see LICENSE). ${patched ? "Patched on purpose: the patch and its reason are in vendor.json (patches) and in the patches bun run beep vendor sync applies (sourcePatches). " : ""}Do not edit: bun run beep vendor check compares the rest of this file with its recorded hash.\n`
    )

    // ── Resolution against the upstream export maps ───────────────────────────────────────────────────────────────
    const manifests = yield* upstreamManifests({ show, commit })
    const byName = R.fromIterableBy(packages, (pkg) => pkg.name)
    const exportsOf = (pkgName: string): R.ReadonlyRecord<string, unknown> =>
      O.match(R.get(manifests, pkgName), { onNone: () => R.empty(), onSome: (manifest) => manifest.exports })

    /** Tests whether the target matches both sides of an export wildcard. */
    const matchesWildcard = ({
      subpath,
      prefix,
      suffix
    }: {
      readonly subpath: string
      readonly prefix: string
      readonly suffix: string
    }): boolean =>
      Str.startsWith(prefix)(subpath) &&
      Str.endsWith(suffix)(subpath) &&
      subpath.length >= prefix.length + suffix.length

    /** The package-relative file an export subpath names, or none (null entries and misses). */
    const resolveSubpath: {
      (subpath: string): (pkgName: string) => O.Option<string>
      (pkgName: string, subpath: string): O.Option<string>
    } = dual(2, (pkgName: string, subpath: string): O.Option<string> => {
      const exportsMap = exportsOf(pkgName)
      if (R.has(exportsMap, subpath)) {
        const target = exportsMap[subpath]
        return P.isString(target) ? O.some(repo.normalize(target)) : O.none()
      }
      const best = R.reduce(
        exportsMap,
        O.none<{ readonly prefix: string; readonly target: O.Option<string> }>(),
        (found, target, key) => {
          const starAt = Str.indexOf("*")(key)
          if (O.isNone(starAt)) return found
          const star = starAt.value
          const prefix = Str.slice(0, star)(key)
          const suffix = Str.slice(star + 1)(key)
          if (!matchesWildcard({ subpath, prefix, suffix })) return found
          if (O.isSome(found) && found.value.prefix.length >= prefix.length) return found
          const middle = Str.slice(prefix.length, subpath.length - suffix.length)(subpath)
          return O.some({
            prefix,
            target: P.isString(target) ? O.some(repo.normalize(Str.replace("*", middle)(target))) : O.none()
          })
        }
      )
      return O.flatMap(best, (found) => found.target)
    })

    /** The file a `@beep/...` specifier names: none for a package that is not the kit's, a failure for a miss. */
    const resolveSpecifier = (specifier: string): Effect.Effect<O.Option<Chosen>, RepoError> => {
      // A kit package's specifier: its name, and the export subpath the path inside it names (`.` for none).
      const kit = readModuleSpecifier(specifier).pipe(
        O.filter(ModuleSpecifierParts.guards.Package),
        O.filter(({ name }) => Str.startsWith("@beep/")(name) && R.has(byName, name))
      )
      if (O.isNone(kit)) return Effect.succeedNone
      const pkg = kit.value.name
      const subpath = O.match(kit.value.subpath, { onNone: () => ".", onSome: (inside) => `./${inside}` })
      return O.match(resolveSubpath(pkg, subpath), {
        onNone: () => Effect.fail(stop(`${specifier} is not exported by ${pkg} at ${commit}`)),
        onSome: (file) => Effect.succeedSome({ pkg, file })
      })
    }

    const { chosen, introduced } = yield* vendorClosure({ show, byName, resolveSpecifier })
    const isChosen: {
      (file: string): (pkg: string) => boolean
      (pkg: string, file: string): boolean
    } = dual(2, (pkg: string, file: string) => A.some(chosen, (one) => one.pkg === pkg && one.file === file))
    const sourcesOf = (pkgName: string): ReadonlyArray<string> =>
      A.sort(
        A.map(
          A.filter(chosen, (one) => one.pkg === pkgName),
          (one) => one.file
        ),
        Order.String
      )

    // ── Package files written here (not vendored) ─────────────────────────────────────────────────────────────────
    /** Workspace packages, and the npm packages of `npmDependencies`, a set of files imports, from their specifiers. */
    const dependenciesOf: {
      (files: ReadonlyArray<string>): (pkg: KitPackage) => Effect.Effect<ReadonlyArray<string>, RepoError>
      (pkg: KitPackage, files: ReadonlyArray<string>): Effect.Effect<ReadonlyArray<string>, RepoError>
    } = dual(
      2,
      Effect.fn("VendorSync.dependenciesOf")(function* (
        pkg: KitPackage,
        files: ReadonlyArray<string>
      ): Effect.fn.Return<ReadonlyArray<string>, RepoError> {
        const texts = yield* Effect.forEach(files, (file) => repo.text(repo.join(repo.root, pkg.dir, file)), {
          concurrency: 1
        })
        const found = A.flatMap(texts, (text) =>
          A.filter(
            A.filterMap(
              importsOf(text),
              Filter.fromPredicateOption((specifier) => packageNameOf(specifier))
            ),
            (name) => (Str.startsWith("@beep/")(name) || A.contains(npmDependencies, name)) && name !== pkg.name
          )
        )
        return A.sort(A.dedupe(found), Order.String)
      })
    )
    // A dependency the root's catalog names is asked for as `catalog:`, as in every other package.json. The versions
    // stay written below, where `version-sync` keeps them: they are what a repository with no catalog is given.
    const rootPackage = yield* repo.text(repo.join(repo.root, "package.json"))
    const asked = vendoredSpec(cataloguedIn(rootPackage))
    const asking = (entries: R.ReadonlyRecord<string, string>) =>
      R.map(entries, (version, name) => asked(name, version))
    const versionOf = (name: string): string =>
      name === "type-fest" ? "^6.0.3" : name === "mime-db" ? "1.54.0" : "workspace:*"
    const versioned = (names: ReadonlyArray<string>) => A.map(names, (name) => [name, versionOf(name)] as const)

    /**
     * Writes package.json, the tsconfigs, the vitest config, the README and test support; returns the local files it
     * wrote. `kept` are the local files kept from before, whose imports count with the copied files'.
     */
    const writePackageFiles: {
      (
        target: string,
        exportsMap: Record<string, string>,
        sources: ReadonlyArray<string>,
        kept: ReadonlyArray<string>
      ): (pkg: KitPackage) => Effect.Effect<ReadonlyArray<string>, RepoError>
      (
        pkg: KitPackage,
        target: string,
        exportsMap: Record<string, string>,
        sources: ReadonlyArray<string>,
        kept: ReadonlyArray<string>
      ): Effect.Effect<ReadonlyArray<string>, RepoError>
    } = dual(
      5,
      Effect.fn("VendorSync.writePackageFiles")(function* (
        pkg: KitPackage,
        target: string,
        exportsMap: Record<string, string>,
        sources: ReadonlyArray<string>,
        kept: ReadonlyArray<string>
      ): Effect.fn.Return<ReadonlyArray<string>, RepoError> {
        // Every kit package's manifest was read above, so a package without one is a slip of this command's own.
        const upstream = yield* Effect.fromOption(R.get(manifests, pkg.name)).pipe(
          Effect.mapError(() => stop(`${pkg.dir}/package.json at ${commit} was not read`))
        )
        const testFiles = A.appendAll(
          A.map(tests[pkg.name] ?? [], (name) => `test/${name}`),
          A.filter(kept, Str.startsWith("test/"))
        )
        const sourceDependencies = yield* dependenciesOf(
          pkg,
          A.appendAll(sources, A.filter(kept, Str.startsWith("src/")))
        )
        const dependencies = R.fromEntries(
          A.sort(A.append(versioned(sourceDependencies), ["effect", "4.2.2"] as const), byLocale)
        )
        const testDependencies = yield* dependenciesOf(pkg, testFiles)
        const testTexts = yield* Effect.forEach(testFiles, (file) => repo.text(repo.join(target, file)), {
          concurrency: 1
        })
        const devDependencies = R.fromEntries(
          A.sort(
            A.flatten<ReadonlyArray<ReadonlyArray<readonly [string, string]>>>([
              versioned(A.filter(testDependencies, (name) => !R.has(dependencies, name))),
              A.some(testTexts, Str.includes('"@effect/vitest')) ? [["@effect/vitest", "4.2.2"]] : [],
              A.some(testTexts, Str.includes("@effect/platform-node/")) ? [["@effect/platform-node", "4.2.2"]] : [],
              [["@types/node", "^22.20.7"]],
              [["vitest", "^5.1.2"]]
            ]),
            byLocale
          )
        )
        const packagePath = repo.join(target, "package.json")
        const scripts = (yield* repo.exists(packagePath)) ? (yield* repo.json(Manifest)(packagePath)).scripts : {}
        const packageJson = yield* pretty({
          name: pkg.name,
          version: upstream.version,
          description: `${upstream.description}: the subset inventory-import uses, vendored from beep-effect (see vendor.json)`,
          license: "MIT",
          private: true,
          type: "module",
          sideEffects: [],
          beep: upstream.beep,
          exports: exportsMap,
          scripts: {
            ...scripts,
            "encoded:write": "beep-cli laws encoded --write --package .",
            "examples:write": "beep-cli docs examples --write --package .",
            // The two projects below have the same options, so one program holds the source and its tests.
            check: "tsrs -p tsconfig.test.json",
            test: "vitest run"
          },
          dependencies: asking(dependencies),
          devDependencies: asking(devDependencies)
        }).pipe(
          Effect.catchTag("SchemaError", () =>
            Effect.die(Unencodable.make({ message: "the vendored package.json did not encode" }))
          )
        )
        yield* repo.write(repo.join(target, "package.json"), `${packageJson}\n`)
        const base = repo.relative("tsconfig.base.json", pkg.dir)
        const tsconfig = (include: ReadonlyArray<string>) =>
          pretty({ extends: base, include, compilerOptions: { types: ["node"] } }).pipe(
            Effect.catchTag("SchemaError", () =>
              Effect.die(Unencodable.make({ message: "the vendored tsconfig did not encode" }))
            ),
            Effect.map((text) => `${text}\n`)
          )
        const srcConfig = yield* tsconfig(["src"])
        const testConfig = yield* tsconfig(["src", "test"])
        yield* repo.write(repo.join(target, "tsconfig.json"), srcConfig)
        yield* repo.write(repo.join(target, "tsconfig.test.json"), testConfig)
        // The repository's test limits (vitest.shared.ts), as every package of its own has them: a kit package's
        // property tests are what timed out on CI's runner under vitest's 5 s.
        const shared = repo.relative("vitest.shared.ts", pkg.dir)
        yield* repo.write(
          repo.join(target, "vitest.config.ts"),
          `import { defineConfig } from "vitest/config"\nimport { limits } from "${shared}"\n\nexport default defineConfig({ test: { include: ["test/**/*.test.ts"], ...limits } })\n`
        )
        // Each kept local file is named in the README, with the subpaths it is exported as.
        const ownLines = A.map(kept, (file) => {
          const named = A.map(
            A.filter(R.toEntries(exportsMap), ([, exported]) => exported === `./${file}`),
            ([subpath]) => `\`${pkg.name}${Str.slice(1)(subpath)}\``
          )
          const exportedAs = A.isReadonlyArrayEmpty(named) ? "" : `, exported as ${A.join(named, ", ")}`
          return `- \`${file}\`${exportedAs}, is not copied: it is inventory-import's own file,
  listed under \`local\` in \`vendor.json\`. \`bun run --cwd . beep vendor sync\` keeps it, its export and its \`local\` entry.
`
        })
        const needsRuns = A.some(testTexts, Str.includes("support/fcRuns.ts"))
        if (needsRuns) yield* repo.write(repo.join(target, runsFile), fcRuns)
        yield* repo.write(
          repo.join(target, "README.md"),
          `# ${pkg.name}

${pkg.lead}

## Use

\`\`\`ts
${pkg.example}
\`\`\`

## Boundaries

This is a vendored subset. Change copied code upstream. Run the vendor commands below from the repository root.

## Verify

Run \`bun run check\` and \`bun run test\` in this directory. From the root, run \`bun run --cwd . beep vendor check\` to compare recorded hashes.

## Related docs

- [Provenance and local files](vendor.json)
- [License](LICENSE)

## Vendored subset

The part of beep-effect's \`${pkg.name}\` that inventory-import's format packages use, copied from beep-effect commit
\`${short}\` (\`${pkg.dir}\`). beep-effect publishes none of its kit packages, so the subset lives
here under the same name and the same export subpaths, and is replaced by the published package when one exists.

- **Do not edit** \`src/\` or the copied tests. Change the code in beep-effect and run
  \`bun run --cwd . beep vendor sync --from <beep-effect checkout>\` again.
- \`vendor.json\` records the commit and, for every copied file, the SHA-256 of the upstream file and of the copy (each
  copy starts with one provenance line, which the hash leaves out). \`bun run --cwd . beep vendor check\` fails when they differ.
- Copied tests have their imports of beep-effect's test runner and run-count helper rewritten (each rewrite is listed
  in \`vendor.json\`); \`test/support/fcRuns.ts\`, when present, stands in for the run-count helper.
- A source file, or a copied test beyond its rewrites, differs from upstream only by a patch
  \`bun run --cwd . beep vendor sync\` applies (\`sourcePatches\`), recorded with its reason under \`patches\` in
  \`vendor.json\` and named in the file's first line.
${A.join(ownLines, "")}- Licensed under MIT, as the package's own LICENSE file in beep-effect says (\`LICENSE\`, copied unchanged).
`
        )
        return needsRuns ? A.of(runsFile) : A.empty<string>()
      })
    )

    /**
     * What a package keeps from before: the files its `vendor.json` lists under `local` (but the run-count helper,
     * which the sync writes itself) and the exports of its `package.json` that name one of them. A package with no
     * `vendor.json` yet keeps nothing; a listed file that is not there fails, before anything is removed.
     */
    const keptLocal = Effect.fn("VendorSync.keptLocal")(function* (
      target: string
    ): Effect.fn.Return<KeptLocal, RepoError> {
      const recordPath = repo.join(target, "vendor.json")
      if (!(yield* repo.exists(recordPath))) return { files: [], exports: [] }
      const vendored = yield* repo.json(VendorRecord)(recordPath)
      const paths = A.filter(vendored.local, (path) => path !== runsFile)
      const files = yield* Effect.forEach(
        paths,
        (path) => Effect.map(repo.bytes(repo.join(target, path)), (bytes) => ({ path, bytes })),
        { concurrency: 1 }
      )
      const manifest = yield* repo.json(ExportsOnly)(repo.join(target, "package.json"))
      const targets = A.map(paths, (path) => `./${path}`)
      const exports = manifest.exports.pipe(
        O.match({
          onNone: () => R.empty<string, unknown>(),
          onSome: (map): R.ReadonlyRecord<string, unknown> => (P.isObject(map) && !A.isArray(map) ? map : R.empty())
        }),
        R.toEntries,
        A.filter((entry): entry is [string, string] => P.isString(entry[1]) && A.contains(targets, entry[1]))
      )
      return { files, exports }
    })

    const keptPackages = yield* Effect.forEach(
      packages,
      ({ name, dir }) => keptLocal(repo.join(repo.root, dir)).pipe(Effect.map((kept) => [name, kept] as const)),
      { concurrency: 1 }
    )
    const keptByName = R.fromEntries(keptPackages)

    /** A workspace outside the kit or an export retained locally supplies the import. */
    const suppliesKeptExport = ({ name, key }: { readonly name: string; readonly key: string }): boolean =>
      !R.has(byName, name) || A.some(keptByName[name]?.exports ?? [], ([exported]) => exported === key)

    /** Tests whether a package import resolves to copied or explicitly approved code. */
    const suppliesPackageImport = (specifier: string): boolean => {
      const external = O.filter(readModuleSpecifier(specifier), ModuleSpecifierParts.guards.Package)
      if (O.isNone(external)) return false
      const { name, subpath } = external.value
      const key = O.match(subpath, { onNone: () => ".", onSome: (inside) => `./${inside}` })
      if (O.exists(resolveSubpath(name, key), (target) => isChosen(name, target))) return true
      if (allowedOutside[specifier] !== "Workspace") return false
      return suppliesKeptExport({ name, key })
    }

    /** The additional import must resolve in the output, or name an explicitly approved dependency. */
    const suppliesPatchImport = ({ pkg, file, specifier }: PatchImport): boolean => {
      if (isEffectImport(specifier) || allowedOutside[specifier] === "External") return true
      if (Str.startsWith(".")(specifier)) {
        const target = repo.normalize(repo.join(repo.dirname(file), specifier))
        return isChosen(pkg, target) || A.some(keptByName[pkg]?.files ?? [], ({ path }) => path === target)
      }
      return suppliesPackageImport(specifier)
    }
    const unsupported = A.findFirst(introduced, (imported) => !suppliesPatchImport(imported))
    if (O.isSome(unsupported)) {
      const { pkg, file, specifier } = unsupported.value
      return yield* stop(
        `${pkg} ${file}: a patch introduces ${specifier}, which is not supplied by the vendored subset`
      )
    }

    /** The package manifest's own export key, which every vendored package exports first. */
    const packageJsonExport = ["./package.json", "./package.json"] as const

    /**
     * The copied subpaths a package exports, in order: the upstream subpath of every vendored module that has one; a
     * module without one is internal. The manifest's key is not among them.
     */
    const exportsMapOf: {
      (sources: ReadonlyArray<string>): (pkg: KitPackage) => Record<string, string>
      (pkg: KitPackage, sources: ReadonlyArray<string>): Record<string, string>
    } = dual(2, (pkg: KitPackage, sources: ReadonlyArray<string>): Record<string, string> => {
      const candidates = A.sort(
        A.dedupe(
          A.flatten([
            A.of("."),
            R.keys(exportsOf(pkg.name)),
            A.flatMap(sources, (file) => {
              const stem = Str.replace(/\.ts$/, "")(Str.replace(/^src\//, "")(file))
              return Str.endsWith("/index")(stem)
                ? [`./${stem}`, `./${Str.slice(0, stem.length - "/index".length)(stem)}`]
                : [`./${stem}`]
            })
          ])
        ),
        Order.String
      )
      return R.fromEntries(
        A.flatMap(candidates, (subpath) => {
          if (subpath === "./package.json" || Str.includes("*")(subpath) || Str.includes("/internal")(subpath)) {
            return A.empty<readonly [string, string]>()
          }
          return O.match(resolveSubpath(pkg.name, subpath), {
            onNone: () => A.empty<readonly [string, string]>(),
            onSome: (file) => (isChosen(pkg.name, file) ? A.of([subpath, `./${file}`] as const) : [])
          })
        })
      )
    })

    // ── Writing ───────────────────────────────────────────────────────────────────────────────────────────────────
    const vendorPackage = Effect.fn("VendorSync.vendorPackage")(function* (
      pkg: KitPackage
    ): Effect.fn.Return<VendorSyncFinding, RepoError> {
      const target = repo.join(repo.root, pkg.dir)
      const sources = sourcesOf(pkg.name)
      const exportsMap = exportsMapOf(pkg, sources)
      const kept = keptByName[pkg.name] ?? { files: [], exports: [] }
      const copied = A.appendAll(
        sources,
        A.map(tests[pkg.name] ?? [], (name) => `test/${name}`)
      )
      const overwritten = A.findFirst(kept.files, ({ path }) => A.contains(copied, path))
      if (O.isSome(overwritten)) {
        return yield* stop(
          `${pkg.name} ${overwritten.value.path} is listed under local in vendor.json and is copied from beep-effect at ${short}: take it out of local, or out of the copy`
        )
      }
      const shadowed = A.findFirst(kept.exports, ([subpath]) => R.has(exportsMap, subpath))
      if (O.isSome(shadowed)) {
        return yield* stop(
          `${pkg.name} exports ${shadowed.value[0]} from its local ${shadowed.value[1]} and from beep-effect at ${short}: keep one`
        )
      }
      yield* repo.remove(repo.join(target, "src"))
      yield* repo.remove(repo.join(target, "test"))
      yield* Effect.forEach(kept.files, ({ path, bytes }) => repo.writeBytes(repo.join(target, path), bytes), {
        concurrency: 1,
        discard: true
      })
      const keptPaths = A.map(kept.files, ({ path }) => path)
      const sourceEntries = yield* Effect.forEach(
        sources,
        Effect.fnUntraced(function* (file): Effect.fn.Return<VendorFile.Encoded, RepoError> {
          const source = yield* show(`${pkg.dir}/${file}`)
          const patches = A.filter(sourcePatches, (patch) => patch.pkg === pkg.name && patch.file === file)
          // The patches apply in order, each to the text the one before it left.
          const patched = SourcePatch.applyAll(decoder.decode(source), patches)
          if (Result.isFailure(patched)) {
            return yield* stop(
              `${pkg.name} ${file}: the text a patch replaces is gone upstream; remove or update the patch`
            )
          }
          const text = patched.success
          const body = encoder.encode(text)
          const lead = encoder.encode(header(pkg.dir, file, A.isReadonlyArrayNonEmpty(patches)))
          const whole = new Uint8Array(lead.length + body.length)
          whole.set(lead, 0)
          whole.set(body, lead.length)
          yield* repo.writeBytes(repo.join(target, file), whole)
          const sourceSha256 = yield* repo.sha256(source)
          const sha256 = yield* repo.sha256(body)
          const applied = A.map(patches, (patch) => ({ change: `${patch.from} -> ${patch.to}`, reason: patch.reason }))
          return {
            path: file,
            sourceSha256,
            sha256,
            rewrites: A.empty<string>(),
            ...(A.isReadonlyArrayNonEmpty(applied) ? { patches: applied } : {})
          }
        }),
        { concurrency: 1 }
      )
      const testEntries = yield* Effect.forEach(
        tests[pkg.name] ?? [],
        Effect.fnUntraced(function* (name): Effect.fn.Return<VendorFile.Encoded, RepoError> {
          const file = `test/${name}`
          const source = yield* show(`${pkg.dir}/${file}`)
          const [rewrittenBody, rewriteNotes] = A.mapAccum(testRewrites, decoder.decode(source), (body, rewrite) => {
            const escaped = Str.replace(/[/.]/g, "\\$&")(rewrite.specifier)
            if (!new RegExp(`(["'])${escaped}\\1`).test(body)) return [body, O.none<string>()]
            const replacement = RewriteTarget.$match(rewrite.to, {
              File: ({ file: target }) => relativeTo(file, target),
              Specifier: ({ specifier }) => specifier
            })
            return [
              Str.replace(new RegExp(`(["'])${escaped}\\1`, "g"), `"${replacement}"`)(body),
              O.some(`${rewrite.specifier} -> ${replacement}`)
            ]
          })
          const rewritten = { body: rewrittenBody, rewrites: A.getSomes(rewriteNotes) }
          // A test's patches apply to the text its rewrites left, in order, as a source file's do, and before the
          // subset check, so a patch may move an import onto a vendored subpath.
          const patches = A.filter(sourcePatches, (patch) => patch.pkg === pkg.name && patch.file === file)
          const patched = SourcePatch.applyAll(rewritten.body, patches)
          if (Result.isFailure(patched)) {
            return yield* stop(
              `${pkg.name} ${file}: the text a patch replaces is gone upstream; remove or update the patch`
            )
          }
          const body = patched.success
          const reached = yield* Effect.forEach(
            A.filter(
              importsOf(body),
              (specifier) => Str.startsWith("@beep/")(specifier) && !A.contains(testWorkspaceImports, specifier)
            ),
            (specifier) => Effect.map(resolveSpecifier(specifier), (resolved) => [specifier, resolved] as const),
            { concurrency: 1 }
          )
          const beyond = A.findFirst(
            reached,
            ([, resolved]) => !O.exists(resolved, (one) => isChosen(one.pkg, one.file))
          )
          if (O.isSome(beyond)) {
            return yield* stop(`${pkg.name} ${file} imports ${beyond.value[0]}, which is outside the vendored subset`)
          }
          yield* repo.write(repo.join(target, file), header(pkg.dir, file, A.isReadonlyArrayNonEmpty(patches)) + body)
          const sourceSha256 = yield* repo.sha256(source)
          const sha256 = yield* repo.sha256(encoder.encode(body))
          const applied = A.map(patches, (patch) => ({ change: `${patch.from} -> ${patch.to}`, reason: patch.reason }))
          return {
            path: file,
            sourceSha256,
            sha256,
            rewrites: rewritten.rewrites,
            ...(A.isReadonlyArrayNonEmpty(applied) ? { patches: applied } : {})
          }
        }),
        { concurrency: 1 }
      )
      const license = yield* show(`${pkg.dir}/LICENSE`)
      yield* repo.writeBytes(repo.join(target, "LICENSE"), license)

      // The kept exports go in among the copied ones, every key in its order, as the copied ones are.
      const exportsWritten = R.fromEntries(
        A.prepend(A.sort(A.appendAll(R.toEntries(exportsMap), kept.exports), byKey), packageJsonExport)
      )
      const written = yield* writePackageFiles(pkg, target, exportsWritten, sources, keptPaths)
      const local = A.sort(A.dedupe(A.appendAll(keptPaths, written)), Order.String)
      const manifest = yield* pretty({
        $comment:
          "Written by bun run beep vendor sync; checked by bun run beep vendor check. sha256 is of each file without its first (provenance) line; it equals sourceSha256 unless the file lists rewrites (tests) or patches (deliberate source patches, each with its reason, against source.commit). local files are written here, not copied.",
        source: { repository: "beep-effect", commit, path: pkg.dir, license: "MIT" },
        exports: exportsWritten,
        files: A.appendAll<unknown, unknown>(sourceEntries, testEntries),
        local
      }).pipe(
        Effect.catchTag("SchemaError", () => Effect.die(Unencodable.make({ message: "vendor.json did not encode" })))
      )
      yield* repo.write(repo.join(target, "vendor.json"), `${manifest}\n`)
      return VendorSyncFinding.cases.Vendored.make({
        name: pkg.name,
        sources: sources.length,
        tests: (tests[pkg.name] ?? []).length
      }) satisfies VendorSyncFinding
    })
    const written: ReadonlyArray<VendorSyncFinding> = yield* Effect.forEach(packages, vendorPackage, { concurrency: 1 })
    return A.append<VendorSyncFinding, VendorSyncFinding>(written, VendorSyncFinding.cases.From.make({ commit }))
  })
)
