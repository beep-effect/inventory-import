/**
 * Dependency specifier schemas, protocol classification, workspace projection, and classified tagged-union codec.
 *
 * @packageDocumentation
 */

import type * as Brand from "effect/Brand"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as SchemaIssue from "effect/SchemaIssue"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Str from "effect/String"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"
import { Range } from "@beep/semver/Range"

import { $I } from "./internal/identity.ts"

/**
 * Indicates that a string could not be parsed as a valid dependency specifier.
 *
 * **Example** (Inspect invalid input)
 *
 * ```ts
 * import { InvalidDependencySpecifierError } from "@beep/npm-spec/DependencySpecifier"
 *
 * const error = InvalidDependencySpecifierError.make({ input: "" })
 * void error.input
 * ```
 *
 * @see {@link InvalidDependencySpecifierError.Encoded} for the `_tag` and `input` fields
 * @category errors
 */
export class InvalidDependencySpecifierError extends S.TaggedError<
  InvalidDependencySpecifierError,
  { readonly brand: unique symbol }
>($I.id("InvalidDependencySpecifierError"))(
  "InvalidDependencySpecifierError",
  {
    /** The raw input string that failed validation. */
    input: S.String.pipe(
      S.annotateKey({
        description: "The raw input string that failed validation."
      })
    )
  },
  {
    description: "Indicates that a string could not be parsed as a valid dependency specifier."
  }
) {
  /**
   * Describes the rejected input and why it failed validation.
   *
   * **Example** (Inspect the validation message)
   *
   * ```ts
   * import { InvalidDependencySpecifierError } from "@beep/npm-spec/DependencySpecifier"
   *
   * void InvalidDependencySpecifierError.make({ input: "" }).message
   * ```
   *
   * @category getters
   */
  override get message(): string {
    return `Invalid dependency specifier "${this.input}": not a recognized specifier`
  }
}

export declare namespace InvalidDependencySpecifierError {
  /**
   * `InvalidDependencySpecifierError` as it is encoded.
   *
   * @see {@link InvalidDependencySpecifierError} for the schema that checks the `_tag` and `input` fields
   * @category models
   */
  export interface Encoded {
    readonly _tag: "InvalidDependencySpecifierError"
    readonly input: string
  }
}

/**
 * The ordered taxonomy of dependency specifier protocols, including unknown input.
 *
 * **Example** (Recognizing a dependency protocol)
 *
 * ```ts
 * import { DependencyProtocol } from "@beep/npm-spec/DependencySpecifier"
 *
 * DependencyProtocol.is("workspace")
 * void DependencyProtocol.Enum.unknown
 * ```
 *
 * @see {@link DependencyProtocol.Encoded} for the input alternatives including `"range"` and `"tag"`
 * @category models
 */
// literal-case: npm, pnpm, and yarn dependency specifier protocol names
export const DependencyProtocol = LiteralKit([
  "range",
  "tag",
  "git",
  "url",
  "npm",
  "file",
  "link",
  "portal",
  "catalog",
  "workspace",
  "unknown"
]).pipe(
  $I.annotate("DependencyProtocol", {
    description: "The ordered taxonomy of dependency specifier protocols, including unknown input."
  })
)

export type DependencyProtocol = typeof DependencyProtocol.Type
export declare namespace DependencyProtocol {
  /**
   * `DependencyProtocol` as it is encoded.
   *
   * @see {@link DependencyProtocol} for the schema that distinguishes the cases including `"range"` and `"tag"`
   * @category models
   */
  export type Encoded =
    | "range"
    | "tag"
    | "git"
    | "url"
    | "npm"
    | "file"
    | "link"
    | "portal"
    | "catalog"
    | "workspace"
    | "unknown"
}

const CATALOG_PREFIX = "catalog:"
const WORKSPACE_PREFIX = "workspace:"

const BarePath = S.String.check(
  S.isPattern(/^(?:\.\/|\.\.\/|~\/|\/)/, {
    message: "Bare dependency path",
    description: "A path beginning with ./, ../, ~/ or /."
  })
).pipe($I.annotate("BarePath", { description: "A bare local dependency path." }))

const GitHubShorthand = S.String.check(
  S.isPattern(/^(?![.~/])[a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.-]+(#.*)?$/, {
    message: "GitHub shorthand",
    description: "A user/repository reference with an optional ref, excluding local-looking prefixes."
  })
).pipe($I.annotate("GitHubShorthand", { description: "A bare hosted GitHub dependency reference." }))

const GitPrefix = S.String.check(
  S.isPattern(/^(?:git\+|git:\/\/|github:|gist:|bitbucket:|gitlab:)/, {
    message: "Git protocol prefix",
    description: "A git URL or hosted-git protocol prefix."
  })
).pipe($I.annotate("GitPrefix", { description: "A dependency with an explicit git protocol prefix." }))

const GitSource = S.Union([GitPrefix, GitHubShorthand]).pipe(
  $I.annotate("GitSource", { description: "An explicit git source or bare GitHub reference." }),
  withStatics((schema) => ({ is: S.is(schema) }))
)

const FileSource = S.String.check(
  S.isStartingWith("file:", {
    message: "File protocol",
    description: "A dependency beginning with file:."
  })
).pipe($I.annotate("FileSource", { description: "A file-protocol dependency." }))

const LinkSource = S.String.check(
  S.isStartingWith("link:", {
    message: "Link protocol",
    description: "A dependency beginning with link:."
  })
).pipe(
  $I.annotate("LinkSource", { description: "A link-protocol dependency." }),
  withStatics((schema) => ({ is: S.is(schema) }))
)

const PortalSource = S.String.check(
  S.isStartingWith("portal:", {
    message: "Portal protocol",
    description: "A dependency beginning with portal:."
  })
).pipe(
  $I.annotate("PortalSource", { description: "A portal-protocol dependency." }),
  withStatics((schema) => ({ is: S.is(schema) }))
)

const CatalogSource = S.String.check(
  S.isStartingWith(CATALOG_PREFIX, {
    message: "Catalog protocol",
    description: "A dependency beginning with catalog:."
  })
).pipe(
  $I.annotate("CatalogSource", { description: "A catalog-protocol dependency." }),
  withStatics((schema) => ({ is: S.is(schema) }))
)

const WorkspaceSource = S.String.check(
  S.isStartingWith(WORKSPACE_PREFIX, {
    message: "Workspace protocol",
    description: "A dependency beginning with workspace:."
  })
).pipe(
  $I.annotate("WorkspaceSource", { description: "A workspace-protocol dependency." }),
  withStatics((schema) => ({ is: S.is(schema) }))
)

const UrlSource = S.String.check(
  S.isPattern(/^https?:\/\//, {
    message: "HTTP URL prefix",
    description: "A dependency beginning with http:// or https://."
  })
).pipe(
  $I.annotate("UrlSource", { description: "An HTTP or HTTPS dependency URL." }),
  withStatics((schema) => ({ is: S.is(schema) }))
)

const NpmSource = S.String.check(
  S.isStartingWith("npm:", {
    message: "npm alias protocol",
    description: "A dependency beginning with npm:."
  })
).pipe(
  $I.annotate("NpmSource", { description: "An npm alias dependency." }),
  withStatics((schema) => ({ is: S.is(schema) }))
)

const BareTag = S.String.check(
  S.isPattern(/^[a-zA-Z][a-zA-Z0-9._-]*$/, {
    message: "Dist-tag grammar",
    description: "An ASCII letter followed by letters, digits, dots, underscores or hyphens."
  })
).pipe(
  $I.annotate("BareTag", { description: "The bare dist-tag string grammar before semver precedence is applied." }),
  withStatics((schema) => ({ is: S.is(schema) }))
)

const LocalSource = S.Union([FileSource, LinkSource, PortalSource, BarePath]).pipe(
  $I.annotate("LocalSource", { description: "A local file, link, portal or bare path dependency." }),
  withStatics((schema) => ({ is: S.is(schema) }))
)

const FileOrPathSource = S.Union([FileSource, BarePath]).pipe(
  $I.annotate("FileOrPathSource", { description: "A file-protocol dependency or a bare local dependency path." }),
  withStatics((schema) => ({ is: S.is(schema) }))
)

const isFile = (value: string): boolean => FileOrPathSource.is(value)
const isGit = (value: string): boolean => GitSource.is(value)
const isLocal = (value: string): boolean => LocalSource.is(value)
const isLink = (value: string): boolean => LinkSource.is(value)
const isPortal = (value: string): boolean => PortalSource.is(value)
const isCatalog = (value: string): boolean => CatalogSource.is(value)
const isWorkspace = (value: string): boolean => WorkspaceSource.is(value)
const isUrl = (value: string): boolean => UrlSource.is(value)
const isNpm = (value: string): boolean => NpmSource.is(value)
const isBareTag = (value: string): boolean => BareTag.is(value)

const parseRangePure = (value: string): O.Option<Range> => Result.getSuccess(Range.parseResult(value))

const RangeString = S.String.check(
  S.makeFilter((value) => O.isSome(parseRangePure(value)), {
    message: "Semver range",
    description: "A string accepted by the shared semver Range.FromString codec."
  })
).pipe(
  $I.annotate("RangeString", { description: "A parseable semver range or exact version." }),
  withStatics((schema) => ({ is: S.is(schema) }))
)

const isRange = (value: string): boolean => RangeString.is(value)

const TagString = BareTag.check(
  S.makeFilter((value) => !isRange(value), {
    message: "Dist-tag precedence",
    description: "A bare tag that is not already a parseable semver range."
  })
).pipe(
  $I.annotate("TagString", { description: "A dist-tag after applying semver range precedence." }),
  withStatics((schema) => ({ is: S.is(schema) }))
)

const PROTOCOL_PROBES: ReadonlyArray<readonly [DependencyProtocol, (value: string) => boolean]> = [
  ["catalog", isCatalog],
  ["workspace", isWorkspace],
  ["link", isLink],
  ["portal", isPortal],
  ["file", isFile],
  ["npm", isNpm],
  ["git", isGit],
  ["url", isUrl],
  ["range", isRange],
  ["tag", isBareTag]
]

const protocolOf = (value: string): DependencyProtocol => {
  for (const [protocol, matches] of PROTOCOL_PROBES) {
    if (matches(value)) return protocol
  }
  return "unknown"
}

const isTag = (value: string): boolean => TagString.is(value)

const catalogNameOf = (specifier: string): O.Option<string> => {
  if (!isCatalog(specifier)) return O.none()
  const rest = Str.replace(/^\s+|\s+$/g, "")(Str.slice(CATALOG_PREFIX.length)(specifier))
  return Str.isEmpty(rest) ? O.none() : O.some(rest)
}

const projectRangeModifier: {
  (range: string, version: string): string
  (version: string): (range: string) => string
} = dual(2, (range: string, version: string): string =>
  range === "*" || Str.isEmpty(range) ? version : range === "~" ? `~${version}` : range === "^" ? `^${version}` : range
)

const splitWorkspaceRest = (rest: string): { readonly target: O.Option<string>; readonly range: string } =>
  Str.lastIndexOf("@")(rest).pipe(
    O.filter((index) => index > 0),
    O.match({
      onNone: () => ({ target: O.none(), range: rest }),
      onSome: (lastAt) => ({ target: O.some(Str.slice(0, lastAt)(rest)), range: Str.slice(lastAt + 1)(rest) })
    })
  )

const projectWorkspaceRange: {
  (rest: string, version: string): string
  (version: string): (rest: string) => string
} = dual(2, (rest: string, version: string): string => {
  const { target, range } = splitWorkspaceRest(rest)
  const projected = projectRangeModifier(range, version)
  return O.match(target, {
    onNone: () => projected,
    onSome: (aliasTarget) => `npm:${aliasTarget}@${projected}`
  })
})

const resolveWorkspace: {
  (specifier: string, version: string): string
  (version: string): (specifier: string) => string
} = dual(2, (specifier: string, version: string): string =>
  isWorkspace(specifier) ? projectWorkspaceRange(Str.slice(WORKSPACE_PREFIX.length)(specifier), version) : specifier
)

const workspaceTargetOf = (specifier: string): O.Option<string> =>
  isWorkspace(specifier) ? splitWorkspaceRest(Str.slice(WORKSPACE_PREFIX.length)(specifier)).target : O.none()

const RecognizedSpecifier = S.Union([
  CatalogSource,
  WorkspaceSource,
  LocalSource,
  NpmSource,
  GitSource,
  UrlSource,
  RangeString,
  BareTag
]).pipe(
  S.check(
    S.isNonEmpty({
      message: "Nonempty dependency specifier",
      description: "A recognized dependency specifier must contain at least one character."
    })
  ),
  $I.annotate("RecognizedSpecifier", {
    description: "A nonempty dependency specifier in one of the supported protocols."
  }),
  withStatics((schema) => ({
    is: S.is(schema)
  }))
)

/**
 * Whether a string is a recognized dependency specifier.
 *
 * **Example** (Recognize supported dependency syntax)
 *
 * ```ts
 * import { isValidDependencySpecifier } from "@beep/npm-spec/DependencySpecifier"
 *
 * isValidDependencySpecifier("workspace:^")
 * isValidDependencySpecifier("")
 * ```
 *
 * @category predicates
 */
export const isValidDependencySpecifier = (input: unknown): input is string => RecognizedSpecifier.is(input)

/**
 * A `catalog:` reference.
 *
 * **Example** (Represent the default catalog)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { CatalogSpecifier } from "@beep/npm-spec/DependencySpecifier"
 *
 * CatalogSpecifier.make({ raw: "catalog:", name: O.none() })
 * ```
 *
 * @see {@link CatalogSpecifier.Encoded} for fields such as `_tag` and `raw`
 * @category models
 */
export class CatalogSpecifier extends S.Opaque<CatalogSpecifier, { readonly brand: unique symbol }>()(
  S.TaggedStruct("Catalog", {
    /** The original specifier string. */
    raw: S.String.pipe(S.annotateKey({ description: "The original specifier string." })),
    /** The catalog name, or `Option.none()` for the default catalog. */
    name: S.Option(S.String).pipe(
      S.annotateKey({
        description: "The catalog name, or `Option.none()` for the default catalog."
      })
    )
  }).pipe(
    $I.annotate("CatalogSpecifier", {
      description: "A `catalog:` reference."
    })
  )
) {
  /**
   * Guards whether an unknown value is a {@link CatalogSpecifier}.
   *
   * **Example** (Guard a catalog specifier)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { CatalogSpecifier } from "@beep/npm-spec/DependencySpecifier"
   *
   * CatalogSpecifier.is(CatalogSpecifier.make({ raw: "catalog:", name: O.none() }))
   * ```
   *
   * @category predicates
   */
  static readonly is = S.is(CatalogSpecifier)
}

export declare namespace CatalogSpecifier {
  /**
   * `CatalogSpecifier` as it is encoded.
   *
   * @see {@link CatalogSpecifier} for the schema that checks fields such as `_tag` and `raw`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "Catalog"
    readonly raw: string
    readonly name: O.Option<string>
  }
}

/**
 * A `workspace:` reference.
 *
 * **Example** (Represent a workspace range)
 *
 * ```ts
 * import { WorkspaceSpecifier } from "@beep/npm-spec/DependencySpecifier"
 *
 * const specifier = WorkspaceSpecifier.make({ raw: "workspace:^", range: "^" })
 * specifier.resolve("1.2.3")
 * ```
 *
 * @see {@link WorkspaceSpecifier.Encoded} for fields such as `_tag` and `raw`
 * @category models
 */
export class WorkspaceSpecifier extends S.Class<WorkspaceSpecifier, { readonly brand: unique symbol }>(
  $I.id("WorkspaceSpecifier")
)(
  S.TaggedStruct("Workspace", {
    /** The original specifier string. */
    raw: S.String.pipe(S.annotateKey({ description: "The original specifier string." })),
    /** The part after `workspace:` (e.g. `*`, `^1.2.3`, or an alias form). */
    range: S.String.pipe(
      S.annotateKey({
        description: "The part after `workspace:` (e.g. `*`, `^1.2.3`, or an alias form)."
      })
    )
  }).fields,
  {
    description: "A `workspace:` reference."
  }
) {
  /**
   * Guards whether an unknown value is a {@link WorkspaceSpecifier}.
   *
   * **Example** (Guard a workspace specifier)
   *
   * ```ts
   * import { WorkspaceSpecifier } from "@beep/npm-spec/DependencySpecifier"
   *
   * WorkspaceSpecifier.is(WorkspaceSpecifier.make({ raw: "workspace:*", range: "*" }))
   * ```
   *
   * @category predicates
   */
  static readonly is = S.is(WorkspaceSpecifier)

  /**
   * Projects this workspace reference to its pnpm publish-time dependency.
   *
   * **Example** (Project an instance workspace alias)
   *
   * ```ts
   * import { WorkspaceSpecifier } from "@beep/npm-spec/DependencySpecifier"
   *
   * WorkspaceSpecifier.make({ raw: "workspace:charts@~", range: "charts@~" }).resolve("1.2.3")
   * ```
   *
   * @category formatting
   */
  resolve(version: string): string {
    return projectWorkspaceRange(this.range, version)
  }
}

export declare namespace WorkspaceSpecifier {
  /**
   * `WorkspaceSpecifier` as it is encoded.
   *
   * @see {@link WorkspaceSpecifier} for the schema that checks fields such as `_tag` and `raw`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "Workspace"
    readonly raw: string
    readonly range: string
  }
}

/**
 * A plain semver range or exact version (e.g. `^1.2.3`, `1.x`, `>=1 <2`).
 *
 * **Example** (Preserve a semver range)
 *
 * ```ts
 * import { RangeSpecifier } from "@beep/npm-spec/DependencySpecifier"
 *
 * RangeSpecifier.make({ raw: "^1.2.3" })
 * ```
 *
 * @see {@link RangeSpecifier.Encoded} for the `_tag` and `raw` fields
 * @category models
 */
export class RangeSpecifier extends S.Opaque<RangeSpecifier, { readonly brand: unique symbol }>()(
  S.TaggedStruct("Range", {
    /** The original specifier string. */
    raw: S.String.pipe(S.annotateKey({ description: "The original specifier string." }))
  }).pipe(
    $I.annotate("RangeSpecifier", {
      description: "A plain semver range or exact version (e.g. `^1.2.3`, `1.x`, `>=1 <2`)."
    })
  )
) {
  /**
   * Guards whether an unknown value is a {@link RangeSpecifier}.
   *
   * **Example** (Guard a range specifier)
   *
   * ```ts
   * import { RangeSpecifier } from "@beep/npm-spec/DependencySpecifier"
   *
   * RangeSpecifier.is(RangeSpecifier.make({ raw: "^1.2.3" }))
   * ```
   *
   * @category predicates
   */
  static readonly is = S.is(RangeSpecifier)
}

export declare namespace RangeSpecifier {
  /**
   * `RangeSpecifier` as it is encoded.
   *
   * @see {@link RangeSpecifier} for the schema that checks the `_tag` and `raw` fields
   * @category models
   */
  export interface Encoded {
    readonly _tag: "Range"
    readonly raw: string
  }
}

/**
 * A bare dist-tag (e.g. `latest`, `next`).
 *
 * **Example** (Preserve a distribution tag)
 *
 * ```ts
 * import { DistTagSpecifier } from "@beep/npm-spec/DependencySpecifier"
 *
 * DistTagSpecifier.make({ raw: "latest" })
 * ```
 *
 * @see {@link DistTagSpecifier.Encoded} for the `_tag` and `raw` fields
 * @category models
 */
export class DistTagSpecifier extends S.Opaque<DistTagSpecifier, { readonly brand: unique symbol }>()(
  S.TaggedStruct("DistTag", {
    /** The original specifier string (also the tag name). */
    raw: S.String.pipe(S.annotateKey({ description: "The original specifier string (also the tag name)." }))
  }).pipe($I.annotate("DistTagSpecifier", { description: "A bare dist-tag (e.g. `latest`, `next`)." }))
) {
  /**
   * Guards whether an unknown value is a {@link DistTagSpecifier}.
   *
   * **Example** (Guard a dist-tag specifier)
   *
   * ```ts
   * import { DistTagSpecifier } from "@beep/npm-spec/DependencySpecifier"
   *
   * DistTagSpecifier.is(DistTagSpecifier.make({ raw: "latest" }))
   * ```
   *
   * @category predicates
   */
  static readonly is = S.is(DistTagSpecifier)
}

export declare namespace DistTagSpecifier {
  /**
   * `DistTagSpecifier` as it is encoded.
   *
   * @see {@link DistTagSpecifier} for the schema that checks the `_tag` and `raw` fields
   * @category models
   */
  export interface Encoded {
    readonly _tag: "DistTag"
    readonly raw: string
  }
}

/**
 * Fallback specifier for `file:`, `link:`, `portal:`, git, URL, and `npm:` forms.
 *
 * **Example** (Preserve a local dependency)
 *
 * ```ts
 * import { RawSpecifier } from "@beep/npm-spec/DependencySpecifier"
 *
 * RawSpecifier.make({ raw: "file:../library" })
 * ```
 *
 * @see {@link RawSpecifier.Encoded} for the `_tag` and `raw` fields
 * @category models
 */
export class RawSpecifier extends S.Opaque<RawSpecifier, { readonly brand: unique symbol }>()(
  S.TaggedStruct("Raw", {
    /** The original specifier string. */
    raw: S.String.pipe(S.annotateKey({ description: "The original specifier string." }))
  }).pipe(
    $I.annotate("RawSpecifier", {
      description: "Fallback specifier for `file:`, `link:`, `portal:`, git, URL, and `npm:` forms."
    })
  )
) {
  /**
   * Guards whether an unknown value is a {@link RawSpecifier}.
   *
   * **Example** (Guard a raw specifier)
   *
   * ```ts
   * import { RawSpecifier } from "@beep/npm-spec/DependencySpecifier"
   *
   * RawSpecifier.is(RawSpecifier.make({ raw: "file:../library" }))
   * ```
   *
   * @category predicates
   */
  static readonly is = S.is(RawSpecifier)
}

export declare namespace RawSpecifier {
  /**
   * `RawSpecifier` as it is encoded.
   *
   * @see {@link RawSpecifier} for the schema that checks the `_tag` and `raw` fields
   * @category models
   */
  export interface Encoded {
    readonly _tag: "Raw"
    readonly raw: string
  }
}

/**
 * A dependency specifier classified into one of the five resolver-relevant cases.
 *
 * @category models
 */
export type ClassifiedSpecifier =
  | CatalogSpecifier
  | WorkspaceSpecifier
  | RangeSpecifier
  | DistTagSpecifier
  | RawSpecifier

const Classified = S.Union([CatalogSpecifier, WorkspaceSpecifier, RangeSpecifier, DistTagSpecifier, RawSpecifier]).pipe(
  S.toTaggedUnion("_tag")
)

type ClassifiedEncoded =
  | CatalogSpecifier.Encoded
  | WorkspaceSpecifier.Encoded
  | RangeSpecifier.Encoded
  | DistTagSpecifier.Encoded
  | RawSpecifier.Encoded

const classifySpecifier = (value: string): ClassifiedSpecifier => {
  if (isCatalog(value)) {
    return CatalogSpecifier.make({ raw: value, name: catalogNameOf(value) })
  }
  if (isWorkspace(value)) {
    return WorkspaceSpecifier.make({ raw: value, range: Str.slice(WORKSPACE_PREFIX.length)(value) })
  }
  if (isRange(value)) return RangeSpecifier.make({ raw: value })
  if (isTag(value)) return DistTagSpecifier.make({ raw: value })
  return RawSpecifier.make({ raw: value })
}

const fromString = S.String.pipe(
  S.decodeTo(
    Classified,
    SchemaTransformation.transformEffect<ClassifiedEncoded, string>({
      decode: (input) =>
        DependencySpecifier.decodeEffect(input).pipe(
          Effect.mapBoth({
            onFailure: () =>
              new SchemaIssue.InvalidValue({ message: `Invalid dependency specifier: "${input}"` }, input),
            onSuccess: classifySpecifier
          })
        ),
      encode: (classified) => Effect.succeed(classified.raw)
    })
  ),
  withStatics((schema) => ({
    decodeEffect: S.decodeEffect(schema),
    decodeResult: S.decodeResult(schema),
    decodeUnknownEffect: S.decodeUnknownEffect(schema),
    encodeEffect: S.encodeEffect(schema),
    encodeUnknownEffect: S.encodeUnknownEffect(schema),
    equivalence: S.toEquivalence(schema),
    is: S.is(schema)
  }))
)

/**
 * The branded dependency-specifier type validated by {@link DependencySpecifier}.
 *
 * @category models
 */
export type DependencySpecifierBrand = string & Brand.Brand<"DependencySpecifier">

const brandedSpecifier = S.String.pipe(
  S.check(
    S.makeFilter(isValidDependencySpecifier, {
      title: "Valid dependency specifier",
      message: "Expected a valid dependency specifier",
      description: "A nonempty string classified as a supported dependency protocol."
    })
  ),
  S.brand("DependencySpecifier"),
  $I.annotate("BrandedSpecifier", {
    description: "A branded dependency specifier accepted by the shared protocol taxonomy."
  })
)

const decode = Effect.fn("DependencySpecifier.decode")(
  (input: string): Effect.Effect<DependencySpecifierBrand, InvalidDependencySpecifierError> =>
    DependencySpecifier.decodeEffect(input).pipe(Effect.mapError(() => InvalidDependencySpecifierError.make({ input })))
)

type OpaqueWithCtorWidenedSoAClassCanExtendABrandedString<Schema extends S.Top> = Omit<
  S.Opaque<DependencySpecifierBrand, Schema, {}>,
  never
> &
  (new (_: never) => Pick<DependencySpecifierBrand, keyof DependencySpecifierBrand>)

const DependencySpecifierBase: OpaqueWithCtorWidenedSoAClassCanExtendABrandedString<typeof brandedSpecifier> =
  S.Opaque<DependencySpecifierBrand>()(brandedSpecifier)

/**
 * A branded dependency specifier accepted by the shared protocol taxonomy.
 *
 * **Details**
 *
 * {@link DependencySpecifier.protocolOf} returns a {@link DependencyProtocol}. The schema also provides {@link DependencySpecifier.resolveWorkspace} and
 * the {@link DependencySpecifier.FromString} codec into {@link ClassifiedSpecifier}.
 *
 * **Example** (Classify and project dependency specifiers)
 *
 * ```ts
 * import { DependencySpecifier } from "@beep/npm-spec/DependencySpecifier"
 *
 * DependencySpecifier.protocolOf("workspace:^")
 * DependencySpecifier.resolveWorkspace("workspace:^", "1.2.3")
 * DependencySpecifier.FromString.decodeResult("catalog:")
 * ```
 *
 * @see {@link DependencySpecifier.Encoded} for the dependency specifier supplied as a string
 * @category models
 */
export class DependencySpecifier extends DependencySpecifierBase {
  /**
   * Decodes a dependency specifier string in `Effect`.
   *
   * **Example** (Decode a dependency specifier)
   *
   * ```ts
   * import { DependencySpecifier } from "@beep/npm-spec/DependencySpecifier"
   *
   * void DependencySpecifier.decodeEffect("^1.0.0")
   * ```
   *
   * @category converting
   */
  static readonly decodeEffect = S.decodeEffect(DependencySpecifier)

  /**
   * Encodes a {@link DependencySpecifier} back to its raw string in `Effect`.
   *
   * **Example** (Access the Effect encoder)
   *
   * ```ts
   * import { DependencySpecifier } from "@beep/npm-spec/DependencySpecifier"
   *
   * void DependencySpecifier.encodeEffect
   * ```
   *
   * @category converting
   */
  static readonly encodeEffect = S.encodeEffect(DependencySpecifier)
  /**
   * Classify a specifier into a single protocol, or `"Unknown"` for unrecognized input.
   *
   * **Example** (Identify a workspace protocol)
   *
   * ```ts
   * import { DependencySpecifier } from "@beep/npm-spec/DependencySpecifier"
   *
   * DependencySpecifier.protocolOf("workspace:^")
   * DependencySpecifier.protocolOf("???")
   * ```
   *
   * @category converting
   */
  static readonly protocolOf = protocolOf

  /**
   * Parse the specifier as a semver `Range`, or `Option.none()` when it is not a range.
   *
   * **Example** (Detect semver range parsing)
   *
   * ```ts
   * import { DependencySpecifier } from "@beep/npm-spec/DependencySpecifier"
   *
   * DependencySpecifier.parseRange("^1.2.3")
   * DependencySpecifier.parseRange("latest")
   * ```
   *
   * @category converting
   */
  static readonly parseRange = parseRangePure

  /**
   * Whether the specifier is a parseable semver range.
   *
   * **Example** (Recognize a semver range)
   *
   * ```ts
   * import { DependencySpecifier } from "@beep/npm-spec/DependencySpecifier"
   *
   * DependencySpecifier.isRange("^1.2.3")
   * ```
   *
   * @category predicates
   */
  static readonly isRange = isRange

  /**
   * Whether the specifier is a dist-tag (`latest`, `next`, ...).
   *
   * **Example** (Recognize a distribution tag)
   *
   * ```ts
   * import { DependencySpecifier } from "@beep/npm-spec/DependencySpecifier"
   *
   * DependencySpecifier.isTag("latest")
   * ```
   *
   * @category predicates
   */
  static readonly isTag = isTag

  /**
   * Whether the specifier resolves to a git source (URLs and hosted-git shorthands).
   *
   * **Example** (Recognize a hosted git shorthand)
   *
   * ```ts
   * import { DependencySpecifier } from "@beep/npm-spec/DependencySpecifier"
   *
   * DependencySpecifier.isGit("owner/repository")
   * ```
   *
   * @category predicates
   */
  static readonly isGit = isGit

  /**
   * Whether the specifier is an HTTP(S) URL.
   *
   * **Example** (Recognize an HTTPS dependency)
   *
   * ```ts
   * import { DependencySpecifier } from "@beep/npm-spec/DependencySpecifier"
   *
   * DependencySpecifier.isUrl("https://example.com/library.tgz")
   * ```
   *
   * @category predicates
   */
  static readonly isUrl = isUrl

  /**
   * Whether the specifier points to a local path (`file:`, `link:`, `portal:`, or a bare path).
   *
   * **Example** (Recognize a bare local path)
   *
   * ```ts
   * import { DependencySpecifier } from "@beep/npm-spec/DependencySpecifier"
   *
   * DependencySpecifier.isLocal("../library")
   * ```
   *
   * @category predicates
   */
  static readonly isLocal = isLocal

  /**
   * Whether the specifier uses the `link:` protocol.
   *
   * **Example** (Recognize a linked dependency)
   *
   * ```ts
   * import { DependencySpecifier } from "@beep/npm-spec/DependencySpecifier"
   *
   * DependencySpecifier.isLink("link:../library")
   * ```
   *
   * @category predicates
   */
  static readonly isLink = isLink

  /**
   * Whether the specifier uses the `portal:` protocol.
   *
   * **Example** (Recognize a portal dependency)
   *
   * ```ts
   * import { DependencySpecifier } from "@beep/npm-spec/DependencySpecifier"
   *
   * DependencySpecifier.isPortal("portal:../library")
   * ```
   *
   * @category predicates
   */
  static readonly isPortal = isPortal

  /**
   * Whether the specifier uses the `catalog:` protocol.
   *
   * **Example** (Recognize a catalog dependency)
   *
   * ```ts
   * import { DependencySpecifier } from "@beep/npm-spec/DependencySpecifier"
   *
   * DependencySpecifier.isCatalog("catalog:")
   * ```
   *
   * @category predicates
   */
  static readonly isCatalog = isCatalog

  /**
   * Whether the specifier uses the `workspace:` protocol.
   *
   * **Example** (Recognize a workspace dependency)
   *
   * ```ts
   * import { DependencySpecifier } from "@beep/npm-spec/DependencySpecifier"
   *
   * DependencySpecifier.isWorkspace("workspace:*")
   * ```
   *
   * @category predicates
   */
  static readonly isWorkspace = isWorkspace

  /**
   * The catalog name of a `catalog:` specifier, or `Option.none()` for the default catalog.
   *
   * **Example** (Inspect named and default catalogs)
   *
   * ```ts
   * import { DependencySpecifier } from "@beep/npm-spec/DependencySpecifier"
   *
   * DependencySpecifier.catalogNameOf("catalog: tools")
   * DependencySpecifier.catalogNameOf("catalog:")
   * ```
   *
   * @category getters
   */
  static readonly catalogNameOf = catalogNameOf

  /**
   * Projects a `workspace:` dependency against a concrete version for pnpm publication.
   *
   * @category formatting
   */
  static readonly resolveWorkspace: {
    /**
     * Data-first: project `specifier` against `version`.
     *
     * **Example** (Project workspace aliases for publication)
     *
     * ```ts
     * import { DependencySpecifier } from "@beep/npm-spec/DependencySpecifier"
     *
     * DependencySpecifier.resolveWorkspace("workspace:@scope/charts@^", "1.2.3")
     * ```
     */
    (specifier: string, version: string): string
    /**
     * Data-last: fix `version` and return a projector over a specifier.
     *
     * **Example** (Project in a pipe)
     *
     * ```ts
     * import { pipe } from "effect/Function"
     * import { DependencySpecifier } from "@beep/npm-spec/DependencySpecifier"
     *
     * pipe("workspace:@scope/charts@^", DependencySpecifier.resolveWorkspace("1.2.3"))
     * ```
     */
    (version: string): (specifier: string) => string
  } = resolveWorkspace

  /**
   * The target package name of an alias-form `workspace:` specifier (`workspace:<name>@<range>`).
   *
   * **Example** (Find the workspace alias target)
   *
   * ```ts
   * import { DependencySpecifier } from "@beep/npm-spec/DependencySpecifier"
   *
   * DependencySpecifier.workspaceTargetOf("workspace:@scope/charts@*")
   * DependencySpecifier.workspaceTargetOf("workspace:*")
   * ```
   *
   * @category getters
   */
  static readonly workspaceTargetOf = workspaceTargetOf

  /**
   * Whether the string is a valid dependency specifier.
   *
   * **Example** (Validate dependency syntax)
   *
   * ```ts
   * import { DependencySpecifier } from "@beep/npm-spec/DependencySpecifier"
   *
   * DependencySpecifier.isValid("npm:library@^1.2.3")
   * ```
   *
   * @category predicates
   */
  static readonly isValid = isValidDependencySpecifier

  /**
   * Validate a string, failing with a typed {@link InvalidDependencySpecifierError}.
   *
   * **Example** (Decode a valid dependency specifier)
   *
   * ```ts
   * import { DependencySpecifier } from "@beep/npm-spec/DependencySpecifier"
   *
   * void DependencySpecifier.decode("workspace:^")
   * ```
   *
   * @category converting
   */
  static readonly decode = decode

  /**
   * Codec between a specifier string and a {@link ClassifiedSpecifier} tagged union.
   *
   * **Example** (Round trip a catalog reference)
   *
   * ```ts
   * import { DependencySpecifier } from "@beep/npm-spec/DependencySpecifier"
   *
   * DependencySpecifier.FromString.decodeResult("catalog: tools")
   * ```
   *
   * @category converting
   */
  static readonly FromString = fromString
}

export declare namespace DependencySpecifier {
  /**
   * `DependencySpecifier` as it is encoded.
   *
   * @see {@link DependencySpecifier} for the schema that checks the dependency specifier supplied as a string
   * @category models
   */
  export type Encoded = string
}
