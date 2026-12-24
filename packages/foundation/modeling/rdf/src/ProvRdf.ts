/**
 * Canonical core PROV-O projection between provenance bundles and RDF datasets.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Eq from "effect/Equal"
import { dual, flow, pipe } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as Match from "effect/Match"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as P from "effect/Predicate"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Base64Url from "effect/encoding/Base64Url"

import { IRI } from "@beep/iri/Iri"

import type { ObjectRef, ProvRecord as ProvRecordType } from "./Prov.schema.ts"
import {
  Activity,
  Agent,
  Association,
  Attribution,
  Derivation,
  Entity,
  Generation,
  ObjectRef as ObjectRefSchema,
  PrimarySource,
  ProvBundle,
  ProvDateTime,
  SoftwareAgent,
  Usage
} from "./Prov.schema.ts"
import type { GraphTerm, ObjectTerm, Subject } from "./Rdf.ts"
import { Dataset, DefaultGraph, Literal, NamedNode, Quad, makeDataset, serializeQuad, serializeTerm } from "./Rdf.ts"
import {
  PROV_ACTIVITY,
  PROV_ACTIVITY_PROPERTY,
  PROV_AGENT,
  PROV_AGENT_PROPERTY,
  PROV_ASSOCIATION,
  PROV_ATTRIBUTION,
  PROV_AT_TIME,
  PROV_DERIVATION,
  PROV_ENDED_AT_TIME,
  PROV_ENTITY,
  PROV_ENTITY_PROPERTY,
  PROV_GENERATED_AT_TIME,
  PROV_GENERATION,
  PROV_HAD_PLAN,
  PROV_HAD_PRIMARY_SOURCE,
  PROV_INVALIDATED_AT_TIME,
  PROV_NAMESPACE,
  PROV_PRIMARY_SOURCE,
  PROV_QUALIFIED_ASSOCIATION,
  PROV_QUALIFIED_ATTRIBUTION,
  PROV_QUALIFIED_DERIVATION,
  PROV_QUALIFIED_GENERATION,
  PROV_QUALIFIED_PRIMARY_SOURCE,
  PROV_QUALIFIED_USAGE,
  PROV_SOFTWARE_AGENT,
  PROV_STARTED_AT_TIME,
  PROV_USAGE,
  PROV_USED,
  PROV_VALUE,
  PROV_WAS_ASSOCIATED_WITH,
  PROV_WAS_ATTRIBUTED_TO,
  PROV_WAS_DERIVED_FROM,
  PROV_WAS_GENERATED_BY,
  PROV_WAS_QUOTED_FROM,
  PROV_WAS_REVISION_OF
} from "./Vocab/Prov.ts"
import { RDF_TYPE } from "./Vocab/Rdf.ts"
import { RDFS_LABEL } from "./Vocab/Rdfs.ts"
import { XSD_BOOLEAN, XSD_DATE_TIME, XSD_DOUBLE, XSD_STRING } from "./Vocab/Xsd.ts"
import { $I } from "./internal/identity.ts"

const REF_IRI_PREFIX = "urn:beep:rdf:prov:ref:"
const RECORD_IRI_PREFIX = "urn:beep:rdf:prov:record:"
const RELATION_IRI_PREFIX = "urn:beep:rdf:prov:relation:"
const defaultGraph = DefaultGraph.make({ termType: "DefaultGraph", value: "" })

/**
 * Typed failure returned when a PROV bundle cannot be projected without loss.
 *
 * **Example** (Inspect a codec failure)
 *
 * ```ts
 * import { ProvRdfCodecError } from "@beep/rdf/ProvRdf"
 *
 * const error = ProvRdfCodecError.make({ message: "Unsupported PROV record" })
 * error.message // => "Unsupported PROV record"
 * ```
 *
 * @see {@link ProvRdfCodecError.Encoded} for the `_tag` and `message` fields
 * @category errors
 */
export class ProvRdfCodecError extends S.TaggedError<ProvRdfCodecError, { readonly brand: unique symbol }>(
  $I.id("ProvRdfCodecError")
)(
  "ProvRdfCodecError",
  { message: S.String },
  {
    description: "Typed failure returned when a PROV bundle cannot be projected without loss."
  }
) {
  /**
   * Structural equivalence for `ProvRdfCodecError` values.
   *
   * **Example** (Compare two codec errors)
   *
   * ```ts
   * import { ProvRdfCodecError } from "@beep/rdf/ProvRdf"
   *
   * ProvRdfCodecError.equivalence(
   *   ProvRdfCodecError.make({ message: "a" }),
   *   ProvRdfCodecError.make({ message: "a" })
   * ) // => true
   * ```
   *
   * @category instances
   */
  static readonly equivalence = S.toEquivalence(ProvRdfCodecError)
}

export declare namespace ProvRdfCodecError {
  /**
   * Wire shape of a {@link ProvRdfCodecError}.
   *
   * @see {@link ProvRdfCodecError} for the schema that checks the `_tag` and `message` fields
   * @category models
   */
  export interface Encoded {
    readonly _tag: "ProvRdfCodecError"
    readonly message: string
  }
}

/**
 * Selects the RDF graph that owns the projected provenance quads.
 *
 * **Example** (Select a named audit graph)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { ProvRdfCodecOptions } from "@beep/rdf/ProvRdf"
 * import { makeNamedNode } from "@beep/rdf/Rdf"
 *
 * const options = ProvRdfCodecOptions.make({
 *   graph: O.some(makeNamedNode("urn:example:audit"))
 * })
 * O.isSome(options.graph) // => true
 * ```
 *
 * @see {@link ProvRdfCodecOptions.Encoded} for the `graph` field
 * @category models
 */
export class ProvRdfCodecOptions extends S.Opaque<ProvRdfCodecOptions, { readonly brand: unique symbol }>()(
  S.Struct({
    graph: S.OptionFromOptionalKey(NamedNode).pipe(S.withConstructorDefault(Effect.succeedNone))
  }).pipe(
    $I.annotate("ProvRdfCodecOptions", {
      description: "Selects the RDF graph that owns the projected provenance quads."
    })
  )
) {}

export declare namespace ProvRdfCodecOptions {
  /**
   * Wire shape of {@link ProvRdfCodecOptions}.
   *
   * @see {@link ProvRdfCodecOptions} for the schema that checks the `graph` field
   * @category models
   */
  export interface Encoded {
    readonly graph?: NamedNode.Encoded
  }
}

const codecError = (message: string): ProvRdfCodecError => ProvRdfCodecError.make({ message })

const withSelectedGraph =
  (options: O.Option<ProvRdfCodecOptions>) =>
  <A>(run: (graph: GraphTerm) => A): A =>
    options.pipe(
      O.flatMap((value) => value.graph),
      O.match({ onNone: () => run(defaultGraph), onSome: (graph) => run(graph) })
    )

const makeNamedNodeResult = (value: string): Result.Result<NamedNode, ProvRdfCodecError> =>
  pipe(
    S.decodeResult(IRI)(value),
    Result.map((iri) => NamedNode.make({ termType: "NamedNode", value: iri })),
    Result.mapError(() => codecError(`Invalid deterministic PROV IRI: ${value}`))
  )

const refNode = (ref: ObjectRef): Result.Result<NamedNode, ProvRdfCodecError> =>
  pipe(
    [REF_IRI_PREFIX, RECORD_IRI_PREFIX, RELATION_IRI_PREFIX],
    A.some((prefix) => Str.startsWith(prefix)(ref))
  )
    ? makeNamedNodeResult(`${REF_IRI_PREFIX}${Base64Url.encode(ref)}`)
    : pipe(
        makeNamedNodeResult(ref),
        Result.orElse(() => makeNamedNodeResult(`${REF_IRI_PREFIX}${Base64Url.encode(ref)}`))
      )

const recordNode = (index: number): Result.Result<NamedNode, ProvRdfCodecError> =>
  makeNamedNodeResult(`${RECORD_IRI_PREFIX}${index}`)

const relationNode = (index: number): Result.Result<NamedNode, ProvRdfCodecError> =>
  makeNamedNodeResult(`${RELATION_IRI_PREFIX}${index}`)

const typedLiteral = (options: { readonly value: string; readonly datatype: NamedNode }): Literal =>
  Literal.typed(options.value, options.datatype.value)

const makeStatement = (options: {
  readonly subject: Subject
  readonly predicate: NamedNode
  readonly object: ObjectTerm
  readonly graph: GraphTerm
}): Quad => Quad.make(options)

const optionalIdSubject = (options: {
  readonly id: O.Option<ObjectRef>
  readonly index: number
}): Result.Result<NamedNode, ProvRdfCodecError> =>
  O.match(options.id, { onNone: () => recordNode(options.index), onSome: refNode })

const links = (options: {
  readonly subject: Subject
  readonly predicate: NamedNode
  readonly refs: ReadonlyArray<ObjectRef>
  readonly graph: GraphTerm
}): Result.Result<ReadonlyArray<Quad>, ProvRdfCodecError> =>
  Result.all(
    A.map(options.refs, (ref) =>
      pipe(
        refNode(ref),
        Result.map((object) =>
          makeStatement({ subject: options.subject, predicate: options.predicate, object, graph: options.graph })
        )
      )
    )
  )

const optionalLinks = (options: {
  readonly subject: Subject
  readonly predicate: NamedNode
  readonly refs: O.Option<ReadonlyArray<ObjectRef>>
  readonly graph: GraphTerm
}): Result.Result<ReadonlyArray<Quad>, ProvRdfCodecError> =>
  O.match(options.refs, {
    onNone: () => Result.succeed(A.empty<Quad>()),
    onSome: (refs) =>
      links({
        subject: options.subject,
        predicate: options.predicate,
        refs,
        graph: options.graph
      })
  })

const optionalTimestamp = (options: {
  readonly subject: Subject
  readonly predicate: NamedNode
  readonly value: O.Option<ProvDateTime>
  readonly graph: GraphTerm
}): ReadonlyArray<Quad> =>
  pipe(
    options.value,
    O.map((instant) =>
      makeStatement({
        subject: options.subject,
        predicate: options.predicate,
        object: typedLiteral({ value: DateTime.formatIso(instant), datatype: XSD_DATE_TIME }),
        graph: options.graph
      })
    ),
    O.match({ onNone: A.empty, onSome: A.of })
  )

const encodeFiniteFromStringResult = S.encodeResult(S.FiniteFromString)

const encodeScalar = (value: string | number | boolean): Result.Result<Literal, ProvRdfCodecError> =>
  Match.type<string | number | boolean>().pipe(
    Match.when(P.isString, (text) => Result.succeed(typedLiteral({ value: text, datatype: XSD_STRING }))),
    Match.when(P.isNumber, (number) =>
      pipe(
        encodeFiniteFromStringResult(number),
        Result.map((encoded) => typedLiteral({ value: encoded, datatype: XSD_DOUBLE })),
        Result.mapError(() => codecError("Unable to encode a finite prov:value number"))
      )
    ),
    Match.orElse((boolean) =>
      Result.succeed(typedLiteral({ value: boolean ? "true" : "false", datatype: XSD_BOOLEAN }))
    )
  )(value)

const encodeTypedNode = (options: {
  readonly id: O.Option<ObjectRef>
  readonly index: number
  readonly classNode: NamedNode
  readonly graph: GraphTerm
  readonly parts: (subject: NamedNode) => Result.Result<ReadonlyArray<ReadonlyArray<Quad>>, ProvRdfCodecError>
  readonly timestamps: (subject: NamedNode) => ReadonlyArray<Quad>
}): Result.Result<ReadonlyArray<Quad>, ProvRdfCodecError> =>
  pipe(
    optionalIdSubject({ id: options.id, index: options.index }),
    Result.flatMap((subject) =>
      pipe(
        options.parts(subject),
        Result.map((parts) => [
          makeStatement({ subject, predicate: RDF_TYPE, object: options.classNode, graph: options.graph }),
          ...A.flatten(parts),
          ...options.timestamps(subject)
        ])
      )
    )
  )

const encodeEntity = (options: { readonly record: Entity; readonly index: number; readonly graph: GraphTerm }) =>
  encodeTypedNode({
    id: options.record.id,
    index: options.index,
    classNode: PROV_ENTITY,
    graph: options.graph,
    parts: (subject) =>
      Result.all([
        optionalLinks({
          subject,
          predicate: PROV_WAS_GENERATED_BY,
          refs: options.record.wasGeneratedBy,
          graph: options.graph
        }),
        optionalLinks({
          subject,
          predicate: PROV_WAS_ATTRIBUTED_TO,
          refs: options.record.wasAttributedTo,
          graph: options.graph
        }),
        optionalLinks({
          subject,
          predicate: PROV_HAD_PRIMARY_SOURCE,
          refs: options.record.hadPrimarySource,
          graph: options.graph
        }),
        optionalLinks({
          subject,
          predicate: PROV_WAS_QUOTED_FROM,
          refs: options.record.wasQuotedFrom,
          graph: options.graph
        }),
        optionalLinks({
          subject,
          predicate: PROV_WAS_REVISION_OF,
          refs: options.record.wasRevisionOf,
          graph: options.graph
        }),
        optionalLinks({
          subject,
          predicate: PROV_WAS_DERIVED_FROM,
          refs: options.record.wasDerivedFrom,
          graph: options.graph
        }),
        pipe(
          options.record.value,
          O.match({
            onNone: () => Result.succeed(A.empty<Quad>()),
            onSome: (value) =>
              pipe(
                encodeScalar(value),
                Result.map((object) => [
                  makeStatement({ subject, predicate: PROV_VALUE, object, graph: options.graph })
                ])
              )
          })
        )
      ]),
    timestamps: (subject) => [
      ...optionalTimestamp({
        subject,
        predicate: PROV_GENERATED_AT_TIME,
        value: options.record.generatedAtTime,
        graph: options.graph
      }),
      ...optionalTimestamp({
        subject,
        predicate: PROV_INVALIDATED_AT_TIME,
        value: options.record.invalidatedAtTime,
        graph: options.graph
      })
    ]
  })

const encodeActivity = (options: { readonly record: Activity; readonly index: number; readonly graph: GraphTerm }) =>
  encodeTypedNode({
    id: options.record.id,
    index: options.index,
    classNode: PROV_ACTIVITY,
    graph: options.graph,
    parts: (subject) =>
      Result.all([
        optionalLinks({ subject, predicate: PROV_USED, refs: options.record.used, graph: options.graph }),
        optionalLinks({
          subject,
          predicate: PROV_WAS_ASSOCIATED_WITH,
          refs: options.record.wasAssociatedWith,
          graph: options.graph
        })
      ]),
    timestamps: (subject) => [
      ...optionalTimestamp({
        subject,
        predicate: PROV_STARTED_AT_TIME,
        value: options.record.startedAtTime,
        graph: options.graph
      }),
      ...optionalTimestamp({
        subject,
        predicate: PROV_ENDED_AT_TIME,
        value: options.record.endedAtTime,
        graph: options.graph
      })
    ]
  })

const encodeAgent = (options: {
  readonly record: Agent | SoftwareAgent
  readonly index: number
  readonly graph: GraphTerm
}) =>
  pipe(
    optionalIdSubject({ id: options.record.id, index: options.index }),
    Result.map((subject) => [
      makeStatement({
        subject,
        predicate: RDF_TYPE,
        object: options.record.provType === "SoftwareAgent" ? PROV_SOFTWARE_AGENT : PROV_AGENT,
        graph: options.graph
      }),
      ...pipe(
        options.record.name,
        O.map((name) =>
          makeStatement({
            subject,
            predicate: RDFS_LABEL,
            object: typedLiteral({ value: name, datatype: XSD_STRING }),
            graph: options.graph
          })
        ),
        O.match({ onNone: A.empty, onSome: A.of })
      )
    ])
  )

const encodeQualified = (options: {
  readonly index: number
  readonly graph: GraphTerm
  readonly classNode: NamedNode
  readonly parent: Result.Result<NamedNode, ProvRdfCodecError>
  readonly qualifiedPredicate: NamedNode
  readonly directPredicate: NamedNode
  readonly targetPredicate: NamedNode
  readonly target: Result.Result<NamedNode, ProvRdfCodecError>
  readonly extras: O.Option<(node: NamedNode) => Result.Result<ReadonlyArray<Quad>, ProvRdfCodecError>>
}) =>
  pipe(
    Result.all({ node: relationNode(options.index), parent: options.parent, target: options.target }),
    Result.flatMap(({ node, parent, target }) =>
      pipe(
        O.match(options.extras, {
          onNone: (): Result.Result<ReadonlyArray<Quad>, ProvRdfCodecError> => Result.succeed(A.empty<Quad>()),
          onSome: (buildExtras) => buildExtras(node)
        }),
        Result.map((extraQuads) => [
          makeStatement({ subject: node, predicate: RDF_TYPE, object: options.classNode, graph: options.graph }),
          makeStatement({ subject: parent, predicate: options.qualifiedPredicate, object: node, graph: options.graph }),
          makeStatement({ subject: parent, predicate: options.directPredicate, object: target, graph: options.graph }),
          makeStatement({ subject: node, predicate: options.targetPredicate, object: target, graph: options.graph }),
          ...extraQuads
        ])
      )
    )
  )

const encodeUsage = (options: { readonly record: Usage; readonly index: number; readonly graph: GraphTerm }) =>
  encodeQualified({
    index: options.index,
    graph: options.graph,
    classNode: PROV_USAGE,
    parent: refNode(options.record.activity),
    qualifiedPredicate: PROV_QUALIFIED_USAGE,
    directPredicate: PROV_USED,
    targetPredicate: PROV_ENTITY_PROPERTY,
    target: refNode(options.record.entity),
    extras: O.some((node) =>
      Result.succeed(
        optionalTimestamp({
          subject: node,
          predicate: PROV_AT_TIME,
          value: options.record.atTime,
          graph: options.graph
        })
      )
    )
  })

const encodeGeneration = (options: {
  readonly record: Generation
  readonly index: number
  readonly graph: GraphTerm
}) =>
  encodeQualified({
    index: options.index,
    graph: options.graph,
    classNode: PROV_GENERATION,
    parent: refNode(options.record.entity),
    qualifiedPredicate: PROV_QUALIFIED_GENERATION,
    directPredicate: PROV_WAS_GENERATED_BY,
    targetPredicate: PROV_ACTIVITY_PROPERTY,
    target: refNode(options.record.activity),
    extras: O.some((node) =>
      Result.succeed(
        optionalTimestamp({
          subject: node,
          predicate: PROV_AT_TIME,
          value: options.record.atTime,
          graph: options.graph
        })
      )
    )
  })

const encodeAssociation = (options: {
  readonly record: Association
  readonly index: number
  readonly graph: GraphTerm
}) =>
  encodeQualified({
    index: options.index,
    graph: options.graph,
    classNode: PROV_ASSOCIATION,
    parent: refNode(options.record.activity),
    qualifiedPredicate: PROV_QUALIFIED_ASSOCIATION,
    directPredicate: PROV_WAS_ASSOCIATED_WITH,
    targetPredicate: PROV_AGENT_PROPERTY,
    target: refNode(options.record.agent),
    extras: O.some((node) =>
      pipe(
        options.record.hadPlan,
        O.match({
          onNone: () => Result.succeed(A.empty<Quad>()),
          onSome: (plan) => links({ subject: node, predicate: PROV_HAD_PLAN, refs: [plan], graph: options.graph })
        })
      )
    )
  })

const encodeAttribution = (options: {
  readonly record: Attribution
  readonly index: number
  readonly graph: GraphTerm
}) =>
  encodeQualified({
    index: options.index,
    graph: options.graph,
    classNode: PROV_ATTRIBUTION,
    parent: refNode(options.record.entity),
    qualifiedPredicate: PROV_QUALIFIED_ATTRIBUTION,
    directPredicate: PROV_WAS_ATTRIBUTED_TO,
    targetPredicate: PROV_AGENT_PROPERTY,
    target: refNode(options.record.agent),
    extras: O.none()
  })

const encodeDerivation = (options: {
  readonly record: Derivation
  readonly index: number
  readonly graph: GraphTerm
}) =>
  encodeQualified({
    index: options.index,
    graph: options.graph,
    classNode: PROV_DERIVATION,
    parent: refNode(options.record.generatedEntity),
    qualifiedPredicate: PROV_QUALIFIED_DERIVATION,
    directPredicate: PROV_WAS_DERIVED_FROM,
    targetPredicate: PROV_ENTITY_PROPERTY,
    target: refNode(options.record.usedEntity),
    extras: O.none()
  })

const encodePrimarySource = (options: {
  readonly record: PrimarySource
  readonly index: number
  readonly graph: GraphTerm
}) =>
  encodeQualified({
    index: options.index,
    graph: options.graph,
    classNode: PROV_PRIMARY_SOURCE,
    parent: refNode(options.record.entity),
    qualifiedPredicate: PROV_QUALIFIED_PRIMARY_SOURCE,
    directPredicate: PROV_HAD_PRIMARY_SOURCE,
    targetPredicate: PROV_ENTITY_PROPERTY,
    target: refNode(options.record.source),
    extras: O.none()
  })

type RecordEncoder = (options: {
  readonly index: number
  readonly graph: GraphTerm
}) => Result.Result<ReadonlyArray<Quad>, ProvRdfCodecError>

const encodeRecord = Match.type<ProvRecordType>().pipe(
  Match.when(
    S.is(Entity),
    (record): RecordEncoder =>
      (options) =>
        encodeEntity({ record, ...options })
  ),
  Match.when(
    S.is(Activity),
    (record): RecordEncoder =>
      (options) =>
        encodeActivity({ record, ...options })
  ),
  Match.when(
    S.is(SoftwareAgent),
    (record): RecordEncoder =>
      (options) =>
        encodeAgent({ record, ...options })
  ),
  Match.when(
    S.is(Agent),
    (record): RecordEncoder =>
      (options) =>
        encodeAgent({ record, ...options })
  ),
  Match.when(
    S.is(Usage),
    (record): RecordEncoder =>
      (options) =>
        encodeUsage({ record, ...options })
  ),
  Match.when(
    S.is(Generation),
    (record): RecordEncoder =>
      (options) =>
        encodeGeneration({ record, ...options })
  ),
  Match.when(
    S.is(Association),
    (record): RecordEncoder =>
      (options) =>
        encodeAssociation({ record, ...options })
  ),
  Match.when(
    S.is(Attribution),
    (record): RecordEncoder =>
      (options) =>
        encodeAttribution({ record, ...options })
  ),
  Match.when(
    S.is(Derivation),
    (record): RecordEncoder =>
      (options) =>
        encodeDerivation({ record, ...options })
  ),
  Match.when(
    S.is(PrimarySource),
    (record): RecordEncoder =>
      (options) =>
        encodePrimarySource({ record, ...options })
  ),
  Match.orElse((): RecordEncoder => () => Result.fail(codecError("Unsupported extension-tier PROV record")))
)

const samePredicate =
  (right: NamedNode) =>
  (left: NamedNode): boolean =>
    left.value === right.value

const ensureUniqueRecordSubjects = (
  parts: ReadonlyArray<ReadonlyArray<Quad>>
): Result.Result<ReadonlyArray<ReadonlyArray<Quad>>, ProvRdfCodecError> =>
  pipe(
    parts,
    A.map(
      flow(
        A.findFirst((value) => samePredicate(RDF_TYPE)(value.predicate)),
        O.match({
          onNone: () => Result.fail(codecError("Encoded PROV record is missing its RDF type")),
          onSome: (typeQuad) => Result.succeed(serializeTerm(typeQuad.subject))
        })
      )
    ),
    Result.all,
    Result.flatMap((keys) =>
      A.length(A.dedupe(keys)) === A.length(keys)
        ? Result.succeed(parts)
        : Result.fail(codecError("Multiple PROV records encode to the same RDF subject"))
    )
  )

const isProvBundleDataFirst = (args: IArguments): boolean => ProvBundle.is(args[0])

/**
 * Project a supported provenance bundle into deterministic PROV-O quads.
 *
 * **Details**
 *
 * Valid IRI references remain direct named nodes, while local references use
 * reversible deterministic URNs. Qualified influences also emit their PROV-O
 * direct relation shortcuts.
 *
 * **Gotchas**
 *
 * Unsupported extension records and lifecycle adjuncts return a typed failure.
 *
 * @category converting
 */
export const provBundleToDataset: {
  /**
   * Data-first: project a bundle into the default graph.
   *
   * **Example** (Project an empty bundle)
   *
   * ```ts
   * import * as Result from "effect/Result"
   * import { ProvBundle } from "@beep/rdf/Prov"
   * import { provBundleToDataset } from "@beep/rdf/ProvRdf"
   *
   * Result.isSuccess(provBundleToDataset(ProvBundle.make({ records: [] }))) // => true
   * ```
   */
  (bundle: ProvBundle): Result.Result<Dataset, ProvRdfCodecError>
  /**
   * Data-first: project a bundle into the selected graph.
   *
   * **Example** (Project into a named audit graph)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import * as Result from "effect/Result"
   * import { ProvBundle } from "@beep/rdf/Prov"
   * import { ProvRdfCodecOptions, provBundleToDataset } from "@beep/rdf/ProvRdf"
   * import { makeNamedNode } from "@beep/rdf/Rdf"
   *
   * const options = ProvRdfCodecOptions.make({ graph: O.some(makeNamedNode("urn:example:audit")) })
   * Result.isSuccess(provBundleToDataset(ProvBundle.make({ records: [] }), options)) // => true
   * ```
   */
  (bundle: ProvBundle, options: ProvRdfCodecOptions): Result.Result<Dataset, ProvRdfCodecError>
  /**
   * Data-last: options first, returning a projector over a bundle.
   *
   * **Example** (Project in a pipe)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import * as O from "effect/Option"
   * import * as Result from "effect/Result"
   * import { ProvBundle } from "@beep/rdf/Prov"
   * import { ProvRdfCodecOptions, provBundleToDataset } from "@beep/rdf/ProvRdf"
   * import { makeNamedNode } from "@beep/rdf/Rdf"
   *
   * const options = ProvRdfCodecOptions.make({ graph: O.some(makeNamedNode("urn:example:audit")) })
   * Result.isSuccess(pipe(ProvBundle.make({ records: [] }), provBundleToDataset(options))) // => true
   * ```
   */
  (options: ProvRdfCodecOptions): (bundle: ProvBundle) => Result.Result<Dataset, ProvRdfCodecError>
} = dual(
  isProvBundleDataFirst,
  (bundle: ProvBundle, options?: ProvRdfCodecOptions): Result.Result<Dataset, ProvRdfCodecError> =>
    pipe(
      bundle.lifecycle,
      O.match({
        onNone: () =>
          withSelectedGraph(O.fromUndefinedOr(options))((graph) =>
            pipe(
              bundle.records,
              A.map((record, index) => encodeRecord(record)({ index, graph })),
              Result.all,
              Result.flatMap(ensureUniqueRecordSubjects),
              Result.map((parts) => makeDataset(A.flatten(parts)))
            )
          ),
        onSome: () =>
          Result.fail(codecError("ProvBundle lifecycle adjuncts are not part of the core PROV-O RDF projection"))
      })
    )
)

const inSelectedGraph =
  (graph: GraphTerm) =>
  (value: Quad): boolean =>
    serializeTerm(value.graph) === serializeTerm(graph)

const sameTerm =
  (right: Subject | ObjectTerm) =>
  (left: Subject | ObjectTerm): boolean =>
    serializeTerm(left) === serializeTerm(right)

const byQuadLine: Order.Order<Quad> = Order.mapInput(Order.String, serializeQuad)

const objects = (options: {
  readonly quads: ReadonlyArray<Quad>
  readonly subject: Subject
  readonly predicate: NamedNode
}): ReadonlyArray<ObjectTerm> =>
  pipe(
    options.quads,
    A.filter((value) => sameTerm(options.subject)(value.subject) && samePredicate(options.predicate)(value.predicate)),
    A.map((value) => value.object)
  )

const singleValue = <Value>(options: {
  readonly values: ReadonlyArray<Value>
  readonly label: string
}): Result.Result<O.Option<Value>, ProvRdfCodecError> =>
  A.match(options.values, {
    onEmpty: () => Result.succeed(O.none()),
    onNonEmpty: (nonEmpty) =>
      A.length(nonEmpty) === 1
        ? Result.succeed(O.some(A.headNonEmpty(nonEmpty)))
        : Result.fail(codecError(`Expected at most one ${options.label}`))
  })

const singleObject = (options: {
  readonly quads: ReadonlyArray<Quad>
  readonly subject: Subject
  readonly predicate: NamedNode
  readonly label: string
}) => singleValue({ values: objects(options), label: options.label })

const parentSubjects = (options: {
  readonly quads: ReadonlyArray<Quad>
  readonly predicate: NamedNode
  readonly object: ObjectTerm
}): ReadonlyArray<Subject> =>
  pipe(
    options.quads,
    A.filter((value) => samePredicate(options.predicate)(value.predicate) && sameTerm(options.object)(value.object)),
    A.map((value) => value.subject)
  )

const decodeRefNode = (term: ObjectTerm | Subject): Result.Result<ObjectRef, ProvRdfCodecError> =>
  NamedNode.is(term)
    ? pipe(
        Str.startsWith(REF_IRI_PREFIX)(term.value)
          ? pipe(
              Str.slice(REF_IRI_PREFIX.length)(term.value),
              Base64Url.decodeString,
              Result.mapError(() => codecError(`Invalid encoded PROV object reference: ${term.value}`))
            )
          : Result.succeed(term.value),
        Result.flatMap((value) =>
          pipe(
            S.decodeResult(ObjectRefSchema)(value),
            Result.mapError(() => codecError(`Invalid PROV object reference: ${value}`))
          )
        )
      )
    : Result.fail(codecError("Expected a named node for a PROV object reference"))

const decodeOptionalId = (subject: Subject): Result.Result<O.Option<ObjectRef>, ProvRdfCodecError> =>
  NamedNode.is(subject)
    ? Str.startsWith(RECORD_IRI_PREFIX)(subject.value)
      ? Result.succeed(O.none())
      : pipe(decodeRefNode(subject), Result.map(O.some))
    : Result.fail(codecError("Expected a named-node subject for a PROV record"))

const decodeRefs: (
  values: ReadonlyArray<ObjectTerm>
) => Result.Result<O.Option<ReadonlyArray<ObjectRef>>, ProvRdfCodecError> = flow(
  A.map(decodeRefNode),
  Result.all,
  Result.map(A.dedupe),
  Result.map(A.match({ onEmpty: O.none, onNonEmpty: O.some }))
)

const decodeFiniteFromStringResult = S.decodeResult(S.FiniteFromString)

const decodePlainLiteralScalar = Match.type<Literal>().pipe(
  Match.when(
    (term) => Literal.datatypeOf(term).value === XSD_STRING.value,
    (term) => Result.succeed<string | number | boolean>(term.value)
  ),
  Match.when(
    (term) => Literal.datatypeOf(term).value === XSD_DOUBLE.value,
    (term) =>
      pipe(
        decodeFiniteFromStringResult(term.value),
        Result.mapError(() => codecError(`Invalid finite prov:value number: ${term.value}`))
      )
  ),
  Match.when(
    (term) => Literal.datatypeOf(term).value === XSD_BOOLEAN.value && term.value === "true",
    () => Result.succeed(true)
  ),
  Match.when(
    (term) => Literal.datatypeOf(term).value === XSD_BOOLEAN.value && term.value === "false",
    () => Result.succeed(false)
  ),
  Match.orElse((term) => Result.fail(codecError(`Unsupported prov:value datatype: ${Literal.datatypeOf(term).value}`)))
)

const decodeLiteralScalar = (term: Literal): Result.Result<string | number | boolean, ProvRdfCodecError> =>
  O.isNone(Literal.languageOf(term))
    ? decodePlainLiteralScalar(term)
    : Result.fail(codecError("Language-tagged prov:value literals are not supported"))

const decodeScalar = (
  value: O.Option<ObjectTerm>
): Result.Result<O.Option<string | number | boolean>, ProvRdfCodecError> =>
  O.match(value, {
    onNone: () => Result.succeed(O.none()),
    onSome: (term) =>
      Literal.is(term)
        ? pipe(decodeLiteralScalar(term), Result.map(O.some))
        : Result.fail(codecError("Expected an RDF literal for prov:value"))
  })

const decodeTimestamp = (value: O.Option<ObjectTerm>): Result.Result<O.Option<ProvDateTime>, ProvRdfCodecError> =>
  O.match(value, {
    onNone: () => Result.succeed(O.none()),
    onSome: (term) =>
      Literal.is(term) && Literal.datatypeOf(term).value === XSD_DATE_TIME.value && O.isNone(Literal.languageOf(term))
        ? pipe(
            S.decodeResult(ProvDateTime)(term.value),
            Result.map(O.some),
            Result.mapError(() => codecError(`Invalid PROV timestamp: ${term.value}`))
          )
        : Result.fail(
            codecError(
              Literal.is(term)
                ? `Expected an xsd:dateTime literal for a PROV timestamp, received ${Literal.datatypeOf(term).value}`
                : "Expected an RDF literal for a PROV timestamp"
            )
          )
  })

const requireValue = <Value>(options: {
  readonly value: O.Option<Value>
  readonly label: string
}): Result.Result<Value, ProvRdfCodecError> =>
  O.match(options.value, { onNone: () => Result.fail(codecError(`Missing ${options.label}`)), onSome: Result.succeed })

const decodeName = (options: {
  readonly quads: ReadonlyArray<Quad>
  readonly subject: Subject
}): Result.Result<O.Option<string>, ProvRdfCodecError> =>
  pipe(
    singleObject({ quads: options.quads, subject: options.subject, predicate: RDFS_LABEL, label: "rdfs:label value" }),
    Result.flatMap(
      O.match({
        onNone: () => Result.succeed(O.none()),
        onSome: (term) =>
          Literal.is(term) && Literal.datatypeOf(term).value === XSD_STRING.value && O.isNone(Literal.languageOf(term))
            ? Result.succeed(O.some(term.value))
            : Result.fail(codecError("Expected a plain xsd:string RDF literal for rdfs:label"))
      })
    )
  )

type RecordDecoder = (options: {
  readonly quads: ReadonlyArray<Quad>
  readonly subject: Subject
}) => Result.Result<ProvRecordType, ProvRdfCodecError>

const decodeEntity: RecordDecoder = ({ quads, subject }) =>
  pipe(
    Result.all({
      id: decodeOptionalId(subject),
      wasGeneratedBy: decodeRefs(objects({ quads, subject, predicate: PROV_WAS_GENERATED_BY })),
      wasAttributedTo: decodeRefs(objects({ quads, subject, predicate: PROV_WAS_ATTRIBUTED_TO })),
      hadPrimarySource: decodeRefs(objects({ quads, subject, predicate: PROV_HAD_PRIMARY_SOURCE })),
      wasQuotedFrom: decodeRefs(objects({ quads, subject, predicate: PROV_WAS_QUOTED_FROM })),
      wasRevisionOf: decodeRefs(objects({ quads, subject, predicate: PROV_WAS_REVISION_OF })),
      wasDerivedFrom: decodeRefs(objects({ quads, subject, predicate: PROV_WAS_DERIVED_FROM })),
      generatedAtTime: pipe(
        singleObject({ quads, subject, predicate: PROV_GENERATED_AT_TIME, label: "prov:generatedAtTime value" }),
        Result.flatMap(decodeTimestamp)
      ),
      invalidatedAtTime: pipe(
        singleObject({ quads, subject, predicate: PROV_INVALIDATED_AT_TIME, label: "prov:invalidatedAtTime value" }),
        Result.flatMap(decodeTimestamp)
      ),
      value: pipe(
        singleObject({ quads, subject, predicate: PROV_VALUE, label: "prov:value" }),
        Result.flatMap(decodeScalar)
      )
    }),
    Result.map((fields) => Entity.make(fields))
  )

const decodeActivity: RecordDecoder = ({ quads, subject }) =>
  pipe(
    Result.all({
      id: decodeOptionalId(subject),
      used: decodeRefs(objects({ quads, subject, predicate: PROV_USED })),
      wasAssociatedWith: decodeRefs(objects({ quads, subject, predicate: PROV_WAS_ASSOCIATED_WITH })),
      startedAtTime: pipe(
        singleObject({ quads, subject, predicate: PROV_STARTED_AT_TIME, label: "prov:startedAtTime value" }),
        Result.flatMap(decodeTimestamp)
      ),
      endedAtTime: pipe(
        singleObject({ quads, subject, predicate: PROV_ENDED_AT_TIME, label: "prov:endedAtTime value" }),
        Result.flatMap(decodeTimestamp)
      )
    }),
    Result.map((fields) => Activity.make(fields))
  )

const decodeNamedAgent =
  (
    make: (fields: { readonly id: O.Option<ObjectRef>; readonly name: O.Option<string> }) => ProvRecordType
  ): RecordDecoder =>
  ({ quads, subject }) =>
    pipe(Result.all({ id: decodeOptionalId(subject), name: decodeName({ quads, subject }) }), Result.map(make))

const decodeAgent: RecordDecoder = decodeNamedAgent((fields) => Agent.make(fields))
const decodeSoftwareAgent: RecordDecoder = decodeNamedAgent((fields) => SoftwareAgent.make(fields))

const decodeQualifiedRefs = (options: {
  readonly quads: ReadonlyArray<Quad>
  readonly node: Subject
  readonly qualified: NamedNode
  readonly direct: NamedNode
  readonly target: NamedNode
}) =>
  pipe(
    Result.all({
      parentTerm: pipe(
        singleValue({
          values: parentSubjects({ quads: options.quads, predicate: options.qualified, object: options.node }),
          label: "qualified relation parent"
        }),
        Result.flatMap((value) => requireValue({ value, label: "qualified relation parent" }))
      ),
      targetTerm: pipe(
        singleObject({
          quads: options.quads,
          subject: options.node,
          predicate: options.target,
          label: "qualified relation target"
        }),
        Result.flatMap((value) => requireValue({ value, label: "qualified relation target" }))
      )
    }),
    Result.flatMap(({ parentTerm, targetTerm }) =>
      pipe(
        objects({ quads: options.quads, subject: parentTerm, predicate: options.direct }),
        A.match({
          onEmpty: () => Result.all({ parent: decodeRefNode(parentTerm), target: decodeRefNode(targetTerm) }),
          onNonEmpty: (directTargetTerms) =>
            pipe(
              directTargetTerms,
              A.map(decodeRefNode),
              Result.all,
              Result.flatMap(() =>
                A.some(directTargetTerms, sameTerm(targetTerm))
                  ? Result.all({ parent: decodeRefNode(parentTerm), target: decodeRefNode(targetTerm) })
                  : Result.fail(codecError("Direct relation shortcuts do not contain the qualified target"))
              )
            )
        })
      )
    )
  )

const decodeTimedQualified = (options: {
  readonly quads: ReadonlyArray<Quad>
  readonly subject: Subject
  readonly qualified: NamedNode
  readonly direct: NamedNode
  readonly target: NamedNode
  readonly build: (fields: {
    readonly parent: ObjectRef
    readonly target: ObjectRef
    readonly atTime: O.Option<ProvDateTime>
  }) => ProvRecordType
}): Result.Result<ProvRecordType, ProvRdfCodecError> =>
  pipe(
    decodeQualifiedRefs({
      quads: options.quads,
      node: options.subject,
      qualified: options.qualified,
      direct: options.direct,
      target: options.target
    }),
    Result.flatMap(({ parent, target }) =>
      pipe(
        singleObject({
          quads: options.quads,
          subject: options.subject,
          predicate: PROV_AT_TIME,
          label: "prov:atTime value"
        }),
        Result.flatMap(decodeTimestamp),
        Result.map((atTime) => options.build({ parent, target, atTime }))
      )
    )
  )

const decodeUsage: RecordDecoder = ({ quads, subject }) =>
  decodeTimedQualified({
    quads,
    subject,
    qualified: PROV_QUALIFIED_USAGE,
    direct: PROV_USED,
    target: PROV_ENTITY_PROPERTY,
    build: ({ parent, target, atTime }) => Usage.make({ activity: parent, entity: target, atTime })
  })

const decodeGeneration: RecordDecoder = ({ quads, subject }) =>
  decodeTimedQualified({
    quads,
    subject,
    qualified: PROV_QUALIFIED_GENERATION,
    direct: PROV_WAS_GENERATED_BY,
    target: PROV_ACTIVITY_PROPERTY,
    build: ({ parent, target, atTime }) => Generation.make({ entity: parent, activity: target, atTime })
  })

const decodeAssociation: RecordDecoder = ({ quads, subject }) =>
  pipe(
    decodeQualifiedRefs({
      quads,
      node: subject,
      qualified: PROV_QUALIFIED_ASSOCIATION,
      direct: PROV_WAS_ASSOCIATED_WITH,
      target: PROV_AGENT_PROPERTY
    }),
    Result.flatMap(({ parent, target }) =>
      pipe(
        singleObject({ quads, subject, predicate: PROV_HAD_PLAN, label: "prov:hadPlan value" }),
        Result.flatMap(
          O.match({
            onNone: () => Result.succeed(O.none<ObjectRef>()),
            onSome: (plan) => pipe(decodeRefNode(plan), Result.map(O.some))
          })
        ),
        Result.map((hadPlan) => Association.make({ activity: parent, agent: target, hadPlan }))
      )
    )
  )

const decodeAttribution: RecordDecoder = ({ quads, subject }) =>
  pipe(
    decodeQualifiedRefs({
      quads,
      node: subject,
      qualified: PROV_QUALIFIED_ATTRIBUTION,
      direct: PROV_WAS_ATTRIBUTED_TO,
      target: PROV_AGENT_PROPERTY
    }),
    Result.map(({ parent, target }) => Attribution.make({ entity: parent, agent: target }))
  )

const decodeDerivation: RecordDecoder = ({ quads, subject }) =>
  pipe(
    decodeQualifiedRefs({
      quads,
      node: subject,
      qualified: PROV_QUALIFIED_DERIVATION,
      direct: PROV_WAS_DERIVED_FROM,
      target: PROV_ENTITY_PROPERTY
    }),
    Result.map(({ parent, target }) => Derivation.make({ generatedEntity: parent, usedEntity: target }))
  )

const decodePrimarySource: RecordDecoder = ({ quads, subject }) =>
  pipe(
    decodeQualifiedRefs({
      quads,
      node: subject,
      qualified: PROV_QUALIFIED_PRIMARY_SOURCE,
      direct: PROV_HAD_PRIMARY_SOURCE,
      target: PROV_ENTITY_PROPERTY
    }),
    Result.map(({ parent, target }) => PrimarySource.make({ entity: parent, source: target }))
  )

const decodeRecordByType = Match.type<string>().pipe(
  Match.when(
    (type) => Eq.equals(type, PROV_ENTITY.value),
    () => decodeEntity
  ),
  Match.when(
    (type) => Eq.equals(type, PROV_ACTIVITY.value),
    () => decodeActivity
  ),
  Match.when(
    (type) => Eq.equals(type, PROV_SOFTWARE_AGENT.value),
    () => decodeSoftwareAgent
  ),
  Match.when(
    (type) => Eq.equals(type, PROV_AGENT.value),
    () => decodeAgent
  ),
  Match.when(
    (type) => Eq.equals(type, PROV_USAGE.value),
    () => decodeUsage
  ),
  Match.when(
    (type) => Eq.equals(type, PROV_GENERATION.value),
    () => decodeGeneration
  ),
  Match.when(
    (type) => Eq.equals(type, PROV_ASSOCIATION.value),
    () => decodeAssociation
  ),
  Match.when(
    (type) => Eq.equals(type, PROV_ATTRIBUTION.value),
    () => decodeAttribution
  ),
  Match.when(
    (type) => Eq.equals(type, PROV_DERIVATION.value),
    () => decodeDerivation
  ),
  Match.when(
    (type) => Eq.equals(type, PROV_PRIMARY_SOURCE.value),
    () => decodePrimarySource
  ),
  Match.orElse(
    (type): RecordDecoder =>
      () =>
        Result.fail(codecError(`Unsupported PROV RDF type: ${type}`))
  )
)

const isProvType = (value: ObjectTerm): value is NamedNode =>
  NamedNode.is(value) && Str.startsWith(PROV_NAMESPACE)(value.value)

const isProvTypeQuad = (value: Quad): value is Quad & { readonly object: NamedNode } =>
  samePredicate(RDF_TYPE)(value.predicate) && isProvType(value.object)

const decodeRecord = (options: {
  readonly quads: ReadonlyArray<Quad>
  readonly typeQuad: Quad & { readonly object: NamedNode }
}): Result.Result<ProvRecordType, ProvRdfCodecError> =>
  decodeRecordByType(options.typeQuad.object.value)({ quads: options.quads, subject: options.typeQuad.subject })

const recordPredicates = HashMap.make(
  [
    PROV_ENTITY.value,
    [
      PROV_WAS_GENERATED_BY,
      PROV_WAS_ATTRIBUTED_TO,
      PROV_HAD_PRIMARY_SOURCE,
      PROV_WAS_QUOTED_FROM,
      PROV_WAS_REVISION_OF,
      PROV_WAS_DERIVED_FROM,
      PROV_GENERATED_AT_TIME,
      PROV_INVALIDATED_AT_TIME,
      PROV_VALUE
    ]
  ],
  [PROV_ACTIVITY.value, [PROV_USED, PROV_WAS_ASSOCIATED_WITH, PROV_STARTED_AT_TIME, PROV_ENDED_AT_TIME]],
  [PROV_AGENT.value, [RDFS_LABEL]],
  [PROV_SOFTWARE_AGENT.value, [RDFS_LABEL]],
  [PROV_USAGE.value, [PROV_ENTITY_PROPERTY, PROV_AT_TIME]],
  [PROV_GENERATION.value, [PROV_ACTIVITY_PROPERTY, PROV_AT_TIME]],
  [PROV_ASSOCIATION.value, [PROV_AGENT_PROPERTY, PROV_HAD_PLAN]],
  [PROV_ATTRIBUTION.value, [PROV_AGENT_PROPERTY]],
  [PROV_DERIVATION.value, [PROV_ENTITY_PROPERTY]],
  [PROV_PRIMARY_SOURCE.value, [PROV_ENTITY_PROPERTY]]
)

const relationPredicates = HashMap.make(
  [PROV_USAGE.value, { qualified: PROV_QUALIFIED_USAGE, direct: PROV_USED, target: PROV_ENTITY_PROPERTY }],
  [
    PROV_GENERATION.value,
    { qualified: PROV_QUALIFIED_GENERATION, direct: PROV_WAS_GENERATED_BY, target: PROV_ACTIVITY_PROPERTY }
  ],
  [
    PROV_ASSOCIATION.value,
    { qualified: PROV_QUALIFIED_ASSOCIATION, direct: PROV_WAS_ASSOCIATED_WITH, target: PROV_AGENT_PROPERTY }
  ],
  [
    PROV_ATTRIBUTION.value,
    { qualified: PROV_QUALIFIED_ATTRIBUTION, direct: PROV_WAS_ATTRIBUTED_TO, target: PROV_AGENT_PROPERTY }
  ],
  [
    PROV_DERIVATION.value,
    { qualified: PROV_QUALIFIED_DERIVATION, direct: PROV_WAS_DERIVED_FROM, target: PROV_ENTITY_PROPERTY }
  ],
  [
    PROV_PRIMARY_SOURCE.value,
    { qualified: PROV_QUALIFIED_PRIMARY_SOURCE, direct: PROV_HAD_PRIMARY_SOURCE, target: PROV_ENTITY_PROPERTY }
  ]
)

const relationClaims = (options: {
  readonly quads: ReadonlyArray<Quad>
  readonly node: Subject
  readonly qualified: NamedNode
  readonly direct: NamedNode
  readonly target: NamedNode
}): ReadonlyArray<Quad> => {
  const parents = parentSubjects({ quads: options.quads, predicate: options.qualified, object: options.node })
  const targets = objects({ quads: options.quads, subject: options.node, predicate: options.target })
  return A.filter(
    options.quads,
    (value) =>
      (samePredicate(options.qualified)(value.predicate) && sameTerm(options.node)(value.object)) ||
      (samePredicate(options.direct)(value.predicate) &&
        A.some(parents, sameTerm(value.subject)) &&
        A.some(targets, sameTerm(value.object)))
  )
}

const recordClaims =
  (quads: ReadonlyArray<Quad>) =>
  (typeQuad: Quad & { readonly object: NamedNode }): ReadonlyArray<Quad> => {
    const own = recordPredicates.pipe(
      HashMap.get(typeQuad.object.value),
      O.match({
        onNone: A.empty<Quad>,
        onSome: (predicates) =>
          A.filter(
            quads,
            (value) =>
              sameTerm(typeQuad.subject)(value.subject) &&
              A.some(predicates, (predicate) => samePredicate(predicate)(value.predicate))
          )
      })
    )
    const relation = relationPredicates.pipe(
      HashMap.get(typeQuad.object.value),
      O.match({
        onNone: A.empty<Quad>,
        onSome: (shape) => relationClaims({ quads, node: typeQuad.subject, ...shape })
      })
    )
    return [typeQuad, ...own, ...relation]
  }

const ensureEveryQuadClaimed = (options: {
  readonly quads: ReadonlyArray<Quad>
  readonly typeQuads: ReadonlyArray<Quad & { readonly object: NamedNode }>
}): Result.Result<void, ProvRdfCodecError> => {
  const claimed = HashSet.fromIterable(A.map(A.flatMap(options.typeQuads, recordClaims(options.quads)), serializeQuad))
  return O.match(
    A.findFirst(options.quads, (value) => !HashSet.has(claimed, serializeQuad(value))),
    {
      onNone: () => Result.void,
      onSome: (value) => Result.fail(codecError(`Quad outside every supported PROV record: ${serializeQuad(value)}`))
    }
  )
}

const ensureUniqueTypeSubjects = <TypeQuad extends Quad>(
  typeQuads: ReadonlyArray<TypeQuad>
): Result.Result<ReadonlyArray<TypeQuad>, ProvRdfCodecError> =>
  A.length(A.dedupe(A.map(typeQuads, (value) => serializeTerm(value.subject)))) === A.length(typeQuads)
    ? Result.succeed(typeQuads)
    : Result.fail(codecError("Multiple supported PROV RDF types share one subject"))

const sortedGraphQuads = (options: {
  readonly dataset: Dataset
  readonly options: O.Option<ProvRdfCodecOptions>
}): ReadonlyArray<Quad> =>
  withSelectedGraph(options.options)((graph) =>
    options.dataset.quads.pipe(A.sort(byQuadLine), A.filter(inSelectedGraph(graph)))
  )

const isDatasetDataFirst = (args: IArguments): boolean => Dataset.is(args[0])

/**
 * Reconstruct a supported provenance bundle from one RDF dataset graph.
 *
 * @category converting
 */
export const datasetToProvBundle: {
  /**
   * Data-first: decode from the default graph.
   *
   * **Example** (Decode an empty dataset)
   *
   * ```ts
   * import * as Result from "effect/Result"
   * import { datasetToProvBundle } from "@beep/rdf/ProvRdf"
   * import { makeDataset } from "@beep/rdf/Rdf"
   *
   * Result.isSuccess(datasetToProvBundle(makeDataset([]))) // => true
   * ```
   */
  (dataset: Dataset): Result.Result<ProvBundle, ProvRdfCodecError>
  /**
   * Data-first: decode from the selected graph.
   *
   * **Example** (Decode from a named audit graph)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import * as Result from "effect/Result"
   * import { ProvRdfCodecOptions, datasetToProvBundle } from "@beep/rdf/ProvRdf"
   * import { makeDataset, makeNamedNode } from "@beep/rdf/Rdf"
   *
   * const options = ProvRdfCodecOptions.make({ graph: O.some(makeNamedNode("urn:example:audit")) })
   * Result.isSuccess(datasetToProvBundle(makeDataset([]), options)) // => true
   * ```
   */
  (dataset: Dataset, options: ProvRdfCodecOptions): Result.Result<ProvBundle, ProvRdfCodecError>
  /**
   * Data-last: options first, returning a decoder over a dataset.
   *
   * **Example** (Decode in a pipe)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import * as O from "effect/Option"
   * import * as Result from "effect/Result"
   * import { ProvRdfCodecOptions, datasetToProvBundle } from "@beep/rdf/ProvRdf"
   * import { makeDataset, makeNamedNode } from "@beep/rdf/Rdf"
   *
   * const options = ProvRdfCodecOptions.make({ graph: O.some(makeNamedNode("urn:example:audit")) })
   * Result.isSuccess(pipe(makeDataset([]), datasetToProvBundle(options))) // => true
   * ```
   */
  (options: ProvRdfCodecOptions): (dataset: Dataset) => Result.Result<ProvBundle, ProvRdfCodecError>
} = dual(
  isDatasetDataFirst,
  (dataset: Dataset, options?: ProvRdfCodecOptions): Result.Result<ProvBundle, ProvRdfCodecError> => {
    const quads = sortedGraphQuads({ dataset, options: O.fromUndefinedOr(options) })
    const typeQuads = A.filter(quads, isProvTypeQuad)
    return pipe(
      typeQuads,
      ensureUniqueTypeSubjects,
      Result.flatMap(
        flow(
          A.map((typeQuad) => decodeRecord({ quads, typeQuad })),
          Result.all
        )
      ),
      Result.flatMap((records) =>
        pipe(
          ensureEveryQuadClaimed({ quads, typeQuads }),
          Result.map(() => ProvBundle.make({ records }))
        )
      )
    )
  }
)

/**
 * Select the quads of one graph that a supported PROV record reads.
 *
 * **Details**
 *
 * {@link datasetToProvBundle} refuses a quad no supported record reads, so a
 * dataset that mixes provenance with other statements is sliced first.
 *
 * @category getters
 */
export const provSlice: {
  /**
   * Data-first: slice provenance from the default graph.
   *
   * **Example** (Slice provenance out of a mixed dataset)
   *
   * ```ts
   * import * as HashSet from "effect/HashSet"
   * import { provSlice } from "@beep/rdf/ProvRdf"
   * import { makeDataset, makeLiteral, makeNamedNode, makeQuad } from "@beep/rdf/Rdf"
   * import { PROV_ENTITY } from "@beep/rdf/Vocab/Prov"
   * import { RDF_TYPE } from "@beep/rdf/Vocab/Rdf"
   *
   * const subject = makeNamedNode("https://example.test/report")
   * const mixed = makeDataset([
   *   makeQuad(subject, RDF_TYPE, PROV_ENTITY),
   *   makeQuad(subject, makeNamedNode("https://example.test/title"), makeLiteral("Report"))
   * ])
   * HashSet.size(provSlice(mixed).quads) // => 1
   * ```
   */
  (dataset: Dataset): Dataset
  /**
   * Data-first: slice provenance from the selected graph.
   *
   * **Example** (Slice from a named audit graph)
   *
   * ```ts
   * import * as HashSet from "effect/HashSet"
   * import * as O from "effect/Option"
   * import { ProvRdfCodecOptions, provSlice } from "@beep/rdf/ProvRdf"
   * import { makeDataset, makeNamedNode } from "@beep/rdf/Rdf"
   *
   * const options = ProvRdfCodecOptions.make({ graph: O.some(makeNamedNode("urn:example:audit")) })
   * HashSet.size(provSlice(makeDataset([]), options).quads) // => 0
   * ```
   */
  (dataset: Dataset, options: ProvRdfCodecOptions): Dataset
  /**
   * Data-last: options first, returning a slicer over a dataset.
   *
   * **Example** (Slice in a pipe)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import * as HashSet from "effect/HashSet"
   * import * as O from "effect/Option"
   * import { ProvRdfCodecOptions, provSlice } from "@beep/rdf/ProvRdf"
   * import { makeDataset, makeNamedNode } from "@beep/rdf/Rdf"
   *
   * const options = ProvRdfCodecOptions.make({ graph: O.some(makeNamedNode("urn:example:audit")) })
   * HashSet.size(pipe(makeDataset([]), provSlice(options)).quads) // => 0
   * ```
   */
  (options: ProvRdfCodecOptions): (dataset: Dataset) => Dataset
} = dual(isDatasetDataFirst, (dataset: Dataset, options?: ProvRdfCodecOptions): Dataset => {
  const quads = sortedGraphQuads({ dataset, options: O.fromUndefinedOr(options) })
  return makeDataset(A.flatMap(A.filter(quads, isProvTypeQuad), recordClaims(quads)))
})
