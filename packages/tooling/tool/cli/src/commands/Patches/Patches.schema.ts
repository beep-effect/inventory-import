/**
 * A patch to a dependency, as the repository keeps one (Patching a dependency): one file a defect, with a header that says
 * what it applies to, where the defect is reported, why the repository needs it and when it goes.
 *
 * **Details**
 *
 * bun reads one patch file a package, so the patches of a package are kept in one folder, a file each, and the file
 * bun reads is those files one after another, in the order of their names.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Filter from "effect/Filter"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"
import * as SchemaIssue from "effect/SchemaIssue"
import * as Str from "effect/String"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import { readerOf } from "../../Text.schema.ts"
import { $I } from "../../internal/identity.ts"

/**
 * The workspace that holds every patch, from the root: a folder for each patched package, the file bun reads beside
 * each folder, and the tests under `test`.
 *
 * @category constants
 */
export const patchesFolder = "packages/patches"

/**
 * What `Upstream` says when the defect has not been reported yet. Anything else there is the address of the issue or
 * pull request.
 *
 * @category constants
 */
export const notYetReported = "not yet reported"

// literal-case: the header keys people write in a patch file
const HeaderField = LiteralKit(["Package", "Applies-to", "Upstream", "Why", "Remove-when", "Test"]).pipe(
  $I.annotate("HeaderField", { description: "One recognized field of a patch header" })
)

/**
 * The fields every patch's header has, in the order they are written.
 *
 * @category constants
 */
export const headerFields = HeaderField.literals

const HeaderText = S.Trim.check(S.isNonEmpty()).pipe(
  withStatics((schema) => ({
    decodeOption: S.decodeOption(schema)
  }))
)

/**
 * What a patch applies to, where it is reported, why and until when
 *
 * **Details**
 *
 * A patch's header: the lines above its first `diff --git`.
 *
 * `appliesTo` is the package's resolution as `bun.lock` writes it after the `@`: an exact version for a package from
 * a registry, the kept file for a package kept as a file (`vendor/alchemy/alchemy.run-domain-734c27a.tgz`, whose
 * name carries the commit). So a patch for a version that is no longer installed is one whose `appliesTo` the
 * lockfile no longer holds.
 *
 * @see {@link PatchHeader.Encoded} for fields such as `package` and `appliesTo`
 * @category models
 */
export class PatchHeader extends S.Class<PatchHeader, { readonly brand: unique symbol }>($I.id("PatchHeader"))(
  {
    package: HeaderText.pipe(S.annotateKey({ description: "The dependency's name" })),
    appliesTo: HeaderText.pipe(
      S.annotateKey({ description: "Its resolution in bun.lock: an exact version, or the kept file" })
    ),
    upstream: HeaderText.pipe(
      S.annotateKey({ description: "The address of the issue or pull request, or `not yet reported`" })
    ),
    why: HeaderText.pipe(S.annotateKey({ description: "What the repository needs it for" })),
    removeWhen: HeaderText.pipe(S.annotateKey({ description: "What has to be true for the patch to be dropped" })),
    test: HeaderText.pipe(
      S.annotateKey({ description: "The test that fails without it, from the patches workspace's folder" })
    )
  },
  { description: "What a patch applies to, where it is reported, why and until when" }
) {}

export declare namespace PatchHeader {
  /**
   * `PatchHeader` as it is written.
   *
   * @see {@link PatchHeader} for the schema that checks fields such as `package` and `appliesTo`
   * @category models
   */
  export interface Encoded {
    readonly package: string
    readonly appliesTo: string
    readonly upstream: string
    readonly why: string
    readonly removeWhen: string
    readonly test: string
  }
}

/** A patch file read: its header when every field is there, the fields that are not, and the files its diff changes. */
const touchedPaths = S.Array(S.String).pipe(
  S.annotateKey({ description: "Files changed by the patch, from its package root" })
)

const PatchRead = S.TaggedUnion({
  Complete: {
    header: PatchHeader.pipe(S.annotateKey({ description: "The complete patch header" })),
    touched: touchedPaths
  },
  Incomplete: {
    missing: S.NonEmptyArray(HeaderField).pipe(
      S.annotateKey({ description: "Missing or blank header fields in order" })
    ),
    touched: touchedPaths
  },
  Absent: { touched: touchedPaths }
}).pipe($I.annotate("PatchRead", { description: "The header and file paths read from patch text" }))

type PatchRead = typeof PatchRead.Type

/**
 * Evidence cases for the header read from patch text.
 *
 * @category constants
 */
export const patchReadGuards = PatchRead.guards

/**
 * The header of a patch whose fields are all present.
 *
 * @category getters
 */
export const patchHeader = (read: PatchRead): O.Option<PatchHeader> =>
  PatchRead.guards.Complete(read) ? O.some(read.header) : O.none()

class PatchFile extends S.Opaque<PatchFile, { readonly brand: unique symbol }>()(
  S.Struct({
    name: S.String.pipe(S.annotateKey({ description: "The file name used to order the patches" })),
    file: S.String.pipe(S.annotateKey({ description: "The path from the repository root" })),
    absolute: S.String.pipe(S.annotateKey({ description: "The absolute path to the patch" })),
    text: S.String.pipe(S.annotateKey({ description: "The full patch text" })),
    read: PatchRead
  }).pipe($I.annotate("PatchFile", { description: "A patch file and what its text names" }))
) {}

const Without = S.TaggedUnion({
  Stopped: { reason: S.String.pipe(S.annotateKey({ description: "Why the package could not be prepared" })) },
  Attempted: { refused: S.Array(PatchFile).pipe(S.annotateKey({ description: "Patches that did not apply" })) }
}).pipe($I.annotate("Without", { description: "The result of preparing a package with patches left out" }))

type Without = typeof Without.Type
/**
 * The result of preparing a package with patches left out
 *
 * @category models
 */
export type { Without }

/**
 * Constructors and guards for preparing a package with patches left out.
 *
 * @category constants
 */
export const patchPreparation = {
  ...Without.cases,
  isStopped: Without.guards.Stopped,
  isAttempted: Without.guards.Attempted
}

class PatchSet extends S.Opaque<PatchSet, { readonly brand: unique symbol }>()(
  S.Struct({
    name: S.String.pipe(S.annotateKey({ description: "The package patch folder name" })),
    built: S.String.pipe(S.annotateKey({ description: "The root-relative combined patch file" })),
    patches: S.Array(PatchFile)
  }).pipe($I.annotate("PatchSet", { description: "The ordered patches of one package" }))
) {}

class Patches extends S.Opaque<Patches, { readonly brand: unique symbol }>()(
  S.Struct({
    sets: S.Array(PatchSet),
    builtFiles: S.Array(S.String).pipe(S.annotateKey({ description: "Combined patch files from the repository root" }))
  }).pipe($I.annotate("Patches", { description: "The patch inventory read from the repository" }))
) {}

class Refused extends S.Opaque<Refused, { readonly brand: unique symbol }>()(
  S.Struct({
    patch: PatchFile,
    said: S.String.pipe(S.annotateKey({ description: "The first line of git’s refusal" }))
  }).pipe($I.annotate("Refused", { description: "The first patch git could not apply" }))
) {}

/**
 * A patch file and what its text names
 *
 * @category models
 */
export type { PatchFile }

/**
 * The header and file paths read from patch text
 *
 * @category models
 */
export type { PatchRead }

/**
 * The ordered patches of one package
 *
 * @category models
 */
export type { PatchSet }

/**
 * The patch inventory read from the repository
 *
 * @category models
 */
export type { Patches }

/**
 * The first patch git could not apply
 *
 * @category models
 */
export type { Refused }

/**
 * Constructs the records assembled while inventorying and applying patches.
 *
 * @category constants
 */
export const patchInventory = {
  file: PatchFile.make,
  set: PatchSet.make,
  read: Patches.make,
  refused: Refused.makeOption
}

const field = /^([A-Z][A-Za-z-]*): ?(.*)$/
const diffStart = /^diff --git a\/(\S+) b\//

// A field is a line `Name: value`; a line that starts with a space continues the field above it.
const patchReadOf = (text: string): PatchRead => {
  const lines = Str.split("\n")(text)
  const above = A.takeWhile(lines, (line) => !diffStart.test(line))
  const read = A.reduce(above, { fields: R.empty<string, string>(), last: O.none<string>() }, (state, line) => {
    const match = field.exec(line)
    if (match !== null) {
      const name = match[1] ?? ""
      return { fields: R.set(state.fields, name, Str.trim(match[2] ?? "")), last: O.some(name) }
    }
    if (/^\s+\S/.test(line) && O.isSome(state.last)) {
      const name = state.last.value
      const before = O.getOrElse(R.get(state.fields, name), () => "")
      return { ...state, fields: R.set(state.fields, name, `${before} ${Str.trim(line)}`) }
    }
    return state
  })
  const values = R.fromIterableWith(headerFields, (name) => [
    name,
    O.flatMap(R.get(read.fields, name), HeaderText.decodeOption)
  ])
  const valueOf = (name: (typeof headerFields)[number]) => O.flatten(R.get(values, name))
  const touched = A.dedupe(
    A.filterMap(
      lines,
      Filter.fromPredicateOption((line) => O.fromNullishOr(diffStart.exec(line)?.[1]))
    )
  )
  const header = O.all({
    package: valueOf("Package"),
    appliesTo: valueOf("Applies-to"),
    upstream: valueOf("Upstream"),
    why: valueOf("Why"),
    removeWhen: valueOf("Remove-when"),
    test: valueOf("Test")
  })
  if (O.isSome(header)) {
    return PatchRead.cases.Complete.make({ header: PatchHeader.make(header.value), touched })
  }
  const missing = A.filter(headerFields, (name) => O.isNone(valueOf(name)))
  return A.some(headerFields, (name) => R.has(read.fields, name)) && A.isReadonlyArrayNonEmpty(missing)
    ? PatchRead.cases.Incomplete.make({ missing, touched })
    : PatchRead.cases.Absent.make({ touched })
}

/**
 * A patch file's text, read as its header and the paths it touches
 *
 * **Details**
 *
 * A patch file's text read as its header and the paths it touches. Only read: a patch is written by hand.
 *
 * @see {@link PatchText.Encoded} for the patch content before parsing
 * @see {@link PatchRead} for the header and the paths the patch touches
 * @see {@link PatchHeader} for the header read from the text
 * @category models
 */
export const PatchText = S.String.pipe(
  S.decodeTo(S.toType(PatchRead), {
    decode: SchemaGetter.transform(patchReadOf),
    encode: SchemaGetter.forbidden(() => "A patch is written by hand, never from what was read of it")
  }),
  $I.annotate("PatchText", { description: "A patch file's text, read as its header and the paths it touches" })
)

export type PatchText = typeof PatchText.Type

export declare namespace PatchText {
  /**
   * The encoded value of `PatchText`, written out.
   *
   * @see {@link PatchText} for the schema that checks the patch text supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * Reads a patch file's text. A field is a line `Name: value`; a line that starts with a space continues the field
 * above it, so a reason can be more than one line.
 *
 * **Example** (Joining a continued patch header and identifying the touched file)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import { readPatch } from "./Patches.schema.ts"
 *
 * const text = "Package: effect\nApplies-to: 4.1.5\nUpstream: not yet reported\nWhy: a\n  b\nRemove-when: c\nTest: test/x.test.ts\n\ndiff --git a/lib/a.js b/lib/a.js\n"
 * const read = await Effect.runPromise(readPatch(text))
 * read._tag // => "Complete"
 * read._tag === "Complete" ? read.header.why : "" // => "a b"
 * read.touched // => ["lib/a.js"]
 * ```
 *
 * @category converting
 */
export const readPatch = readerOf({ codec: PatchText, name: "PatchText" })

/**
 * A patch's text with another `Applies-to`: the one line changed, every other byte as it was.
 *
 * @category combinators
 */
export const withAppliesTo =
  (appliesTo: string) =>
  (text: string): string =>
    Str.replace(/^Applies-to: ?.*$/m, `Applies-to: ${appliesTo}`)(text)

/**
 * The root package.json's patched and redirected dependencies
 *
 * **Details**
 *
 * The parts of the root's `package.json` the patches are wired through: which file bun applies to which resolved
 * package, and which kept file a package is redirected to.
 *
 * @see {@link PatchedManifest.Encoded} for the `patchedDependencies` and `overrides` fields
 * @category models
 */
export class PatchedManifest extends S.Class<PatchedManifest, { readonly brand: unique symbol }>(
  $I.id("PatchedManifest")
)(
  {
    patchedDependencies: S.Record(S.String, S.String).pipe(
      S.annotateKey({ description: "`name@resolution` to the patch file bun applies to it, from the root" }),
      S.withDecodingDefaultKey(Effect.succeed({}))
    ),
    overrides: S.Record(S.String, S.String).pipe(
      S.annotateKey({ description: "A package redirected to another spec: `file:` and a path for a kept file" }),
      S.withDecodingDefaultKey(Effect.succeed({}))
    )
  },
  { description: "The root package.json's patched and redirected dependencies" }
) {}

/**
 * The package and resolution a patchedDependencies key names
 *
 * **Details**
 *
 * A key of `patchedDependencies`, taken apart: the package, and the resolution its patches apply to.
 *
 * @see {@link PatchTarget.Encoded} for the `package` and `appliesTo` fields
 * @see {@link PatchKey} for how the target is written as a key
 * @category models
 */
export class PatchTarget extends S.Opaque<PatchTarget, { readonly brand: unique symbol }>()(
  S.Struct({
    package: S.String.pipe(S.annotateKey({ description: "The package, its scope included" })),
    appliesTo: S.String.pipe(S.annotateKey({ description: "The resolution its patches apply to" }))
  }).pipe($I.annotate("PatchTarget", { description: "The package and resolution a patchedDependencies key names" }))
) {}

export declare namespace PatchTarget {
  /**
   * The encoded value of `PatchTarget`, written out.
   *
   * @see {@link PatchTarget} for the schema that checks the `package` and `appliesTo` fields
   * @category models
   */
  export interface Encoded {
    readonly package: string
    readonly appliesTo: string
  }
}

/**
 * A key of `patchedDependencies` as bun reads it: the package, `@`, and the resolution.
 *
 * **Example** (Combining a package name and its patched version)
 *
 * ```ts
 * import { patchKeyText } from "./Patches.schema.ts"
 *
 * patchKeyText({ package: "effect", appliesTo: "4.1.5" }) // => "effect@4.1.5"
 * ```
 *
 * @category converting
 */
export const patchKeyText = (target: PatchTarget.Encoded): string => `${target.package}@${target.appliesTo}`

/**
 * A patchedDependencies key, read into its package and resolution
 *
 * **Details**
 *
 * A key of `patchedDependencies` read into its package and resolution: the package is what comes before the `@` that
 * starts the resolution, a scope's own `@` aside.
 *
 * **Example** (Keeping the scope when reading a patch target)
 *
 * ```ts
 * import * as Result from "effect/Result"
 * import * as S from "effect/Schema"
 * import { PatchKey } from "./Patches.schema.ts"
 *
 * const target = Result.getOrThrow(S.decodeResult(PatchKey)("@alchemy.run/domain@vendor/a.tgz"))
 * target.package // => "@alchemy.run/domain"
 * target.appliesTo // => "vendor/a.tgz"
 * ```
 *
 * @see {@link PatchKey.Encoded} for the patch key supplied as a string
 * @see {@link PatchTarget} for the package and resolution decoded from the key
 * @category models
 */
export const PatchKey = S.String.pipe(
  S.decodeTo(S.toType(PatchTarget), {
    decode: SchemaGetter.transformEffect((key: string) =>
      Str.match(/^(@?[^@]+)@([\s\S]*)$/)(key).pipe(
        O.flatMap((found) => O.map(O.all({ package: A.get(found, 1), appliesTo: A.get(found, 2) }), PatchTarget.make)),
        Effect.fromOption,
        Effect.mapError(() => new SchemaIssue.InvalidValue({ message: "no package@resolution" }, O.some(key)))
      )
    ),
    encode: SchemaGetter.transform(patchKeyText)
  }),
  $I.annotate("PatchKey", { description: "A patchedDependencies key, read into its package and resolution" }),
  withStatics((schema) => ({
    decodeOption: S.decodeOption(schema)
  }))
)

export type PatchKey = typeof PatchKey.Type

export declare namespace PatchKey {
  /**
   * The encoded value of `PatchKey`, written out.
   *
   * @see {@link PatchKey} for the schema that checks the patch key supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * An override to a kept file, file:<path>, read for its path
 *
 * **Details**
 *
 * An override that redirects a package to a kept file: `file:` and the file's path from the root, read for the path.
 *
 * **Example** (Reading the local tarball from an override)
 *
 * ```ts
 * import * as Result from "effect/Result"
 * import * as S from "effect/Schema"
 * import { FileSpec } from "./Patches.schema.ts"
 *
 * Result.getOrThrow(S.decodeResult(FileSpec)("file:patches/kept/a-1.0.0.tgz")) // => "patches/kept/a-1.0.0.tgz"
 * ```
 *
 * @see {@link FileSpec.Encoded} for the file spec supplied as a string
 * @category models
 */
export const FileSpec = S.String.check(S.isPattern(/^file:/, { expected: "a spec of the form file:<path>" })).pipe(
  S.decodeTo(S.String, {
    decode: SchemaGetter.transform(Str.slice("file:".length)),
    encode: SchemaGetter.transform((path: string) => `file:${path}`)
  }),
  $I.annotate("FileSpec", { description: "An override to a kept file, file:<path>, read for its path" }),
  withStatics((schema) => ({
    decodeOption: S.decodeOption(schema),
    decodeUnknownOption: S.decodeUnknownOption(schema)
  }))
)

export type FileSpec = typeof FileSpec.Type

export declare namespace FileSpec {
  /**
   * The encoded value of `FileSpec`, written out.
   *
   * @see {@link FileSpec} for the schema that checks the file spec supplied as a string
   * @category models
   */
  export type Encoded = string
}

export declare namespace PatchedManifest {
  /**
   * `PatchedManifest` as it is written.
   *
   * @see {@link PatchedManifest} for the schema that checks the `patchedDependencies` and `overrides` fields
   * @category models
   */
  export interface Encoded {
    readonly patchedDependencies?: { readonly [x: string]: string }
    readonly overrides?: { readonly [x: string]: string }
  }
}

/**
 * The counts of a vitest run, from its JSON report
 *
 * **Details**
 *
 * What vitest's JSON reporter says of a run, as far as a proof reads it.
 *
 * @see {@link TestRun.Encoded} for fields such as `numTotalTests` and `numPassedTests`
 * @category models
 */
export class TestRun extends S.Class<TestRun, { readonly brand: unique symbol }>($I.id("TestRun"))(
  {
    numTotalTests: S.Int.pipe(S.annotateKey({ description: "How many tests the run found" })),
    numPassedTests: S.Int.pipe(S.annotateKey({ description: "How many of them passed" })),
    numFailedTests: S.Int.pipe(S.annotateKey({ description: "How many of them failed" }))
  },
  { description: "The counts of a vitest run, from its JSON report" }
) {}

export declare namespace TestRun {
  /**
   * `TestRun` as it is written.
   *
   * @see {@link TestRun} for the schema that checks fields such as `numTotalTests` and `numPassedTests`
   * @category models
   */
  export interface Encoded {
    readonly numTotalTests: number
    readonly numPassedTests: number
    readonly numFailedTests: number
  }
}

/**
 * The packages a package.json names
 *
 * **Details**
 *
 * What a proof reads of a `package.json` to know which packages import which. A published package keeps its
 * `devDependencies`, which nobody who installs it gets.
 *
 * @see {@link ImportingManifest.Encoded} for the three dependency lists a `package.json` may leave out
 * @category models
 */
export class ImportingManifest extends S.Class<ImportingManifest, { readonly brand: unique symbol }>(
  $I.id("ImportingManifest")
)(
  {
    dependencies: S.Record(S.String, S.String).pipe(
      S.annotateKey({ description: "The packages it is installed with" }),
      S.withDecodingDefaultKey(Effect.succeed({}))
    ),
    peerDependencies: S.Record(S.String, S.String).pipe(
      S.annotateKey({ description: "The packages it finds beside it" }),
      S.withDecodingDefaultKey(Effect.succeed({}))
    ),
    devDependencies: S.Record(S.String, S.String).pipe(
      S.annotateKey({ description: "The packages it is only built and tested with" }),
      S.withDecodingDefaultKey(Effect.succeed({}))
    )
  },
  { description: "The packages a package.json names" }
) {}

export declare namespace ImportingManifest {
  /**
   * `ImportingManifest` as it is written.
   *
   * @see {@link ImportingManifest} for the schema that reads an absent list as an empty one
   * @category models
   */
  export interface Encoded {
    readonly dependencies?: { readonly [x: string]: string }
    readonly peerDependencies?: { readonly [x: string]: string }
    readonly devDependencies?: { readonly [x: string]: string }
  }
}
