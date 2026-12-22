/**
 * Field schemas for the generic npm, Node, TypeScript, bundler, Yarn and Bun `package.json` fields beyond core
 * identity, dependency and entry-point fields: `files`, `imports`, `module`, `browser`, `man`, `directories`,
 * `config`, `bundleDependencies`, `overrides`, `os`, `cpu`, `libc`, `workspaces`, `sideEffects`, `typesVersions`,
 * `resolutions`, `patchedDependencies`, `trustedDependencies` and `catalog`.
 *
 * **Details**
 *
 * Every schema here is its field's plain JSON shape, decoded and encoded without rewriting it: maps stay plain
 * records so source key order survives a round trip, and open objects keep every key in source order.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as S from "effect/Schema"
import * as SchemaParser from "effect/SchemaParser"
import * as SchemaTransformation from "effect/SchemaTransformation"

import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "./internal/identity.ts"
import { fieldValueStatics } from "./internal/wire.ts"

const listOrConfig = <Config extends S.Top>(config: Config): S.Union<[S.$Array<S.String>, Config]> =>
  S.Union([S.Array(S.String), config])

/**
 * A list of strings, such as file globs, platform names or trusted package names.
 *
 * **Example** (Validate a platform list)
 *
 * ```ts
 * import { StringListField } from "@beep/package-json/ManifestFields"
 *
 * StringListField.is(["linux", "!win32"]) // => true
 * ```
 *
 * @see {@link StringListField.Encoded} for the array of strings
 * @category models
 */
export const StringListField = S.Array(S.String).pipe(
  $I.annotate("StringListField", {
    description: "A list of strings, such as file globs, platform names or trusted package names."
  }),
  withStatics(fieldValueStatics)
)

export type StringListField = typeof StringListField.Type

export declare namespace StringListField {
  /**
   * `StringListField` as it is encoded.
   *
   * @see {@link StringListField} for the schema that checks the array of strings
   * @category models
   */
  export type Encoded = ReadonlyArray<string>
}

/**
 * A string-to-string record kept as a plain object, preserving its source key order.
 *
 * **Example** (Validate a Bun catalog)
 *
 * ```ts
 * import { StringRecordField } from "@beep/package-json/ManifestFields"
 *
 * StringRecordField.is({ effect: "4.0.4" }) // => true
 * ```
 *
 * @see {@link StringRecordField.Encoded} for the record of named strings
 * @category models
 */
export const StringRecordField = S.Record(S.String, S.String).pipe(
  $I.annotate("StringRecordField", {
    description: "A string-to-string record kept as a plain object, preserving its source key order."
  }),
  withStatics(fieldValueStatics)
)

export type StringRecordField = typeof StringRecordField.Type

export declare namespace StringRecordField {
  /**
   * `StringRecordField` as it is encoded.
   *
   * @see {@link StringRecordField} for the schema that checks the record of named strings
   * @category models
   */
  export type Encoded = { readonly [x: string]: string }
}

/**
 * An open object whose values are any JSON, preserved verbatim.
 *
 * **Example** (Validate subpath imports)
 *
 * ```ts
 * import { OpenRecordField } from "@beep/package-json/ManifestFields"
 *
 * OpenRecordField.is({ "#internal/*": "./src/internal/*.js" }) // => true
 * ```
 *
 * @see {@link OpenRecordField.Encoded} for the object with arbitrary string keys
 * @category models
 */
export const OpenRecordField = S.Record(S.String, S.Unknown).pipe(
  $I.annotate("OpenRecordField", {
    description: "An open object whose values are any JSON, preserved verbatim."
  }),
  withStatics(fieldValueStatics)
)

export type OpenRecordField = typeof OpenRecordField.Type

export declare namespace OpenRecordField {
  /**
   * `OpenRecordField` as it is encoded.
   *
   * @see {@link OpenRecordField} for the schema that checks the object with arbitrary string keys
   * @category models
   */
  export type Encoded = { readonly [x: string]: unknown }
}

/**
 * A browser entry-point path, or a map of module replacements where `false` blocks a module.
 *
 * **Example** (Block a Node module in the browser build)
 *
 * ```ts
 * import { BrowserField } from "@beep/package-json/ManifestFields"
 *
 * BrowserField.is({ fs: false, "./node.js": "./browser.js" }) // => true
 * ```
 *
 * @see {@link BrowserField.Encoded} for a browser entry path or a map of replacements and disabled paths
 * @category models
 */
export const BrowserField = S.Union([S.String, S.Record(S.String, S.Union([S.String, S.Literal(false)]))]).pipe(
  $I.annotate("BrowserField", {
    description: "A browser entry-point path, or a map of module replacements where `false` blocks a module."
  }),
  withStatics(fieldValueStatics)
)

export type BrowserField = typeof BrowserField.Type

export declare namespace BrowserField {
  /**
   * `BrowserField` as it is encoded.
   *
   * @see {@link BrowserField} for the schema that checks a browser entry path or a map of replacements and disabled paths
   * @category models
   */
  export type Encoded = string | { readonly [x: string]: string | false }
}

/**
 * One man page path or a list of man page paths.
 *
 * **Example** (Validate a single man page)
 *
 * ```ts
 * import { ManField } from "@beep/package-json/ManifestFields"
 *
 * ManField.is("./man/doc.1") // => true
 * ```
 *
 * @see {@link ManField.Encoded} for a manual page path or a list of paths
 * @category models
 */
export const ManField = S.Union([S.String, S.Array(S.String)]).pipe(
  $I.annotate("ManField", { description: "One man page path or a list of man page paths." }),
  withStatics(fieldValueStatics)
)

export type ManField = typeof ManField.Type

export declare namespace ManField {
  /**
   * `ManField` as it is encoded.
   *
   * @see {@link ManField} for the schema that checks a manual page path or a list of paths
   * @category models
   */
  export type Encoded = string | ReadonlyArray<string>
}

/**
 * A boolean flag or a list of strings, as `sideEffects` and `bundleDependencies` take.
 *
 * **Example** (Declare side-effectful files)
 *
 * ```ts
 * import { BooleanOrStringListField } from "@beep/package-json/ManifestFields"
 *
 * BooleanOrStringListField.is(["*.css"]) // => true
 * BooleanOrStringListField.is(false) // => true
 * ```
 *
 * @see {@link BooleanOrStringListField.Encoded} for a boolean or a list of strings
 * @category models
 */
export const BooleanOrStringListField = S.Union([S.Boolean, S.Array(S.String)]).pipe(
  $I.annotate("BooleanOrStringListField", {
    description: "A boolean flag or a list of strings, as `sideEffects` and `bundleDependencies` take."
  }),
  withStatics(fieldValueStatics)
)

export type BooleanOrStringListField = typeof BooleanOrStringListField.Type

export declare namespace BooleanOrStringListField {
  /**
   * `BooleanOrStringListField` as it is encoded.
   *
   * @see {@link BooleanOrStringListField} for the schema that checks a boolean or a list of strings
   * @category models
   */
  export type Encoded = boolean | ReadonlyArray<string>
}

type OverrideValueNode = string | { readonly [key: string]: OverrideValueNode }

const OverrideValueSchema: S.Codec<OverrideValueNode, OverrideValue.Encoded> = S.suspend(
  (): S.Codec<OverrideValueNode, OverrideValue.Encoded> => S.Union([S.String, S.Record(S.String, OverrideValueSchema)])
)

/**
 * An npm overrides value: a replacement specifier or a nested object of scoped overrides.
 *
 * **Example** (Guard a nested override value)
 *
 * ```ts
 * import { OverrideValue } from "@beep/package-json/ManifestFields"
 *
 * OverrideValue.is({ ".": "1.0.0", bar: "2.0.0" }) // => true
 * ```
 *
 * @see {@link OverrideValue.Encoded} for a replacement string or a nested override map
 * @category models
 */
export const OverrideValue = OverrideValueSchema.pipe(
  $I.annotate("OverrideValue", {
    description: "An npm overrides value: a replacement specifier or a nested object of scoped overrides."
  }),
  withStatics(fieldValueStatics)
)

export type OverrideValue = typeof OverrideValue.Type

export declare namespace OverrideValue {
  /**
   * `OverrideValue` as it is encoded.
   *
   * @see {@link OverrideValue} for the schema that checks a replacement string or a nested override map
   * @category models
   */
  export type Encoded = string | { readonly [key: string]: OverrideValue.Encoded }
}

/**
 * Dependency names mapped to a replacement specifier or a nested object of scoped overrides.
 *
 * **Example** (Override a transitive dependency under a parent)
 *
 * ```ts
 * import { OverridesField } from "@beep/package-json/ManifestFields"
 *
 * OverridesField.is({ foo: { ".": "1.0.0", bar: "2.0.0" }, baz: "3.0.0" }) // => true
 * ```
 *
 * @see {@link OverridesField.Encoded} for the map of package selectors to override values
 * @see {@link OverrideValue} for the replacements allowed for each selector
 * @category models
 */
export const OverridesField = S.Record(S.String, OverrideValue).pipe(
  $I.annotate("OverridesField", {
    description: "Dependency names mapped to a replacement specifier or a nested object of scoped overrides."
  }),
  withStatics(fieldValueStatics)
)

export type OverridesField = typeof OverridesField.Type

export declare namespace OverridesField {
  /**
   * `OverridesField` as it is encoded.
   *
   * @see {@link OverridesField} for the schema that checks the map of package selectors to override values
   * @category models
   */
  export type Encoded = { readonly [x: string]: OverrideValue.Encoded }
}

/**
 * TypeScript version ranges mapped to path patterns and their declaration redirect lists.
 *
 * **Example** (Redirect declarations for older compilers)
 *
 * ```ts
 * import { TypesVersionsField } from "@beep/package-json/ManifestFields"
 *
 * TypesVersionsField.is({ "<4.0": { "*": ["ts3.9/*"] } }) // => true
 * ```
 *
 * @see {@link TypesVersionsField.Encoded} for the path lists grouped by compiler version and pattern
 * @category models
 */
export const TypesVersionsField = S.Record(S.String, S.Record(S.String, S.Array(S.String))).pipe(
  $I.annotate("TypesVersionsField", {
    description: "TypeScript version ranges mapped to path patterns and their declaration redirect lists."
  }),
  withStatics(fieldValueStatics)
)

export type TypesVersionsField = typeof TypesVersionsField.Type

export declare namespace TypesVersionsField {
  /**
   * `TypesVersionsField` as it is encoded.
   *
   * @see {@link TypesVersionsField} for the schema that checks the path lists grouped by compiler version and pattern
   * @category models
   */
  export type Encoded = { readonly [x: string]: { readonly [x: string]: ReadonlyArray<string> } }
}

const WorkspacesConfigShape = S.StructWithRest(
  S.Struct({
    packages: S.String.pipe(S.Array, S.optionalKey, S.annotateKey({ description: "Workspace package globs." })),
    nohoist: S.String.pipe(
      S.Array,
      S.optionalKey,
      S.annotateKey({
        description: "Yarn patterns for dependencies that must not be hoisted."
      })
    )
  }),
  [S.Record(S.String, S.Unknown)]
).pipe(
  withStatics((schema) => ({
    is: S.is(schema),
    decodeUnknownEffect: SchemaParser.decodeUnknownEffect(schema),
    encodeUnknownEffect: SchemaParser.encodeUnknownEffect(schema)
  }))
)

/**
 * The object form of `workspaces`: package globs, nohoist patterns and any other key verbatim.
 *
 * **Details**
 *
 * The source key order survives a round trip because the struct validates while the plain record remains the value.
 *
 * **Example** (Validate a Bun catalog inside the workspaces object)
 *
 * ```ts
 * import { WorkspacesConfig } from "@beep/package-json/ManifestFields"
 *
 * WorkspacesConfig.is({ catalog: { effect: "4.0.4" }, packages: ["packages/*"] }) // => true
 * ```
 *
 * @see {@link WorkspacesConfig.Encoded} for the workspace configuration object
 * @category models
 */
export class WorkspacesConfig extends S.Opaque<WorkspacesConfig, { readonly brand: unique symbol }>()(
  S.Record(S.String, S.Unknown).pipe(
    S.decodeTo(
      S.Record(S.String, S.Unknown).pipe(S.refine(WorkspacesConfigShape.is)),
      SchemaTransformation.transformEffect({
        decode: (raw, options) => Effect.as(WorkspacesConfigShape.decodeUnknownEffect(raw, options), raw),
        encode: (config, options) => Effect.as(WorkspacesConfigShape.encodeUnknownEffect(config, options), config)
      })
    ),
    $I.annotate("WorkspacesConfig", {
      description: "The object form of `workspaces`: package globs, nohoist patterns and any other key verbatim."
    })
  )
) {
  static readonly is = S.is(WorkspacesConfig)
  static readonly decodeEffect = S.decodeEffect(WorkspacesConfig)
  static readonly encodeEffect = S.encodeEffect(WorkspacesConfig)
  static readonly equivalence = S.toEquivalence(WorkspacesConfig)
}

export declare namespace WorkspacesConfig {
  /**
   * The plain wire object a {@link WorkspacesConfig} decodes from and encodes to.
   *
   * @see {@link WorkspacesConfig} for the schema that checks the workspace configuration object
   * @category models
   */
  export interface Encoded {
    readonly [x: string]: unknown
  }
}

/**
 * Workspace package globs, as a list or as an object with packages, nohoist and other keys.
 *
 * **Example** (Validate workspace globs)
 *
 * ```ts
 * import { WorkspacesField } from "@beep/package-json/ManifestFields"
 *
 * WorkspacesField.is(["packages/*", "apps/*"]) // => true
 * ```
 *
 * @see {@link WorkspacesField.Encoded} for the list of workspace patterns or configuration object
 * @see {@link WorkspacesConfig} for the object form of the workspace settings
 * @category models
 */
export const WorkspacesField = listOrConfig(WorkspacesConfig).pipe(
  $I.annotate("WorkspacesField", {
    description: "Workspace package globs, as a list or as an object with packages, nohoist and other keys."
  }),
  withStatics(fieldValueStatics)
)

export type WorkspacesField = typeof WorkspacesField.Type

export declare namespace WorkspacesField {
  /**
   * `WorkspacesField` as it is encoded.
   *
   * @see {@link WorkspacesField} for the schema that checks the list of workspace patterns or configuration object
   * @category models
   */
  export type Encoded = ReadonlyArray<string> | WorkspacesConfig.Encoded
}
