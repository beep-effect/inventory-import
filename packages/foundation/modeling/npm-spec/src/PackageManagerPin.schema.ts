/**
 * Corepack package-manager pin triple `<name>@<version>[+<integrity>]` as an Effect schema and parser.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as SchemaIssue from "effect/SchemaIssue"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Str from "effect/String"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"
import { SemVer } from "@beep/semver/SemVer"

import { CorepackIntegrityHash } from "./IntegrityHash.ts"
import { $I } from "./internal/identity.ts"

/**
 * Indicates that a string could not be parsed as a corepack package-manager pin (`<name>@<version>[+<integrity>]`).
 *
 * **Example** (Describe an unsupported manager)
 *
 * ```ts
 * import { InvalidPackageManagerPinError } from "@beep/npm-spec/PackageManagerPin"
 *
 * const error = InvalidPackageManagerPinError.make({ input: "other@1.0.0", reason: "Name" })
 * void error.message
 * ```
 *
 * @see {@link InvalidPackageManagerPinError.Encoded} for fields such as `_tag` and `input`
 * @category errors
 */
export class InvalidPackageManagerPinError extends S.TaggedError<
  InvalidPackageManagerPinError,
  { readonly brand: unique symbol }
>($I.id("InvalidPackageManagerPinError"))(
  "InvalidPackageManagerPinError",
  {
    /** The raw input string that failed validation. */
    input: S.String.pipe(
      S.annotateKey({
        description: "The raw input string that failed validation."
      })
    ),
    /** Which component of the pin failed validation. */
    reason: LiteralKit(["Format", "Name", "Version", "Integrity"]).pipe(
      S.annotateKey({
        description: "Which component of the pin failed: Format, Name, Version, or Integrity."
      })
    )
  },
  {
    description:
      "Indicates that a string could not be parsed as a corepack package-manager pin (`<name>@<version>[+<integrity>]`)."
  }
) {
  /**
   * Explains which pin component failed validation, including the original input.
   *
   * **Example** (Explain a missing separator)
   *
   * ```ts
   * import { InvalidPackageManagerPinError } from "@beep/npm-spec/PackageManagerPin"
   *
   * void InvalidPackageManagerPinError.make({ input: "pnpm", reason: "Format" }).message
   * ```
   *
   * @category getters
   */
  override get message(): string {
    return this.reason === "Format"
      ? `Invalid package-manager pin "${this.input}": expected <name>@<version>[+<integrity>]`
      : this.reason === "Name"
        ? `Invalid package-manager pin "${this.input}": name must be one of npm, pnpm, yarn, bun`
        : this.reason === "Version"
          ? `Invalid package-manager pin "${this.input}": version must be an exact SemVer version (ranges, partial versions and dist-tags are not pinnable)`
          : `Invalid package-manager pin "${this.input}": integrity must be a corepack <algo>.<hex> hash`
  }
}

export declare namespace InvalidPackageManagerPinError {
  /**
   * `InvalidPackageManagerPinError` as it is encoded.
   *
   * @see {@link InvalidPackageManagerPinError} for the schema that checks fields such as `_tag` and `input`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "InvalidPackageManagerPinError"
    readonly input: string
    readonly reason: "Format" | "Name" | "Version" | "Integrity"
  }
}

/**
 * The four package managers a corepack pin can name.
 *
 * **Example** (Validate a supported manager)
 *
 * ```ts
 * import { PackageManagerPinName } from "@beep/npm-spec/PackageManagerPin"
 *
 * PackageManagerPinName.is("bun")
 * ```
 *
 * @see {@link PackageManagerPinName.Encoded} for the input alternatives including `"npm"` and `"pnpm"`
 * @category models
 */
// literal-case: Corepack and package manager CLI names
export const PackageManagerPinName = LiteralKit(["npm", "pnpm", "yarn", "bun"]).pipe(
  $I.annotate("PackageManagerPinName", { description: "The four package managers a corepack pin can name." })
)

export type PackageManagerPinName = typeof PackageManagerPinName.Type
export declare namespace PackageManagerPinName {
  /**
   * `PackageManagerPinName` as it is encoded.
   *
   * @see {@link PackageManagerPinName} for the schema that distinguishes the cases including `"npm"` and `"pnpm"`
   * @category models
   */
  export type Encoded = "npm" | "pnpm" | "yarn" | "bun"
}

const pinVersion = SemVer.pipe(
  S.check(
    S.makeFilter((version: SemVer) => A.isReadonlyArrayEmpty(version.build), {
      title: "Pinnable version",
      message: "Expected a version without build metadata",
      description: "An exact version without build metadata, which the pin grammar cannot represent."
    })
  )
)

/**
 * A corepack package-manager pin: `<name>@<version>[+<integrity>]`.
 *
 * **Details**
 *
 * The first `+` after the version always begins the integrity component, so build metadata is not pinnable.
 *
 * **Example** (Parse a pnpm pin with corepack integrity)
 *
 * ```ts
 * import { PackageManagerPin } from "@beep/npm-spec/PackageManagerPin"
 *
 * void PackageManagerPin.parse("pnpm@11.17.0+sha512.deadbeef")
 * ```
 *
 * @see {@link PackageManagerPin.Encoded} for fields such as `name` and `version`
 * @category models
 */
export class PackageManagerPin extends S.Class<PackageManagerPin, { readonly brand: unique symbol }>(
  $I.id("PackageManagerPin")
)(
  {
    /** The package-manager name (`npm`, `pnpm`, `yarn` or `bun`). */
    name: PackageManagerPinName.pipe(
      S.annotateKey({
        description: "The package-manager name (`npm`, `pnpm`, `yarn` or `bun`)."
      })
    ),
    /** The exact pinned version without build metadata. */
    version: pinVersion.pipe(
      S.annotateKey({
        description: "The exact pinned version without build metadata."
      })
    ),
    /** Optional corepack integrity hash (`<algo>.<hex>`). */
    integrity: S.optionalKey(CorepackIntegrityHash).pipe(
      S.annotateKey({
        description: "Optional corepack integrity hash (`<algo>.<hex>`)."
      })
    )
  },
  {
    description: "A corepack package-manager pin: `<name>@<version>[+<integrity>]`."
  }
) {
  /**
   * Codec between the `<name>@<version>[+<integrity>]` string and a {@link PackageManagerPin}.
   *
   * **Example** (Decode a pin string)
   *
   * ```ts
   * import { PackageManagerPin } from "@beep/npm-spec/PackageManagerPin"
   *
   * PackageManagerPin.FromString.decodeResult("pnpm@11.17.0")
   * ```
   *
   * @category converting
   */
  static readonly FromString = S.String.pipe(
    S.decodeTo(
      S.instanceOf(PackageManagerPin, {
        toCodecArbitrary: () =>
          S.link<PackageManagerPin>()(PackageManagerPin.pipe(S.toType), SchemaTransformation.passthrough())
      }),
      SchemaTransformation.transformEffect({
        decode: (input: string) =>
          Result.match(PackageManagerPin.parseResult(input), {
            onSuccess: Effect.succeed,
            onFailure: (failure) => Effect.fail(new SchemaIssue.InvalidValue({ message: failure.message }, input))
          }),
        encode: (pin: PackageManagerPin) => Effect.succeed(pin.toString())
      })
    ),
    withStatics((schema) => ({
      decodeEffect: S.decodeEffect(schema),
      decodeUnknownEffect: S.decodeUnknownEffect(schema),
      decodeResult: S.decodeResult(schema),
      encodeEffect: S.encodeEffect(schema),
      encodeUnknownEffect: S.encodeUnknownEffect(schema)
    }))
  )

  /**
   * Decodes a {@link PackageManagerPin} from its encoded object shape into a `Result`.
   *
   * **Example** (Access the sync decoder)
   *
   * ```ts
   * import { PackageManagerPin } from "@beep/npm-spec/PackageManagerPin"
   *
   * void PackageManagerPin.decodeResult
   * ```
   *
   * @category converting
   */
  static readonly decodeResult = S.decodeResult(PackageManagerPin)

  /**
   * Structural equivalence over two {@link PackageManagerPin} values.
   *
   * **Example** (Access pin equivalence)
   *
   * ```ts
   * import { PackageManagerPin } from "@beep/npm-spec/PackageManagerPin"
   *
   * void PackageManagerPin.equivalence
   * ```
   *
   * @category predicates
   */
  static readonly equivalence = S.toEquivalence(PackageManagerPin)

  /**
   * Parse a corepack pin string synchronously into a `Result`.
   *
   * **Example** (Reject a build metadata tail)
   *
   * ```ts
   * import * as Result from "effect/Result"
   * import { PackageManagerPin } from "@beep/npm-spec/PackageManagerPin"
   *
   * Result.isFailure(PackageManagerPin.parseResult("pnpm@10.20.0+deadbeef"))
   * ```
   *
   * @category converting
   */
  static parseResult(input: string): Result.Result<PackageManagerPin, InvalidPackageManagerPinError> {
    const atOption = Str.indexOf("@")(input)
    if (O.isNone(atOption)) {
      return Result.fail(InvalidPackageManagerPinError.make({ input, reason: "Format" }))
    }
    const name = Str.slice(0, atOption.value)(input)
    if (!PackageManagerPinName.is(name)) {
      return Result.fail(InvalidPackageManagerPinError.make({ input, reason: "Name" }))
    }
    const rest = Str.slice(atOption.value + 1)(input)
    const plusOption = Str.indexOf("+")(rest)
    const candidate = O.match(plusOption, {
      onNone: () => rest,
      onSome: (firstPlus) => Str.slice(0, firstPlus)(rest)
    })
    const version = SemVer.parseResult(candidate)
    if (Result.isFailure(version) || !SemVer.isPinnable(candidate)) {
      return Result.fail(InvalidPackageManagerPinError.make({ input, reason: "Version" }))
    }
    return O.match(plusOption, {
      onNone: () => Result.succeed(PackageManagerPin.make({ name, version: version.success })),
      onSome: (firstPlus) =>
        Result.match(CorepackIntegrityHash.decodeResult(Str.slice(firstPlus + 1)(rest)), {
          onFailure: () => Result.fail(InvalidPackageManagerPinError.make({ input, reason: "Integrity" })),
          onSuccess: (hash) =>
            Result.succeed(PackageManagerPin.make({ name, version: version.success, integrity: hash }))
        })
    })
  }

  /**
   * Parse a corepack pin string in `Effect`.
   *
   * **Example** (Parse a prerelease pin)
   *
   * ```ts
   * import { PackageManagerPin } from "@beep/npm-spec/PackageManagerPin"
   *
   * void PackageManagerPin.parse("pnpm@10.0.0-rc.1")
   * ```
   *
   * @category converting
   */
  static readonly parse = Effect.fn("PackageManagerPin.parse")(
    (input: string): Effect.Effect<PackageManagerPin, InvalidPackageManagerPinError> =>
      Effect.fromResult(PackageManagerPin.parseResult(input))
  )

  /**
   * The pin without its integrity: `<name>@<version>`.
   *
   * **Example** (Remove integrity from a pin)
   *
   * ```ts
   * import * as Result from "effect/Result"
   * import { PackageManagerPin } from "@beep/npm-spec/PackageManagerPin"
   *
   * Result.map(PackageManagerPin.parseResult("pnpm@12.6.0+sha512.deadbeef"), (pin) => pin.bare)
   * ```
   *
   * @category getters
   */
  get bare(): string {
    return `${this.name}@${this.version.toString()}`
  }

  /**
   * The canonical pin string: `<name>@<version>` or `<name>@<version>+<integrity>`.
   *
   * **Example** (Print the complete pin)
   *
   * ```ts
   * import * as Result from "effect/Result"
   * import { PackageManagerPin } from "@beep/npm-spec/PackageManagerPin"
   *
   * Result.map(PackageManagerPin.parseResult("pnpm@11.17.0+sha512.deadbeef"), (pin) => pin.toString())
   * ```
   *
   * @category formatting
   */
  override toString(): string {
    return O.match(O.fromUndefinedOr(this.integrity), {
      onNone: () => this.bare,
      onSome: (hash) => `${this.bare}+${hash}`
    })
  }
}

export declare namespace PackageManagerPin {
  /**
   * `PackageManagerPin` as it is encoded.
   *
   * @see {@link PackageManagerPin} for the schema that checks fields such as `name` and `version`
   * @category models
   */
  export interface Encoded {
    readonly name: PackageManagerPinName.Encoded
    readonly version: SemVer.Encoded
    readonly integrity?: CorepackIntegrityHash.Encoded
  }
}
