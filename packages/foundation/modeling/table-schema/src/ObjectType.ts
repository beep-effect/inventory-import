/**
 * Object type metadata and its declared property lookups.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import { dual, pipe } from "effect/Function"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import type * as SchemaAST from "effect/SchemaAST"
import * as SchemaGetter from "effect/SchemaGetter"
import * as Struct from "effect/Struct"

import {
  BooleanType,
  ByteType,
  DateType,
  DoubleType,
  IntegerType,
  LongType,
  ShortType,
  StringType,
  TimestampType
} from "./DataType.ts"
import { PrimaryKeyKind } from "./DataTypeValues.ts"
import { ObjectTypeApiName, PropertyApiName } from "./Identifier.ts"
import { PropertyDefinition } from "./Property.ts"
import { $I } from "./internal/identity.ts"

const objectTypeFields = {
  apiName: ObjectTypeApiName.annotateKey({ description: "Name under which clients address the object type." }),
  displayName: S.String.annotateKey({ description: "Human-readable name of one object of the type." }),
  description: S.OptionFromOptionalKey(S.String).pipe(
    S.withConstructorDefault(Effect.succeedNone),
    S.annotateKey({ description: "What an object of the type stands for." })
  ),
  primaryKey: PropertyApiName.annotateKey({ description: "The property whose value identifies an object." }),
  titleProperty: PropertyApiName.annotateKey({ description: "The property whose value names an object to people." }),
  properties: S.Record(PropertyApiName, PropertyDefinition).annotateKey({
    description: "Every property the object type declares, by API name."
  })
}

type ObjectTypeRecord = S.Struct.Type<typeof objectTypeFields>

const isPrimaryKeyKind = S.is(PrimaryKeyKind)

const ObjectTypeKeyChecks = S.makeFilterGroup(
  [
    S.makeFilter(({ primaryKey, properties }: ObjectTypeRecord) => R.has(properties, primaryKey), {
      title: "Primary Key Declared",
      description: "An object type whose primary key names one of its declared properties.",
      expected: "a primary key that names a declared property"
    }),
    S.makeFilter(({ titleProperty, properties }: ObjectTypeRecord) => R.has(properties, titleProperty), {
      title: "Title Property Declared",
      description: "An object type whose title property names one of its declared properties.",
      expected: "a title property that names a declared property"
    }),
    S.makeFilter(
      ({ primaryKey, properties }: ObjectTypeRecord) =>
        O.match(R.get(properties, primaryKey), {
          onNone: () => true,
          onSome: (definition) => isPrimaryKeyKind(definition.dataType.type)
        }),
      {
        title: "Primary Key Type",
        description: "An object type whose primary key holds a value that can identify an object.",
        expected:
          "a primary key that is a string, integer, long, short, byte, double, boolean, date or timestamp property"
      }
    )
  ],
  {
    title: "Object Type Keys",
    description: "The primary key and the title are declared properties, and the primary key has a key-capable type."
  }
)

const primaryKeyType = PrimaryKeyKind.match({
  String: () => StringType.make({}),
  Integer: () => IntegerType.make({}),
  Long: () => LongType.make({}),
  Short: () => ShortType.make({}),
  Byte: () => ByteType.make({}),
  Double: () => DoubleType.make({}),
  Boolean: () => BooleanType.make({}),
  Date: () => DateType.make({}),
  Timestamp: () => TimestampType.make({})
})

// What a generator needs to build a valid object type: free fields, plus the two definitions the key checks ask for.
const objectTypeSeedFields = {
  record: S.Struct(objectTypeFields),
  primaryKeyKind: PrimaryKeyKind,
  primaryKeyDefinition: PropertyDefinition,
  titleDefinition: PropertyDefinition
}

/**
 * A kind of object: its names, its declared properties, which of them identifies and names an object, and their metadata.
 *
 * **Details**
 *
 * A kind of object: its names, its declared properties, which of them identifies and which names an object, and their metadata.
 *
 * `primaryKey` and `titleProperty` are keys of `properties`, and the primary key's type tag belongs to {@link PrimaryKeyKind}.
 *
 * **Gotchas**
 *
 * Because those checks span fields, the schema is a class with a generator
 * link (random fields would almost never agree with each other). Values are
 * therefore instances: build them with `ObjectType.make` or by decoding, not
 * as bare object literals. A key of `properties` that fails {@link PropertyApiName}
 * (the empty string) is dropped on decode instead of failing it, as in every
 * record keyed by a name.
 *
 * @see {@link ObjectType.Encoded} for fields such as `apiName` and `displayName`
 * @category models
 */
export class ObjectType extends S.Class<ObjectType, { readonly brand: unique symbol }>($I.id("ObjectType"))(
  S.Struct(objectTypeFields).check(ObjectTypeKeyChecks),
  {
    toCodecArbitrary: (): SchemaAST.Link =>
      S.link<ObjectType>()(S.Struct(objectTypeSeedFields), {
        decode: SchemaGetter.transform(({ record, primaryKeyKind, primaryKeyDefinition, titleDefinition }) =>
          ObjectType.make({
            ...record,
            properties: pipe(
              record.properties,
              R.set(record.titleProperty, titleDefinition),
              R.set(
                record.primaryKey,
                PropertyDefinition.make(
                  Struct.assign(primaryKeyDefinition, { dataType: primaryKeyType(primaryKeyKind) })
                )
              )
            )
          })
        ),
        encode: SchemaGetter.forbidden(() => "An object type seed is only ever generated, never encoded.")
      }),
    description:
      "A kind of object: its names, its declared properties, which of them identifies and names an object, and their metadata."
  }
) {
  /**
   * The definition of a property, looked up by API name.
   *
   * @category getters
   */
  static readonly property: {
    /**
     * Data-last: the arguments other than the value it reads, for a pipe.
     *
     * **Example** (Look up a property in a pipe)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import { pipe } from "effect/Function"
     * import * as O from "effect/Option"
     * import * as S from "effect/Schema"
     * import { PropertyApiName } from "@beep/table-schema/Identifier"
     * import { ObjectType } from "@beep/table-schema/ObjectType"
     *
     * const office = await Effect.runPromise(
     *   S.decodeEffect(ObjectType)({
     *     apiName: "Office",
     *     displayName: "Office",
     *     primaryKey: "officeId",
     *     titleProperty: "officeId",
     *     properties: { officeId: { dataType: { type: "String" }, presence: "Required" } }
     *   })
     * )
     * pipe(office, ObjectType.property(PropertyApiName.make("officeId")), O.isSome) // => true
     * ```
     */
    (name: PropertyApiName): (self: ObjectType) => O.Option<PropertyDefinition>
    /**
     * Data-first: the value it reads, then the other arguments.
     *
     * **Example** (Look up a declared and an undeclared property)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import * as O from "effect/Option"
     * import * as S from "effect/Schema"
     * import { PropertyApiName } from "@beep/table-schema/Identifier"
     * import { ObjectType } from "@beep/table-schema/ObjectType"
     *
     * const office = await Effect.runPromise(
     *   S.decodeEffect(ObjectType)({
     *     apiName: "Office",
     *     displayName: "Office",
     *     primaryKey: "officeId",
     *     titleProperty: "officeId",
     *     properties: { officeId: { dataType: { type: "String" }, presence: "Required" } },
     *   })
     * )
     * const found = [
     *   O.isSome(ObjectType.property(office, PropertyApiName.make("officeId"))),
     *   O.isSome(ObjectType.property(office, PropertyApiName.make("capacity"))),
     * ]
     * found // => [true, false]
     * ```
     */
    (self: ObjectType, name: PropertyApiName): O.Option<PropertyDefinition>
  } = dual(2, (self: ObjectType, name: PropertyApiName): O.Option<PropertyDefinition> => R.get(self.properties, name))

  /**
   * The definition of the property whose value identifies an object.
   *
   * **Details**
   *
   * The result is `Some` for every value the schema admits, because the key
   * checks guarantee the lookup. It stays an `Option` so the function is total
   * without asserting anything.
   *
   * **Example** (Read the type of the primary key)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as O from "effect/Option"
   * import * as S from "effect/Schema"
   * import { ObjectType } from "@beep/table-schema/ObjectType"
   *
   * const employee = await Effect.runPromise(
   *   S.decodeEffect(ObjectType)({
   *     apiName: "Employee",
   *     displayName: "Employee",
   *     primaryKey: "employeeId",
   *     titleProperty: "fullName",
   *     properties: {
   *       employeeId: { dataType: { type: "Integer" }, presence: "Required" },
   *       fullName: { dataType: { type: "String" }, presence: "Required" },
   *     },
   *   })
   * )
   * const keyType = ObjectType.primaryKeyDefinition(employee).pipe(
   *   O.map((definition) => definition.dataType.type),
   *   O.getOrNull
   * )
   * keyType // => "Integer"
   * ```
   *
   * @category getters
   */
  static readonly primaryKeyDefinition = (self: ObjectType): O.Option<PropertyDefinition> =>
    R.get(self.properties, self.primaryKey)

  /**
   * The definition of the property whose value names an object to people.
   *
   * **Details**
   *
   * Like {@link ObjectType.primaryKeyDefinition}, the result is `Some` for
   * every value the schema admits.
   *
   * **Example** (Read the type of the title)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as O from "effect/Option"
   * import * as S from "effect/Schema"
   * import { ObjectType } from "@beep/table-schema/ObjectType"
   *
   * const employee = await Effect.runPromise(
   *   S.decodeEffect(ObjectType)({
   *     apiName: "Employee",
   *     displayName: "Employee",
   *     primaryKey: "employeeId",
   *     titleProperty: "fullName",
   *     properties: {
   *       employeeId: { dataType: { type: "Integer" }, presence: "Required" },
   *       fullName: { dataType: { type: "String" }, presence: "Required" },
   *     },
   *   })
   * )
   * const titleType = ObjectType.titleDefinition(employee).pipe(
   *   O.map((definition) => definition.dataType.type),
   *   O.getOrNull
   * )
   * titleType // => "String"
   * ```
   *
   * @category getters
   */
  static readonly titleDefinition = (self: ObjectType): O.Option<PropertyDefinition> =>
    R.get(self.properties, self.titleProperty)
}

export declare namespace ObjectType {
  /**
   * `ObjectType` on the wire.
   *
   * @see {@link ObjectType} for the schema that checks fields such as `apiName` and `displayName`
   * @category models
   */
  export interface Encoded {
    readonly apiName: ObjectTypeApiName.Encoded
    readonly displayName: string
    readonly description?: string
    readonly primaryKey: PropertyApiName.Encoded
    readonly titleProperty: PropertyApiName.Encoded
    readonly properties: R.ReadonlyRecord<PropertyApiName.Encoded, PropertyDefinition.Encoded>
  }
}
