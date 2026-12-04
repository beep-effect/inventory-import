import * as Effect from "effect/Effect"
import { dual, pipe } from "effect/Function"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import type * as SchemaAST from "effect/SchemaAST"
import * as SchemaGetter from "effect/SchemaGetter"

/** Object type metadata and its declared property lookups. */
import { $ScratchpadId } from "@beep/identity/packages"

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
} from "../DataType/DataType.model.ts"
import { PrimaryKeyKind } from "../DataType/DataType.values.ts"
import { ObjectTypeApiName, PropertyApiName } from "../Identifier/Identifier.model.ts"
import { PropertyDefinition } from "../Property/Property.model.ts"

const $I = $ScratchpadId.create("experiments/data-table/core/ObjectType/ObjectType.model")

const ObjectTypeRecord = S.Struct({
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
})

type ObjectTypeRecord = typeof ObjectTypeRecord.Type

const isPrimaryKeyKind = S.is(PrimaryKeyKind)

const ObjectTypeKeyChecks = S.makeFilterGroup(
  [
    S.makeFilter(
      ({ primaryKey, properties }: ObjectTypeRecord) => R.has(properties, primaryKey),
      $I.annote("PrimaryKeyDeclaredCheck", {
        title: "Primary Key Declared",
        description: "An object type whose primary key names one of its declared properties.",
        message: "The primary key must name a declared property"
      })
    ),
    S.makeFilter(
      ({ titleProperty, properties }: ObjectTypeRecord) => R.has(properties, titleProperty),
      $I.annote("TitlePropertyDeclaredCheck", {
        title: "Title Property Declared",
        description: "An object type whose title property names one of its declared properties.",
        message: "The title property must name a declared property"
      })
    ),
    S.makeFilter(
      ({ primaryKey, properties }: ObjectTypeRecord) =>
        pipe(
          R.get(properties, primaryKey),
          O.map((definition) => isPrimaryKeyKind(definition.dataType.type)),
          O.getOrElse(() => true)
        ),
      $I.annote("PrimaryKeyTypeCheck", {
        title: "Primary Key Type",
        description: "An object type whose primary key holds a value that can identify an object.",
        message:
          "The primary key must be a string, integer, long, short, byte, double, boolean, date or timestamp property"
      })
    )
  ],
  $I.annote("ObjectTypeKeyChecks", {
    title: "Object Type Keys",
    description: "The primary key and the title are declared properties, and the primary key has a key-capable type."
  })
)

const primaryKeyType = PrimaryKeyKind.match({
  string: () => StringType.make({}),
  integer: () => IntegerType.make({}),
  long: () => LongType.make({}),
  short: () => ShortType.make({}),
  byte: () => ByteType.make({}),
  double: () => DoubleType.make({}),
  boolean: () => BooleanType.make({}),
  date: () => DateType.make({}),
  timestamp: () => TimestampType.make({})
})

// What a generator needs to build a valid object type: free fields, plus the two definitions the key checks ask for.
const ObjectTypeSeed = S.Struct({
  record: ObjectTypeRecord,
  primaryKeyKind: PrimaryKeyKind,
  primaryKeyDefinition: PropertyDefinition,
  titleDefinition: PropertyDefinition
})

/**
 * A kind of object: its names, its declared properties, which of them identifies and which names an object,
 * and their metadata.
 *
 * **Gotchas**
 *
 * Because those checks span fields, the schema is a class with a generator
 * link (random fields would almost never agree with each other). Values are
 * therefore instances: build them with `ObjectType.make` or by decoding, not
 * as bare object literals. A key of `properties` that is not a property name
 * (the empty string) is dropped on decode instead of failing it, as in every
 * record keyed by a name.
 *
 * @invariant `primaryKey` and `titleProperty` are keys of `properties`, and the primary key's type tag is a primary key kind.
 * @category models
 * @since 0.0.0
 */
export class ObjectType extends S.Class<ObjectType, { readonly brand: unique symbol }>($I`ObjectType`)(
  ObjectTypeRecord.check(ObjectTypeKeyChecks),
  $I.annote("ObjectType", {
    toCodecArbitrary: (): SchemaAST.Link =>
      S.link<ObjectType>()(ObjectTypeSeed, {
        decode: SchemaGetter.transform(({ record, primaryKeyKind, primaryKeyDefinition, titleDefinition }) =>
          ObjectType.make({
            ...record,
            properties: pipe(
              record.properties,
              R.set(record.titleProperty, titleDefinition),
              R.set(
                record.primaryKey,
                PropertyDefinition.make({ ...primaryKeyDefinition, dataType: primaryKeyType(primaryKeyKind) })
              )
            )
          })
        ),
        encode: SchemaGetter.forbidden(() => "An object type seed is only ever generated, never encoded.")
      }),
    description:
      "A kind of object: its names, its declared properties, which of them identifies and names an object, and their metadata."
  })
) {
  /**
   * The definition of a property, looked up by API name.
   *
   * **Example** (Look up a declared and an undeclared property)
   *
   * ```ts import.meta.vitest name="Look up a declared and an undeclared property"
   * import * as Effect from "effect/Effect"
   * import * as O from "effect/Option"
   * import * as S from "effect/Schema"
   * import { PropertyApiName } from "../Identifier/index.ts"
   * import { ObjectType } from "./index.ts"
   *
   * const office = await Effect.runPromise(
   *   S.decodeUnknownEffect(ObjectType)({
   *     apiName: "Office",
   *     displayName: "Office",
   *     pluralDisplayName: "Offices",
   *     status: "ACTIVE",
   *     icon: { type: "blueprint", color: "blue", name: "office" },
   *     rid: "ri.ontology.main.object-type.office",
   *     primaryKey: "officeId",
   *     titleProperty: "officeId",
   *     properties: { officeId: { dataType: { type: "string" }, rid: "ri.ontology.main.property.office-id" } },
   *   })
   * )
   * const found = [
   *   O.isSome(ObjectType.property(office, PropertyApiName.make("officeId"))),
   *   O.isSome(ObjectType.property(office, PropertyApiName.make("capacity"))),
   * ]
   * found // => [true, false]
   * ```
   *
   * @category getters
   * @since 0.0.0
   */
  static readonly property: {
    (name: PropertyApiName): (self: ObjectType) => O.Option<PropertyDefinition>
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
   * ```ts import.meta.vitest name="Read the type of the primary key"
   * import * as Effect from "effect/Effect"
   * import * as O from "effect/Option"
   * import * as S from "effect/Schema"
   * import { ObjectType } from "./index.ts"
   *
   * const employee = await Effect.runPromise(
   *   S.decodeUnknownEffect(ObjectType)({
   *     apiName: "Employee",
   *     displayName: "Employee",
   *     pluralDisplayName: "Employees",
   *     status: "ACTIVE",
   *     icon: { type: "blueprint", color: "blue", name: "person" },
   *     rid: "ri.ontology.main.object-type.employee",
   *     primaryKey: "employeeId",
   *     titleProperty: "fullName",
   *     properties: {
   *       employeeId: { dataType: { type: "integer" }, rid: "ri.ontology.main.property.employee-id" },
   *       fullName: { dataType: { type: "string" }, rid: "ri.ontology.main.property.full-name" },
   *     },
   *   })
   * )
   * const keyType = O.getOrNull(O.map(ObjectType.primaryKeyDefinition(employee), (definition) => definition.dataType.type))
   * keyType // => "integer"
   * ```
   *
   * @category getters
   * @since 0.0.0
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
   * ```ts import.meta.vitest name="Read the type of the title"
   * import * as Effect from "effect/Effect"
   * import * as O from "effect/Option"
   * import * as S from "effect/Schema"
   * import { ObjectType } from "./index.ts"
   *
   * const employee = await Effect.runPromise(
   *   S.decodeUnknownEffect(ObjectType)({
   *     apiName: "Employee",
   *     displayName: "Employee",
   *     pluralDisplayName: "Employees",
   *     status: "ACTIVE",
   *     icon: { type: "blueprint", color: "blue", name: "person" },
   *     rid: "ri.ontology.main.object-type.employee",
   *     primaryKey: "employeeId",
   *     titleProperty: "fullName",
   *     properties: {
   *       employeeId: { dataType: { type: "integer" }, rid: "ri.ontology.main.property.employee-id" },
   *       fullName: { dataType: { type: "string" }, rid: "ri.ontology.main.property.full-name" },
   *     },
   *   })
   * )
   * const titleType = O.getOrNull(O.map(ObjectType.titleDefinition(employee), (definition) => definition.dataType.type))
   * titleType // => "string"
   * ```
   *
   * @category getters
   * @since 0.0.0
   */
  static readonly titleDefinition = (self: ObjectType): O.Option<PropertyDefinition> =>
    R.get(self.properties, self.titleProperty)
}

/**
 * Companion namespace for {@link ObjectType}.
 *
 * @category type-level
 * @since 0.0.0
 */
export declare namespace ObjectType {
  /**
   * Encoded form of {@link ObjectType}.
   *
   * @category type-level
   * @since 0.0.0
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
