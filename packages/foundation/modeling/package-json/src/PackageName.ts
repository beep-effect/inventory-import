/**
 * Valid npm package names: the `ScopedPackageName` / `UnscopedPackageName` branded schemas, the `PackageName` union
 * with its classification statics (`PackageName.isValid`, `PackageName.scope`, `PackageName.unscoped`,
 * `PackageName.isScoped`), and the `InvalidPackageNameError` the concept raises.
 *
 * @packageDocumentation
 */

import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "./internal/identity.ts"

/**
 * Indicates that a string could not be used as a valid npm package name.
 *
 * **Details**
 *
 * Raised by `Package.setName` and the decode direction of `PackageName`. The offending string is preserved on `input`.
 *
 * **Example** (Report an invalid package name)
 *
 * ```ts
 * import { InvalidPackageNameError } from "@beep/package-json/PackageName"
 *
 * const error = InvalidPackageNameError.make({ input: "Bad Name" })
 * error.message // => 'Invalid package name "Bad Name": does not satisfy npm naming rules'
 * ```
 *
 * @category errors
 */
export class InvalidPackageNameError extends S.TaggedError<InvalidPackageNameError, { readonly brand: unique symbol }>(
  $I.id("InvalidPackageNameError")
)(
  "InvalidPackageNameError",
  {
    /**
     * The raw input string that failed validation.
     *
     * @category getters
     */
    input: S.String.pipe(S.annotateKey({ description: "The raw input string that failed validation." }))
  },
  {
    description: "Indicates that a string could not be used as a valid npm package name."
  }
) {
  static readonly is = S.is(InvalidPackageNameError)
  static readonly decodeEffect = S.decodeEffect(InvalidPackageNameError)
  static readonly encodeEffect = S.encodeEffect(InvalidPackageNameError)
  static readonly equivalence = S.toEquivalence(InvalidPackageNameError)

  /**
   * Explains which input failed npm naming rules.
   *
   * **Example** (Read the invalid-name report)
   *
   * ```ts
   * import { InvalidPackageNameError } from "@beep/package-json/PackageName"
   *
   * InvalidPackageNameError.make({ input: "Bad Name" }).message // => 'Invalid package name "Bad Name": does not satisfy npm naming rules'
   * ```
   *
   * @category getters
   */
  override get message(): string {
    return `Invalid package name "${this.input}": does not satisfy npm naming rules`
  }
}

export declare namespace InvalidPackageNameError {
  /**
   * `InvalidPackageNameError` as it is encoded.
   *
   * @category models
   */
  export interface Encoded {
    readonly _tag: "InvalidPackageNameError"
    readonly input: string
  }
}

const UNSCOPED_RE = /^[a-z0-9][a-z0-9._-]*$/u
const SCOPED_RE = /^@[a-z0-9-][a-z0-9._-]*\/[a-z0-9-][a-z0-9._-]*$/u
const MAX_LENGTH = 214
const RESERVED_NAMES = HashSet.make("node_modules", "favicon.ico")

const isNotReserved = S.makeFilter(
  (name: string) => (HashSet.has(RESERVED_NAMES, name) ? `"${name}" is reserved by npm` : undefined),
  {
    message: "Unreserved package name",
    description: "An unscoped package name other than the two npm reserves outright: node_modules and favicon.ico."
  }
)

/**
 * A valid npm scoped package name (`@scope/name`).
 *
 * **Example** (Validate a scoped package name)
 *
 * ```ts
 * import { ScopedPackageName } from "@beep/package-json/PackageName"
 *
 * ScopedPackageName.is("@beep/semver") // => true
 * ```
 *
 * @category models
 */
export const ScopedPackageName = S.String.pipe(
  S.check(S.isPattern(SCOPED_RE), S.isMaxLength(MAX_LENGTH)),
  S.brand("ScopedPackageName"),
  $I.annotate("ScopedPackageName", { description: "A valid npm scoped package name (`@scope/name`)." }),
  withStatics((schema) => ({
    is: S.is(schema),
    decodeEffect: S.decodeEffect(schema),
    encodeEffect: S.encodeEffect(schema),
    equivalence: S.toEquivalence(schema)
  }))
)

export type ScopedPackageName = typeof ScopedPackageName.Type

export declare namespace ScopedPackageName {
  /**
   * `ScopedPackageName` as it is encoded.
   *
   * @category models
   */
  export type Encoded = string
}

/**
 * A valid npm unscoped package name (no `@scope/` prefix).
 *
 * **Example** (Validate an unscoped package name)
 *
 * ```ts
 * import { UnscopedPackageName } from "@beep/package-json/PackageName"
 *
 * UnscopedPackageName.is("semver") // => true
 * ```
 *
 * @category models
 */
export const UnscopedPackageName = S.String.pipe(
  S.check(S.isPattern(UNSCOPED_RE), S.isMaxLength(MAX_LENGTH), isNotReserved),
  S.brand("UnscopedPackageName"),
  $I.annotate("UnscopedPackageName", {
    description: "A valid npm unscoped package name (no `@scope/` prefix)."
  }),
  withStatics((schema) => ({
    is: S.is(schema),
    decodeEffect: S.decodeEffect(schema),
    encodeEffect: S.encodeEffect(schema),
    equivalence: S.toEquivalence(schema)
  }))
)

export type UnscopedPackageName = typeof UnscopedPackageName.Type

export declare namespace UnscopedPackageName {
  /**
   * `UnscopedPackageName` as it is encoded.
   *
   * @category models
   */
  export type Encoded = string
}

type PackageNameBrand = ScopedPackageName | UnscopedPackageName

const PackageNameUnion = S.Union([ScopedPackageName, UnscopedPackageName]).pipe(
  $I.annotate("PackageName", {
    description: "A valid npm package name, scoped or unscoped, with classification statics."
  })
)

const isValid: (name: string) => boolean = S.is(PackageNameUnion)

const scope = (name: string): O.Option<string> => {
  if (!Str.startsWith("@")(name)) return O.none()
  return O.map(Str.indexOf("/")(name), (slash) => Str.slice(1, slash)(name))
}

const unscoped = (name: string): string => {
  if (!Str.startsWith("@")(name)) return name
  return O.match(Str.indexOf("/")(name), {
    onNone: () => name,
    onSome: (slash) => Str.slice(slash + 1)(name)
  })
}

const isScoped = Str.startsWith("@")

const PackageNameBase: Omit<S.Opaque<PackageNameBrand, typeof PackageNameUnion, {}>, never> &
  (new (_: never) => Pick<PackageNameBrand, keyof string>) = S.Opaque<PackageNameBrand>()(PackageNameUnion)

/**
 * A valid npm package name, scoped or unscoped, with classification statics.
 *
 * **When to use**
 *
 * Use as the schema for a package-name field and reach for the statics to inspect a raw string.
 *
 * **Example** (Validate and inspect a scoped package name)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { PackageName } from "@beep/package-json/PackageName"
 *
 * PackageName.isValid("@beep/semver") // => true
 * PackageName.scope("@beep/semver") // => O.some("beep")
 * PackageName.unscoped("@beep/semver") // => "semver"
 * ```
 *
 * @category models
 */
export const PackageName = class extends PackageNameBase {
  static readonly is = S.is(PackageNameBase)
  static readonly decodeEffect = S.decodeEffect(PackageNameBase)
  static readonly encodeEffect = S.encodeEffect(PackageNameBase)
  static readonly equivalence = S.toEquivalence(PackageNameBase)

  /**
   * Whether the string satisfies npm's package-name rules.
   *
   * **Example** (Check a raw package name)
   *
   * ```ts
   * import { PackageName } from "@beep/package-json/PackageName"
   *
   * PackageName.isValid("@beep/semver") // => true
   * PackageName.isValid("Bad Name") // => false
   * ```
   *
   * @category predicates
   */
  static readonly isValid = isValid

  /**
   * The scope of a scoped name (`@scope/x` -> `Some("scope")`), else `None`.
   *
   * **Example** (Inspect a scope or its absence)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { PackageName } from "@beep/package-json/PackageName"
   *
   * PackageName.scope("@scope/x") // => O.some("scope")
   * O.isNone(PackageName.scope("x")) // => true
   * ```
   *
   * @category getters
   */
  static readonly scope = scope

  /**
   * The unscoped portion of a name (`@scope/x` -> `"x"`; `x` -> `"x"`).
   *
   * **Example** (Extract the unscoped portion)
   *
   * ```ts
   * import { PackageName } from "@beep/package-json/PackageName"
   *
   * PackageName.unscoped("@scope/x") // => "x"
   * PackageName.unscoped("x") // => "x"
   * ```
   *
   * @category getters
   */
  static readonly unscoped = unscoped

  /**
   * Whether the name is scoped (starts with `@`).
   *
   * **Example** (Classify scoped and unscoped names)
   *
   * ```ts
   * import { PackageName } from "@beep/package-json/PackageName"
   *
   * PackageName.isScoped("@scope/x") // => true
   * PackageName.isScoped("x") // => false
   * ```
   *
   * @category predicates
   */
  static readonly isScoped = isScoped
}

export type PackageName = typeof PackageName.Type

export declare namespace PackageName {
  /**
   * `PackageName` as it is encoded.
   *
   * @category models
   */
  export type Encoded = string
}
