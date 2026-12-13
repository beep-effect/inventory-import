/**
 * Shared schema companion statics and common peer/dependency field builders for lockfile schemas.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

/**
 * Companion statics (`decodeEffect`, `encodeEffect`, `equivalence`, `is`) for a lockfile schema.
 *
 * **Example** (Attach lockfile statics to a schema)
 *
 * ```ts
 * import * as S from "effect/Schema"
 * import { withStatics } from "@beep/schema/SchemaUtils"
 * import { lockfileStatics } from "./statics.ts"
 *
 * const Label = S.String.pipe(withStatics(lockfileStatics))
 * Label.is("ok") // => true
 * ```
 *
 * @category constructors
 */
export const lockfileStatics = <Schema extends S.Top>(schema: Schema) => ({
  decodeEffect: S.decodeEffect(schema),
  encodeEffect: S.encodeEffect(schema),
  equivalence: S.toEquivalence(schema),
  is: S.is(schema)
})

/**
 * Normalized per-peer optionality metadata schema (`{ optional: boolean }`).
 *
 * **Example** (Validate a peer optionality record)
 *
 * ```ts
 * import * as S from "effect/Schema"
 * import { peerMetaEntrySchema } from "./statics.ts"
 *
 * S.is(peerMetaEntrySchema())({ optional: true }) // => true
 * ```
 *
 * @category constructors
 */
export const peerMetaEntrySchema = () =>
  S.Struct({
    optional: S.Boolean.pipe(S.annotateKey({ description: "Whether this peer dependency is optional." }))
  })

/**
 * Optional raw per-peer optionality metadata record (`{ optional?: boolean }`) shared across raw parsers.
 *
 * **Example** (Build an optional raw peer-meta field)
 *
 * ```ts
 * import { rawPeerMetaField } from "./statics.ts"
 *
 * void rawPeerMetaField()
 * ```
 *
 * @category constructors
 */
export const rawPeerMetaField = () =>
  S.optionalKey(
    S.Record(
      S.String,
      S.Struct({
        optional: S.optionalKey(S.Boolean).pipe(
          S.annotateKey({ description: "Whether this peer dependency is optional." })
        )
      })
    )
  ).pipe(S.annotateKey({ description: "Optionality metadata keyed by peer dependency name." }))

/**
 * Optional raw `peerDependencies` and `peerDependenciesMeta` fields shared across raw lockfile entry schemas.
 *
 * **Example** (Spread shared raw peer fields into an entry struct)
 *
 * ```ts
 * import { rawPeerFields } from "./statics.ts"
 *
 * void rawPeerFields()
 * ```
 *
 * @category constructors
 */
export const rawPeerFields = () => ({
  peerDependencies: S.optionalKey(S.Record(S.String, S.String)).pipe(
    S.annotateKey({ description: "Declared peer dependencies keyed by package name." })
  ),
  peerDependenciesMeta: rawPeerMetaField()
})

/**
 * Optional raw `dependencies` and `optionalDependencies` fields shared across pnpm raw entry schemas.
 *
 * **Example** (Spread shared raw runtime dependency fields into a pnpm entry struct)
 *
 * ```ts
 * import { rawRuntimeDepFields } from "./statics.ts"
 *
 * void rawRuntimeDepFields()
 * ```
 *
 * @category constructors
 */
export const rawRuntimeDepFields = () => ({
  dependencies: S.optionalKey(S.Record(S.String, S.String)).pipe(
    S.annotateKey({ description: "Declared runtime dependencies keyed by package name." })
  ),
  optionalDependencies: S.optionalKey(S.Record(S.String, S.String)).pipe(
    S.annotateKey({ description: "Declared optional dependencies keyed by package name." })
  )
})
