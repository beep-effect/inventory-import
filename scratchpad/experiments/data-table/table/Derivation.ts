/**
 * Named computations of properties over a known source row.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as R from "effect/Record"
import type * as S from "effect/Schema"

import { PropertyApiName } from "@beep/table-schema/Identifier"
import { DerivationName, DerivedProperty } from "@beep/table-schema/TableDefinition"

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
}

/** Constructs a computation held to its declared source, data type and presence. */
export const Derivation = {
  of: <Source, const Spec extends PropertySpec>(
    source: S.Codec<Source, unknown>,
    spec: Spec,
    reads: ReadonlyArray<Extract<keyof NoInfer<Source>, string>>,
    get: (row: NoInfer<Source>) => RowOf<{ readonly value: NoInfer<Spec> }>["value"]
  ): Derivation<Source, Spec> => ({ source, spec, reads, get })
}

type Registrations = Readonly<
  Record<
    string,
    {
      readonly source: S.Top
      readonly reads: ReadonlyArray<string>
      readonly spec: PropertySpec
      readonly get: (row: never) => unknown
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
    // The pick joins each output key to its registration once. Record iteration erases the per-key relation in
    // Properties and the contravariant Source, which is the intersection of the selected get inputs.
    const properties = R.map(selected, (entry) => entry.spec) as Properties
    const getters = R.map(selected, (entry) => entry.get) as Readonly<Record<string, (row: Source) => unknown>>
    const reads = A.dedupe(A.flatMap(named, ([, name]) => registered(name).reads)) as unknown as ReadonlyArray<
      Extract<keyof Source, string>
    >
    return {
      properties,
      reads,
      entries: A.map(named, ([property, derivation]) =>
        DerivedProperty.make({
          property: PropertyApiName.make(property),
          derivation: DerivationName.make(derivation)
        })
      ),
      row: <Row extends Source>(source: Row): Row & RowOf<Properties> =>
        ({ ...source, ...R.map(getters, (get) => get(source)) }) as Row & RowOf<Properties>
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
