/**
 * The pure `extends`-merge engine reproducing TypeScript's merge semantics and path absolutization over decoded
 * `TsconfigJson` documents.
 *
 * **Details**
 *
 * A loader drives three phases: absolutize each config at parse time against its own directory, fold the chain with
 * `merge` (own config last), and run `substituteConfigDir` once against the final config's directory.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as HashSet from "effect/HashSet"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"

import * as O from "@beep/utils/Option"

import { CompilerOptions } from "./CompilerOptions.ts"
import type { TsconfigJson } from "./TsconfigJson.ts"
import { Reference, TypeAcquisition, WatchOptions } from "./TsconfigJson.ts"
import { $I } from "./internal/identity.ts"

const CONFIG_DIR_TEMPLATE = `\${configDir}`

const startsWithConfigDirIgnoringCase = (value: string): boolean => /^\$\{configdir\}/i.test(value)

const normalizeSlashes = (p: string): string => Str.replace(/\\/g, "/")(p)

const dirname = (p: string): string => {
  const norm = normalizeSlashes(p)
  const lastSlash = Str.lastIndexOf("/")(norm)
  if (O.isNone(lastSlash)) return "."
  if (lastSlash.value === 0) return "/"
  return Str.slice(0, lastSlash.value)(norm)
}

const relative: {
  (from: string, to: string): string
  (to: string): (from: string) => string
} = dual(2, (from: string, to: string): string => {
  const f = A.filter(Str.split("/")(normalizeSlashes(from)), Str.isNonEmpty)
  const t = A.filter(Str.split("/")(normalizeSlashes(to)), Str.isNonEmpty)
  let i = 0
  while (i < f.length && i < t.length && f[i] === t[i]) i++
  const segments = [...A.map(A.drop(f, i), () => ".."), ...A.drop(t, i)]
  return A.join(segments, "/")
})

const isAbsolutePath = (p: string): boolean =>
  Str.startsWith("/")(p) || Str.startsWith("\\\\")(p) || /^[a-zA-Z]:[\\/]/.test(p)

const rebuildRecordWritingProtoKeyAsData: {
  <Value>(source: Record<string, Value>, mapValue: (key: string, value: Value) => Value): Record<string, Value>
  <Value>(mapValue: (key: string, value: Value) => Value): (source: Record<string, Value>) => Record<string, Value>
} = dual(
  2,
  <Value>(source: Record<string, Value>, mapValue: (key: string, value: Value) => Value): Record<string, Value> =>
    R.fromEntries(A.map(R.toEntries(source), ([key, value]) => [key, mapValue(key, value)] as const))
)

const PATH_STRING_KEYS = [
  "outFile",
  "outDir",
  "rootDir",
  "declarationDir",
  "sourceRoot",
  "mapRoot",
  "tsBuildInfoFile",
  "baseUrl",
  "generateCpuProfile",
  "generateTrace"
] as const

const PATH_LIST_KEYS = ["typeRoots", "rootDirs"] as const

const transformPathList: {
  (value: ReadonlyArray<string>, transform: (value: string) => string): ReadonlyArray<string>
  (transform: (value: string) => string): (value: ReadonlyArray<string>) => ReadonlyArray<string>
} = dual(2, (value: ReadonlyArray<string>, transform: (value: string) => string): ReadonlyArray<string> =>
  A.map<ReadonlyArray<string>, string>(value, (entry) => (P.isString(entry) ? transform(entry) : entry))
)

const transformPathsValues: {
  (co: CompilerOptions.Type, transform: (value: string) => string): CompilerOptions.Type
  (transform: (value: string) => string): (co: CompilerOptions.Type) => CompilerOptions.Type
} = dual(2, (co: CompilerOptions.Type, transform: (value: string) => string): CompilerOptions.Type =>
  P.isObjectKeyword(co.paths) && !P.isFunction(co.paths)
    ? Struct.assign(co, {
        paths: rebuildRecordWritingProtoKeyAsData(co.paths, (_key, arr) =>
          A.isArray(arr) ? transformPathList(arr, transform) : arr
        )
      })
    : co
)

const transformCompilerOptionPaths: {
  (co: CompilerOptions.Type, transform: (value: string) => string, includePathsValues: boolean): CompilerOptions.Type
  (
    transform: (value: string) => string,
    includePathsValues: boolean
  ): (co: CompilerOptions.Type) => CompilerOptions.Type
} = dual(
  3,
  (
    co: CompilerOptions.Type,
    transform: (value: string) => string,
    includePathsValues: boolean
  ): CompilerOptions.Type => {
    const stringPatch: R.ReadonlyRecord<string, unknown> = R.fromEntries(
      A.filterMap(PATH_STRING_KEYS, (key) => {
        const value = co[key]
        return P.isString(value) ? Result.succeed([key, transform(value)] as const) : Result.failVoid
      })
    )
    const listPatch: R.ReadonlyRecord<string, unknown> = R.fromEntries(
      A.filterMap(PATH_LIST_KEYS, (key) => {
        const value = co[key]
        return A.isArray(value) ? Result.succeed([key, transformPathList(value, transform)] as const) : Result.failVoid
      })
    )
    const out: CompilerOptions.Type = Object.assign({}, co, stringPatch, listPatch)
    return includePathsValues ? transformPathsValues(out, transform) : out
  }
)

const absolutize: {
  /**
   * Data-last: bind the config directory and path joiner for a pipe.
   *
   * **Example** (Absolutize paths in a pipe)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import { ResolvedTsconfig } from "@beep/tsconfig/ResolvedTsconfig"
   *
   * const join = (directory: string, entry: string) => `${directory}/${entry}`
   * pipe({ compilerOptions: { outDir: "dist" } }, ResolvedTsconfig.absolutize("/project", join))
   * ```
   */
  (configDir: string, join: (a: string, b: string) => string): (doc: TsconfigJson.Type) => TsconfigJson.Type
  /**
   * Data-first: absolutize a tsconfig document's path-typed compiler options against its directory.
   *
   * **Example** (Absolutize paths directly)
   *
   * ```ts
   * import { ResolvedTsconfig } from "@beep/tsconfig/ResolvedTsconfig"
   *
   * const join = (directory: string, entry: string) => `${directory}/${entry}`
   * ResolvedTsconfig.absolutize({ compilerOptions: { outDir: "dist" } }, "/project", join)
   * ```
   */
  (doc: TsconfigJson.Type, configDir: string, join: (a: string, b: string) => string): TsconfigJson.Type
} = dual(3, (doc: TsconfigJson.Type, configDir: string, join: (a: string, b: string) => string): TsconfigJson.Type =>
  O.match(O.fromUndefinedOr(doc.compilerOptions), {
    onNone: () => doc,
    onSome: (co) => {
      const absolutizeValue = (value: string): string =>
        startsWithConfigDirIgnoringCase(value) ? value : join(configDir, value)
      return Struct.assign(doc, { compilerOptions: transformCompilerOptionPaths(co, absolutizeValue, false) })
    }
  })
)

const DERIVED_CONSUMED_KEYS: HashSet.HashSet<string> = HashSet.fromIterable([
  "compilerOptions",
  "extends",
  "files",
  "include",
  "exclude",
  "references",
  "watchOptions",
  "typeAcquisition",
  "compileOnSave"
])

const RESOLVED_STRUCTURAL_KEYS: HashSet.HashSet<string> = HashSet.fromIterable([
  "configPath",
  "extendedPaths",
  "compilerOptions",
  "files",
  "include",
  "exclude",
  "references",
  "watchOptions",
  "typeAcquisition",
  "compileOnSave",
  "pathsBase",
  "extends"
])

const extractPassthrough: {
  (source: Record<string, unknown>, consumed: HashSet.HashSet<string>): Record<string, unknown>
  (consumed: HashSet.HashSet<string>): (source: Record<string, unknown>) => Record<string, unknown>
} = dual(2, (source: Record<string, unknown>, consumed: HashSet.HashSet<string>): Record<string, unknown> =>
  R.fromEntries(
    A.map(
      A.filter(R.keys(source), (key) => !HashSet.has(consumed, key)),
      (key) => [key, source[key]] as const
    )
  )
)

const rerootEntry: {
  (entry: string, prefix: string): string
  (prefix: string): (entry: string) => string
} = dual(2, (entry: string, prefix: string): string => {
  if (startsWithConfigDirIgnoringCase(entry) || isAbsolutePath(entry)) return entry
  return Str.isEmpty(prefix) ? entry : `${prefix}/${entry}`
})

const mergeFileList: {
  (
    baseList: ReadonlyArray<string> | undefined,
    derivedList: ReadonlyArray<string> | undefined,
    rerootPrefix: string
  ): ReadonlyArray<string> | undefined
  (
    derivedList: ReadonlyArray<string> | undefined,
    rerootPrefix: string
  ): (baseList: ReadonlyArray<string> | undefined) => ReadonlyArray<string> | undefined
} = dual(
  3,
  (
    baseList: ReadonlyArray<string> | undefined,
    derivedList: ReadonlyArray<string> | undefined,
    rerootPrefix: string
  ): ReadonlyArray<string> | undefined =>
    !P.isUndefined(derivedList)
      ? derivedList
      : P.isUndefined(baseList)
        ? undefined
        : A.map(baseList, rerootEntry(rerootPrefix))
)

const mergeWatchOptions: {
  (base: WatchOptions.Type | undefined, derived: WatchOptions.Type | undefined): WatchOptions.Type | undefined
  (derived: WatchOptions.Type | undefined): (base: WatchOptions.Type | undefined) => WatchOptions.Type | undefined
} = dual(
  2,
  (base: WatchOptions.Type | undefined, derived: WatchOptions.Type | undefined): WatchOptions.Type | undefined =>
    O.match(O.fromUndefinedOr(base), {
      onNone: () => derived,
      onSome: (baseOptions) =>
        O.match(O.fromUndefinedOr(derived), {
          onNone: () => baseOptions,
          onSome: (derivedOptions) => Struct.assign(baseOptions, derivedOptions)
        })
    })
)

const merge: {
  /**
   * Data-last: bind the derived config and its normalized path for a pipe.
   *
   * **Example** (Merge a derived config in a pipe)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import { ResolvedTsconfig } from "@beep/tsconfig/ResolvedTsconfig"
   *
   * const base = ResolvedTsconfig.make({
   *   configPath: "/project/base.json",
   *   extendedPaths: ["/project/base.json"],
   *   compilerOptions: { strict: true }
   * })
   * pipe(base, ResolvedTsconfig.merge({ files: [] }, "/project/app/tsconfig.json"))
   * ```
   */
  (derived: TsconfigJson.Type, derivedPath: string): (base: ResolvedTsconfig) => ResolvedTsconfig
  /**
   * Data-first: fold a derived config onto the accumulated resolved base.
   *
   * **Example** (Merge a derived config directly)
   *
   * ```ts
   * import { ResolvedTsconfig } from "@beep/tsconfig/ResolvedTsconfig"
   *
   * const base = ResolvedTsconfig.make({
   *   configPath: "/project/base.json",
   *   extendedPaths: ["/project/base.json"],
   *   compilerOptions: { strict: true }
   * })
   * ResolvedTsconfig.merge(base, { files: [] }, "/project/app/tsconfig.json")
   * ```
   */
  (base: ResolvedTsconfig, derived: TsconfigJson.Type, derivedPath: string): ResolvedTsconfig
} = dual(3, (base: ResolvedTsconfig, derived: TsconfigJson.Type, derivedPath: string): ResolvedTsconfig => {
  const finalDir = dirname(derivedPath)
  const baseDir = dirname(base.configPath)

  const compilerOptions: CompilerOptions.Type = O.match(O.fromUndefinedOr(derived.compilerOptions), {
    onNone: () => base.compilerOptions,
    onSome: (derivedOptions) => Struct.assign(base.compilerOptions, derivedOptions)
  })

  const pathsBase = O.match(O.fromUndefinedOr(derived.compilerOptions?.paths), {
    onNone: () => base.pathsBase,
    onSome: () => finalDir
  })

  const rerootPrefix = relative(finalDir, baseDir)
  const files = mergeFileList(base.files, derived.files, rerootPrefix)
  const include = mergeFileList(base.include, derived.include, rerootPrefix)
  const exclude = mergeFileList(base.exclude, derived.exclude, rerootPrefix)

  const references = derived.references
  const typeAcquisition = derived.typeAcquisition

  const compileOnSave = !P.isUndefined(derived.compileOnSave)
    ? derived.compileOnSave
    : base.compileOnSave === true
      ? true
      : undefined

  const watchOptions = mergeWatchOptions(base.watchOptions, derived.watchOptions)

  const passthroughSpreadFirstSoStructuralFieldsWin = {
    ...extractPassthrough(base, RESOLVED_STRUCTURAL_KEYS),
    ...extractPassthrough(derived, DERIVED_CONSUMED_KEYS)
  }

  return ResolvedTsconfig.make({
    ...passthroughSpreadFirstSoStructuralFieldsWin,
    configPath: derivedPath,
    extendedPaths: [...base.extendedPaths, derivedPath],
    compilerOptions,
    ...O.getSomesStruct({
      files: O.fromUndefinedOr(files),
      include: O.fromUndefinedOr(include),
      exclude: O.fromUndefinedOr(exclude),
      references: O.fromUndefinedOr(references),
      watchOptions: O.fromUndefinedOr(watchOptions),
      typeAcquisition: O.fromUndefinedOr(typeAcquisition),
      compileOnSave: O.fromUndefinedOr(compileOnSave),
      pathsBase: O.fromUndefinedOr(pathsBase)
    })
  })
})

const substituteWatchExcludes: {
  (wo: WatchOptions.Type | undefined, substitute: (value: string) => string): WatchOptions.Type | undefined
  (substitute: (value: string) => string): (wo: WatchOptions.Type | undefined) => WatchOptions.Type | undefined
} = dual(2, (wo: WatchOptions.Type | undefined, substitute: (value: string) => string): WatchOptions.Type | undefined =>
  O.match(O.fromUndefinedOr(wo), {
    onNone: () => undefined,
    onSome: (watchOptions) => {
      const patch: R.ReadonlyRecord<string, unknown> = R.fromEntries(
        A.filterMap(["excludeDirectories", "excludeFiles"] as const, (key) => {
          const value = watchOptions[key]
          return A.isArray(value)
            ? Result.succeed([key, transformPathList(value, substitute)] as const)
            : Result.failVoid
        })
      )
      return Object.assign({}, watchOptions, patch)
    }
  })
)

const substituteConfigDir: {
  /**
   * Data-last: bind the final config directory for a pipe.
   *
   * **Example** (Substitute the final config directory in a pipe)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import { ResolvedTsconfig } from "@beep/tsconfig/ResolvedTsconfig"
   *
   * const resolved = ResolvedTsconfig.make({
   *   configPath: "/project/tsconfig.json",
   *   extendedPaths: ["/project/tsconfig.json"],
   *   compilerOptions: { outDir: "${configDir}/dist" }
   * })
   * pipe(resolved, ResolvedTsconfig.substituteConfigDir("/project"))
   * ```
   */
  (finalDir: string): (resolved: ResolvedTsconfig) => ResolvedTsconfig
  /**
   * Data-first: replace leading `${configDir}` tokens across a resolved tsconfig.
   *
   * **Example** (Substitute the final config directory directly)
   *
   * ```ts
   * import { ResolvedTsconfig } from "@beep/tsconfig/ResolvedTsconfig"
   *
   * const resolved = ResolvedTsconfig.make({
   *   configPath: "/project/tsconfig.json",
   *   extendedPaths: ["/project/tsconfig.json"],
   *   compilerOptions: { outDir: "${configDir}/dist" }
   * })
   * ResolvedTsconfig.substituteConfigDir(resolved, "/project")
   * ```
   */
  (resolved: ResolvedTsconfig, finalDir: string): ResolvedTsconfig
} = dual(2, (resolved: ResolvedTsconfig, finalDir: string): ResolvedTsconfig => {
  const substitute = (value: string): string =>
    startsWithConfigDirIgnoringCase(value) ? finalDir + Str.slice(CONFIG_DIR_TEMPLATE.length)(value) : value

  const compilerOptions = transformCompilerOptionPaths(resolved.compilerOptions, substitute, true)
  const substituteList = (list: ReadonlyArray<string> | undefined): O.Option<ReadonlyArray<string>> =>
    O.map(O.fromUndefinedOr(list), A.map(substitute))

  return Object.assign(
    ResolvedTsconfig.make({
      configPath: resolved.configPath,
      extendedPaths: resolved.extendedPaths,
      compilerOptions: {}
    }),
    resolved,
    {
      compilerOptions,
      ...O.getSomesStruct({
        files: substituteList(resolved.files),
        include: substituteList(resolved.include),
        exclude: substituteList(resolved.exclude),
        watchOptions: O.fromUndefinedOr(substituteWatchExcludes(resolved.watchOptions, substitute))
      })
    }
  )
})

/**
 * A resolved tsconfig extends chain with provenance and unknown-key passthrough.
 *
 * **Details**
 *
 * Holds the flattened result of resolving a `tsconfig.json` extends chain, along with pure operations for parse-time
 * absolutization ({@link ResolvedTsconfig.absolutize}), per-field merging ({@link ResolvedTsconfig.merge}), and
 * `${configDir}` substitution ({@link ResolvedTsconfig.substituteConfigDir}).
 *
 * **Example** (Resolve a derived compiler option)
 *
 * ```ts
 * import { ResolvedTsconfig } from "@beep/tsconfig/ResolvedTsconfig"
 *
 * const base = ResolvedTsconfig.make({
 *   configPath: "/project/base.json",
 *   extendedPaths: ["/project/base.json"],
 *   compilerOptions: { strict: true }
 * })
 * ResolvedTsconfig.merge(base, { compilerOptions: { strict: false } }, "/project/tsconfig.json")
 * ```
 *
 * @see {@link ResolvedTsconfig.Encoded} for fields such as `configPath` and `extendedPaths`
 * @category models
 */
export class ResolvedTsconfig extends S.Opaque<ResolvedTsconfig, { readonly brand: unique symbol }>()(
  S.StructWithRest(
    S.Struct({
      configPath: S.String.pipe(
        S.annotateKey({
          description: "The own, most-derived config path: the last entry of extendedPaths."
        })
      ),
      extendedPaths: S.Array(S.String).pipe(
        S.annotateKey({
          description: "The resolution chain, base-most first and own config last."
        })
      ),
      compilerOptions: CompilerOptions.pipe(
        S.toType,
        S.annotateKey({
          description: "Per-key merged compiler options: derived wins and paths is replaced wholesale."
        })
      ),
      files: S.String.pipe(
        S.Array,
        S.optionalKey,
        S.annotateKey({
          description: "Resolved files, when any config in the chain declared them."
        })
      ),
      include: S.String.pipe(
        S.Array,
        S.optionalKey,
        S.annotateKey({
          description: "Resolved include entries, when any config in the chain declared them."
        })
      ),
      exclude: S.String.pipe(
        S.Array,
        S.optionalKey,
        S.annotateKey({
          description: "Resolved exclude entries, when any config in the chain declared them."
        })
      ),
      references: Reference.pipe(
        S.toType,
        S.Array,
        S.optionalKey,
        S.annotateKey({ description: "The own config's references, never inherited." })
      ),
      watchOptions: WatchOptions.pipe(
        S.toType,
        S.optionalKey,
        S.annotateKey({ description: "Per-key merged watch options." })
      ),
      typeAcquisition: TypeAcquisition.pipe(
        S.toType,
        S.optionalKey,
        S.annotateKey({
          description: "The own config's type acquisition, never inherited."
        })
      ),
      compileOnSave: S.optionalKey(S.Boolean).pipe(
        S.annotateKey({
          description: "The own compile-on-save flag, else a truthy inherited one."
        })
      ),
      pathsBase: S.optionalKey(S.String).pipe(
        S.annotateKey({
          description: "The directory of the config declaring paths, against which paths values resolve."
        })
      )
    }),
    [S.Record(S.String, S.Unknown)]
  ).pipe(
    $I.annotate("ResolvedTsconfig", {
      description: "A resolved tsconfig extends chain with provenance and unknown-key passthrough."
    })
  )
) {
  /**
   * Guards whether an unknown value is a {@link ResolvedTsconfig}.
   *
   * **Example** (Guard a resolved config)
   *
   * ```ts
   * import { ResolvedTsconfig } from "@beep/tsconfig/ResolvedTsconfig"
   *
   * ResolvedTsconfig.is(
   *   ResolvedTsconfig.make({ configPath: "/a.json", extendedPaths: ["/a.json"], compilerOptions: {} })
   * )
   * ```
   *
   * @category predicates
   */
  static readonly is = S.is(ResolvedTsconfig)

  /**
   * Absolutize a config's path-typed options against its own `configDir` using the supplied `join`.
   *
   * **Details**
   *
   * `${configDir}`-prefixed values are exempt and `paths` values stay verbatim. Only `compilerOptions` path surfaces
   * are transformed; `files`, `include`, and `exclude` are re-rooted at merge time.
   *
   * **Example** (Absolutize paths data-first and data-last)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import { ResolvedTsconfig } from "@beep/tsconfig/ResolvedTsconfig"
   *
   * const join = (directory: string, entry: string) => `${directory}/${entry}`
   * ResolvedTsconfig.absolutize({ compilerOptions: { outDir: "dist" } }, "/project", join)
   * pipe({ compilerOptions: { outDir: "dist" } }, ResolvedTsconfig.absolutize("/project", join))
   * ```
   *
   * @category combinators
   */
  static readonly absolutize = absolutize

  /**
   * Fold one more-derived config onto the accumulated base, with derived fields winning.
   *
   * **Details**
   *
   * `derivedPath` is the derived config's normalized absolute path, from which the re-rooting frame and `pathsBase`
   * are computed.
   *
   * **Example** (Merge a derived file list data-first and data-last)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import { ResolvedTsconfig } from "@beep/tsconfig/ResolvedTsconfig"
   *
   * const base = ResolvedTsconfig.make({
   *   configPath: "/project/base.json",
   *   extendedPaths: ["/project/base.json"],
   *   compilerOptions: { strict: true }
   * })
   * ResolvedTsconfig.merge(base, { files: [] }, "/project/app/tsconfig.json")
   * pipe(base, ResolvedTsconfig.merge({ files: [] }, "/project/app/tsconfig.json"))
   * ```
   *
   * @category combinators
   */
  static readonly merge = merge

  /**
   * Replace a leading `${configDir}` token with `finalDir` across every eligible path surface.
   *
   * **Details**
   *
   * Applies case-insensitively at leading position only across `compilerOptions` path options, `paths` values,
   * `files`, `include`, `exclude`, and `watchOptions` exclude lists.
   *
   * **Example** (Substitute the final config directory data-first and data-last)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import { ResolvedTsconfig } from "@beep/tsconfig/ResolvedTsconfig"
   *
   * const resolved = ResolvedTsconfig.make({
   *   configPath: "/project/tsconfig.json",
   *   extendedPaths: ["/project/tsconfig.json"],
   *   compilerOptions: { outDir: "${configDir}/dist" },
   *   include: ["${configDir}/src"]
   * })
   * ResolvedTsconfig.substituteConfigDir(resolved, "/project")
   * pipe(resolved, ResolvedTsconfig.substituteConfigDir("/project"))
   * ```
   *
   * @category combinators
   */
  static readonly substituteConfigDir = substituteConfigDir
}

export declare namespace ResolvedTsconfig {
  /**
   * `ResolvedTsconfig` as it is encoded.
   *
   * @see {@link ResolvedTsconfig} for the schema that checks fields such as `configPath` and `extendedPaths`
   * @category models
   */
  export interface Encoded {
    readonly configPath: string
    readonly extendedPaths: ReadonlyArray<string>
    readonly compilerOptions: CompilerOptions.Type
    readonly files?: ReadonlyArray<string>
    readonly include?: ReadonlyArray<string>
    readonly exclude?: ReadonlyArray<string>
    readonly references?: ReadonlyArray<Reference.Type>
    readonly watchOptions?: WatchOptions.Type
    readonly typeAcquisition?: TypeAcquisition.Type
    readonly compileOnSave?: boolean
    readonly pathsBase?: string
    readonly [x: string]: unknown
  }
}
