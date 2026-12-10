/**
 * Named computations of properties over a known source row.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as S from "effect/Schema"

import { PropertyApiName } from "@beep/table-schema/Identifier"
import { DerivationName, DerivedProperty } from "@beep/table-schema/TableDefinition"
import { isValue } from "@beep/table-schema/ValueBehavior"

import type { Derived } from "@inventory/data-table/Derived.rules"
import type { PropertySpec, RowOf } from "@inventory/data-table/Metadata.rules"

/**
 * One computation, with the source it reads and the table property it produces.
 *
 * @category models
 */
export interface Derivation<Source, Spec extends PropertySpec> {
  readonly source: S.Codec<Source, unknown>
  readonly spec: Spec
  readonly reads: ReadonlyArray<Extract<keyof Source, string>>
  readonly get: (row: Source) => RowOf<{ readonly value: Spec }>["value"]
  readonly project: (row: unknown) => unknown
}

const of: {
  <Source, const Spec extends PropertySpec>(
    source: S.Codec<Source, unknown>,
    spec: Spec,
    reads: ReadonlyArray<Extract<keyof NoInfer<Source>, string>>,
    get: (row: NoInfer<Source>) => RowOf<{ readonly value: NoInfer<Spec> }>["value"]
  ): Derivation<Source, Spec>
  <Source, const Spec extends PropertySpec>(
    spec: Spec,
    reads: ReadonlyArray<Extract<keyof NoInfer<Source>, string>>,
    get: (row: Source) => RowOf<{ readonly value: NoInfer<Spec> }>["value"]
  ): (source: S.Codec<Source, unknown>) => Derivation<Source, Spec>
} = dual(
  4,
  <Source, const Spec extends PropertySpec>(
    source: S.Codec<Source, unknown>,
    spec: Spec,
    reads: ReadonlyArray<Extract<keyof NoInfer<Source>, string>>,
    get: (row: NoInfer<Source>) => RowOf<{ readonly value: NoInfer<Spec> }>["value"]
  ): Derivation<Source, Spec> => ({
    source,
    spec,
    reads,
    get,
    project: (row) => {
      S.asserts(source, row)
      return get(row)
    }
  })
)

/** Constructs a computation held to its declared source, data type and presence. */
export const Derivation = { of }

type Registrations = Readonly<
  Record<
    string,
    {
      readonly source: S.Top
      readonly reads: ReadonlyArray<string>
      readonly spec: PropertySpec
      readonly get: (row: never) => unknown
      readonly project: (row: unknown) => unknown
    }
  >
>
type Names<Entries extends Registrations> = Readonly<Record<string, Extract<keyof Entries, string>>>
type Selections = Readonly<Record<string, string>>
type SourceOf<Entries extends Registrations, Pick extends Selections> = [
  Entries[Extract<Pick[keyof Pick], keyof Entries>]["get"]
] extends [(row: infer Source) => unknown]
  ? Source & object
  : never
type PropertiesOf<Entries extends Registrations, Pick extends Selections> = {
  readonly [K in keyof Pick]: Entries[Extract<Pick[K], keyof Entries>]["spec"]
}

const pick: {
  <const Entries extends Registrations, const Pick extends Names<Entries>>(
    entries: Entries,
    names: Pick
  ): Derived<SourceOf<Entries, Pick>, PropertiesOf<Entries, Pick>>
  <const Pick extends Selections>(
    names: Pick
  ): <const Entries extends Registrations>(
    entries: Entries & (Pick extends Names<Entries> ? unknown : never)
  ) => Derived<SourceOf<Entries, Pick>, PropertiesOf<Entries, Pick>>
} = dual(
  2,
  <const Entries extends Registrations, const Pick extends Names<Entries>>(
    entries: Entries,
    names: Pick
  ): Derived<SourceOf<Entries, Pick>, PropertiesOf<Entries, Pick>> => {
    type Source = SourceOf<Entries, Pick>
    type Properties = PropertiesOf<Entries, Pick>
    const registered = <Name extends keyof Entries>(name: Name): Entries[Name] => entries[name]
    const named = R.toEntries(names)
    const selected = R.map(names, registered)
    const propertiesSchema = S.declare<Properties>(
      (input): input is Properties =>
        P.isReadonlyObject(input) && A.every(named, ([key, name]) => input[key] === registered(name).spec)
    )
    const properties = R.map(selected, (entry) => entry.spec)
    S.asserts(propertiesSchema, properties)
    const definitions = R.toEntries(properties)
    const additionsSchema = S.declare<RowOf<Properties>>(
      (input): input is RowOf<Properties> =>
        P.isReadonlyObject(input) &&
        A.every(definitions, ([key, spec]) => {
          const value = input[key]
          return spec.presence === "Required"
            ? isValue[spec.dataType](value)
            : O.isOption(value) && (O.isNone(value) || isValue[spec.dataType](value.value))
        })
    )
    const reads = A.dedupe(A.flatMap(named, ([, name]) => registered(name).reads))
    return {
      properties,
      reads,
      entries: A.map(named, ([property, derivation]) =>
        DerivedProperty.make({
          property: PropertyApiName.make(property),
          derivation: DerivationName.make(derivation)
        })
      ),
      row: <Row extends Source>(source: Row): Row & RowOf<Properties> => {
        const additions = R.map(selected, (entry) => entry.project(source))
        S.asserts(additionsSchema, additions)
        return { ...source, ...additions }
      }
    }
  }
)

/**
 * Registers computations by name and picks the ones a table adds to its rows.
 *
 * @category constructors
 */
export const Derivations = {
  make: <const Entries extends Registrations>(entries: Entries): Entries => entries,
  pick
}
