/**
 * The marks a record schema carries to say which term of a vocabulary it stands for, and the reader that finds them
 * again. A mark is one of three annotation keys: `term` (a class, property or scheme pointer), `path` (a lift path)
 * and `noTerm` (why a position stands for no term). It sits in one of two stores: a schema's own annotations (a
 * record, or a union of literals pointing at a scheme), or a struct field's key annotations. The makers are typed by
 * the vocabulary a caller hands them; the reader returns what it finds as data, and a later gate compares it.
 *
 * **Details**
 *
 * Do not break: this package knows no term of any one vocabulary. Every name type is a parameter the caller supplies,
 * and the reader's names are plain CURIE text.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import type * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as SchemaAST from "effect/SchemaAST"
import * as SchemaGetter from "effect/SchemaGetter"
import * as SchemaIssue from "effect/SchemaIssue"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Tuple from "effect/Tuple"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import type { Curie, VocabShape } from "./Vocab.ts"
import { $I } from "./internal/identity.ts"

// ---------------------------------------------------------------------------------------------------------------
// The closed list of reasons a position stands for no term
// ---------------------------------------------------------------------------------------------------------------

/**
 * Why a position stands for no term, from the closed list
 *
 * **Details**
 *
 * Why a field or a schema stands for no term (decision 21): it only carries a value across the wire, holds a request's
 * own data, exists for a screen, describes a failure, or is the store's bookkeeping. A position the vocabulary will
 * place later is `Deferred` instead, with the slice that places it (decision 98).
 *
 * @see {@link NoTermReason.Encoded} for the input alternatives including `"Transport"` and `"Request"`
 * @category models
 */
export const NoTermReason = LiteralKit(["Transport", "Request", "Screen", "Error", "Bookkeeping"]).pipe(
  $I.annotate("NoTermReason", { description: "Why a position stands for no term, from the closed list" })
)
export type NoTermReason = typeof NoTermReason.Type

export declare namespace NoTermReason {
  /**
   * `NoTermReason` on the wire.
   *
   * @see {@link NoTermReason} for the schema that distinguishes the cases including `"Transport"` and `"Request"`
   * @category models
   */
  export type Encoded = "Transport" | "Request" | "Screen" | "Error" | "Bookkeeping"
}

// ---------------------------------------------------------------------------------------------------------------
// The makers. Each returns an annotation object to spread into `S.annotate`, `S.annotateKey` or `$I.annotate`
// ---------------------------------------------------------------------------------------------------------------

/**
 * A class, property or scheme pointer: the position stands for the one term it names. The marks are type aliases, not
 * interfaces, so a mark held in a constant is still assignable to Effect's annotation types, which have an index
 * signature an interface never satisfies.
 *
 * @category models
 */
export type TermMark<C extends string> = {
  readonly term: C
}

/**
 * Makes the pointer helper of one registry. The caller binds it to a registry of classes, properties or schemes, and
 * a name outside that registry is a type error.
 *
 * **Example** (Marking a book with its registered class)
 *
 * ```ts
 * import { pointerFor } from "@beep/vocabulary/Pointer"
 *
 * const classes = { lib: { iri: "https://example.org/library/", terms: ["Book"] } } as const
 * const aboutClass = pointerFor<typeof classes>()
 * aboutClass("lib:Book").term
 * // => "lib:Book"
 * ```
 *
 * @category constructors
 */
export const pointerFor =
  <const V extends VocabShape>() =>
  <const C extends Curie<V>>(term: C): TermMark<C> => ({ term })

/**
 * A concept a lift fixes on the node it makes: one more triple, the node, `property`, the concept.
 *
 * @category models
 */
export interface FixedConcept<P extends string, K extends string> extends FixedConceptRead.Encoded {
  readonly property: P
  readonly concept: K
}

/**
 * A step of a lift that makes a node of class `node`, joined to the node before it by `property`. With `reverse`, the
 * new node is the subject of that triple and the node before it the object.
 *
 * @category models
 */
export interface NodeStep<C extends string, P extends string, K extends string> extends NodeStepRead.Encoded {
  readonly property: P
  readonly node: C
  readonly fixed?: ReadonlyArray<FixedConcept<P, K>>
}

/**
 * The last step of a lift: the field's value is the object of `property` on the last node. It makes no node, so it
 * can hold no class, no direction and no fixed concept; a node step in its place is a type error.
 *
 * @category models
 */
export interface ValueStep<P extends string> extends ValueStepRead.Encoded {
  readonly property: P
  readonly node?: never
  readonly reverse?: never
  readonly fixed?: never
}

/**
 * A lift path: node steps, then one value step.
 *
 * @category models
 */
export type LiftPath<C extends string, P extends string, K extends string> = readonly [
  ...ReadonlyArray<NodeStep<C, P, K>>,
  ValueStep<P>
]

/**
 * A path mark: the field's value is reached by the lift it names.
 *
 * @category models
 */
export type PathMark<Path> = {
  readonly path: Path
}

/**
 * Makes the path helper. The caller supplies the three name types (its class, property and concept CURIEs), so a
 * path naming anything else is a type error, and this package names none of them.
 *
 * **Example** (Following a reverse loan link to its status)
 *
 * ```ts
 * import { pathFor } from "@beep/vocabulary/Pointer"
 *
 * const aboutPath = pathFor<"lib:Loan", "lib:loanOf" | "lib:loanStatus", never>()
 * const mark = aboutPath([{ property: "lib:loanOf", reverse: true, node: "lib:Loan" }, { property: "lib:loanStatus" }])
 * mark.path[0].reverse
 * // => true
 * mark.path[1].property
 * // => "lib:loanStatus"
 * ```
 *
 * @category constructors
 */
export const pathFor =
  <C extends string, P extends string, K extends string>() =>
  <const Path extends LiftPath<C, P, K>>(path: Path): PathMark<Path> => ({ path })

/**
 * A mark that says the position stands for no term, for one of the closed reasons.
 *
 * @category models
 */
export type ClosedNoTermMark = {
  readonly noTerm: Exclude<NoTermRead.Encoded, DeferredNoTermRead.Encoded>
}

/**
 * A mark that says the vocabulary will place the position in a later slice, which it names.
 *
 * @category models
 */
export type DeferredNoTermMark<Slice extends string> = {
  readonly noTerm: Extract<NoTermRead.Encoded, { readonly reason: "Deferred" }> & { readonly slice: Slice }
}

/**
 * The no-term helper: a closed reason alone, or `Deferred` with the slice that will place the position.
 *
 * @category models
 */
export interface NoTermMaker<Slice extends string> {
  (reason: NoTermReason): ClosedNoTermMark
  // One mark, written as two words: a tuple, so the helper has no second parameter to be piped into.
  (...deferred: readonly [reason: "Deferred", slice: Slice]): DeferredNoTermMark<Slice>
}

/**
 * Makes the no-term helper. The caller names the slices a position may be deferred to; any other slice, a slice
 * with a closed reason, or `Deferred` with no slice is a type error.
 *
 * **Example** (Distinguishing a screen from a deferred position)
 *
 * ```ts
 * import { noTermFor } from "@beep/vocabulary/Pointer"
 *
 * const noTerm = noTermFor<"party">()
 * noTerm("Screen").noTerm.reason
 * // => "Screen"
 * noTerm("Deferred", "party").noTerm.slice
 * // => "party"
 * ```
 *
 * @category constructors
 */
export const noTermFor = <Slice extends string>(): NoTermMaker<Slice> => {
  // The body writes what it was given and decides nothing: a call the overloads refuse, reached only past the type
  // checker, writes a mark the reader reports as malformed.
  // One value, as `NoTermMaker` writes it: `Deferred` and its slice are one mark, never a value piped into a second.
  function noTerm(reason: NoTermReason): ClosedNoTermMark
  function noTerm(...deferred: readonly [reason: "Deferred", slice: Slice]): DeferredNoTermMark<Slice>
  function noTerm(...mark: readonly [reason: NoTermRead.Encoded["reason"], ...slice: ReadonlyArray<Slice>]): {
    readonly noTerm: { readonly reason: NoTermRead.Encoded["reason"]; readonly slice?: Slice }
  } {
    const [reason, ...slice] = mark
    return O.match(A.head(slice), {
      onNone: () => ({ noTerm: { reason } }),
      onSome: (named) => ({ noTerm: { reason, slice: named } })
    })
  }
  return noTerm
}

// ---------------------------------------------------------------------------------------------------------------
// The four keys, declared to Effect's annotations
// ---------------------------------------------------------------------------------------------------------------

// The keys the makers above put on a schema, declared to Effect's annotations with the types the makers return:
// `term` (`pointerFor`), `path` (`pathFor`) and `noTerm` (`noTermFor`). A record that names its keys (the identity
// composer's `annotate` and `named`) is checked against the keys Effect knows, so a mark spread into it must be one.
// The declaration is global: `path` stays exactly a lift path, since a looser type reaches every schema's annotations.
declare module "effect/Schema" {
  namespace Annotations {
    interface Annotations {
      readonly storedForm?: boolean
      readonly fieldsOnly?: boolean
      readonly conceptNotations?: R.ReadonlyRecord<string, string>
      readonly term?: string
      readonly path?: LiftPath<string, string, string>
      readonly noTerm?: NoTermRead.Encoded
    }
  }
}

// ---------------------------------------------------------------------------------------------------------------
// What a mark holds once read: the names are plain CURIE text
// ---------------------------------------------------------------------------------------------------------------

/**
 * A CURIE a mark names, prefix:local
 *
 * **Details**
 *
 * A name as a mark writes it, `prefix:local`. The reader checks its shape only; whether the vocabulary has the term
 * is the gate's question.
 *
 * **Example** (Qualifying a term with its vocabulary prefix)
 *
 * ```ts
 * import * as S from "effect/Schema"
 * import { MarkedName } from "@beep/vocabulary/Pointer"
 *
 * const accepts = S.is(MarkedName)
 * accepts("lib:Book")
 * // => true
 * accepts("Book")
 * // => false
 * ```
 *
 * @see {@link MarkedName.Encoded} for the marked name supplied as a string
 * @category models
 */
export const MarkedName = S.String.check(
  S.isPattern(/^[A-Za-z][A-Za-z0-9_-]{0,31}:[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/)
).pipe(
  $I.annotate("MarkedName", { description: "A CURIE a mark names, prefix:local" }),
  withStatics((schema) => ({
    decodeUnknownResult: S.decodeUnknownResult(schema)
  }))
)
export type MarkedName = typeof MarkedName.Type

export declare namespace MarkedName {
  /**
   * `MarkedName` on the wire.
   *
   * @see {@link MarkedName} for the schema that checks the marked name supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * The slice that will place a deferred position
 *
 * **Details**
 *
 * The name of the slice a deferred position waits for.
 *
 * **Example** (Naming the slice that will place a position)
 *
 * ```ts
 * import * as S from "effect/Schema"
 * import { SliceName } from "@beep/vocabulary/Pointer"
 *
 * const accepts = S.is(SliceName)
 * accepts("party")
 * // => true
 * accepts("")
 * // => false
 * ```
 *
 * @see {@link SliceName.Encoded} for the slice name supplied as a string
 * @category models
 */
export const SliceName = S.Trimmed.check(S.isMinLength(1), S.isMaxLength(64)).pipe(
  $I.annotate("SliceName", { description: "The slice that will place a deferred position" })
)
export type SliceName = typeof SliceName.Type

export declare namespace SliceName {
  /**
   * `SliceName` on the wire.
   *
   * @see {@link SliceName} for the schema that checks the slice name supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * A concept a lift fixes on its node
 *
 * **Details**
 *
 * A concept fixed on a lift's node, as read.
 *
 * @see {@link FixedConceptRead.Encoded} for the `property` and `concept` fields
 * @category models
 */
export class FixedConceptRead extends S.Opaque<FixedConceptRead, { readonly brand: unique symbol }>()(
  S.Struct({
    property: MarkedName.pipe(S.annotateKey({ description: "The property joining the node to the concept" })),
    concept: MarkedName.pipe(S.annotateKey({ description: "The concept the node always has" }))
  }).pipe($I.annotate("FixedConceptRead", { description: "A concept a lift fixes on its node" }))
) {}

export declare namespace FixedConceptRead {
  /**
   * `FixedConceptRead` on the wire.
   *
   * @see {@link FixedConceptRead} for the schema that checks the `property` and `concept` fields
   * @category models
   */
  export interface Encoded {
    readonly property: MarkedName.Encoded
    readonly concept: MarkedName.Encoded
  }
}

/**
 * Whether a node step's new node is the object or the subject
 *
 * **Details**
 *
 * Which end of a node step's triple the new node is: its object (`Forward`) or its subject (`Reverse`).
 *
 * @see {@link Direction.Encoded} for the input alternatives `"Forward"` and `"Reverse"`
 * @category models
 */
export const Direction = LiteralKit(["Forward", "Reverse"]).pipe(
  $I.annotate("Direction", { description: "Whether a node step's new node is the object or the subject" })
)
export type Direction = typeof Direction.Type
export declare namespace Direction {
  /**
   * `Direction` on the wire.
   *
   * @see {@link Direction} for the schema that distinguishes the cases `"Forward"` and `"Reverse"`
   * @category models
   */
  export type Encoded = "Forward" | "Reverse"
}

// A mark writes `reverse: true` or leaves the key out; the step reads a direction, and writes `reverse` back only for
// a reverse step, so a mark encodes to the bytes it was written in.
const DirectionFromReverse = S.Literal(true).pipe(
  S.annotateKey({ description: "The new node is the triple's subject; absent, its object" }),
  S.optionalKey,
  S.decodeTo(Direction, {
    decode: SchemaGetter.transformOptional((reverse: O.Option<true>) =>
      reverse.pipe(O.match({ onNone: () => Direction.Enum.Forward, onSome: () => Direction.Enum.Reverse }), O.some)
    ),
    encode: SchemaGetter.transformOptional((direction: O.Option<Direction>) =>
      O.flatMap(direction, Direction.match({ Forward: () => O.none<true>(), Reverse: () => O.some<true>(true) }))
    )
  })
)

/**
 * A step of a lift that makes a node
 *
 * **Details**
 *
 * Without `reverse`, the {@link Direction} defaults to `Forward`. Without `fixed`, the step has no {@link FixedConceptRead}.
 *
 * @see {@link NodeStepRead.Encoded} for fields such as `property` and `node`
 * @category models
 */
export class NodeStepRead extends S.Opaque<NodeStepRead, { readonly brand: unique symbol }>()(
  S.Struct({
    property: MarkedName.pipe(S.annotateKey({ description: "The property joining the new node to the one before" })),
    node: MarkedName.pipe(S.annotateKey({ description: "The class of the new node" })),
    direction: DirectionFromReverse.pipe(
      S.annotateKey({ description: "Whether the new node is the triple's object or its subject" }),
      S.withConstructorDefault(Effect.succeed(Direction.Enum.Forward))
    ),
    // Rewrap the annotated member because Opaque rebuilds as its underlying struct.
    fixed: S.Array(
      FixedConceptRead.annotateKey({ description: "One concept fixed on the node" }).pipe(S.Opaque<FixedConceptRead>())
    ).pipe(
      S.annotateKey({ description: "The concepts the new node always has" }),
      S.withConstructorDefault(Effect.succeed([])),
      S.withDecodingDefaultTypeKey(Effect.succeed([]))
    )
  }).pipe(
    S.encodeKeys({ direction: "reverse" }),
    $I.annotate("NodeStepRead", { description: "A step of a lift that makes a node" })
  )
) {
  static readonly is = S.is(NodeStepRead)
}

export declare namespace NodeStepRead {
  /**
   * `NodeStepRead` on the wire.
   *
   * @see {@link NodeStepRead} for the schema that checks fields such as `property` and `node`
   * @category models
   */
  export interface Encoded {
    readonly property: MarkedName.Encoded
    readonly node: MarkedName.Encoded
    readonly reverse?: true
    readonly fixed?: ReadonlyArray<FixedConceptRead.Encoded>
  }
}

/**
 * The last step of a lift: the field's value
 *
 * **Details**
 *
 * The value step of a lift, as read.
 *
 * @see {@link ValueStepRead.Encoded} for the `property` field
 * @category models
 */
export class ValueStepRead extends S.Opaque<ValueStepRead, { readonly brand: unique symbol }>()(
  S.Struct({
    property: MarkedName.pipe(S.annotateKey({ description: "The property whose object is the field's value" }))
  }).pipe($I.annotate("ValueStepRead", { description: "The last step of a lift: the field's value" }))
) {}

export declare namespace ValueStepRead {
  /**
   * `ValueStepRead` on the wire.
   *
   * @see {@link ValueStepRead} for the schema that checks the `property` field
   * @category models
   */
  export interface Encoded {
    readonly property: MarkedName.Encoded
  }
}

/**
 * Node steps, then one value step
 *
 * **Details**
 *
 * A lift path as read, with zero or more node steps followed by exactly one value step. Direct decoders must pass
 * `onExcessProperty: "error"` to reject node keys on the final value step. {@link readKeyMark} and
 * {@link readSchemaMark} already apply this option.
 *
 * @see {@link LiftPathRead.Encoded} for the node steps followed by a final value step
 * @category models
 */
export const LiftPathRead = S.TupleWithRest(S.Tuple([]), [
  NodeStepRead.annotateKey({ description: "A step that makes a node" }).pipe(S.Opaque<NodeStepRead>()),
  ValueStepRead.annotateKey({ description: "The last step, which gives the field's value" }).pipe(
    S.Opaque<ValueStepRead>()
  )
]).pipe(
  $I.annotate("LiftPathRead", { description: "Node steps, then one value step" }),
  withStatics((schema) => ({
    decodeUnknownEffect: S.decodeUnknownEffect(schema)
  }))
)
export type LiftPathRead = typeof LiftPathRead.Type

export declare namespace LiftPathRead {
  /**
   * `LiftPathRead` on the wire.
   *
   * @see {@link LiftPathRead} for the schema that checks the node steps followed by a final value step
   * @category models
   */
  export type Encoded = readonly [...ReadonlyArray<NodeStepRead.Encoded>, ValueStepRead.Encoded]
}

/**
 * A lift's node steps and its value step
 *
 * **Details**
 *
 * A lift path read whole: its node steps, then the one value step that gives the field's value.
 *
 * @see {@link LiftRoute.Encoded} for the `nodes` and `value` fields
 * @category models
 */
export class LiftRoute extends S.Opaque<LiftRoute, { readonly brand: unique symbol }>()(
  S.Struct({
    nodes: S.Array(
      NodeStepRead.annotateKey({ description: "A step that makes a node" }).pipe(S.Opaque<NodeStepRead>())
    ).pipe(S.annotateKey({ description: "The node steps, in the order the path takes them" })),
    value: ValueStepRead.annotateKey({ description: "The last step, which gives the field's value" }).pipe(
      S.Opaque<ValueStepRead>()
    )
  }).pipe($I.annotate("LiftRoute", { description: "A lift's node steps and its value step" }))
) {}

export declare namespace LiftRoute {
  /**
   * `LiftRoute` before the path is split.
   *
   * @see {@link LiftRoute} for the schema that checks the `nodes` and `value` fields
   * @category models
   */
  export interface Encoded {
    readonly nodes: ReadonlyArray<NodeStepRead.Encoded>
    readonly value: ValueStepRead.Encoded
  }
}

/**
 * A lift path read as its node steps and its value step
 *
 * **Details**
 *
 * A lift path as a mark writes it, decoded into a {@link LiftRoute}. The tuple has decoded each step, so
 * every step before the last is a node step; the last is rebuilt as the value step it decoded as. Direct decoders
 * pass `onExcessProperty: "error"`, as for {@link LiftPathRead}.
 *
 * @see {@link LiftRouteFromPath.Encoded} for the `LiftPathRead.Encoded` input for LiftRouteFromPath
 * @category models
 */
export const LiftRouteFromPath = LiftPathRead.pipe(
  S.decodeTo(
    S.toType(LiftRoute),
    SchemaTransformation.transformEffect({
      decode: (path: LiftPathRead) =>
        O.match(A.last(path), {
          onNone: () =>
            Effect.fail(new SchemaIssue.InvalidValue({ message: "a lift path ends in one value step" }, path)),
          onSome: (last) =>
            Effect.succeed(
              LiftRoute.make({
                nodes: A.filter(A.dropRight(path, 1), NodeStepRead.is),
                value: ValueStepRead.make({ property: last.property })
              })
            )
        }),
      encode: (route: LiftRoute) => Effect.succeed<LiftPathRead>([...route.nodes, route.value])
    })
  ),
  $I.annotate("LiftRouteFromPath", { description: "A lift path read as its node steps and its value step" }),
  withStatics((schema) => ({
    decodeUnknownResult: S.decodeUnknownResult(schema)
  }))
)
export type LiftRouteFromPath = typeof LiftRouteFromPath.Type
export declare namespace LiftRouteFromPath {
  /**
   * `LiftRouteFromPath` on the wire.
   *
   * @see {@link LiftRouteFromPath} for the schema that checks the `LiftPathRead.Encoded` input for LiftRouteFromPath
   * @category models
   */
  export type Encoded = LiftPathRead.Encoded
}

// The reasons of the closed list, and `Deferred`. The list is written once; a reason added to it still needs its
// class in `NoTermRead` below, and until it has one the test that decodes every reason fails.
const NoTermKind = LiteralKit([...NoTermReason.literals, "Deferred"])

/**
 * No term: the position only carries a value across the wire
 *
 * **Details**
 *
 * A no-term mark, as read: the position only carries a value across the wire.
 *
 * @see {@link TransportNoTermRead.Encoded} for the `reason` field
 * @category models
 */
export class TransportNoTermRead extends S.Opaque<TransportNoTermRead, { readonly brand: unique symbol }>()(
  S.Struct({ reason: S.tag("Transport") }).pipe(
    $I.annotate("TransportNoTermRead", {
      description: "No term: the position only carries a value across the wire"
    })
  )
) {}

export declare namespace TransportNoTermRead {
  /**
   * `TransportNoTermRead` on the wire.
   *
   * @see {@link TransportNoTermRead} for the schema that checks the `reason` field
   * @category models
   */
  export interface Encoded {
    readonly reason: "Transport"
  }
}

/**
 * No term: the position holds a request's own data
 *
 * **Details**
 *
 * A no-term mark, as read: the position holds a request's own data.
 *
 * @see {@link RequestNoTermRead.Encoded} for the `reason` field
 * @category models
 */
export class RequestNoTermRead extends S.Opaque<RequestNoTermRead, { readonly brand: unique symbol }>()(
  S.Struct({ reason: S.tag("Request") }).pipe(
    $I.annotate("RequestNoTermRead", { description: "No term: the position holds a request's own data" })
  )
) {}

export declare namespace RequestNoTermRead {
  /**
   * `RequestNoTermRead` on the wire.
   *
   * @see {@link RequestNoTermRead} for the schema that checks the `reason` field
   * @category models
   */
  export interface Encoded {
    readonly reason: "Request"
  }
}

/**
 * No term: the position exists for a screen
 *
 * **Details**
 *
 * A no-term mark, as read: the position exists for a screen.
 *
 * @see {@link ScreenNoTermRead.Encoded} for the `reason` field
 * @category models
 */
export class ScreenNoTermRead extends S.Opaque<ScreenNoTermRead, { readonly brand: unique symbol }>()(
  S.Struct({ reason: S.tag("Screen") }).pipe(
    $I.annotate("ScreenNoTermRead", { description: "No term: the position exists for a screen" })
  )
) {}

export declare namespace ScreenNoTermRead {
  /**
   * `ScreenNoTermRead` on the wire.
   *
   * @see {@link ScreenNoTermRead} for the schema that checks the `reason` field
   * @category models
   */
  export interface Encoded {
    readonly reason: "Screen"
  }
}

/**
 * No term: the position describes a failure
 *
 * **Details**
 *
 * A no-term mark, as read: the position describes a failure.
 *
 * @see {@link ErrorNoTermRead.Encoded} for the `reason` field
 * @category models
 */
export class ErrorNoTermRead extends S.Opaque<ErrorNoTermRead, { readonly brand: unique symbol }>()(
  S.Struct({ reason: S.tag("Error") }).pipe(
    $I.annotate("ErrorNoTermRead", { description: "No term: the position describes a failure" })
  )
) {}

export declare namespace ErrorNoTermRead {
  /**
   * `ErrorNoTermRead` on the wire.
   *
   * @see {@link ErrorNoTermRead} for the schema that checks the `reason` field
   * @category models
   */
  export interface Encoded {
    readonly reason: "Error"
  }
}

/**
 * No term: the position is the store's bookkeeping
 *
 * **Details**
 *
 * A no-term mark, as read: the position is the store's bookkeeping.
 *
 * @see {@link BookkeepingNoTermRead.Encoded} for the `reason` field
 * @category models
 */
export class BookkeepingNoTermRead extends S.Opaque<BookkeepingNoTermRead, { readonly brand: unique symbol }>()(
  S.Struct({ reason: S.tag("Bookkeeping") }).pipe(
    $I.annotate("BookkeepingNoTermRead", { description: "No term: the position is the store's bookkeeping" })
  )
) {}

export declare namespace BookkeepingNoTermRead {
  /**
   * `BookkeepingNoTermRead` on the wire.
   *
   * @see {@link BookkeepingNoTermRead} for the schema that checks the `reason` field
   * @category models
   */
  export interface Encoded {
    readonly reason: "Bookkeeping"
  }
}

/**
 * No term yet: a later slice places it
 *
 * **Details**
 *
 * A deferred no-term mark, as read: the slice that will place the position.
 *
 * @see {@link DeferredNoTermRead.Encoded} for the `reason` and `slice` fields
 * @category models
 */
export class DeferredNoTermRead extends S.Opaque<DeferredNoTermRead, { readonly brand: unique symbol }>()(
  S.Struct({
    reason: S.tag("Deferred"),
    slice: SliceName.pipe(S.annotateKey({ description: "The slice that will place the position" }))
  }).pipe($I.annotate("DeferredNoTermRead", { description: "No term yet: a later slice places it" }))
) {}

export declare namespace DeferredNoTermRead {
  /**
   * `DeferredNoTermRead` on the wire.
   *
   * @see {@link DeferredNoTermRead} for the schema that checks the `reason` and `slice` fields
   * @category models
   */
  export interface Encoded {
    readonly reason: "Deferred"
    readonly slice: SliceName.Encoded
  }
}

/**
 * Why a position stands for no term
 *
 * **Details**
 *
 * A no-term mark as read, with five closed reasons and a deferred reason that carries a slice. Direct decoders must
 * pass `onExcessProperty: "error"` to reject a slice on a closed reason. {@link readKeyMark} and
 * {@link readSchemaMark} already apply this option.
 *
 * @see {@link NoTermRead.Encoded} for the input alternatives including `TransportNoTermRead.Encoded` and `RequestNoTermRead.Encoded`
 * @category models
 */
export const NoTermRead = NoTermKind.mapMembers(() =>
  Tuple.make(
    TransportNoTermRead,
    RequestNoTermRead,
    ScreenNoTermRead,
    ErrorNoTermRead,
    BookkeepingNoTermRead,
    DeferredNoTermRead
  )
).pipe(
  S.toTaggedUnion("reason"),
  $I.annotate("NoTermRead", { description: "Why a position stands for no term" }),
  withStatics((schema) => ({
    decodeUnknownEffect: S.decodeUnknownEffect(schema),
    decodeUnknownResult: S.decodeUnknownResult(schema),
    is: S.is(schema)
  }))
)
export type NoTermRead = typeof NoTermRead.Type

export declare namespace NoTermRead {
  /**
   * `NoTermRead` on the wire.
   *
   * @see {@link NoTermRead} for the schema that distinguishes the cases including `TransportNoTermRead.Encoded` and `RequestNoTermRead.Encoded`
   * @category models
   */
  export type Encoded =
    | TransportNoTermRead.Encoded
    | RequestNoTermRead.Encoded
    | ScreenNoTermRead.Encoded
    | ErrorNoTermRead.Encoded
    | BookkeepingNoTermRead.Encoded
    | DeferredNoTermRead.Encoded
}

/**
 * The annotation key a mark is written under
 *
 * **Details**
 *
 * The three annotation keys a mark is written under.
 *
 * @see {@link MarkKey.Encoded} for the input alternatives including `"term"` and `"path"`
 * @category models
 */
// literal-case: the annotation keys a mark is written under ({ term }, { path }, { noTerm }), which it must equal
export const MarkKey = LiteralKit(["term", "path", "noTerm"]).pipe(
  $I.annotate("MarkKey", { description: "The annotation key a mark is written under" })
)
export type MarkKey = typeof MarkKey.Type

export declare namespace MarkKey {
  /**
   * The annotation property name stored on a schema or field.
   *
   * @see {@link MarkKey} for the schema that distinguishes the cases including `"term"` and `"path"`
   * @category models
   */
  // literal-case: the annotation keys a mark is written under, which it must equal
  export type Encoded = "term" | "path" | "noTerm"
}

// ---------------------------------------------------------------------------------------------------------------
// What the reader reports for one position
// ---------------------------------------------------------------------------------------------------------------

const ReadingKind = LiteralKit(["None", "Term", "Path", "NoTerm", "Several", "Malformed"])

/**
 * A position with no mark
 *
 * **Details**
 *
 * The position carries none of the three keys defined by {@link MarkKey}.
 *
 * @see {@link Unmarked.Encoded} for the `kind` field
 * @category models
 */
export class Unmarked extends S.Opaque<Unmarked, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag("None") }).pipe($I.annotate("Unmarked", { description: "A position with no mark" }))
) {}

export declare namespace Unmarked {
  /**
   * `Unmarked` on the wire.
   *
   * @see {@link Unmarked} for the schema that checks the `kind` field
   * @category models
   */
  export interface Encoded {
    readonly kind: "None"
  }
}

/**
 * A position that points at one term
 *
 * **Details**
 *
 * The position points at one term: a class, a property or a scheme; which one is the gate's to say.
 *
 * @see {@link TermReading.Encoded} for the `kind` and `term` fields
 * @category models
 */
export class TermReading extends S.Opaque<TermReading, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("Term"),
    term: MarkedName.pipe(S.annotateKey({ description: "The term the position points at" }))
  }).pipe($I.annotate("TermReading", { description: "A position that points at one term" }))
) {}

export declare namespace TermReading {
  /**
   * `TermReading` on the wire.
   *
   * @see {@link TermReading} for the schema that checks the `kind` and `term` fields
   * @category models
   */
  export interface Encoded {
    readonly kind: "Term"
    readonly term: MarkedName.Encoded
  }
}

/**
 * A position reached by a lift
 *
 * **Details**
 *
 * The position's value is reached by a lift.
 *
 * @see {@link PathReading.Encoded} for the `kind` and `path` fields
 * @category models
 */
export class PathReading extends S.Opaque<PathReading, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("Path"),
    path: LiftRouteFromPath.pipe(S.annotateKey({ description: "The lift, node steps then one value step" }))
  }).pipe($I.annotate("PathReading", { description: "A position reached by a lift" }))
) {}

export declare namespace PathReading {
  /**
   * `PathReading` on the wire.
   *
   * @see {@link PathReading} for the schema that checks the `kind` and `path` fields
   * @category models
   */
  export interface Encoded {
    readonly kind: "Path"
    readonly path: LiftPathRead.Encoded
  }
}

/**
 * A position that stands for no term
 *
 * **Details**
 *
 * The position stands for no term, and why.
 *
 * @see {@link NoTermReading.Encoded} for the `kind` and `noTerm` fields
 * @category models
 */
export class NoTermReading extends S.Opaque<NoTermReading, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("NoTerm"),
    noTerm: NoTermRead.pipe(S.annotateKey({ description: "The reason, and the slice when deferred" }))
  }).pipe($I.annotate("NoTermReading", { description: "A position that stands for no term" }))
) {}

export declare namespace NoTermReading {
  /**
   * `NoTermReading` on the wire.
   *
   * @see {@link NoTermReading} for the schema that checks the `kind` and `noTerm` fields
   * @category models
   */
  export interface Encoded {
    readonly kind: "NoTerm"
    readonly noTerm: NoTermRead.Encoded
  }
}

// Each key after the first comes later in `MarkKey`'s order than the one before it: the order the reader finds them in.
const inMarkKeyOrder = (keys: ReadonlyArray<MarkKey>): boolean => {
  const ordered = A.filter(MarkKey.literals, (literal) => A.contains(keys, literal))
  return ordered.length === keys.length && A.every(A.zip(ordered, keys), ([wanted, found]) => wanted === found)
}

/**
 * A position with more than one mark
 *
 * **Details**
 *
 * The position carries more than one of the three keys, which a mark never does.
 *
 * @see {@link SeveralMarks.Encoded} for the `kind` and `keys` fields
 * @category models
 */
export class SeveralMarks extends S.Opaque<SeveralMarks, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("Several"),
    keys: S.Array(MarkKey.annotateKey({ description: "One annotation key found at the position" })).pipe(
      S.check(
        S.isMinLength(2),
        S.isUnique(),
        S.makeFilter(inMarkKeyOrder, { expected: "keys in the order term, path, noTerm, each once" })
      ),
      S.annotateKey({ description: "The keys found together, in the order term, path, noTerm" })
    )
  }).pipe($I.annotate("SeveralMarks", { description: "A position with more than one mark" }))
) {
  static readonly is = S.is(SeveralMarks)
}

export declare namespace SeveralMarks {
  /**
   * `SeveralMarks` on the wire.
   *
   * @see {@link SeveralMarks} for the schema that checks the `kind` and `keys` fields
   * @category models
   */
  export interface Encoded {
    readonly kind: "Several"
    readonly keys: ReadonlyArray<MarkKey.Encoded>
  }
}

/**
 * A position whose one mark is not well formed
 *
 * **Details**
 *
 * The position carries one key whose value is not a mark: a name of the wrong shape, a broken path, a bad reason.
 *
 * @see {@link MalformedMark.Encoded} for fields such as `kind` and `key`
 * @category models
 */
export class MalformedMark extends S.Opaque<MalformedMark, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("Malformed"),
    key: MarkKey.pipe(S.annotateKey({ description: "The key whose value is not a mark" })),
    message: S.String.pipe(S.annotateKey({ description: "What the value lacks, as the decoder says it" }))
  }).pipe($I.annotate("MalformedMark", { description: "A position whose one mark is not well formed" }))
) {}

export declare namespace MalformedMark {
  /**
   * `MalformedMark` on the wire.
   *
   * @see {@link MalformedMark} for the schema that checks fields such as `kind` and `key`
   * @category models
   */
  export interface Encoded {
    readonly kind: "Malformed"
    readonly key: MarkKey.Encoded
    readonly message: string
  }
}

/**
 * What one position is marked with
 *
 * **Details**
 *
 * What the reader found at one position.
 *
 * @see {@link MarkReading.Encoded} for the input alternatives including `Unmarked.Encoded` and `TermReading.Encoded`
 * @category models
 */
export const MarkReading = ReadingKind.mapMembers(() =>
  Tuple.make(Unmarked, TermReading, PathReading, NoTermReading, SeveralMarks, MalformedMark)
).pipe(
  S.toTaggedUnion("kind"),
  $I.annotate("MarkReading", { description: "What one position is marked with" }),
  withStatics((schema) => ({
    equivalence: S.toEquivalence(schema)
  }))
)
export type MarkReading = typeof MarkReading.Type

export declare namespace MarkReading {
  /**
   * `MarkReading` on the wire.
   *
   * @see {@link MarkReading} for the schema that distinguishes the cases including `Unmarked.Encoded` and `TermReading.Encoded`
   * @category models
   */
  export type Encoded =
    | Unmarked.Encoded
    | TermReading.Encoded
    | PathReading.Encoded
    | NoTermReading.Encoded
    | SeveralMarks.Encoded
    | MalformedMark.Encoded
}

/**
 * A field and its mark
 *
 * **Details**
 *
 * One field of a record and the mark in its key annotations.
 *
 * @see {@link FieldMark.Encoded} for the `name` and `mark` fields
 * @category models
 */
export class FieldMark extends S.Opaque<FieldMark, { readonly brand: unique symbol }>()(
  S.Struct({
    name: S.String.pipe(S.annotateKey({ description: "The field's name in the struct" })),
    mark: MarkReading.pipe(S.annotateKey({ description: "The mark in the field's key annotations" }))
  }).pipe($I.annotate("FieldMark", { description: "A field and its mark" }))
) {}

export declare namespace FieldMark {
  /**
   * `FieldMark` on the wire.
   *
   * @see {@link FieldMark} for the schema that checks the `name` and `mark` fields
   * @category models
   */
  export interface Encoded {
    readonly name: string
    readonly mark: MarkReading.Encoded
  }
}

/**
 * A schema's mark and its fields' marks
 *
 * **Details**
 *
 * The marks of one schema: its own (from its schema annotations) and, when it is a struct or a class over one, each
 * field's (from the field's key annotations), in declaration order. A schema with no fields, a union of literals
 * say, has none.
 *
 * @see {@link SchemaMarks.Encoded} for the `mark` and `fields` fields
 * @category models
 */
export class SchemaMarks extends S.Opaque<SchemaMarks, { readonly brand: unique symbol }>()(
  S.Struct({
    mark: MarkReading.pipe(S.annotateKey({ description: "The mark in the schema's own annotations" })),
    fields: S.Array(FieldMark.annotateKey({ description: "One field and its mark" }).pipe(S.Opaque<FieldMark>())).pipe(
      S.annotateKey({ description: "Each field and its mark; absent when the schema is not a struct" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    )
  }).pipe($I.annotate("SchemaMarks", { description: "A schema's mark and its fields' marks" }))
) {}

export declare namespace SchemaMarks {
  /**
   * `SchemaMarks` on the wire.
   *
   * @see {@link SchemaMarks} for the schema that checks the `mark` and `fields` fields
   * @category models
   */
  export interface Encoded {
    readonly mark: MarkReading.Encoded
    readonly fields?: ReadonlyArray<FieldMark.Encoded>
  }
}

// ---------------------------------------------------------------------------------------------------------------
// The reader
// ---------------------------------------------------------------------------------------------------------------

const strict = { onExcessProperty: "error", errors: "all" } as const

const malformed =
  (key: MarkKey) =>
  (error: S.SchemaError): MarkReading =>
    MalformedMark.make({ key, message: error.message })

const readOne: {
  (key: MarkKey): (value: unknown) => MarkReading
  (value: unknown, key: MarkKey): MarkReading
} = dual(2, (value: unknown, key: MarkKey): MarkReading =>
  MarkKey.match(key, {
    term: () =>
      Result.match(MarkedName.decodeUnknownResult(value, strict), {
        onFailure: malformed(key),
        onSuccess: (term) => TermReading.make({ term })
      }),
    path: () =>
      Result.match(LiftRouteFromPath.decodeUnknownResult(value, strict), {
        onFailure: malformed(key),
        onSuccess: (path) => PathReading.make({ path })
      }),
    noTerm: () =>
      Result.match(NoTermRead.decodeUnknownResult(value, strict), {
        onFailure: malformed(key),
        onSuccess: (noTerm) => NoTermReading.make({ noTerm })
      })
  })
)

// Effect reads a key set to `undefined` as absent, so the reader does too.
// The three keys are no name an object's prototype holds, so indexing finds only what was written.
const valueAt: {
  (key: MarkKey): (store: S.Annotations.Annotations | undefined) => O.Option<unknown>
  (store: S.Annotations.Annotations | undefined, key: MarkKey): O.Option<unknown>
} = dual(2, (store: S.Annotations.Annotations | undefined, key: MarkKey): O.Option<unknown> =>
  O.flatMap(O.fromUndefinedOr(store), (annotations) => O.fromUndefinedOr(annotations[key]))
)

const readStore = (store: S.Annotations.Annotations | undefined): MarkReading => {
  const found = A.filter(MarkKey.literals, (key) => O.isSome(valueAt(store, key)))
  const first = A.head(found)
  if (O.isNone(first)) {
    return Unmarked.make({})
  }
  if (found.length > 1) {
    return SeveralMarks.make({ keys: found })
  }
  return O.match(valueAt(store, first.value), {
    onNone: () => Unmarked.make({}),
    onSome: (value) => readOne(value, first.value)
  })
}

/**
 * Reads the mark in a node's schema annotations, where `S.annotate` and `$I.annotate` write it: on the last check
 * when the node has checks, else on the node, as `S.resolveAnnotations` reads them.
 *
 * **Example** (Reading the book class from a schema)
 *
 * ```ts
 * import { readSchemaMark } from "@beep/vocabulary/Pointer"
 * import * as S from "effect/Schema"
 *
 * const reading = readSchemaMark(S.Struct({}).annotate({ term: "lib:Book" }).ast)
 * reading.kind === "Term" && reading.term
 * // => "lib:Book"
 * ```
 *
 * @category getters
 */
export const readSchemaMark = (ast: SchemaAST.AST): MarkReading => readStore(SchemaAST.resolve(ast))

/**
 * Reads a pointer mark from the outer AST's key annotations, where `S.annotateKey` writes it.
 * `S.annotate`, `S.check` and `S.optionalKey` preserve that mark. Place it after a wrapper or transformation
 * that moves the annotation off the outer AST, such as `S.optional`, `S.NullOr`, `S.Array` or
 * `S.OptionFromOptionalKey`. For an option field, put its JSON Schema description on the encoded side before
 * `S.OptionFromOptionalKey` and its pointer mark on the outer field after it.
 *
 * **Example** (Reading a title property from its field)
 *
 * ```ts
 * import { readKeyMark } from "@beep/vocabulary/Pointer"
 * import * as S from "effect/Schema"
 *
 * const book = S.Struct({ title: S.String.annotateKey({ term: "lib:title" }) })
 * const reading = readKeyMark(book.fields.title.ast)
 * reading.kind === "Term" && reading.term
 * // => "lib:title"
 * ```
 *
 * @category getters
 */
export const readKeyMark = (ast: SchemaAST.AST): MarkReading => readStore(ast.context?.annotations)

/**
 * The annotation key Effect 4's `S.Class` (and so `Model.Class`) writes on the declaration it makes, and no other
 * declaration carries (`getClassSchemaFactory` in effect's `Schema.ts`). It is how a class over a struct is told
 * from any other one-parameter declaration over one, such as `S.Option(Book)`, whose fields are not its own.
 */
const classConstructorKey = "~constructor"

/**
 * The fields the reader reads a schema's marks from, in declaration order: a struct's own, or those of the struct a
 * class (`S.Class`, `Model.Class`, an `S.Opaque` is a struct) is declared over; none for any other schema, even a
 * declaration over a struct such as `S.Option(Book)`. A gate that needs a field's node as well as its mark reads the
 * fields here, so it and `readMarks` agree on what a record's fields are.
 *
 * **Example** (Reading book fields in declaration order)
 *
 * ```ts
 * import * as A from "effect/Array"
 * import { fieldsOf } from "@beep/vocabulary/Pointer"
 * import * as O from "effect/Option"
 * import * as S from "effect/Schema"
 *
 * const book = S.Struct({ id: S.Int, title: S.String })
 * fieldsOf(book.ast).pipe(O.getOrThrow, A.map(field => field.name))
 * // => ["id", "title"]
 * ```
 *
 * @category getters
 */
export const fieldsOf = (ast: SchemaAST.AST): O.Option<ReadonlyArray<SchemaAST.PropertySignature>> => {
  if (SchemaAST.isObjects(ast)) {
    return O.some(ast.propertySignatures)
  }
  if (SchemaAST.isDeclaration(ast) && P.hasProperty(ast.annotations, classConstructorKey)) {
    return O.flatMap(A.head(ast.typeParameters), (inner) =>
      ast.typeParameters.length === 1 && SchemaAST.isObjects(inner) ? O.some(inner.propertySignatures) : O.none()
    )
  }
  return O.none()
}

/**
 * Reads every mark a schema carries: its own, and each field's when it is a struct (`S.Struct`, an `S.Opaque` over
 * one) or a class over one (`S.Class`, `Model.Class`, whose fields are its default variant's). Any other declaration
 * has no fields here, even one over a struct: `S.Option(Book)` holds a book, it is not one. A field's mark is read
 * from its key annotations only, so a field whose schema is itself a marked record reads as unmarked unless the field
 * is marked.
 *
 * **Example** (Reading the book class and the title property together)
 *
 * ```ts
 * import * as A from "effect/Array"
 * import { readMarks } from "@beep/vocabulary/Pointer"
 * import * as O from "effect/Option"
 * import * as S from "effect/Schema"
 *
 * const book = S.Struct({ title: S.String.annotateKey({ term: "lib:title" }) }).annotate({ term: "lib:Book" })
 * const { mark, fields } = readMarks(book.ast)
 * mark.kind === "Term" && mark.term
 * // => "lib:Book"
 * fields.pipe(O.getOrThrow, A.map(({ mark }) => mark.kind === "Term" && mark.term))
 * // => ["lib:title"]
 * ```
 *
 * @category getters
 */
export const readMarks = (ast: SchemaAST.AST): SchemaMarks =>
  SchemaMarks.make({
    mark: readSchemaMark(ast),
    fields: O.map(fieldsOf(ast), (signatures) =>
      A.map(signatures, (signature) =>
        FieldMark.make({
          name: String(signature.name),
          mark: readKeyMark(signature.type)
        })
      )
    )
  })
