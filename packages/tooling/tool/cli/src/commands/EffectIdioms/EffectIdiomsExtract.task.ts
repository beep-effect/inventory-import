/**
 * Extract the installed Effect modules from `node_modules`: every public leaf
 * of the `effect` package, as its `exports` map resolves the files it ships,
 * and one entry per installed `@effect/*` package, including transitive dependencies.
 *
 * **Details**
 *
 * A module's summary is the first sentence of the leading documentation
 * comment of its installed `src/` file. A package entry whose `src/index.ts`
 * has no prose falls back to its `package.json` description; a module with
 * neither has no summary. Nothing is read from the reference checkout.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Filter from "effect/Filter"
import { dual, flow, pipe } from "effect/Function"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as Path from "effect/Path"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import type { RepoError } from "../../Cli.errors.ts"
import { mapFileError } from "../IdiomIndex/IdiomIndex.errors.ts"
import { readPackageManifest } from "../IdiomIndex/IdiomIndex.task.ts"
import { jsDocSummary } from "../SchemaIdioms/SchemaIndexExtract.task.ts"
import {
  EffectInstalledModule,
  EffectInstalledModules,
  EffectPackageManifest,
  EffectRootManifest,
  ExportPattern
} from "./EffectIdioms.schema.ts"

const EFFECT_PACKAGE = "effect"

const EFFECT_SCOPE = "@effect"

type InstallServices = FileSystem.FileSystem | Path.Path

const LEADING_DOC = /^\s*(?:\/\/[^\n]*\n\s*)*\/\*\*([\s\S]*?)\*\//

const DOC_LINE_PREFIX = /^\s*\*\s?/

const JS_EXTENSION = ".js"

const bySpecifier: Order.Order<EffectInstalledModule> = Order.mapInput(
  Order.String,
  (module: EffectInstalledModule) => module.specifier
)

type ExportsMap = EffectRootManifest["exports"]

const decodeTrimmed = S.decodeUnknownOption(S.Trim)
const trimText = (text: string): string =>
  O.match(decodeTrimmed(text), { onNone: () => text, onSome: (trimmed) => trimmed })

type PatternMatch = {
  readonly key: string
  readonly base: string
  readonly middle: string
}

const byMostSpecific: Order.Order<PatternMatch> = Order.combine(
  Order.mapInput(Order.flip(Order.Number), (match: PatternMatch) => Str.length(match.base)),
  Order.mapInput(Order.flip(Order.Number), (match: PatternMatch) => Str.length(match.key))
)

/**
 * The first sentence of a source file's leading documentation comment.
 *
 * **Details**
 *
 * Only a `/** … *\/` block before the file's first statement counts; `//`
 * lines such as triple-slash directives may precede it. Its description ends
 * at the first block tag, and the summary is {@link jsDocSummary} of that
 * description, so a comment holding only tags has none.
 *
 * `text` — The full text of a TypeScript source file.
 *
 * Returns the summary sentence, or none without a prose module comment.
 *
 *
 * @category getters
 */
export const moduleDocSummary = (text: string): O.Option<string> =>
  pipe(
    O.fromNullishOr(LEADING_DOC.exec(text)),
    O.flatMap((match) => A.get(match, 1)),
    O.map(
      flow(
        Str.split("\n"),
        A.map(flow(Str.replace(DOC_LINE_PREFIX, ""), trimText)),
        A.takeWhile((line) => !Str.startsWith("@")(line)),
        A.join("\n")
      )
    ),
    O.flatMap(jsDocSummary)
  )

const patternMatchOf =
  (subpath: string) =>
  (key: string): O.Option<PatternMatch> =>
    pipe(
      S.decodeOption(ExportPattern)(key),
      O.filter(
        ({ base, trailer }) =>
          Str.length(subpath) >= Str.length(key) && Str.startsWith(base)(subpath) && Str.endsWith(trailer)(subpath)
      ),
      O.map(({ base, trailer }) => ({
        key,
        base,
        middle: Str.slice(Str.length(base), Str.length(subpath) - Str.length(trailer))(subpath)
      }))
    )

const patternTarget: {
  (subpath: string): (exportsMap: ExportsMap) => O.Option<O.Option<string>>
  (exportsMap: ExportsMap, subpath: string): O.Option<O.Option<string>>
} = dual(2, (exportsMap: ExportsMap, subpath: string): O.Option<O.Option<string>> =>
  pipe(
    A.filterMap(R.keys(exportsMap), Filter.fromPredicateOption(patternMatchOf(subpath))),
    A.sort(byMostSpecific),
    A.head,
    O.flatMap((match) => O.map(R.get(exportsMap, match.key), O.map(Str.replaceAll("*", match.middle))))
  )
)

/**
 * Resolve a subpath through a package `exports` map the way Node does for
 * string targets: an exact key first, otherwise the `*` pattern with the
 * longest prefix (then the longest key), with `*` in the target replaced.
 *
 * **Details**
 *
 * `exportsMap` — A package `exports` map whose targets are paths or blocked.
 *
 * `subpath` — The subpath to resolve, such as `./Schedule`.
 *
 * Returns the target path, or none when no key matches or the target is `null`.
 *
 *
 * @category getters
 */
export const resolvePackageExport: {
  /**
   * Data-last. Leaving a blocked subpath unresolved.
   *
   * **Example** (Leaving a blocked subpath unresolved)
   *
   * ```ts
   * import { resolvePackageExport } from "./EffectIdiomsExtract.task.ts"
   * import * as O from "effect/Option"
   *
   * O.isNone(resolvePackageExport("./internal")({ "./internal": O.none() })) // => true
   * ```
   */
  (subpath: string): (exportsMap: ExportsMap) => O.Option<string>
  /**
   * Data-first. Resolving a wildcard export to its compiled module.
   *
   * **Example** (Resolving a wildcard export to its compiled module)
   *
   * ```ts
   * import { resolvePackageExport } from "./EffectIdiomsExtract.task.ts"
   * import * as O from "effect/Option"
   *
   * resolvePackageExport({ "./*.js": O.some("./dist/*.js") }, "./Array.js") // => O.some("./dist/Array.js")
   * ```
   */
  (exportsMap: ExportsMap, subpath: string): O.Option<string>
} = dual(2, (exportsMap: ExportsMap, subpath: string): O.Option<string> =>
  pipe(
    R.get(exportsMap, subpath),
    O.orElse(() => patternTarget(exportsMap, subpath)),
    O.flatten
  )
)

const isBarrelOrInternal = (leaf: string): boolean => {
  const segments = Str.split(leaf, "/")
  return A.contains(segments, "internal") || O.contains(A.last(segments), "index")
}

const publicLeaves: {
  (exportsMap: ExportsMap): (shipped: ReadonlyArray<string>) => ReadonlyArray<string>
  (shipped: ReadonlyArray<string>, exportsMap: ExportsMap): ReadonlyArray<string>
} = dual(2, (shipped: ReadonlyArray<string>, exportsMap: ExportsMap): ReadonlyArray<string> =>
  pipe(
    A.map(shipped, Str.replaceAll("\\", "/")),
    A.filter(Str.endsWith(JS_EXTENSION)),
    A.map(Str.slice(0, -Str.length(JS_EXTENSION))),
    A.filter(
      (leaf) =>
        !isBarrelOrInternal(leaf) &&
        O.contains(resolvePackageExport(exportsMap, `./${leaf}`), `./dist/${leaf}${JS_EXTENSION}`)
    )
  )
)

const readSummary = Effect.fn("EffectIdioms.readSummary")(function* (
  file: string
): Effect.fn.Return<O.Option<string>, RepoError, FileSystem.FileSystem> {
  const fs = yield* FileSystem.FileSystem
  const exists = yield* fs.exists(file).pipe(mapFileError(`could not stat ${file}`))
  if (!exists) {
    return O.none<string>()
  }
  const text = yield* fs.readFileString(file).pipe(mapFileError(`could not read ${file}`))
  return moduleDocSummary(text)
})

const readEffectLeaves = Effect.fn("EffectIdioms.readEffectLeaves")(function* (
  effectRoot: string
): Effect.fn.Return<EffectInstalledModules, RepoError, InstallServices> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const manifest = yield* readPackageManifest(effectRoot, EffectRootManifest, "could not read the effect manifest")
  const shipped = yield* fs
    .readDirectory(path.join(effectRoot, "dist"), { recursive: true })
    .pipe(mapFileError("could not list effect/dist"))
  const modules = yield* Effect.forEach(
    publicLeaves(shipped, manifest.exports),
    (leaf) =>
      Effect.map(readSummary(path.join(effectRoot, "src", `${leaf}.ts`)), (summary) =>
        EffectInstalledModule.make({
          specifier: `${EFFECT_PACKAGE}/${leaf}`,
          packageName: EFFECT_PACKAGE,
          version: manifest.version,
          summary
        })
      ),
    { concurrency: 8 }
  )
  return EffectInstalledModules.make({ effectVersion: manifest.version, modules })
})

const scopedPackages = Effect.fn("EffectIdioms.scopedPackages")(function* (
  scopeRoot: string
): Effect.fn.Return<ReadonlyArray<string>, RepoError, FileSystem.FileSystem> {
  const fs = yield* FileSystem.FileSystem
  const exists = yield* fs.exists(scopeRoot).pipe(mapFileError(`could not stat ${EFFECT_SCOPE}`))
  if (!exists) return A.empty<string>()
  return yield* fs.readDirectory(scopeRoot).pipe(mapFileError(`could not list ${EFFECT_SCOPE}`))
})

const readPackageEntry: {
  (name: string): (self: string) => Effect.Effect<O.Option<EffectInstalledModule>, RepoError, InstallServices>
  (self: string, name: string): Effect.Effect<O.Option<EffectInstalledModule>, RepoError, InstallServices>
} = dual(
  2,
  Effect.fn("EffectIdioms.readPackageEntry")(function* (
    self: string,
    name: string
  ): Effect.fn.Return<O.Option<EffectInstalledModule>, RepoError, InstallServices> {
    const fs = yield* FileSystem.FileSystem
    const path = yield* Path.Path
    const packageRoot = path.join(self, name)
    const specifier = `${EFFECT_SCOPE}/${name}`
    const installed = yield* fs
      .exists(path.join(packageRoot, "package.json"))
      .pipe(mapFileError(`could not stat ${specifier}`))
    if (!installed) {
      return O.none<EffectInstalledModule>()
    }
    const manifest = yield* readPackageManifest(
      packageRoot,
      EffectPackageManifest,
      `could not read ${specifier}/package.json`
    )
    if (O.isSome(manifest.os) || O.isSome(manifest.cpu)) {
      return O.none<EffectInstalledModule>()
    }
    const summary = yield* readSummary(path.join(packageRoot, "src", "index.ts"))
    const module = yield* EffectInstalledModule.makeEffect({
      specifier,
      packageName: specifier,
      version: manifest.version,
      summary: O.orElse(summary, () => manifest.description)
    }).pipe(mapFileError(`could not describe ${specifier}`))
    return O.some(module)
  })
)

/**
 * Extract every installed Effect module from the repository root's
 * `node_modules`.
 *
 * **Details**
 *
 * The `effect` package's public leaves are the `dist/**\/*.js` files its
 * `exports` map resolves to themselves, except `index` barrels and anything
 * under an `internal` directory; shipped paths are read with forward slashes on every
 * platform. Each installed `@effect/*` package counts once by its package name, except a platform binary (a
 * `package.json` naming `os` or `cpu`, such as `@effect/tsgo-linux-x64`), which differs from host to host. Modules are
 * sorted by specifier and carry no paths, so the result depends only on what is installed, not on the machine.
 *
 * `repoRoot` — Absolute repository root whose `node_modules` is read.
 *
 * Returns the installed modules and the effect version.
 *
 *
 * @category programs
 */
export const extractEffectModules = Effect.fn("EffectIdioms.extractEffectModules")(function* (
  repoRoot: string
): Effect.fn.Return<EffectInstalledModules, RepoError, InstallServices> {
  const path = yield* Path.Path
  const effect = yield* readEffectLeaves(path.join(repoRoot, "node_modules", EFFECT_PACKAGE))
  const scopeRoot = path.join(repoRoot, "node_modules", EFFECT_SCOPE)
  const names = yield* scopedPackages(scopeRoot)
  const packages = yield* Effect.forEach(names, (name) => readPackageEntry(scopeRoot, name), { concurrency: 4 })
  return EffectInstalledModules.make({
    effectVersion: effect.effectVersion,
    modules: A.sort(A.appendAll(effect.modules, A.getSomes(packages)), bySpecifier)
  })
})
