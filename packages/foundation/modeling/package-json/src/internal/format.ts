/**
 * Canonical `package.json` key ordering, empty-map stripping, indentation detection, and JSON rendering.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { defect } from "@beep/utils/Defect"

const KEY_ORDER: ReadonlyArray<string> = [
  "$schema",
  "name",
  "displayName",
  "version",
  "stableVersion",
  "private",
  "description",
  "categories",
  "keywords",
  "homepage",
  "bugs",
  "repository",
  "funding",
  "license",
  "qna",
  "author",
  "maintainers",
  "contributors",
  "publisher",
  "sideEffects",
  "type",
  "imports",
  "exports",
  "main",
  "svelte",
  "umd:main",
  "jsdelivr",
  "unpkg",
  "module",
  "source",
  "jsnext:main",
  "browser",
  "react-native",
  "types",
  "typesVersions",
  "typings",
  "style",
  "example",
  "examplestyle",
  "assets",
  "bin",
  "man",
  "directories",
  "files",
  "workspaces",
  "binary",
  "scripts",
  "betterScripts",
  "wireit",
  "l10n",
  "contributes",
  "activationEvents",
  "husky",
  "simple-git-hooks",
  "pre-commit",
  "commitlint",
  "lint-staged",
  "nano-staged",
  "config",
  "nodemonConfig",
  "browserify",
  "babel",
  "browserslist",
  "xo",
  "prettier",
  "eslintConfig",
  "eslintIgnore",
  "npmpkgjsonlint",
  "npmPackageJsonLintConfig",
  "npmpackagejsonlint",
  "release",
  "remarkConfig",
  "stylelint",
  "ava",
  "jest",
  "jest-junit",
  "jest-stare",
  "mocha",
  "nyc",
  "c8",
  "tap",
  "oclif",
  "resolutions",
  "overrides",
  "dependencies",
  "devDependencies",
  "dependenciesMeta",
  "peerDependencies",
  "peerDependenciesMeta",
  "optionalDependencies",
  "bundledDependencies",
  "bundleDependencies",
  "extensionPack",
  "extensionDependencies",
  "flat",
  "packageManager",
  "engines",
  "engineStrict",
  "devEngines",
  "volta",
  "languageName",
  "os",
  "cpu",
  "preferGlobal",
  "publishConfig",
  "icon",
  "badges",
  "galleryBanner",
  "preview",
  "markdown",
  "pnpm"
]

const KEY_INDEX = HashMap.fromIterable(A.map(KEY_ORDER, (k, i) => [k, i] as const))

const byCodePoint = Order.String
const byKnownIndex = Order.mapInput(Order.Number, (entry: readonly [string, unknown, number]) => entry[2])
const byEntryKey = Order.mapInput(byCodePoint, (entry: readonly [string, unknown]) => entry[0])

const SORTED_MAP_KEYS = HashSet.make(
  "dependencies",
  "devDependencies",
  "peerDependencies",
  "optionalDependencies",
  "bundleDependencies",
  "scripts",
  "engines",
  "bin"
)

const sortMapEntries = (value: R.ReadonlyRecord<string, unknown>): R.ReadonlyRecord<string, unknown> =>
  R.fromIterableWith(A.sort(R.keys(value), byCodePoint), (key) => [key, value[key]])

const isPlainObject: (value: unknown) => value is R.ReadonlyRecord<string, unknown> = P.isObject

/**
 * Order top-level keys canonically and alphabetize known map entries.
 *
 * **Details**
 *
 * Orders known keys by the standard `package.json` key sequence, followed by unknown public keys alphabetically,
 * then unknown `_`-prefixed keys alphabetically, and alphabetizes entries of dependency maps, `scripts`, `engines`,
 * and object-form `bin`.
 *
 * **Example** (Order known and unknown package keys)
 *
 * ```ts
 * import * as A from "effect/Array"
 * import * as R from "effect/Record"
 * import { sortKeys } from "./format.ts"
 *
 * A.join(R.keys(sortKeys({ z: 1, version: "1.0.0", name: "p", _a: 2 })), ",") // => "name,version,z,_a"
 * ```
 *
 * @category converting
 */
export const sortKeys = (obj: R.ReadonlyRecord<string, unknown>): R.ReadonlyRecord<string, unknown> => {
  const buckets = {
    known: A.empty<readonly [string, unknown, number]>(),
    restPublic: A.empty<readonly [string, unknown]>(),
    restPrivate: A.empty<readonly [string, unknown]>()
  }
  const { known, restPublic, restPrivate } = R.reduce(obj, buckets, (groups, value, key) => {
    const index = HashMap.get(KEY_INDEX, key)
    if (O.isSome(index)) groups.known.push([key, value, index.value])
    else if (Str.startsWith("_")(key)) groups.restPrivate.push([key, value])
    else groups.restPublic.push([key, value])
    return groups
  })

  const entries: ReadonlyArray<readonly [string, unknown]> = [
    ...A.map(A.sort(known, byKnownIndex), ([key, value]): readonly [string, unknown] => [key, value]),
    ...A.sort(restPublic, byEntryKey),
    ...A.sort(restPrivate, byEntryKey)
  ]
  return R.fromIterableWith(entries, ([key, value]) => [
    key,
    HashSet.has(SORTED_MAP_KEYS, key) && isPlainObject(value) ? sortMapEntries(value) : value
  ])
}

const STRIP_EMPTY_KEYS = HashSet.make(
  "dependencies",
  "devDependencies",
  "peerDependencies",
  "optionalDependencies",
  "scripts"
)

/**
 * Remove defaulted map keys whose value is an empty object.
 *
 * **Example** (Remove empty defaulted maps)
 *
 * ```ts
 * import { stripEmptyDependencyMaps } from "./format.ts"
 *
 * stripEmptyDependencyMaps({ name: "p", scripts: {}, dependencies: {} }) // => { name: "p" }
 * ```
 *
 * @category converting
 */
export const stripEmptyDependencyMaps = (raw: R.ReadonlyRecord<string, unknown>): R.ReadonlyRecord<string, unknown> =>
  R.fromEntries(
    A.filter(
      R.toEntries(raw),
      ([key, value]) => !(HashSet.has(STRIP_EMPTY_KEYS, key) && isPlainObject(value) && R.isEmptyReadonlyRecord(value))
    )
  )

const DEFAULT_INDENT = 2

/**
 * Detect the indentation of a JSON source text from its first indented line.
 *
 * **Details**
 *
 * Returns `"\t"` for tab indentation, otherwise the leading run of spaces, or `Option.none()` when no line is
 * indented.
 *
 * **Example** (Inspect a four-space indent)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { detectIndent } from "./format.ts"
 *
 * O.map(detectIndent('{\n    "name": "p"\n}'), (indent) => indent.length) // => O.some(4)
 * ```
 *
 * @category getters
 */
export const detectIndent = (source: string): O.Option<string> =>
  A.findFirst(Str.split(source, "\n"), (line) =>
    Str.match(/^(\t+| +)\S/)(line).pipe(
      O.flatMap((matched) => A.get(matched, 1)),
      O.map((indent) => (Str.startsWith("\t")(indent) ? "\t" : indent))
    )
  )

/**
 * Resolve a `PackageFormatOptions.indent` value to the JSON serialization indent argument.
 *
 * **Details**
 *
 * `"tab"` becomes a real tab, `"preserve"` reuses the indentation detected from `sourceText` (falling back to the
 * two-space default when no source text or no indented line is available), and a number passes through.
 *
 * @category converting
 */
export const resolveIndent: {
  /**
   * Data-last: fix `sourceText` and resolve an indent option against it.
   *
   * **Example** (Resolve indent in a pipe)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import { resolveIndent } from "./format.ts"
   *
   * pipe("preserve", resolveIndent('{\n\t"name": "p"\n}')) // => "\t"
   * ```
   */
  (sourceText: string | undefined): (indent: number | "tab" | "preserve" | undefined) => string | number
  /**
   * Data-first: resolve `indent` against `sourceText`.
   *
   * **Example** (Preserve indent or use the default)
   *
   * ```ts
   * import { resolveIndent } from "./format.ts"
   *
   * resolveIndent("preserve", '{\n    "name": "p"\n}') // => "    "
   * resolveIndent("preserve", undefined) // => 2
   * ```
   */
  (indent: number | "tab" | "preserve" | undefined, sourceText: string | undefined): string | number
} = dual(2, (indent: number | "tab" | "preserve" | undefined, sourceText: string | undefined): string | number => {
  if (indent === "tab") return "\t"
  if (indent === "preserve") {
    if (P.isUndefined(sourceText)) return DEFAULT_INDENT
    const detected = detectIndent(sourceText)
    return O.isSome(detected) ? detected.value : DEFAULT_INDENT
  }
  return P.isUndefined(indent) ? DEFAULT_INDENT : indent
})

/**
 * Resolved formatting options passed to {@link renderJson}.
 *
 * @category models
 */
export interface ResolvedFormatOptions {
  readonly indent: string | number
  readonly sort: boolean
  readonly stripEmpty: boolean
  readonly newline: boolean
}

const boolOrTrue = (value: boolean | undefined): boolean => (P.isBoolean(value) ? value : true)

/**
 * Resolve the public `PackageFormatOptions` bag to concrete {@link renderJson} options.
 *
 * **Example** (Resolve default formatting options)
 *
 * ```ts
 * import { resolveFormatOptions } from "./format.ts"
 *
 * resolveFormatOptions() // => { indent: 2, sort: true, stripEmpty: true, newline: true }
 * ```
 *
 * @category converting
 */
export const resolveFormatOptions = (options?: {
  readonly indent?: number | "tab" | "preserve"
  readonly sourceText?: string
  readonly sort?: boolean
  readonly stripEmpty?: boolean
  readonly newline?: boolean
}): ResolvedFormatOptions => {
  const opts = P.isUndefined(options) ? {} : options
  return {
    indent: resolveIndent(opts.indent, opts.sourceText),
    sort: boolOrTrue(opts.sort),
    stripEmpty: boolOrTrue(opts.stripEmpty),
    newline: boolOrTrue(opts.newline)
  }
}

/**
 * Render an already-encoded `package.json` record to a JSON string.
 *
 * **Details**
 *
 * Applies empty-map stripping, canonical key ordering, and a trailing newline unless the corresponding options opt
 * out.
 *
 * @category formatting
 */
export const renderJson: {
  /**
   * Data-last: fix resolved formatting options and render a raw record.
   *
   * **Example** (Render in a pipe)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import { renderJson, resolveFormatOptions } from "./format.ts"
   *
   * pipe({ version: "1.0.0", name: "p", scripts: {} }, renderJson(resolveFormatOptions({ indent: 0, newline: false }))) // => '{"name":"p","version":"1.0.0"}'
   * ```
   */
  (options: ResolvedFormatOptions): (raw: R.ReadonlyRecord<string, unknown>) => string
  /**
   * Data-first: render `raw` with `options`.
   *
   * **Example** (Render sorted compact package text)
   *
   * ```ts
   * import { renderJson, resolveFormatOptions } from "./format.ts"
   *
   * renderJson({ version: "1.0.0", name: "p", scripts: {} }, resolveFormatOptions({ indent: 0, newline: false })) // => '{"name":"p","version":"1.0.0"}'
   * ```
   */
  (raw: R.ReadonlyRecord<string, unknown>, options: ResolvedFormatOptions): string
} = dual(2, (raw: R.ReadonlyRecord<string, unknown>, options: ResolvedFormatOptions): string => {
  const stripped = options.stripEmpty ? stripEmptyDependencyMaps(raw) : raw
  const record = options.sort ? sortKeys(stripped) : stripped
  const json = Result.match(S.encodeResult(S.fromJsonString(S.Unknown, { space: options.indent }))(record), {
    onSuccess: (rendered) => rendered,
    onFailure: defect
  })
  return options.newline ? `${json}\n` : json
})
