/**
 * OWL-level ontology modeling on Effect Schema, read as one namespace (`import * as Ontology from
 * "@alchemy.run/ontology"`). What a reader must not break: each name here is the one the adapters and the examples use.
 *
 * @packageDocumentation
 */

export {
  and,
  disjointWith,
  equivalentTo,
  exactly,
  make as Class,
  max,
  min,
  not,
  oneOf,
  only,
  or,
  self,
  some,
  subClassOf,
  value
} from "./Class.ts"
export { DataRange, dataRangeOf, Facet } from "./Datatype.ts"
export { evaluate, kindsOf, Violation, ViolationRule, type Evaluation, type Facts } from "./Evaluate.ts"
export {
  Annotations,
  Characteristic,
  domainOf,
  isClass,
  isDataProperty,
  isProperty,
  rangeOf,
  toClass,
  type AggregateLike,
  type ClassExpression,
  type ClassInput,
  type IndividualOf,
  type NamedClass,
  type NamedProperty,
  type PropertyExpression
} from "./Expression.ts"
export { describe, toManchester } from "./Manchester.ts"
export { toFunctional, toTurtle, unstated } from "./Owl.ts"
export {
  asymmetric,
  compose,
  functional,
  inverse,
  inverseFunctional,
  inverseOf,
  irreflexive,
  make as Property,
  on,
  subPropertyOf,
  superPropertyOf,
  symmetric,
  transitive
} from "./Property.ts"
export { has, members, NotReadable, subjects, values } from "./Read.ts"
export { MemoryStore, NotListable, StoreError, type Store } from "./Store.ts"
export { make as Graph, readable, type Ontology, type Readable, type StoreKey, type Terms } from "./Vocabulary.ts"
