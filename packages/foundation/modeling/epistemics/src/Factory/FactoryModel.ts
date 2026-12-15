/**
 * The parameter types every schema factory of `@beep/epistemics` takes: the caller's id schemas, its identity
 * composer and the bound schemas a factory reads through.
 *
 * **Details**
 *
 * A factory never assumes an encoding or inspects a brand: it takes the caller's schemas and composer, so each
 * binding owns its schema identifiers.
 *
 * @packageDocumentation
 */

import type * as S from "effect/Schema"

import type * as Identity from "@beep/identity/Identity"

/**
 * A caller-supplied identifier schema whose decoded type is a string or a number.
 *
 * **Details**
 *
 * Branded string ids (`S.String.pipe(S.brand("..."))`) and branded integer ids (number-encoded entity ids) are both
 * assignable, so a builder generic `<Id extends IdCodec>` keeps the caller's brand and encoding. Builders take only
 * the schema; behaviour that orders ids or generates them takes explicit `order` or `make` inputs from the binding.
 *
 * **Example** (Accepting branded string and number ids)
 *
 * ```ts
 * import type { IdCodec } from "@beep/epistemics/Factory/FactoryModel"
 * import * as S from "effect/Schema"
 *
 * const PartyId: IdCodec = S.String.pipe(S.brand("PartyId"))
 * const RowId: IdCodec = S.Int.pipe(S.brand("RowId"))
 * S.is(PartyId)("party-1") && S.is(RowId)(1) // => true
 * ```
 *
 * @category models
 */
export type IdCodec = S.Top & { readonly Type: string | number }

/**
 * The identity composer a factory names its schemas with.
 *
 * **Details**
 *
 * The caller passes its own package's composer, so schema identifiers stay the caller's and a second binding gets
 * distinct identifiers. Any composer made by `Identity.make` is assignable.
 *
 * **Example** (Passing a package composer as a factory identity)
 *
 * ```ts
 * import type { SchemaIdentity } from "@beep/epistemics/Factory/FactoryModel"
 * import * as Identity from "@beep/identity/Identity"
 *
 * const identity: SchemaIdentity = Identity.make("@beep/scratch")
 * identity.id("Claim") // => "@beep/scratch/Claim"
 * ```
 *
 * @category models
 */
export type SchemaIdentity = Identity.Composer<string>

/**
 * A caller-bound schema seen through its decoded, encoded and constructor input types.
 *
 * **Details**
 *
 * A factory whose own logic reads the values of a caller-bound schema types that parameter as a `FieldSchema`. Its
 * field flags stay the non-generic ones of `S.Top`, so a struct built from it keeps a resolvable `Type` inside the
 * generic factory, and checks and behaviour can read its fields. Every type is inferred from the bound schema, so a
 * binding's result types equal the ones a direct definition would have. `Rebuilt` is what `annotateKey` returns: the
 * schema itself for brands and plain schemas, the underlying struct for an `S.Opaque` class.
 *
 * **Example** (Inferring a bound class through FieldSchema)
 *
 * ```ts
 * import type { FieldSchema } from "@beep/epistemics/Factory/FactoryModel"
 * import * as S from "effect/Schema"
 *
 * const versionOf =
 *   <T extends { readonly version: number }, E, M>(schema: FieldSchema<T, E, M>) =>
 *   (input: M): number =>
 *     schema.make(input).version
 *
 * class Ref extends S.Opaque<Ref, { readonly brand: unique symbol }>()(S.Struct({ version: S.Finite })) {}
 * versionOf(Ref)({ version: 2 }) // => 2
 * ```
 *
 * @category models
 */
export interface FieldSchema<T, E = T, MakeIn = T, Rebuilt extends S.Top = S.Top> extends S.Top {
  readonly "~type.make": MakeIn
  readonly "~type.make.in": MakeIn
  readonly DecodingServices: never
  readonly Encoded: E
  readonly EncodingServices: never
  readonly Rebuild: Rebuilt
  readonly Type: T
}

/**
 * A {@link FieldSchema} whose `annotateKey` result keeps the same types, as for brands, ids and other schemas that
 * are not classes.
 *
 * **Example** (Accepting a branded id as a keyed field)
 *
 * ```ts
 * import type { KeyedFieldSchema } from "@beep/epistemics/Factory/FactoryModel"
 * import * as S from "effect/Schema"
 *
 * const describeKey = <T, E, M>(field: KeyedFieldSchema<T, E, M>) => field.annotateKey({ description: "Row id." })
 *
 * const RowId = S.Int.pipe(S.brand("RowId"))
 * S.is(describeKey(RowId))(1) // => true
 * ```
 *
 * @category models
 */
export type KeyedFieldSchema<T, E = T, MakeIn = T> = FieldSchema<T, E, MakeIn, FieldSchema<T, E, MakeIn>>

/**
 * The configuration of a factory that needs only the caller's identity composer.
 *
 * **Example** (Binding an identity-only factory configuration)
 *
 * ```ts
 * import type { IdentityConfig } from "@beep/epistemics/Factory/FactoryModel"
 * import * as Identity from "@beep/identity/Identity"
 *
 * const config: IdentityConfig = { identity: Identity.make("@beep/scratch") }
 * config.identity.id("Contradiction") // => "@beep/scratch/Contradiction"
 * ```
 *
 * @category models
 */
export interface IdentityConfig {
  readonly identity: SchemaIdentity
}
