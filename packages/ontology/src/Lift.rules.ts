/**
 * The lift (report 14 section 4): one decoded record becomes triples, by following the marks on its schema. The marks
 * are read with the same reader gate 5 uses.
 *
 * **Details**
 *
 * Do not break: the lift names no record, class, property or concept of its own. Every IRI it writes comes from a
 * mark on the record it is given, from the vocabulary it is given, or from the record's own values; a lift that wrote
 * a grant for every member whatever the mark said would pass a test on the real `Member` and be wrong, which is why
 * the questions' must-fail cases M6 and M7 call it with a changed mark. It types the subject and each node a path
 * creates, and nothing else: the tenant's type is the fixture's to state. A literal's text is the field's value as its
 * own schema encodes it, so an instant is written as the ISO text the wire carries, never as code formats it. It
 * writes no node of a class that stores no id (decision 135), as a record, a path's node or a link's object: an IRI
 * made from another record's id would say each such record is its own instance, which nobody decided.
 *
 * A path that ends in an attribute states nothing, an absent value included, and the record still lifts (decision
 * 155): no record identifies the person, the account or the run such a path passes through. The one exception is a
 * path whose node step is a relation another field of the same record fills (decision 161): its node is that field's
 * object, untyped here, and the literal is written on it, so `Member.organizationName` names the tenant. Where two
 * fields fill that relation, or the reused step fixes a concept, the field states nothing and the record still lifts
 * (decision 178): one ambiguous field does not stop what the rest of the record says.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import type * as SchemaAST from "effect/SchemaAST"

import { withStatics } from "@beep/schema/SchemaUtils"
import type { XsdDatatype } from "@beep/vocabulary/Model"
import { RangeTarget } from "@beep/vocabulary/Model"
import type { LiftRoute, NodeStepRead } from "@beep/vocabulary/Pointer"
import { Direction, MarkReading, fieldsOf, readKeyMark } from "@beep/vocabulary/Pointer"
import { RdfVocab } from "@beep/vocabulary/Rdf"

import { Iri, LiteralNode, Triple, link } from "./Graph.schema.ts"
import type { ProjectContext } from "./Project.rules.ts"
import { conceptIri, datatypeIri, projectFields } from "./Project.rules.ts"
import { BooleanText, misread } from "./Write.rules.ts"
import { $I } from "./internal/identity.ts"
import { Property, localOf, notationOf, propertyOf, schemaTermOf, storesNoId } from "./internal/terms.ts"

/**
 * A record whose marks the lift cannot follow.
 *
 * **Details**
 *
 * The lift cannot follow a record's marks. `field` is the field it stopped at, or none when the record itself is the
 * trouble; `reason` says what the mark or the value lacks.
 *
 * @see {@link LiftRefused.Encoded} for fields such as `_tag` and `field`
 * @category errors
 */
export class LiftRefused extends S.TaggedError<LiftRefused, { readonly brand: unique symbol }>($I.id("LiftRefused"))(
  "LiftRefused",
  {
    field: S.Option(S.String).pipe(S.annotateKey({ description: "The field the lift stopped at, if one" })),
    reason: S.String.pipe(S.annotateKey({ description: "What the mark or the value lacks, in one sentence" }))
  },
  { description: "A record whose marks the lift cannot follow." }
) {}
export declare namespace LiftRefused {
  /**
   * `LiftRefused` on the wire.
   *
   * @see {@link LiftRefused} for the schema that checks fields such as `_tag` and `field`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "LiftRefused"
    readonly field: O.Option<string>
    readonly reason: string
  }
}

/**
 * Vocabulary and tenancy context for lifting a record
 *
 * **Details**
 *
 * What the lift is given beside the record: the decoded vocabulary, the prefix its CURIEs carry, the class whose
 * instances are tenants, which decides the one field a record's IRIs take their organization from (section 4.1), and
 * the organization given beside the rows, for a record that has no such field.
 *
 * `organization` is none for a record that names its own tenant, and the lift refuses one given for it: two sources of
 * the organization could disagree. The People page's `Person` names none, since the page lists one organization's
 * members, so its caller gives it (decision 149; reversing that decision changes this field alone).
 *
 * @see {@link LiftContext.Encoded} for fields such as `vocabulary` and `prefix`
 * @category models
 */
export class LiftContext extends S.Opaque<LiftContext, { readonly brand: unique symbol }>()(
  S.Struct({
    ...projectFields,
    tenant: S.String.pipe(S.annotateKey({ description: "The class whose instances are tenants" })),
    organization: S.Option(S.String).pipe(S.annotateKey({ description: "The organization supplied beside the rows" }))
  }).pipe($I.annotate("LiftContext", { description: "Vocabulary and tenancy context for lifting a record" }))
) {}
export declare namespace LiftContext {
  /**
   * `LiftContext` on the wire.
   *
   * @see {@link LiftContext} for the schema that checks fields such as `vocabulary` and `prefix`
   * @category models
   */
  export interface Encoded {
    readonly vocabulary: ProjectContext.Encoded["vocabulary"]
    readonly prefix: string
    readonly tenant: string
    readonly organization: O.Option<string>
  }
}

/** A field of the record: its key as the schema holds it, which every lookup uses, and its name for refusals. */
type Field = {
  readonly key: PropertyKey
  readonly name: string
  readonly ast: SchemaAST.AST
  readonly mark: MarkReading
}

type Attribute = Extract<Property, { readonly kind: "Datatype" }>

type Relation = Extract<Property, { readonly kind: "Object" }>

const refused: {
  (reason: string): (field: O.Option<string>) => Effect.Effect<never, LiftRefused, never>
  (field: O.Option<string>, reason: string): Effect.Effect<never, LiftRefused, never>
} = dual(2, (field: O.Option<string>, reason: string): Effect.Effect<never, LiftRefused, never> =>
  Effect.fail(LiftRefused.make({ field, reason }))
)

const typeIri: Iri = `${RdfVocab.rdf.iri}type`

/** A value that may be one segment of an IRI's path: what the kernel's ids admit, so nothing needs escaping. */
const RecordSegment = S.String.check(S.isPattern(/^[A-Za-z0-9_-]{1,64}$/)).pipe(
  $I.annotate("RecordSegment", { description: "A record IRI path segment that needs no escaping" }),
  withStatics((schema) => ({
    is: S.is(schema)
  }))
)

/**
 * A link to another record (section 4.3): the relation's range names its class, the field's value is its id. A range
 * that is a scheme the field's schema does not point at, a class that stores no id, and a value that is no id are
 * refused.
 */
const recordLinkOf = Effect.fnUntraced(function* (input: {
  readonly context: LiftContext
  readonly organization: string
  readonly property: Relation
  readonly field: Field
  readonly value: O.Option<unknown>
}): Effect.fn.Return<Iri, LiftRefused> {
  const { context, organization, property, field, value } = input
  const { vocabulary } = context
  const at = O.some(field.name)
  if (!RangeTarget.guards.Class(property.range)) {
    return yield* refused(at, `${property.key} ranges over a scheme the field's schema does not point at`)
  }
  if (storesNoId(vocabulary, property.range.key)) {
    return yield* refused(at, `${property.key} ranges over ${property.range.key}, which stores no id to link to`)
  }
  if (O.isNone(value) || !RecordSegment.is(value.value)) {
    return yield* refused(at, "the field's value is no id")
  }
  return `${vocabulary.base}/data/${organization}/${property.range.key}/${value.value}`
})

/**
 * A concept of the scheme the field's own schema points at (section 4.1, cases (b) and (c)): the value is one of its
 * notations, and the relation's range admits it. A value that is no notation of the scheme, and a concept the range
 * does not admit, are refused.
 */
const conceptOf = Effect.fnUntraced(function* (input: {
  readonly context: LiftContext
  readonly scheme: string
  readonly property: Relation
  readonly field: Field
  readonly value: O.Option<unknown>
}): Effect.fn.Return<Iri, LiftRefused> {
  const { context, scheme, property, field, value } = input
  const { vocabulary } = context
  const at = O.some(field.name)
  const notation = value.pipe(O.filter(P.isString), O.map(notationOf(field.ast)))
  const concept = O.flatMap(notation, (code) =>
    O.flatMap(R.get(vocabulary.schemes, scheme), (term) => R.get(term.concepts, code))
  )
  if (O.isNone(concept) || O.isNone(notation)) {
    return yield* refused(at, `the field's value is no notation of ${scheme}`)
  }
  const fits = RangeTarget.match(property.range, {
    External: () => false,
    Scheme: (range) => range.key === scheme,
    Class: (range) => O.isSome(concept.value.alsoInstanceOf) && concept.value.alsoInstanceOf.value === range.key
  })
  if (!fits) {
    return yield* refused(at, `${property.key}'s range does not admit the concept ${scheme}-${notation.value}`)
  }
  return conceptIri(vocabulary, scheme, notation.value)
})

/** The object a property takes from one field's value: a concept, or a link to another record (sections 4.1, 4.3). */
const objectOf: {
  (
    organization: string,
    property: Property,
    field: Field,
    value: O.Option<unknown>
  ): (context: LiftContext) => Effect.Effect<Iri, LiftRefused>
  (
    context: LiftContext,
    organization: string,
    property: Property,
    field: Field,
    value: O.Option<unknown>
  ): Effect.Effect<Iri, LiftRefused>
} = dual(
  5,
  Effect.fnUntraced(function* (
    context: LiftContext,
    organization: string,
    property: Property,
    field: Field,
    value: O.Option<unknown>
  ): Effect.fn.Return<Iri, LiftRefused> {
    const { vocabulary } = context
    const at = O.some(field.name)
    if (Property.guards.Datatype(property)) {
      // A path that ends in an attribute is read by `attributePath`; reaching here, the attribute is a node step's.
      return yield* refused(
        at,
        `${property.key} takes a literal, which the lift writes for a field's own property only`
      )
    }
    const pointed = schemaTermOf(field.ast).pipe(
      O.flatMap(localOf(context.prefix)),
      O.filter((local) => R.has(vocabulary.schemes, local))
    )
    if (O.isNone(pointed)) {
      return yield* recordLinkOf({ context, organization, property, field, value })
    }
    return yield* conceptOf({ context, scheme: pointed.value, property, field, value })
  })
)

/**
 * A literal's text from a field's encoded value: a boolean read as its word for `xsd:boolean`, else a string. The
 * datatype is any XSD term, so only the one that reads a boolean is named.
 */
const textOf: {
  (datatype: XsdDatatype): (encoded: unknown) => O.Option<string>
  (encoded: unknown, datatype: XsdDatatype): O.Option<string>
} = dual(2, (encoded: unknown, datatype: XsdDatatype): O.Option<string> =>
  datatype === "xsd:boolean" ? BooleanText.decodeUnknownOption(encoded) : S.decodeUnknownOption(S.String)(encoded)
)

/**
 * What a field marked with an attribute states (section 4.1, case (a)): one literal of the attribute's datatype, its
 * text the field's encoded value, or nothing when the decoded value is an absent `Option`. A value its datatype does
 * not write is refused, as the writer would refuse it: a number for a string, a text for a boolean, a text that is no
 * `xsd:dateTime`.
 */
const literalsOf: {
  (
    field: Field,
    subject: Iri,
    predicate: Iri,
    value: O.Option<unknown>,
    encoded: O.Option<unknown>
  ): (property: Attribute) => Effect.Effect<ReadonlyArray<Triple>, LiftRefused>
  (
    property: Attribute,
    field: Field,
    subject: Iri,
    predicate: Iri,
    value: O.Option<unknown>,
    encoded: O.Option<unknown>
  ): Effect.Effect<ReadonlyArray<Triple>, LiftRefused>
} = dual(
  6,
  Effect.fnUntraced(function* (
    property: Attribute,
    field: Field,
    subject: Iri,
    predicate: Iri,
    value: O.Option<unknown>,
    encoded: O.Option<unknown>
  ): Effect.fn.Return<ReadonlyArray<Triple>, LiftRefused> {
    const at = O.some(field.name)
    if (O.exists(value, (decoded) => O.isOption(decoded) && O.isNone(decoded))) {
      return []
    }
    const text = O.flatMap(encoded, (written) => textOf(written, property.datatype))
    if (O.isNone(text)) {
      return yield* refused(at, `the field's value is no ${property.datatype} the lift writes`)
    }
    const datatype = datatypeIri(property.datatype)
    const problem = misread(text.value, datatype)
    if (O.isSome(problem)) {
      return yield* refused(at, `the field's value ${problem.value}`)
    }
    // A value the field's schema takes can be longer than a value of the graph holds: refused here, naming the field,
    // instead of a defect where the triple is made.
    const object = LiteralNode.makeOption({ value: text.value, datatype })
    if (O.isNone(object)) {
      return yield* refused(
        at,
        `the field's value is ${text.value.length} characters long, more than a value of the graph holds`
      )
    }
    return [Triple.make({ subject, predicate, object: object.value })]
  })
)

/**
 * The organization a record names in its one tenant field: that field's value, refused when another organization is
 * given beside the record or the value is no id.
 */
const namedTenantOf = Effect.fnUntraced(function* (input: {
  readonly context: LiftContext
  readonly tenant: Field
  readonly valueOf: (field: Field) => O.Option<unknown>
}): Effect.fn.Return<string, LiftRefused> {
  const { context, tenant, valueOf } = input
  const at = O.some(tenant.name)
  if (O.isSome(context.organization)) {
    return yield* refused(at, "the record names its tenant here, and another is given beside it")
  }
  const value = valueOf(tenant)
  return O.isSome(value) && RecordSegment.is(value.value)
    ? value.value
    : yield* refused(at, "the field's value is no id")
})

/**
 * The organization a record's IRIs take (section 4.1): its one field that names a property ranging over the tenant, or,
 * when it has none, the organization given beside the rows. A record that names its tenant and is given one too, a
 * record that names it twice, and one that names none and is given none are refused.
 */
const organizationOf: {
  (
    tenants: ReadonlyArray<Field>,
    valueOf: (field: Field) => O.Option<unknown>
  ): (context: LiftContext) => Effect.Effect<string, LiftRefused>
  (
    context: LiftContext,
    tenants: ReadonlyArray<Field>,
    valueOf: (field: Field) => O.Option<unknown>
  ): Effect.Effect<string, LiftRefused>
} = dual(
  3,
  Effect.fnUntraced(function* (
    context: LiftContext,
    tenants: ReadonlyArray<Field>,
    valueOf: (field: Field) => O.Option<unknown>
  ): Effect.fn.Return<string, LiftRefused> {
    const none = O.none<string>()
    const tenant = A.head(tenants)
    if (tenants.length > 1) {
      return yield* refused(
        none,
        `${tenants.length} fields name a property ranging over the tenant; the lift needs one`
      )
    }
    if (O.isSome(tenant)) {
      return yield* namedTenantOf({ context, tenant: tenant.value, valueOf })
    }
    if (O.isNone(context.organization)) {
      return yield* refused(
        none,
        "0 fields name a property ranging over the tenant, and none is given beside the record; the lift needs one"
      )
    }
    const given = context.organization.value
    return RecordSegment.is(given) ? given : yield* refused(none, "the organization given beside the record is no id")
  })
)

/** A CURIE of the vocabulary's prefix as its IRI, or a refusal naming it. */
const iriOf: {
  (field: O.Option<string>, curie: string): (context: LiftContext) => Effect.Effect<Iri, LiftRefused>
  (context: LiftContext, field: O.Option<string>, curie: string): Effect.Effect<Iri, LiftRefused>
} = dual(
  3,
  Effect.fnUntraced(function* (
    context: LiftContext,
    field: O.Option<string>,
    curie: string
  ): Effect.fn.Return<Iri, LiftRefused> {
    const local = localOf(context.prefix)(curie)
    if (O.isNone(local)) {
      return yield* refused(field, `${curie} does not carry the prefix ${context.prefix}`)
    }
    return `${context.vocabulary.namespace}${local.value}`
  })
)

const propertyNamed: {
  (field: O.Option<string>, curie: string): (context: LiftContext) => Effect.Effect<Property, LiftRefused>
  (context: LiftContext, field: O.Option<string>, curie: string): Effect.Effect<Property, LiftRefused>
} = dual(
  3,
  Effect.fnUntraced(function* (
    context: LiftContext,
    field: O.Option<string>,
    curie: string
  ): Effect.fn.Return<Property, LiftRefused> {
    const property = O.flatMap(localOf(context.prefix)(curie), (local) => propertyOf(context.vocabulary, local))
    if (O.isNone(property)) {
      return yield* refused(field, `${curie} is no property of the vocabulary`)
    }
    return property.value
  })
)

/** What a path reads of the record beyond its own field: the fields that name a property, and their values. */
type Siblings = {
  readonly fields: ReadonlyArray<Field>
  readonly termOf: (field: Field) => O.Option<string>
  readonly valueOf: (field: Field) => O.Option<unknown>
}

/**
 * What a path that ends in an attribute states (decisions 155 and 161): the literal on the node another field's
 * relation names, when the path's one node step is that relation, forward; nothing otherwise, whatever the node's class
 * stores. A reused step that fixes a concept states nothing, since it would state on another record's node what no
 * field states, and so does a relation two fields name, whose node is then undecided (decision 178).
 */
const attributePath: {
  (
    organization: string,
    field: Field,
    step: O.Option<NodeStepRead>,
    terminal: string,
    property: Attribute,
    value: O.Option<unknown>,
    encoded: O.Option<unknown>,
    siblings: Siblings
  ): (context: LiftContext) => Effect.Effect<ReadonlyArray<Triple>, LiftRefused>
  (
    context: LiftContext,
    organization: string,
    field: Field,
    step: O.Option<NodeStepRead>,
    terminal: string,
    property: Attribute,
    value: O.Option<unknown>,
    encoded: O.Option<unknown>,
    siblings: Siblings
  ): Effect.Effect<ReadonlyArray<Triple>, LiftRefused>
} = dual(
  9,
  Effect.fnUntraced(function* (
    context: LiftContext,
    organization: string,
    field: Field,
    step: O.Option<NodeStepRead>,
    terminal: string,
    property: Attribute,
    value: O.Option<unknown>,
    encoded: O.Option<unknown>,
    siblings: Siblings
  ): Effect.fn.Return<ReadonlyArray<Triple>, LiftRefused> {
    const at = O.some(field.name)
    if (O.isNone(step)) {
      return yield* refused(
        at,
        `${property.key} takes a literal, which the lift writes for a field's own property only`
      )
    }
    // A reverse step makes the record's own node the object: no other field fills it, so the attribute states nothing.
    const nodeIsSubject = Direction.match(step.value.direction, { Forward: () => false, Reverse: () => true })
    if (nodeIsSubject) {
      return []
    }
    const linking = step.value.property
    const key = localOf(context.prefix)(linking)
    // The path's own field is never among them: a field marked with a path names no term of its own.
    const filling = A.filter(siblings.fields, (other) =>
      O.exists(key, (local) => O.contains(siblings.termOf(other), local))
    )
    const filler = A.head(filling)
    if (O.isNone(filler)) {
      return []
    }
    // Decision 178: two fields filling the relation leave the node undecided, and a fixed concept on another field's
    // node is stated by no field; either way this field states nothing, and the rest of the record lifts.
    if (filling.length > 1 || A.isReadonlyArrayNonEmpty(step.value.fixed)) {
      return []
    }
    const relation = yield* propertyNamed(context, O.some(filler.value.name), linking)
    const node = yield* objectOf(context, organization, relation, filler.value, siblings.valueOf(filler.value))
    const predicate = yield* iriOf(context, at, terminal)
    return yield* literalsOf(property, field, node, predicate, value, encoded)
  })
)

/** The triples of one path: at most one node step, then the value step (section 4.3). */
const pathTriples: {
  (
    organization: string,
    subject: Iri,
    field: Field,
    path: LiftRoute,
    value: O.Option<unknown>,
    encoded: O.Option<unknown>,
    siblings: Siblings
  ): (context: LiftContext) => Effect.Effect<ReadonlyArray<Triple>, LiftRefused>
  (
    context: LiftContext,
    organization: string,
    subject: Iri,
    field: Field,
    path: LiftRoute,
    value: O.Option<unknown>,
    encoded: O.Option<unknown>,
    siblings: Siblings
  ): Effect.Effect<ReadonlyArray<Triple>, LiftRefused>
} = dual(
  8,
  Effect.fnUntraced(function* (
    context: LiftContext,
    organization: string,
    subject: Iri,
    field: Field,
    path: LiftRoute,
    value: O.Option<unknown>,
    encoded: O.Option<unknown>,
    siblings: Siblings
  ): Effect.fn.Return<ReadonlyArray<Triple>, LiftRefused> {
    const at = O.some(field.name)
    if (path.nodes.length > 1) {
      return yield* refused(at, "a path is at most one node step and then one value step")
    }
    const terminal = path.value.property
    const ending = yield* propertyNamed(context, at, terminal)
    const step = A.head(path.nodes)
    if (Property.guards.Datatype(ending)) {
      return yield* attributePath(context, organization, field, step, terminal, ending, value, encoded, siblings)
    }
    const routeOf = Effect.fnUntraced(function* (): Effect.fn.Return<
      { readonly from: Iri; readonly triples: ReadonlyArray<Triple> },
      LiftRefused
    > {
      if (O.isNone(step)) {
        return { from: subject, triples: [] }
      }
      const nodeStep = step.value
      if (O.exists(localOf(context.prefix)(nodeStep.node), (local) => storesNoId(context.vocabulary, local))) {
        return yield* refused(at, `${nodeStep.node} stores no id, so the lift makes no node of it from this record`)
      }
      // The node is named by the field: a name no IRI can end (a space in it) is refused here, naming the field,
      // instead of a defect where the first triple is made.
      const node = `${subject}/${field.name}`
      if (!Iri.is(node)) {
        return yield* refused(at, `the field's name cannot end the IRI of the node it makes: ${node}`)
      }
      const nodeClass = yield* iriOf(context, at, nodeStep.node)
      const linking = yield* iriOf(context, at, nodeStep.property)
      const typed = link(node, typeIri, nodeClass)
      const fixed = yield* Effect.forEach(
        nodeStep.fixed,
        Effect.fnUntraced(function* (fix): Effect.fn.Return<Triple, LiftRefused> {
          const fixing = yield* iriOf(context, at, fix.property)
          const concept = yield* iriOf(context, at, fix.concept)
          return link(node, fixing, concept)
        }),
        { concurrency: 1 }
      )
      return {
        from: node,
        triples: [
          typed,
          ...fixed,
          Direction.match(nodeStep.direction, {
            Forward: () => link(subject, linking, node),
            Reverse: () => link(node, linking, subject)
          })
        ]
      }
    })
    const route = yield* routeOf()
    const predicate = yield* iriOf(context, at, terminal)
    const object = yield* objectOf(context, organization, ending, field, value)
    return [...route.triples, link(route.from, predicate, object)]
  })
)

/**
 * The class a record's schema points at and its fields, each with the mark its key carries. A schema that is no
 * struct pointing at a class of the vocabulary, and a class that stores no id (decision 135), are refused.
 */
const recordShapeOf = Effect.fnUntraced(function* (input: {
  readonly context: LiftContext
  readonly ast: SchemaAST.AST
}): Effect.fn.Return<{ readonly own: string; readonly fields: ReadonlyArray<Field> }, LiftRefused> {
  const { context, ast } = input
  const { vocabulary } = context
  const none = O.none<string>()
  const own = schemaTermOf(ast).pipe(
    O.flatMap(localOf(context.prefix)),
    O.filter((key) => R.has(vocabulary.classes, key))
  )
  const signatures = fieldsOf(ast)
  if (O.isNone(own) || O.isNone(signatures)) {
    return yield* refused(none, "the record is no struct pointing at a class of the vocabulary")
  }
  if (storesNoId(vocabulary, own.value)) {
    return yield* refused(none, `${own.value} stores no id, so the lift makes no node of it (decision 135)`)
  }
  const fields = A.map(signatures.value, (signature): Field => ({
    key: signature.name,
    name: String(signature.name),
    ast: signature.type,
    mark: readKeyMark(signature.type)
  }))
  return { own: own.value, fields }
})

/**
 * The triples one decoded record states (section 4.2): its type, one triple for each field that names a property, and
 * what each path creates. A field that names the record's own class is its id and is in the IRI; a field that stands
 * for no term states nothing.
 *
 * **Details**
 *
 * It fails with `LiftRefused` when the record names no class or one that stores no id, when not exactly one field is
 * its id, when its tenant is not named by exactly one field or given beside it (and not both), when a field is
 * unmarked, when a mark cannot be followed, when a path's node or a link's object is of a class that stores no id, or
 * when a literal's value is not one its datatype writes. A path ending in an attribute that reuses a node two fields
 * fill, or fixes a concept on it, states nothing and is not refused (decision 178).
 * Lifting a member creates triples for its tenant, its role grant and the name of its tenant.
 *
 * @category converting
 */
export const lift: {
  /**
   * Data-last. Reading membership triples from a decoded member.
   *
   * **Example** (Reading membership triples from a decoded member)
   *
   * ```ts
   * import { lift } from "./Lift.rules.ts"
   * import { threadContext } from "./Thread.rules.ts"
   * import { Member } from "@inventory/kernel/Member"
   * import * as S from "effect/Schema"
   * import * as Effect from "effect/Effect"
   *
   * const context = await Effect.runPromise(threadContext)
   * const member = await Effect.runPromise(S.decodeEffect(Member)({
   *   id: "test_RaviWorks", name: "Ravi Example", role: "admin",
   *   organizationId: "test_ExampleWorks", organizationName: "Example Works (test)"
   * }))
   * const triples = await Effect.runPromise(lift(Member, member)(context))
   * triples.length // => 7
   * ```
   */
  <Record extends S.Top & { readonly EncodingServices: never }>(
    record: Record,
    value: Record["Type"]
  ): (context: LiftContext) => Effect.Effect<ReadonlyArray<Triple>, LiftRefused>
  /**
   * Data-first. Reading membership triples from a decoded member.
   *
   * **Example** (Reading membership triples from a decoded member)
   *
   * ```ts
   * import { lift } from "./Lift.rules.ts"
   * import { threadContext } from "./Thread.rules.ts"
   * import { Member } from "@inventory/kernel/Member"
   * import * as S from "effect/Schema"
   * import * as Effect from "effect/Effect"
   *
   * const context = await Effect.runPromise(threadContext)
   * const member = await Effect.runPromise(S.decodeEffect(Member)({
   *   id: "test_RaviWorks", name: "Ravi Example", role: "admin",
   *   organizationId: "test_ExampleWorks", organizationName: "Example Works (test)"
   * }))
   * const triples = await Effect.runPromise(lift(context, Member, member))
   * triples.length // => 7
   * ```
   */
  <Record extends S.Top & { readonly EncodingServices: never }>(
    context: LiftContext,
    record: Record,
    value: Record["Type"]
  ): Effect.Effect<ReadonlyArray<Triple>, LiftRefused>
} = dual(
  3,
  Effect.fnUntraced(function* <Record extends S.Top & { readonly EncodingServices: never }>(
    context: LiftContext,
    record: Record,
    value: Record["Type"]
  ): Effect.fn.Return<ReadonlyArray<Triple>, LiftRefused> {
    const { vocabulary } = context
    const none = O.none<string>()
    const local = localOf(context.prefix)
    const { own, fields } = yield* recordShapeOf({ context, ast: record.ast })
    // No property of the graph is named by a symbol, so a field keyed by one states nothing the lift can write. One
    // marked as standing for no term states nothing anyway, and is left to lift.
    const symbolKeyed = A.findFirst(fields, (field) => P.isSymbol(field.key) && !MarkReading.guards.NoTerm(field.mark))
    if (O.isSome(symbolKeyed)) {
      return yield* refused(
        O.some(symbolKeyed.value.name),
        "the field's key is a symbol, which names no property of the graph: give it a string key"
      )
    }
    const valueOf = (field: Field): O.Option<unknown> =>
      P.hasProperty(value, field.key) ? O.some(value[field.key]) : O.none()
    const termOf = (field: Field): O.Option<string> =>
      MarkReading.guards.Term(field.mark) ? local(field.mark.term) : O.none()
    const isId = (field: Field): boolean => O.contains(termOf(field), own)
    const isTenant = (field: Field): boolean =>
      termOf(field).pipe(
        O.flatMap((key) => propertyOf(vocabulary, key)),
        O.exists((property) => Property.rangesOverClass(property, context.tenant))
      )
    const ids = A.filter(fields, isId)
    const id = A.head(ids)
    if (ids.length !== 1 || O.isNone(id)) {
      return yield* refused(none, `${ids.length} fields name the record's class; exactly one is its id`)
    }
    const organization = yield* organizationOf(context, A.filter(fields, isTenant), valueOf)
    const identifier = valueOf(id.value)
    if (O.isNone(identifier) || !RecordSegment.is(identifier.value)) {
      return yield* refused(O.some(id.value.name), "the field's value is no id")
    }
    // The record as its schema encodes it: where a literal's text is read, so a value is written as the wire writes it.
    const encoded = yield* Effect.mapError(S.encodeUnknownEffect(record)(value), () =>
      LiftRefused.make({ field: none, reason: "the value does not encode through the record's schema" })
    )
    const encodedOf = (field: Field): O.Option<unknown> =>
      P.hasProperty(encoded, field.key) ? O.some(encoded[field.key]) : O.none()
    const subject = `${vocabulary.base}/data/${organization}/${own}/${identifier.value}`
    const typed = link(subject, typeIri, `${vocabulary.namespace}${own}`)
    const statements = yield* Effect.forEach(
      fields,
      Effect.fnUntraced(function* (field): Effect.fn.Return<ReadonlyArray<Triple>, LiftRefused> {
        const at = O.some(field.name)
        if (isId(field)) {
          return []
        }
        const unreadable = () => refused(at, "the field carries no mark the lift can follow")
        return yield* MarkReading.match(field.mark, {
          None: unreadable,
          Several: unreadable,
          Malformed: unreadable,
          NoTerm: () => Effect.succeed([]),
          Term: Effect.fnUntraced(function* ({ term }): Effect.fn.Return<ReadonlyArray<Triple>, LiftRefused> {
            const property = yield* propertyNamed(context, at, term)
            const predicate = yield* iriOf(context, at, term)
            if (Property.guards.Datatype(property)) {
              return yield* literalsOf(property, field, subject, predicate, valueOf(field), encodedOf(field))
            }
            const object = yield* objectOf(context, organization, property, field, valueOf(field))
            return [link(subject, predicate, object)]
          }),
          Path: ({ path }) =>
            pathTriples(context, organization, subject, field, path, valueOf(field), encodedOf(field), {
              fields,
              termOf,
              valueOf
            })
        })
      }),
      { concurrency: 1 }
    )
    return [typed, ...A.flatten(statements)]
  })
)
