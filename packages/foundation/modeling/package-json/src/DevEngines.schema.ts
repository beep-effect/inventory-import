/**
 * The `devEngines` field model: a `DevEngine` record (a single runtime or package-manager constraint) and the
 * `DevEnginesSchema` record grouping the `packageManager` / `runtime` / `os` / `cpu` / `libc` constraint slots.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "./internal/identity.ts"
import { fieldValueStatics } from "./internal/wire.ts"

// literal-case: npm and OpenJS devEngines onFail specification values
const DevEngineOnFail = LiteralKit(["warn", "error", "ignore", "download"]).pipe(
  $I.annotate("DevEngineOnFail", {
    description:
      "The optional behavior when the constraint is unmet: `warn`, `error` or `ignore` (npm), or `download` (pnpm, per the OpenJS devEngines proposal)."
  })
)

const singleOrArray = <Schema extends S.Top>(item: Schema): S.Union<[Schema, S.$Array<Schema>]> =>
  S.Union([item, S.Array(item)])

/**
 * A single `devEngines` constraint with a name and optional `version` / `onFail`.
 *
 * **Example** (Construct a runtime constraint)
 *
 * ```ts
 * import { DevEngine } from "@beep/package-json/DevEngines"
 *
 * const engine = DevEngine.make({ name: "node", version: ">=24", onFail: "error" })
 * engine.onFail // => "error"
 * ```
 *
 * @see {@link DevEngine.Encoded} for fields such as `name` and `version`
 * @category models
 */
export class DevEngine extends S.Opaque<DevEngine, { readonly brand: unique symbol }>()(
  S.Struct({
    /**
     * The engine name (e.g. `node`, `pnpm`).
     *
     * **Example** (Read the required engine name)
     *
     * ```ts
     * import { DevEngine } from "@beep/package-json/DevEngines"
     *
     * const engine = DevEngine.make({ name: "node" })
     * engine.name // => "node"
     * ```
     *
     * @category getters
     */
    name: S.String.pipe(S.annotateKey({ description: "The engine name (e.g. `node`, `pnpm`)." })),
    /**
     * The optional version constraint.
     *
     * **Example** (Read an engine version constraint)
     *
     * ```ts
     * import { DevEngine } from "@beep/package-json/DevEngines"
     *
     * const engine = DevEngine.make({ name: "node", version: ">=24" })
     * engine.version // => ">=24"
     * ```
     *
     * @category getters
     */
    version: S.optionalKey(S.String).pipe(S.annotateKey({ description: "The optional version constraint." })),
    /**
     * The optional behavior when the constraint is unmet.
     *
     * **Details**
     *
     * npm documents `warn`, `error` and `ignore`, treating an absent value as `error`. `download` comes from the
     * OpenJS package-metadata interoperability `devEngines` proposal, which pnpm implements for `runtime` and
     * `packageManager`: the tool remedies the mismatch by downloading a satisfying version. Tools without it, npm
     * included, treat it as a failure.
     *
     * **Example** (Read the failure policy)
     *
     * ```ts
     * import { DevEngine } from "@beep/package-json/DevEngines"
     *
     * const engine = DevEngine.make({ name: "node", onFail: "warn" })
     * engine.onFail // => "warn"
     * ```
     *
     * @category getters
     */
    onFail: S.optionalKey(DevEngineOnFail).pipe(
      S.annotateKey({
        description:
          "The optional behavior when the constraint is unmet: `warn`, `error` or `ignore` (npm), or `download` (pnpm, per the OpenJS devEngines proposal)."
      })
    )
  }).pipe(
    $I.annotate("DevEngine", {
      description: "A single `devEngines` constraint with a name and optional `version` / `onFail`."
    })
  )
) {
  static readonly is = S.is(DevEngine)
  static readonly decodeEffect = S.decodeEffect(DevEngine)
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(DevEngine)
  static readonly encodeEffect = S.encodeEffect(DevEngine)
  static readonly equivalence = S.toEquivalence(DevEngine)
}

export declare namespace DevEngine {
  /**
   * The plain wire object a {@link DevEngine} decodes from and encodes to.
   *
   * @see {@link DevEngine} for the schema that checks fields such as `name` and `version`
   * @category models
   */
  export interface Encoded {
    readonly name: string
    readonly version?: string
    readonly onFail?: "warn" | "error" | "ignore" | "download"
  }
}

/**
 * A `devEngines` constraint slot: a single DevEngine or an array of them.
 *
 * **Example** (Check a single or multiple engine constraints)
 *
 * ```ts
 * import { DevEngine, DevEngineOrArray } from "@beep/package-json/DevEngines"
 *
 * DevEngineOrArray.is(DevEngine.make({ name: "node" })) // => true
 * DevEngineOrArray.is([DevEngine.make({ name: "node" }), DevEngine.make({ name: "bun" })]) // => true
 * ```
 *
 * @see {@link DevEngineOrArray.Encoded} for a single development engine or a list of engines
 * @see {@link DevEngine} for the requirements for a single engine
 * @category models
 */
export const DevEngineOrArray = singleOrArray(DevEngine).pipe(
  $I.annotate("DevEngineOrArray", {
    description: "A `devEngines` constraint slot: a single DevEngine or an array of them."
  }),
  withStatics(fieldValueStatics)
)

export type DevEngineOrArray = typeof DevEngineOrArray.Type

export declare namespace DevEngineOrArray {
  /**
   * `DevEngineOrArray` as it is encoded.
   *
   * @see {@link DevEngineOrArray} for the schema that checks a single development engine or a list of engines
   * @category models
   */
  export type Encoded = DevEngine.Encoded | ReadonlyArray<DevEngine.Encoded>
}

/**
 * The `devEngines` field schema, modeling runtime and package-manager constraints as optional DevEngine slots.
 *
 * **Example** (Construct development engine slots)
 *
 * ```ts
 * import { DevEngine, DevEnginesSchema } from "@beep/package-json/DevEngines"
 *
 * const engines = DevEnginesSchema.make({ runtime: DevEngine.make({ name: "node", version: ">=24" }) })
 * DevEnginesSchema.is(engines) // => true
 * ```
 *
 * @see {@link DevEnginesSchema.Encoded} for fields such as `packageManager` and `runtime`
 * @see {@link DevEngineOrArray} for how to specify one or more engines
 * @category models
 */
export class DevEnginesSchema extends S.Opaque<DevEnginesSchema, { readonly brand: unique symbol }>()(
  S.Struct({
    packageManager: S.optionalKey(DevEngineOrArray).pipe(
      S.annotateKey({
        description: "Package-manager constraints for development, with optional versions and behavior when unmet"
      })
    ),
    runtime: S.optionalKey(DevEngineOrArray).pipe(
      S.annotateKey({
        description: "Runtime constraints for development, with optional versions and behavior when unmet"
      })
    ),
    os: S.optionalKey(DevEngineOrArray).pipe(
      S.annotateKey({
        description: "Operating-system constraints for development, with optional versions and behavior when unmet"
      })
    ),
    cpu: S.optionalKey(DevEngineOrArray).pipe(
      S.annotateKey({
        description: "CPU architecture constraints for development, with optional versions and behavior when unmet"
      })
    ),
    libc: S.optionalKey(DevEngineOrArray).pipe(
      S.annotateKey({
        description: "C standard library constraints for development, with optional versions and behavior when unmet"
      })
    )
  }).pipe(
    $I.annotate("DevEnginesSchema", {
      description:
        "The `devEngines` field schema, modeling runtime and package-manager constraints as optional DevEngine slots."
    })
  )
) {
  static readonly is = S.is(DevEnginesSchema)
  static readonly decodeEffect = S.decodeEffect(DevEnginesSchema)
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(DevEnginesSchema)
  static readonly encodeEffect = S.encodeEffect(DevEnginesSchema)
  static readonly equivalence = S.toEquivalence(DevEnginesSchema)
}

export declare namespace DevEnginesSchema {
  /**
   * The plain wire object a {@link DevEnginesSchema} decodes from and encodes to.
   *
   * @see {@link DevEnginesSchema} for the schema that checks fields such as `packageManager` and `runtime`
   * @category models
   */
  export interface Encoded {
    readonly packageManager?: DevEngineOrArray.Encoded
    readonly runtime?: DevEngineOrArray.Encoded
    readonly os?: DevEngineOrArray.Encoded
    readonly cpu?: DevEngineOrArray.Encoded
    readonly libc?: DevEngineOrArray.Encoded
  }
}

/**
 * The decoded `devEngines` field type.
 *
 * @category models
 */
export type DevEngines = DevEnginesSchema
