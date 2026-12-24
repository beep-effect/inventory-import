/**
 * The browser's source files the app can load, found by following imports from its entry: what the production
 * stylesheet scans for Tailwind classes (vite.config.ts, `usedSourcesOnly`). Every shadcn component is installed and
 * most are not used; scanning them all put 81 kB of classes nothing draws into every page's stylesheet. Following the
 * imports keeps it true without a list kept by hand: a component someone starts to use is found by the same walk.
 *
 * **Details**
 *
 * The one thing not to break: an import that names a local file which cannot be found stops the build, since a file
 * missed here would lose its styles. The walk fails with `SourcesUnreachable`, and the build stops on it
 * (vite.config.ts): nothing here throws.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Filter from "effect/Filter"
import * as HashSet from "effect/HashSet"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"
import * as SchemaIssue from "effect/SchemaIssue"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"

import { FileType } from "@beep/schema/FileType"
import { withStatics } from "@beep/schema/SchemaUtils/withStatics"
import { mapToError } from "@beep/utils/Errors"

import { $I } from "../internal/identity.ts"

/**
 * An import the walk could not follow: a local file that is not there, or a package specifier its package does not
 * export.
 *
 * **Details**
 *
 * The build stops with `message`.
 *
 * @see {@link SourcesUnreachable.Encoded} for the `_tag` and `message` fields
 * @category errors
 */
export class SourcesUnreachable extends S.TaggedError<SourcesUnreachable, { readonly brand: unique symbol }>(
  $I.id("SourcesUnreachable")
)(
  "SourcesUnreachable",
  {
    message: S.String.pipe(S.annotateKey({ description: "The import that leads nowhere, and from which file" }))
  },
  {
    description:
      "An import the walk could not follow: a local file that is not there, or a package specifier its package does not export."
  }
) {
  /** Report an unreadable source file or manifest. */
  static readonly mapReadError = mapToError(
    (file: string) => (cause: PlatformError.PlatformError) =>
      SourcesUnreachable.make({ message: `${file} could not be read: ${cause.message}` })
  )

  /** Report invalid package metadata encountered in the walk. */
  static readonly mapManifestError = mapToError(
    (file: string) => (cause: S.SchemaError) =>
      SourcesUnreachable.make({ message: `${file} is not a package's manifest: ${cause.message}` })
  )
}

export declare namespace SourcesUnreachable {
  /**
   * The encoded form accepted by the `SourcesUnreachable` schema, with `message`.
   *
   * @see {@link SourcesUnreachable} for the schema that checks the `_tag` and `message` fields
   * @category models
   */
  export interface Encoded {
    readonly _tag: "SourcesUnreachable"
    readonly message: string
  }
}

/**
 * Where the walk starts and what it may follow
 *
 * @see {@link Walk.Encoded} for fields such as `entry` and `root`
 * @category models
 */
export class Walk extends S.Opaque<Walk, { readonly brand: unique symbol }>()(
  S.Struct({
    entry: S.String.pipe(S.annotateKey({ description: "The browser's entry" })),
    root: S.String.pipe(S.annotateKey({ description: "The app's browser folder: a file under it is followed" })),
    alias: S.String.pipe(S.annotateKey({ description: "The folder `@/` names" })),
    packages: S.Record(S.String, S.String).pipe(
      S.annotateKey({ description: "The workspace packages whose files are followed, by name, with their folders" })
    ),
    except: S.Array(S.String).pipe(
      S.annotateKey({ description: "Files that are not followed: pages only a development build shows" })
    )
  }).pipe($I.annotate("Walk", { description: "Where the walk starts and what it may follow" }))
) {}

export declare namespace Walk {
  /**
   * The encoded form accepted by the `Walk` schema.
   *
   * @see {@link Walk} for the schema that checks fields such as `entry` and `root`
   * @category models
   */
  export interface Encoded {
    readonly entry: string
    readonly root: string
    readonly alias: string
    readonly packages: R.ReadonlyRecord<string, string>
    readonly except: ReadonlyArray<string>
  }
}

/**
 * The walk.
 *
 * @category services
 */
export interface ReachableSourcesShape {
  /**
   * Every file under `root`, or inside one of `packages`, reachable from `entry` by static or dynamic imports, `@/`
   * meaning `alias` and a package's specifier meaning the file its export names (an exact key, else a pattern key),
   * sorted. Other packages are left to their own stylesheets. A file named in `except` is not followed.
   */
  readonly reachable: (walk: Walk) => Effect.Effect<ReadonlyArray<string>, SourcesUnreachable>
}

// `import ... from "x"`, `export ... from "x"`, `import "x"`, `import("x")`.
const specifiers =
  /(?:import|export)\s[^"'`;]*?from\s*["']([^"']+)["']|import\s*["']([^"']+)["']|import\(\s*["']([^"']+)["']\s*\)/g
const extensions = ["", ".ts", ".tsx", "/index.ts", "/index.tsx"]
const assets = /\.(css|svg|png|woff2?)$/

/** An `exports` target the walk follows: one path. A condition object or an array names no one path, so it is left out. */
const ExportTargets = S.Record(S.String, S.Unknown).pipe(
  S.decodeTo(S.Record(S.String, S.String), {
    decode: SchemaGetter.transform(R.filter(P.isString)),
    encode: SchemaGetter.passthrough()
  })
)

/** The part of a package's `package.json` the walk reads: its exports, each a path. */
const Manifest = S.fromJsonString(
  S.Struct({
    exports: ExportTargets.pipe(
      S.annotateKey({ description: "The package's exports that name one path, by specifier" }),
      S.OptionFromOptionalKey
    )
  })
).pipe(withStatics((schema) => ({ decodeEffect: S.decodeEffect(schema) })))

/** A pattern key of `exports` (one `*`), cut at its `*`. */
class Pattern extends S.Opaque<Pattern, { readonly brand: unique symbol }>()(
  S.Struct({
    pattern: S.String.pipe(S.annotateKey({ description: "The key as written" })),
    before: S.String.pipe(S.annotateKey({ description: "What comes before its `*`" })),
    after: S.String.pipe(S.annotateKey({ description: "What comes after its `*`" }))
  }).pipe($I.annotate("Pattern", { description: "A pattern key of a package's exports" }))
) {}

/** `Pattern` as written: the same three strings. */
declare namespace Pattern {
  export interface Encoded {
    readonly pattern: string
    readonly before: string
    readonly after: string
  }
}

/** A key of `exports` read as a pattern: it has exactly one `*`. */
const PatternKey = S.String.pipe(
  S.decodeTo(Pattern, {
    decode: SchemaGetter.transformEffect((pattern: string) =>
      A.match(Str.split("*")(pattern), {
        onEmpty: () => Effect.fail(new SchemaIssue.InvalidValue({ message: "Not a pattern key" }, pattern)),
        onNonEmpty: (parts) =>
          A.length(parts) === 2
            ? Effect.succeed({ pattern, before: A.headNonEmpty(parts), after: A.lastNonEmpty(parts) })
            : Effect.fail(new SchemaIssue.InvalidValue({ message: "A pattern key has one *" }, pattern))
      })
    ),
    encode: SchemaGetter.transform((key: Pattern.Encoded) => key.pattern)
  }),
  withStatics((schema) => ({ decodeOption: S.decodeOption(schema) }))
)

/** The longest part before the `*` first, as Node picks among pattern keys. */
const longestFirst = Order.flip(Order.mapInput(Order.Number, (pattern: Pattern) => Str.length(pattern.before)))

/**
 * The target a key of `exports` gives `key`, as Node reads it: the exact key first, else the pattern key (one `*`) with
 * the longest part before its `*` that matches, its target given the same `*` (`"./fixtures/*"` names
 * `@inventory/review/fixtures/jobs`). None when no key names it, or the key's target is not one path.
 *
 * **Details**
 *
 * For example, when the fixture wildcard maps to test sources with a TypeScript extension, the jobs subpath
 * resolves to the jobs fixture with that extension.
 */
const exportTarget = (input: {
  readonly exports: R.ReadonlyRecord<string, string>
  readonly key: string
}): O.Option<string> => {
  const { exports, key } = input
  const exact = R.get(exports, key)
  if (O.isSome(exact)) return exact
  const matching = A.filter(
    A.filterMap(R.keys(exports), Filter.fromPredicateOption(PatternKey.decodeOption)),
    ({ before, after }) =>
      Str.startsWith(before)(key) &&
      Str.endsWith(after)(key) &&
      Str.length(key) >= Str.length(before) + Str.length(after)
  )
  return O.flatMap(A.head(A.sort(matching, longestFirst)), (best) =>
    O.map(R.get(exports, best.pattern), (target) =>
      Str.replaceAll("*", Str.slice(Str.length(best.before), Str.length(key) - Str.length(best.after))(key))(target)
    )
  )
}

const make = Effect.gen(function* () {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path

  const unreachable = (message: string) => SourcesUnreachable.make({ message })

  /** The first of `paths` that is a file. */
  const firstFile = (paths: ReadonlyArray<string>): Effect.Effect<O.Option<string>> =>
    Effect.findFirst(paths, (candidate) =>
      fs.stat(candidate).pipe(
        Effect.map((info) => FileType.is.File(info.type)),
        Effect.orElseSucceed(() => false)
      )
    )

  /** The file a workspace package's export names, none when the specifier is not one of `packages`. */
  const exported = Effect.fnUntraced(function* (input: {
    readonly specifier: string
    readonly packages: R.ReadonlyRecord<string, string>
  }): Effect.fn.Return<O.Option<string>, SourcesUnreachable> {
    const owner = R.findFirst(
      input.packages,
      (_, name) => input.specifier === name || Str.startsWith(`${name}/`)(input.specifier)
    )
    if (O.isNone(owner)) return O.none()
    const [name, dir] = owner.value
    const manifest = path.join(dir, "package.json")
    const text = yield* fs.readFileString(manifest).pipe(SourcesUnreachable.mapReadError(manifest))
    const read = yield* Manifest.decodeEffect(text).pipe(SourcesUnreachable.mapManifestError(manifest))
    const key = input.specifier === name ? "." : `./${Str.slice(Str.length(name) + 1)(input.specifier)}`
    const target = O.flatMap(read.exports, (exports) => exportTarget({ exports, key }))
    if (O.isNone(target)) return yield* unreachable(`"${input.specifier}" is not an export of ${name}`)
    return O.some(path.resolve(dir, target.value))
  })

  /** The file one import of `file` leads to: none for an asset or a package left to its own stylesheet. */
  const followed = Effect.fnUntraced(function* (input: {
    readonly specifier: string
    readonly file: string
    readonly walk: Walk
  }): Effect.fn.Return<O.Option<string>, SourcesUnreachable> {
    const { specifier, file, walk } = input
    const local = Str.startsWith("@/")(specifier)
      ? O.some(path.join(walk.alias, Str.slice(2)(specifier)))
      : Str.startsWith(".")(specifier)
        ? O.some(path.resolve(path.dirname(file), specifier))
        : yield* exported({ specifier, packages: walk.packages })
    if (O.isNone(local) || assets.test(local.value)) return O.none()
    const found = yield* firstFile(A.map(extensions, (ext) => `${local.value}${ext}`))
    if (O.isNone(found)) {
      return yield* unreachable(`${path.relative(walk.root, file)} imports "${specifier}", which was not found`)
    }
    return found
  })

  const reachable: ReachableSourcesShape["reachable"] = Effect.fn("ReachableSources.reachable")(function* (
    input: Walk
  ): Effect.fn.Return<ReadonlyArray<string>, SourcesUnreachable> {
    const packages = R.map(input.packages, (dir) => path.resolve(dir))
    const walk = Walk.make(Struct.assign(input, { packages }))
    const except = HashSet.fromIterable(A.map(input.except, (file) => path.resolve(file)))
    const inside = (file: string) =>
      Str.startsWith(input.root)(file) || R.some(packages, (dir) => Str.startsWith(`${dir}/`)(file))
    const follows = (file: string) => inside(file) && !HashSet.has(except, file)
    const importsOf = Effect.fnUntraced(function* (
      file: string
    ): Effect.fn.Return<ReadonlyArray<string>, SourcesUnreachable> {
      const text = yield* fs.readFileString(file).pipe(SourcesUnreachable.mapReadError(file))
      // A match with no capture names nothing, and is never followed.
      const named = A.filterMap(
        A.fromIterable(Str.matchAll(specifiers)(text)),
        Filter.fromPredicateOption((match) => A.findFirst(A.drop(match, 1), O.fromUndefinedOr))
      )
      const next = yield* Effect.forEach(named, (specifier) => followed({ specifier, file, walk }), {
        concurrency: 1
      })
      return A.filter(A.getSomes(next), follows)
    })

    // Take the last import next so the depth-first walk keeps naming the same first failure.
    const visit = ({
      pending,
      seen
    }: {
      readonly pending: ReadonlyArray<string>
      readonly seen: HashSet.HashSet<string>
    }): Effect.Effect<HashSet.HashSet<string>, SourcesUnreachable> =>
      Effect.suspend(() => {
        if (!A.isReadonlyArrayNonEmpty(pending)) return Effect.succeed(seen)
        const file = A.lastNonEmpty(pending)
        const rest = A.initNonEmpty(pending)
        if (HashSet.has(seen, file)) return visit({ pending: rest, seen })
        return Effect.flatMap(importsOf(file), (next) =>
          visit({ pending: A.appendAll(rest, next), seen: HashSet.add(seen, file) })
        )
      })

    const seen = yield* visit({ pending: [path.resolve(input.entry)], seen: HashSet.empty<string>() })
    return seen.pipe(A.fromIterable, A.sort(Order.String))
  })

  return ReachableSources.of({ reachable })
})

/**
 * The walk over the files of the machine it runs on.
 *
 * @category services
 */
export class ReachableSources extends Context.Service<ReachableSources, ReachableSourcesShape>()(
  $I.id("ReachableSources")
) {
  /** The walk, reading files through the platform's file system. */
  static readonly layer = Layer.effect(ReachableSources, make)
}
