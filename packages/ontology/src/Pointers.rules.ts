/**
 * Gate 5, record pointers on the AST (report 14 section 6.5): rules P1 to P13 over the enrolled schemas, read through
 * `@beep/vocabulary/Pointer`'s reader and compared with the decoded vocabulary, P14, report 05's V14: no pointer
 * names a retired term (decision 33), and P15: no field of an export enrolled as standing for no term carries a mark.
 * Each broken rule is one `PointerFinding`, data that names the rule, the enrolment entry and the field; nothing here
 * fails or throws.
 *
 * **Details**
 *
 * Do not break: the rules read only their arguments. The marks are read from the schemas' ASTs, never from source
 * text, and a field's mark only from its key annotations (section 3.1), so a field whose schema is itself an enrolled
 * record is not taken for pointed. P13 is the one rule that says a mark is the right one; P1 to P12 say it is well
 * formed. A class falls under its local parent and its category parents alike (decision 12), and a retired notation of a
 * live scheme is no pointer: a stored code still reads (V12), so P8 passes it and P14 does not look at literals. A
 * record of a class that stores no id names its class on its own annotations alone (decision 135), so P4 asks no
 * field to name it.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Filter from "effect/Filter"
import { dual, identity } from "effect/Function"
import * as Iterable from "effect/Iterable"
import * as MutableHashSet from "effect/MutableHashSet"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as SchemaAST from "effect/SchemaAST"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as Tuple from "effect/Tuple"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils/withStatics"
import type { Concept, ConceptScheme, Vocabulary } from "@beep/vocabulary/Model"
import { ParentLink, RangeTarget } from "@beep/vocabulary/Model"
import type { FieldMark, LiftRoute, MarkKey } from "@beep/vocabulary/Pointer"
import {
  Direction,
  MarkReading,
  NoTermRead,
  fieldsOf,
  readKeyMark,
  readMarks,
  readSchemaMark
} from "@beep/vocabulary/Pointer"

import { projectFields } from "./Project.rules.ts"
import { $I } from "./internal/identity.ts"
import { Property, localOf, notationOf, propertyOf, schemaTermOf, storesNoId } from "./internal/terms.ts"

// ---------------------------------------------------------------------------------------------------------------
// The enrolment list
// ---------------------------------------------------------------------------------------------------------------

// literal-case: entry names people write in ontology enrolment.json
const EntryKind = LiteralKit(["record", "scheme", "collection", "noTerm"]).pipe(
  $I.annotate("EntryKind", { description: "A record, scheme, collection, or deliberately unplaced schema" })
)

const entryFields = {
  file: S.String.check(S.isMinLength(1), S.isMaxLength(200)).pipe(
    S.annotateKey({ description: "The source file of the export, from the repository's root" })
  ),
  export: S.String.check(S.isPattern(/^[A-Z][A-Za-z0-9]{0,63}$/)).pipe(
    S.annotateKey({ description: "The exported name of the schema" })
  )
} as const

/**
 * An enrolled record that points at one class
 *
 * **Details**
 *
 * An enrolled record: a struct, or a class over one, that points at a class of the vocabulary.
 *
 * @see {@link RecordEntry.Encoded} for fields such as `file` and `export`
 * @category models
 */
export class RecordEntry extends S.Opaque<RecordEntry, { readonly brand: unique symbol }>()(
  S.Struct({
    ...entryFields,
    // literal-case: the entry name people write in ontology enrolment.json
    as: S.tag("record")
  }).pipe($I.annotate("RecordEntry", { description: "An enrolled record that points at one class" }))
) {}
export declare namespace RecordEntry {
  /**
   * `RecordEntry` on the wire.
   *
   * @see {@link RecordEntry} for the schema that checks fields such as `file` and `export`
   * @category models
   */
  export interface Encoded {
    readonly file: string
    readonly export: string
    // literal-case: the entry name people write in ontology enrolment.json
    readonly as: "record"
  }
}

/**
 * An enrolled union of literals that points at one scheme
 *
 * @see {@link SchemeEntry.Encoded} for fields such as `file` and `export`
 * @category models
 */
export class SchemeEntry extends S.Opaque<SchemeEntry, { readonly brand: unique symbol }>()(
  S.Struct({
    ...entryFields,
    // literal-case: the entry name people write in ontology enrolment.json
    as: S.tag("scheme")
  }).pipe($I.annotate("SchemeEntry", { description: "An enrolled union of literals that points at one scheme" }))
) {}
export declare namespace SchemeEntry {
  /**
   * `SchemeEntry` on the wire.
   *
   * @see {@link SchemeEntry} for the schema that checks fields such as `file` and `export`
   * @category models
   */
  export interface Encoded {
    readonly file: string
    readonly export: string
    // literal-case: the entry name people write in ontology enrolment.json
    readonly as: "scheme"
  }
}

class CollectionTarget extends S.Opaque<CollectionTarget, { readonly brand: unique symbol }>()(
  S.Struct({
    entry: S.String.check(S.isPattern(/^[^#]+#[A-Z][A-Za-z0-9]{0,63}$/)).pipe(
      S.annotateKey({ description: "The enrolled file and export name" })
    ),
    variant: S.String.check(S.isPattern(/^[a-zA-Z]{1,32}$/)).pipe(
      S.annotateKey({ description: "The variant name within the enrolled export" })
    )
  }).pipe($I.annotate("CollectionTarget", { description: "The two parts of a collection's variant reference" }))
) {}

// literal-case: picks property keys on CollectionTarget
const encodeCollectionReference = ({ entry, variant }: Pick<CollectionTarget, "entry" | "variant">): string =>
  `${entry}.${variant}`

const CollectionReference = S.String.check(S.isPattern(/^[^#]+#[A-Z][A-Za-z0-9]{0,63}\.[a-zA-Z]{1,32}$/)).pipe(
  S.annotateKey({ description: "The element, as file#Export.variant" }),
  S.decodeTo(
    CollectionTarget,
    SchemaTransformation.transform({
      decode: (reference) => {
        const parts = Str.split(".")(reference)
        return { entry: A.join(A.dropRight(parts, 1), "."), variant: A.lastNonEmpty(parts) }
      },
      encode: encodeCollectionReference
    })
  ),
  $I.annotate("CollectionReference", { description: "An enrolled variant written as file#Export.variant" })
)

/**
 * An enrolled array of one record's variant
 *
 * **Details**
 *
 * An enrolled collection: an array of one variant of an enrolled record, carrying no mark of its own.
 *
 * @see {@link CollectionEntry.Encoded} for fields such as `file` and `export`
 * @category models
 */
export class CollectionEntry extends S.Opaque<CollectionEntry, { readonly brand: unique symbol }>()(
  S.Struct({
    ...entryFields,
    // literal-case: the entry name people write in ontology enrolment.json
    as: S.tag("collection"),
    of: CollectionReference
  }).pipe($I.annotate("CollectionEntry", { description: "An enrolled array of one record's variant" }))
) {}
export declare namespace CollectionEntry {
  /**
   * `CollectionEntry` on the wire.
   *
   * @see {@link CollectionEntry} for the schema that checks fields such as `file` and `export`
   * @category models
   */
  export interface Encoded {
    readonly file: string
    readonly export: string
    // literal-case: the entry name people write in ontology enrolment.json
    readonly as: "collection"
    readonly of: string
  }
}

/**
 * An enrolled export that stands for no term, and says why
 *
 * **Details**
 *
 * An enrolled export that stands for no term (decision 21): its own annotations carry `noTerm` with a closed reason,
 * such as the sign-in page's `Membership`, which holds no member id and so names no membership. Enrolled, a mark on
 * it is read by a gate; none of its fields carries one (P15).
 *
 * @see {@link NoTermEntry.Encoded} for fields such as `file` and `export`
 * @category models
 */
export class NoTermEntry extends S.Opaque<NoTermEntry, { readonly brand: unique symbol }>()(
  S.Struct({
    ...entryFields,
    // literal-case: the entry name people write in ontology enrolment.json
    as: S.tag("noTerm")
  }).pipe($I.annotate("NoTermEntry", { description: "An enrolled export that stands for no term, and says why" }))
) {}
export declare namespace NoTermEntry {
  /**
   * `NoTermEntry` on the wire.
   *
   * @see {@link NoTermEntry} for the schema that checks fields such as `file` and `export`
   * @category models
   */
  export interface Encoded {
    readonly file: string
    readonly export: string
    // literal-case: the entry name people write in ontology enrolment.json
    readonly as: "noTerm"
  }
}

/**
 * One enrolled export and what it is enrolled as
 *
 * **Details**
 *
 * One entry of `enrolment.json`.
 *
 * @see {@link EnrolmentEntry.Encoded} for the input alternatives including `RecordEntry.Encoded` and `SchemeEntry.Encoded`
 * @category models
 */
export const EnrolmentEntry = EntryKind.mapMembers(() =>
  Tuple.make(
    RecordEntry.annotateKey({ description: "A record placed on a class" }).pipe(S.Opaque<RecordEntry>()),
    SchemeEntry.annotateKey({ description: "A literal union placed on a concept scheme" }).pipe(
      S.Opaque<SchemeEntry>()
    ),
    CollectionEntry.annotateKey({ description: "An array of an enrolled record variant" }).pipe(
      S.Opaque<CollectionEntry>()
    ),
    NoTermEntry.annotateKey({ description: "An export deliberately left unplaced" }).pipe(S.Opaque<NoTermEntry>())
  )
).pipe(
  S.toTaggedUnion("as"),
  $I.annotate("EnrolmentEntry", { description: "One enrolled export and what it is enrolled as" }),
  withStatics(() => ({
    keyOf: (entry: RecordEntry | SchemeEntry | CollectionEntry | NoTermEntry): string => `${entry.file}#${entry.export}`
  }))
)
export type EnrolmentEntry = typeof EnrolmentEntry.Type
export declare namespace EnrolmentEntry {
  /**
   * `EnrolmentEntry` on the wire.
   *
   * @see {@link EnrolmentEntry} for the schema that distinguishes the cases including `RecordEntry.Encoded` and `SchemeEntry.Encoded`
   * @category models
   */
  export type Encoded = RecordEntry.Encoded | SchemeEntry.Encoded | CollectionEntry.Encoded | NoTermEntry.Encoded
}

/**
 * Every export gate 5 reads, and what each is enrolled as
 *
 * **Details**
 *
 * The committed enrolment list, in the order it is written.
 *
 * @see {@link Enrolment.Encoded} for the ordered list of enrolment entries
 * @category models
 */
export const Enrolment = S.Array(EnrolmentEntry.annotateKey({ description: "One enrolled export" })).pipe(
  $I.annotate("Enrolment", { description: "Every export gate 5 reads, and what each is enrolled as" }),
  withStatics((schema) => ({ decodeUnknownEffect: S.decodeUnknownEffect(schema) }))
)
export type Enrolment = typeof Enrolment.Type
export declare namespace Enrolment {
  /**
   * `Enrolment` on the wire.
   *
   * @see {@link Enrolment} for the schema that checks the ordered list of enrolment entries
   * @category models
   */
  export type Encoded = ReadonlyArray<EnrolmentEntry.Encoded>
}

// ---------------------------------------------------------------------------------------------------------------
// The finding
// ---------------------------------------------------------------------------------------------------------------

/**
 * A rule of gate 5
 *
 * **Details**
 *
 * P14 flags references to retired vocabulary terms. P15 flags an annotated field on a schema explicitly enrolled
 * as standing for no term.
 *
 * @see {@link PointerRule.Encoded} for the input alternatives including `"P1"` and `"P2"`
 * @category models
 */
export const PointerRule = LiteralKit([
  "P1",
  "P2",
  "P3",
  "P4",
  "P5",
  "P6",
  "P7",
  "P8",
  "P9",
  "P10",
  "P11",
  "P12",
  "P13",
  "P14",
  "P15"
]).pipe($I.annotate("PointerRule", { description: "A rule of gate 5" }))
export type PointerRule = typeof PointerRule.Type
export declare namespace PointerRule {
  /**
   * `PointerRule` on the wire.
   *
   * @see {@link PointerRule} for the schema that distinguishes the cases including `"P1"` and `"P2"`
   * @category models
   */
  export type Encoded =
    | "P1"
    | "P2"
    | "P3"
    | "P4"
    | "P5"
    | "P6"
    | "P7"
    | "P8"
    | "P9"
    | "P10"
    | "P11"
    | "P12"
    | "P13"
    | "P14"
    | "P15"
}

/**
 * One broken rule of gate 5
 *
 * **Details**
 *
 * One broken rule: the entry (`file#export`, or `vocabulary` for P11) and the field or property it names, if any.
 *
 * @see {@link PointerFinding.Encoded} for fields such as `rule` and `entry`
 * @category models
 */
export class PointerFinding extends S.Opaque<PointerFinding, { readonly brand: unique symbol }>()(
  S.Struct({
    rule: PointerRule.pipe(S.annotateKey({ description: "The rule that is broken" })),
    entry: S.String.pipe(S.annotateKey({ description: "The enrolment entry, file#export, or vocabulary" })),
    field: S.Option(S.String).pipe(S.annotateKey({ description: "The field, or for P11 the property, it names" })),
    detail: S.String.pipe(S.annotateKey({ description: "What is wrong, in one sentence" }))
  }).pipe($I.annotate("PointerFinding", { description: "One broken rule of gate 5" }))
) {}
export declare namespace PointerFinding {
  /**
   * `PointerFinding` on the wire.
   *
   * @see {@link PointerFinding} for the schema that checks fields such as `rule` and `entry`
   * @category models
   */
  export interface Encoded {
    readonly rule: PointerRule.Encoded
    readonly entry: string
    readonly field: O.Option<string>
    readonly detail: string
  }
}

/**
 * The mark one field of an enrolled record must carry
 *
 * **Details**
 *
 * One row of P13's table: the mark section 3 gives one field of one enrolled record, as the reader reads it.
 *
 * @see {@link Placement.Encoded} for fields such as `entry` and `field`
 * @category models
 */
export class Placement extends S.Opaque<Placement, { readonly brand: unique symbol }>()(
  S.Struct({
    entry: S.String.pipe(S.annotateKey({ description: "The record's file#export" })),
    field: S.String.pipe(S.annotateKey({ description: "The field's name" })),
    mark: MarkReading.pipe(S.annotateKey({ description: "The mark the field must carry" }))
  }).pipe($I.annotate("Placement", { description: "The mark one field of an enrolled record must carry" }))
) {}
export declare namespace Placement {
  /**
   * `Placement` on the wire.
   *
   * @see {@link Placement} for the schema that checks fields such as `entry` and `field`
   * @category models
   */
  export interface Encoded {
    readonly entry: string
    readonly field: string
    readonly mark: MarkReading.Encoded
  }
}

/**
 * The vocabulary and metadata inspected by gate 5
 *
 * **Details**
 *
 * What gate 5 reads: the decoded vocabulary and the prefix its CURIEs carry, the class whose instances are tenants
 * (P6), the slices a position may be deferred to (P9), the enrolment list, the schemas `Enrolled.data.ts` maps it to, the
 * variants of each enrolled `Model.Class`, and P13's table.
 *
 * @see {@link PointerInput.Encoded} for fields such as `vocabulary` and `prefix`
 * @category models
 */
export class PointerInput extends S.Opaque<PointerInput, { readonly brand: unique symbol }>()(
  S.Struct({
    ...projectFields,
    tenant: S.String.pipe(S.annotateKey({ description: "The class of tenants" })),
    slices: S.Array(S.String.annotateKey({ description: "One slice a mark may defer to" })).pipe(
      S.annotateKey({ description: "The slices a position may be deferred to" })
    ),
    enrolment: Enrolment.annotateKey({ description: "The exports the gate inspects" }),
    placements: S.Array(
      Placement.annotateKey({ description: "One expected field placement" }).pipe(S.Opaque<Placement>())
    ).pipe(S.annotateKey({ description: "The expected field placements" }))
  }).pipe($I.annotate("PointerInput", { description: "The vocabulary and metadata inspected by gate 5" }))
) {}
export declare namespace PointerInput {
  /**
   * `PointerInput` on the wire.
   *
   * @see {@link PointerInput} for the schema that checks fields such as `vocabulary` and `prefix`
   * @category models
   */
  export interface Encoded {
    readonly vocabulary: Vocabulary.Encoded
    readonly prefix: string
    readonly tenant: string
    readonly slices: ReadonlyArray<string>
    readonly enrolment: Enrolment.Encoded
    readonly placements: ReadonlyArray<Placement.Encoded>
  }
}

const finding: {
  (rule: PointerRule, field: O.Option<string>, detail: string): (entry: string) => PointerFinding
  (entry: string, rule: PointerRule, field: O.Option<string>, detail: string): PointerFinding
} = dual(4, (entry: string, rule: PointerRule, field: O.Option<string>, detail: string): PointerFinding =>
  PointerFinding.make({ rule, entry, field, detail })
)

// ---------------------------------------------------------------------------------------------------------------
// Reading the vocabulary
// ---------------------------------------------------------------------------------------------------------------

/**
 * A class and every class of the vocabulary it falls under, the class first: its local parent and its category parents
 * (decision 12), and theirs in turn. A cycle stops at the class seen twice.
 */
const lineage: {
  (key: string): (vocabulary: Vocabulary) => Iterable<string>
  (vocabulary: Vocabulary, key: string): Iterable<string>
} = dual(2, (vocabulary: Vocabulary, key: string): Iterable<string> =>
  (function* (): Generator<string> {
    const pending = [key]
    const seen = MutableHashSet.empty<string>()
    while (A.isArrayNonEmpty(pending)) {
      const next = A.lastNonEmpty(pending)
      pending.pop()
      if (MutableHashSet.has(seen, next)) continue
      MutableHashSet.add(seen, next)
      yield next
      const term = R.get(vocabulary.classes, next)
      if (O.isNone(term)) continue
      for (const parent of A.reverse(term.value.categoryParents)) pending.push(parent)
      if (ParentLink.guards.Local(term.value.parent)) pending.push(term.value.parent.key)
    }
  })()
)

/** Whether `domain` is absent or names `key` or one of its ancestors. */
const domainFits: {
  (domain: O.Option<string>, key: string): (vocabulary: Vocabulary) => boolean
  (vocabulary: Vocabulary, domain: O.Option<string>, key: string): boolean
} = dual(3, (vocabulary: Vocabulary, domain: O.Option<string>, key: string): boolean =>
  O.match(domain, { onNone: () => true, onSome: (named) => Iterable.contains(lineage(vocabulary, key), named) })
)

/**
 * The two parts of a concept's local name
 *
 * @see {@link ConceptName.Encoded} for the `scheme` and `notation` fields
 * @category models
 */
export class ConceptName extends S.Opaque<ConceptName, { readonly brand: unique symbol }>()(
  S.Struct({
    scheme: S.String.check(S.isPattern(/^[A-Z][A-Za-z0-9]{0,57}Scheme$/)).pipe(
      S.annotateKey({ description: "The key of the scheme the concept is in" })
    ),
    notation: S.String.check(S.isPattern(/^.+$/)).pipe(
      S.annotateKey({ description: "The concept's notation within its scheme" })
    )
  }).pipe($I.annotate("ConceptName", { description: "The two parts of a concept's local name" }))
) {}

export declare namespace ConceptName {
  /**
   * The encoded form accepted by the `ConceptName` schema, with `scheme`, `notation`.
   *
   * @see {@link ConceptName} for the schema that checks the `scheme` and `notation` fields
   * @category models
   */
  export interface Encoded {
    readonly scheme: string
    readonly notation: string
  }
}

/**
 * A concept's local name decoded as its scheme key and notation
 *
 * **Details**
 *
 * Its spelling is `<SchemeKey>-<notation>`.
 *
 * @see {@link ConceptLocal.Encoded} for the concept local supplied as a string
 * @category models
 */
export const ConceptLocal = S.String.check(
  S.isPattern(/^[A-Z][A-Za-z0-9]{0,57}Scheme-.+$/, { expected: "a concept's local name, <SchemeKey>-<notation>" })
).pipe(
  S.annotateKey({ description: "A concept's local name, <SchemeKey>-<notation>" }),
  S.decodeTo(
    ConceptName,
    SchemaTransformation.transform({
      // A scheme key holds no `-`, so the first one ends it.
      decode: (local) => ({ scheme: Str.replace(/-.*$/, "")(local), notation: Str.replace(/^[^-]*-/, "")(local) }),
      encode: ({ scheme, notation }) => `${scheme}-${notation}`
    })
  ),
  $I.annotate("ConceptLocal", { description: "A concept's local name decoded as its scheme key and notation" }),
  withStatics((schema) => ({
    decodeOption: S.decodeOption(schema)
  }))
)
export type ConceptLocal = typeof ConceptLocal.Type
export declare namespace ConceptLocal {
  /**
   * `ConceptLocal` on the wire.
   *
   * @see {@link ConceptLocal} for the schema that checks the concept local supplied as a string
   * @category models
   */
  export type Encoded = string
}

/** A concept and its scheme key from its local name, `<SchemeKey>-<notation>`, when the scheme has it. */
type ResolvedConcept = { readonly scheme: string; readonly concept: Concept }

const conceptOf: {
  (local: string): (vocabulary: Vocabulary) => O.Option<ResolvedConcept>
  (vocabulary: Vocabulary, local: string): O.Option<ResolvedConcept>
} = dual(2, (vocabulary: Vocabulary, local: string): O.Option<ResolvedConcept> =>
  O.flatMap(ConceptLocal.decodeOption(local), ({ scheme, notation }) =>
    O.flatMap(R.get(vocabulary.schemes, scheme), (term) =>
      O.map(R.get(term.concepts, notation), (concept) => ({ scheme, concept }))
    )
  )
)

/** Whether the class of that key is retired (decision 33). */
const retiredClass: {
  (key: string): (vocabulary: Vocabulary) => boolean
  (vocabulary: Vocabulary, key: string): boolean
} = dual(2, (vocabulary: Vocabulary, key: string): boolean =>
  O.exists(R.get(vocabulary.classes, key), (term) => O.isSome(term.deprecation))
)

/** Whether the property of that key, a relation or an attribute, is retired. */
const retiredProperty: {
  (key: string): (vocabulary: Vocabulary) => boolean
  (vocabulary: Vocabulary, key: string): boolean
} = dual(
  2,
  (vocabulary: Vocabulary, key: string): boolean =>
    O.exists(R.get(vocabulary.objectProperties, key), (term) => O.isSome(term.deprecation)) ||
    O.exists(R.get(vocabulary.datatypeProperties, key), (term) => O.isSome(term.deprecation))
)

/** Whether the concept a concept CURIE's local name names is itself retired. */
const retiredConcept: {
  (local: string): (vocabulary: Vocabulary) => boolean
  (vocabulary: Vocabulary, local: string): boolean
} = dual(2, (vocabulary: Vocabulary, local: string): boolean =>
  O.exists(conceptOf(vocabulary, local), ({ concept }) => O.isSome(concept.deprecation))
)

// ---------------------------------------------------------------------------------------------------------------
// Reading a schema
// ---------------------------------------------------------------------------------------------------------------

/** One field's name and node, in declaration order, read through the same `fieldsOf` as `readMarks`. */
type FieldNode = { readonly name: string; readonly ast: SchemaAST.AST }

const fieldNodes = (ast: SchemaAST.AST): ReadonlyArray<FieldNode> =>
  O.match(fieldsOf(ast), {
    onNone: (): ReadonlyArray<FieldNode> => [],
    onSome: A.map((signature): FieldNode => ({
      name: P.isString(signature.name) ? signature.name : String(signature.name),
      ast: signature.type
    }))
  })

/** The string literals a union of literals allows, or none when the node is something else. */
const literalsOf = (ast: SchemaAST.AST): O.Option<ReadonlyArray<string>> => {
  if (!SchemaAST.isUnion(ast)) {
    return O.none()
  }
  const literals = O.all(
    A.map(ast.types, (member) =>
      SchemaAST.isLiteral(member) && P.isString(member.literal) ? O.some(member.literal) : O.none()
    )
  )
  return O.filter(literals, A.isReadonlyArrayNonEmpty)
}

const fieldMarks = (ast: SchemaAST.AST): ReadonlyArray<FieldMark> =>
  O.match(readMarks(ast).fields, { onNone: (): ReadonlyArray<FieldMark> => [], onSome: identity })

// ---------------------------------------------------------------------------------------------------------------
// The rules on one record
// ---------------------------------------------------------------------------------------------------------------

/**
 * Where a mark that does not decode is reported: under the rule whose wording governs what its key holds. A malformed
 * `term` is still exactly one key, so P3 (one of the three keys) holds; it names no class and no property, which is
 * what P5 ("any other term on a field names a property ...") refuses. A malformed `path` breaks P7, a malformed
 * `noTerm` P9.
 */
const MarkKeyRule: R.ReadonlyRecord<MarkKey, PointerRule> = { term: "P5", path: "P7", noTerm: "P9" }

type Context = PointerInput & {
  readonly local: (curie: string) => O.Option<string>
  readonly enrolled: R.ReadonlyRecord<string, S.Top>
}

/**
 * P8 and P14 on a known scheme. A retired notation of a live scheme still decodes (V12, decision 33).
 */
const schemeNotationFindings: {
  (
    local: string,
    ast: SchemaAST.AST,
    literals: O.Option<ReadonlyArray<string>>,
    entry: string,
    field: O.Option<string>
  ): (scheme: ConceptScheme) => ReadonlyArray<PointerFinding>
  (
    scheme: ConceptScheme,
    local: string,
    ast: SchemaAST.AST,
    literals: O.Option<ReadonlyArray<string>>,
    entry: string,
    field: O.Option<string>
  ): ReadonlyArray<PointerFinding>
} = dual(
  6,
  (
    scheme: ConceptScheme,
    local: string,
    ast: SchemaAST.AST,
    literals: O.Option<ReadonlyArray<string>>,
    entry: string,
    field: O.Option<string>
  ): ReadonlyArray<PointerFinding> => [
    ...(O.isSome(scheme.deprecation) ? [finding(entry, "P14", field, `${local} is a retired scheme`)] : []),
    ...O.match(literals, {
      onNone: () => [finding(entry, "P8", field, `${local} is pointed at by a schema that is no union of literals`)],
      onSome: (values) =>
        A.map(
          A.filter(values, (literal) => !R.has(scheme.concepts, notationOf(literal, ast))),
          (literal) => finding(entry, "P8", field, `"${literal}" is no notation of ${local}`)
        )
    })
  ]
)

const notationFindings: {
  (context: Context, entry: string, field: O.Option<string>): (ast: SchemaAST.AST) => ReadonlyArray<PointerFinding>
  (ast: SchemaAST.AST, context: Context, entry: string, field: O.Option<string>): ReadonlyArray<PointerFinding>
} = dual(
  4,
  (ast: SchemaAST.AST, context: Context, entry: string, field: O.Option<string>): ReadonlyArray<PointerFinding> =>
    schemaTermOf(ast).pipe(
      O.flatMap(context.local),
      O.match({
        onNone: () => [],
        onSome: (local) =>
          O.match(R.get(context.vocabulary.schemes, local), {
            onNone: () => [],
            onSome: (scheme) => schemeNotationFindings(scheme, local, ast, literalsOf(ast), entry, field)
          })
      })
    )
)

const pathLimit = (record: string) =>
  record === "InventoryItemSpecification"
    ? { steps: 3, message: "a catalog path takes three node steps at most" }
    : { steps: 1, message: "a path takes one node step at most" }

/** P7 on one path: section 4.3's rule, read from the record's class down the path. */
const pathFindings: {
  (
    context: Context,
    entry: string,
    record: string,
    field: FieldNode
  ): (path: LiftRoute) => ReadonlyArray<PointerFinding>
  (path: LiftRoute, context: Context, entry: string, record: string, field: FieldNode): ReadonlyArray<PointerFinding>
} = dual(
  5,
  (
    path: LiftRoute,
    context: Context,
    entry: string,
    record: string,
    field: FieldNode
  ): ReadonlyArray<PointerFinding> => {
    const { vocabulary } = context
    const at = O.some(field.name)
    const bad = (detail: string) => finding(entry, "P7", at, detail)
    const limit = pathLimit(record)
    const lengthFindings = path.nodes.length > limit.steps ? [bad(limit.message)] : []
    const [parent, byStep] = A.mapAccum(
      path.nodes,
      record,
      (parent, step): readonly [string, ReadonlyArray<PointerFinding>] => {
        const node = O.filter(context.local(step.node), (local) => R.has(vocabulary.classes, local))
        const property = O.flatMap(context.local(step.property), (local) => propertyOf(vocabulary, local))
        if (O.isNone(node)) {
          return [parent, [bad(`${step.node} is no class`)]]
        }
        if (O.isNone(property) || !Property.guards.Object(property.value)) {
          return [node.value, [bad(`${step.property} is no object property`)]]
        }
        // Section 4.3: the side of the triple that is the created node names its class exactly and is declared; only the
        // parent's side may name an ancestor. With `reverse` the node is the subject: the domain is the node's class and
        // the range the parent's class or an ancestor. Forward, the node is the object, the same rule turned round.
        const linking = property.value
        const rangeClass = RangeTarget.guards.Class(linking.range) ? O.some(linking.range.key) : O.none<string>()
        const { nodeSide, parentFits, nodeSideName, parentSideName } = Direction.match(step.direction, {
          Forward: () => ({
            nodeSide: rangeClass,
            parentFits: domainFits(vocabulary, linking.domain, parent),
            nodeSideName: "range",
            parentSideName: "domain"
          }),
          Reverse: () => ({
            nodeSide: linking.domain,
            parentFits: O.exists(rangeClass, (key) => Iterable.contains(lineage(vocabulary, parent), key)),
            nodeSideName: "domain",
            parentSideName: "range"
          })
        })
        const nodeFindings = O.contains(nodeSide, node.value)
          ? []
          : [bad(`${step.property}'s ${nodeSideName} is not ${node.value}, the class of the node it makes`)]
        const parentFindings = parentFits
          ? []
          : [bad(`${step.property}'s ${parentSideName} is neither ${parent} nor an ancestor of it`)]
        const fixedFindings = A.flatMap(step.fixed, (fix) => {
          const fixProperty = O.flatMap(context.local(fix.property), (local) => propertyOf(vocabulary, local))
          const concept = O.flatMap(context.local(fix.concept), (local) => conceptOf(vocabulary, local))
          if (O.isNone(concept)) {
            return [bad(`${fix.concept} is no concept of the vocabulary`)]
          }
          if (O.isNone(fixProperty) || !Property.guards.Object(fixProperty.value)) {
            return [bad(`${fix.property} is no object property`)]
          }
          const fixing = fixProperty.value
          return [
            ...(O.contains(fixing.domain, node.value)
              ? []
              : [bad(`${fix.property}'s domain is not ${node.value}, the class of the node it fixes`)]),
            ...(RangeTarget.guards.Scheme(fixing.range) && fixing.range.key === concept.value.scheme
              ? []
              : [bad(`${fix.property}'s range is not ${concept.value.scheme}`)])
          ]
        })
        return [node.value, [...nodeFindings, ...parentFindings, ...fixedFindings]]
      }
    )
    const found = [...lengthFindings, ...A.flatten(byStep)]
    const last = path.value
    const value = O.flatMap(context.local(last.property), (local) => propertyOf(vocabulary, local))
    if (O.isNone(value)) {
      return [...found, bad(`${last.property} is no property`)]
    }
    const property = value.value
    const domainFindings = domainFits(vocabulary, property.domain, parent)
      ? []
      : [bad(`${last.property}'s domain does not fit ${parent}`)]
    const literals = literalsOf(field.ast)
    const pointed = schemaTermOf(field.ast).pipe(
      O.flatMap(context.local),
      O.filter((local) => R.has(vocabulary.schemes, local))
    )
    if (Property.guards.Datatype(property)) {
      // Case (a): a literal of the datatype, from a field that is no union of literals.
      const valueFindings = O.isSome(literals)
        ? [bad(`${last.property} is a datatype property, fed by a union of literals`)]
        : []
      return [...found, ...domainFindings, ...valueFindings]
    }
    const caseHolds = RangeTarget.match(property.range, {
      External: () => false,
      // Case (b): the field points at the property's scheme.
      Scheme: (range) => O.isSome(pointed) && pointed.value === range.key,
      // Case (c): the field points at a scheme whose concept for every literal it allows is also a C.
      Class: (range) =>
        O.isSome(pointed) &&
        O.isSome(literals) &&
        A.every(literals.value, (literal) =>
          R.get(vocabulary.schemes, pointed.value).pipe(
            O.flatMap((scheme) => R.get(scheme.concepts, notationOf(literal, field.ast))),
            O.exists((concept) => O.isSome(concept.alsoInstanceOf) && concept.alsoInstanceOf.value === range.key)
          )
        )
    })
    const valueFindings = caseHolds
      ? []
      : [bad(`the value step ${last.property} fits none of section 4.3's cases (a), (b) and (c)`)]
    return [...found, ...domainFindings, ...valueFindings]
  }
)

/** P14 on one path: no class, property or concept a step names is retired. */
const retiredInPath: {
  (context: Context, entry: string, field: string): (path: LiftRoute) => ReadonlyArray<PointerFinding>
  (path: LiftRoute, context: Context, entry: string, field: string): ReadonlyArray<PointerFinding>
} = dual(4, (path: LiftRoute, context: Context, entry: string, field: string): ReadonlyArray<PointerFinding> => {
  const { vocabulary } = context
  const property = (curie: string) => ({ curie, retired: (local: string) => retiredProperty(vocabulary, local) })
  const named = [
    ...A.flatMap(path.nodes, (step) => [
      { curie: step.node, retired: (local: string) => retiredClass(vocabulary, local) },
      property(step.property),
      ...A.flatMap(step.fixed, (fix) => [
        property(fix.property),
        { curie: fix.concept, retired: (local: string) => retiredConcept(vocabulary, local) }
      ])
    ]),
    property(path.value.property)
  ]
  return A.map(
    A.filter(named, ({ curie, retired }) => O.exists(context.local(curie), retired)),
    ({ curie }) => finding(entry, "P14", O.some(field), `the path names ${curie}, a retired term`)
  )
})

/**
 * P4 and P6 on one record: exactly one field names its class, none when the class stores no id (decision 135), and at
 * most one field names a property ranging over the tenant.
 */
const keyFindings = (input: {
  readonly entry: string
  readonly record: string
  readonly subjects: ReadonlyArray<string>
  readonly tenants: ReadonlyArray<string>
  readonly unkeyed: boolean
}): ReadonlyArray<PointerFinding> => {
  const { entry, record, subjects, tenants, unkeyed } = input
  const none = O.none<string>()
  return [
    ...(subjects.length === (unkeyed ? 0 : 1)
      ? []
      : [
          finding(
            entry,
            "P4",
            none,
            unkeyed
              ? `${record} stores no id, so no field may name it: ${A.join(subjects, ", ")}`
              : `${subjects.length} fields name the record's class; exactly one must: ${A.join(subjects, ", ")}`
          )
        ]),
    ...(tenants.length > 1
      ? [finding(entry, "P6", none, `fields ${A.join(tenants, ", ")} each name a property ranging over the tenant`)]
      : [])
  ]
}

/** The findings on one enrolled entry, its schema read in the context of the whole check. */
type EntryFindings = {
  (context: Context, entry: string): (schema: S.Top) => ReadonlyArray<PointerFinding>
  (schema: S.Top, context: Context, entry: string): ReadonlyArray<PointerFinding>
}

/** P2 to P9, and P14 on the record's class and its fields' terms, on one record entry. */
const recordFindings: EntryFindings = dual(
  3,
  (schema: S.Top, context: Context, entry: string): ReadonlyArray<PointerFinding> => {
    const { vocabulary } = context
    const none = O.none<string>()
    const own = schemaTermOf(schema.ast).pipe(
      O.flatMap(context.local),
      O.filter((local) => R.has(vocabulary.classes, local))
    )
    if (O.isNone(own)) {
      return [finding(entry, "P2", none, "the record's schema annotations name no class of the vocabulary")]
    }
    const record = own.value
    const nodes = fieldNodes(schema.ast)
    if (A.isReadonlyArrayEmpty(nodes)) {
      return [finding(entry, "P2", none, "the record has no fields: it is no struct and no class over one")]
    }
    // The subject's id field names the same class as the record's annotation, so a retired class is one finding.
    const retired = retiredClass(vocabulary, record)
      ? [finding(entry, "P14", none, `the record points at ${record}, a retired class`)]
      : []
    const fields = A.map(nodes, (field) => {
      const at = O.some(field.name)
      const notation = notationFindings(field.ast, context, entry, at)
      const marked = MarkReading.match(readKeyMark(field.ast), {
        None: () => ({
          findings: [finding(entry, "P3", at, "the field carries no mark")],
          subject: none,
          tenant: none
        }),
        Several: (several) => ({
          findings: [finding(entry, "P3", at, `the field carries ${several.keys.length} marks`)],
          subject: none,
          tenant: none
        }),
        Malformed: (malformed) => ({
          findings: [finding(entry, MarkKeyRule[malformed.key], at, `the ${malformed.key} mark is not well formed`)],
          subject: none,
          tenant: none
        }),
        NoTerm: ({ noTerm }) => ({
          findings:
            NoTermRead.guards.Deferred(noTerm) && !A.contains(context.slices, noTerm.slice)
              ? [finding(entry, "P9", at, `deferred to ${noTerm.slice}, which is no slice`)]
              : [],
          subject: none,
          tenant: none
        }),
        Path: ({ path }) => ({
          findings: [
            ...pathFindings(path, context, entry, record, field),
            ...retiredInPath(path, context, entry, field.name)
          ],
          subject: none,
          tenant: none
        }),
        Term: (term) => {
          const local = context.local(term.term)
          if (O.contains(local, record)) {
            return { findings: [], subject: at, tenant: none }
          }
          const property = O.flatMap(local, (key) => propertyOf(vocabulary, key))
          if (O.isNone(property)) {
            return {
              findings: [finding(entry, "P5", at, `${term.term} is neither the record's class nor a property`)],
              subject: none,
              tenant: none
            }
          }
          const named = property.value
          return {
            findings: [
              ...(domainFits(vocabulary, named.domain, record)
                ? []
                : [finding(entry, "P5", at, `${term.term}'s domain does not fit ${record}`)]),
              ...(retiredProperty(vocabulary, named.key)
                ? [finding(entry, "P14", at, `${term.term} is a retired property`)]
                : [])
            ],
            subject: none,
            tenant: Property.rangesOverClass(named, context.tenant) ? at : none
          }
        }
      })
      return { ...marked, findings: [...notation, ...marked.findings] }
    })
    const subjects = A.filterMap(
      fields,
      Filter.fromPredicateOption((field) => field.subject)
    )
    const tenants = A.filterMap(
      fields,
      Filter.fromPredicateOption((field) => field.tenant)
    )
    return [
      ...retired,
      ...A.flatMap(fields, (field) => field.findings),
      ...keyFindings({
        entry,
        record,
        subjects,
        tenants,
        unkeyed: storesNoId(vocabulary, record) || SchemaAST.resolve(schema.ast)?.["fieldsOnly"] === true
      })
    ]
  }
)

/**
 * P2, P9 and P15 on one `noTerm` entry, with P8 and P14 on its fields' schemas: its own annotations hold a `noTerm` mark
 * with a closed reason, and none of its fields carries a mark. A deferred schema is refused, since decision 99 enrols a
 * record when the slice that places it does; a malformed `noTerm` is P9's, as on a field.
 */
const noTermFindings: EntryFindings = dual(
  3,
  (schema: S.Top, context: Context, entry: string): ReadonlyArray<PointerFinding> => {
    const none = O.none<string>()
    const refused = (detail: string) => [finding(entry, "P2", none, detail)]
    const own = MarkReading.match(readSchemaMark(schema.ast), {
      None: () => refused("the schema's annotations carry no noTerm mark"),
      Several: (several) => refused(`the schema's annotations carry ${several.keys.length} marks`),
      Term: (term) => refused(`the schema points at ${term.term}: enrol it as a record or a scheme`),
      Path: () => refused("the schema's annotations carry a path, which only a field may"),
      Malformed: (malformed) =>
        malformed.key === "noTerm"
          ? [finding(entry, "P9", none, "the noTerm mark is not well formed")]
          : refused(`the schema's ${malformed.key} mark is not well formed`),
      NoTerm: (noTerm) =>
        NoTermRead.guards.Deferred(noTerm.noTerm)
          ? refused(`deferred to ${noTerm.noTerm.slice}: the slice that places a schema enrols it (decision 99)`)
          : []
    })
    const fields = A.flatMap(fieldNodes(schema.ast), (field) => {
      const at = O.some(field.name)
      return [
        ...notationFindings(field.ast, context, entry, at),
        ...(MarkReading.guards.None(readKeyMark(field.ast))
          ? []
          : [finding(entry, "P15", at, "a field of a schema that stands for no term carries a mark")])
      ]
    })
    return [...own, ...fields]
  }
)

/**
 * The variants supplied by a Model.Class
 *
 * **Details**
 *
 * Runtime type of a model variant name.
 * A model variant name on the wire.
 *
 * @see {@link ModelVariant.Encoded} for the input alternatives including `"select"` and `"insert"`
 * @category models
 */
// literal-case: these names are members of Effect's Model.Class
export const ModelVariant = LiteralKit(["select", "insert", "update", "json", "jsonCreate", "jsonUpdate"]).pipe(
  $I.annotate("ModelVariant", { description: "The variants supplied by a Model.Class" })
)
export type ModelVariant = typeof ModelVariant.Type
export declare namespace ModelVariant {
  /**
   * The model variant name used to select a schema.
   *
   * @see {@link ModelVariant} for the schema that distinguishes the cases including `"select"` and `"insert"`
   * @category models
   */
  // literal-case: these names are members of Effect's Model.Class
  export type Encoded = "select" | "insert" | "update" | "json" | "jsonCreate" | "jsonUpdate"
}

/** A schema's own six variants, when it has all six as schema members, as a `Model.Class` does; none otherwise. */
const ownVariants = (schema: S.Top): O.Option<ReadonlyArray<readonly [ModelVariant, S.Top]>> =>
  O.all(
    A.map(ModelVariant.literals, (name) =>
      P.hasProperty(schema, name) && S.isSchema(schema[name]) ? O.some([name, schema[name]] as const) : O.none()
    )
  )

/** P10 on one variant: its fields carry the marks of the class's fields of the same name. */
const variantMarkFindings: {
  (
    entry: string,
    own: ReadonlyArray<FieldMark>,
    variant: ModelVariant
  ): (variantSchema: S.Top) => ReadonlyArray<PointerFinding>
  (
    variantSchema: S.Top,
    entry: string,
    own: ReadonlyArray<FieldMark>,
    variant: ModelVariant
  ): ReadonlyArray<PointerFinding>
} = dual(
  4,
  (
    variantSchema: S.Top,
    entry: string,
    own: ReadonlyArray<FieldMark>,
    variant: ModelVariant
  ): ReadonlyArray<PointerFinding> =>
    A.flatMap(fieldMarks(variantSchema.ast), (field) =>
      O.match(
        A.findFirst(own, (classField) => classField.name === field.name),
        {
          onNone: () => [
            finding(entry, "P10", O.some(field.name), `the ${variant} variant has a field the class lacks`)
          ],
          onSome: (classField) =>
            MarkReading.equivalence(classField.mark, field.mark)
              ? []
              : [finding(entry, "P10", O.some(field.name), `the ${variant} variant's mark differs from the class's`)]
        }
      )
    )
)

/**
 * P10: a record with the six variants of a `Model.Class` has its variants table in `Enrolled.data.ts`, the table holds
 * exactly the six and each is the class's own, and every field of each variant carries the class's mark. A table
 * given for a schema that has no such variants is refused too, so the rule cannot be skipped by a table left out or
 * misplaced.
 */
const variantFindings: {
  (entry: string, table: O.Option<R.ReadonlyRecord<string, S.Top>>): (schema: S.Top) => ReadonlyArray<PointerFinding>
  (schema: S.Top, entry: string, table: O.Option<R.ReadonlyRecord<string, S.Top>>): ReadonlyArray<PointerFinding>
} = dual(
  3,
  (schema: S.Top, entry: string, table: O.Option<R.ReadonlyRecord<string, S.Top>>): ReadonlyArray<PointerFinding> => {
    const none = O.none<string>()
    const own = ownVariants(schema)
    if (O.isNone(own)) {
      return O.isSome(table)
        ? [finding(entry, "P10", none, "Enrolled.data.ts maps variants for a schema that is no class")]
        : []
    }
    if (O.isNone(table)) {
      return [finding(entry, "P10", none, "the class has six variants and Enrolled.data.ts maps none of them")]
    }
    const keys = R.keys(table.value)
    const sameKeys =
      keys.length === ModelVariant.literals.length && A.every(ModelVariant.literals, (name) => A.contains(keys, name))
    const listed = sameKeys
      ? []
      : [finding(entry, "P10", none, `Enrolled.data.ts maps ${A.join(keys, ", ")}, not the six`)]
    const foreign = A.flatMap(own.value, ([name, variant]) =>
      O.match(R.get(table.value, name), {
        onNone: () => [],
        onSome: (mapped) =>
          mapped === variant
            ? []
            : [finding(entry, "P10", none, `Enrolled.data.ts's ${name} is not the class's own variant`)]
      })
    )
    const classFields = fieldMarks(schema.ast)
    const marks = A.flatMap(own.value, ([name, variant]) => variantMarkFindings(variant, entry, classFields, name))
    return [...listed, ...foreign, ...marks]
  }
)

/** P13: every field carries the mark the table gives it, and the table names no field the record lacks. */
const placementFindings: {
  (entry: string, placements: ReadonlyArray<Placement>): (schema: S.Top) => ReadonlyArray<PointerFinding>
  (schema: S.Top, entry: string, placements: ReadonlyArray<Placement>): ReadonlyArray<PointerFinding>
} = dual(3, (schema: S.Top, entry: string, placements: ReadonlyArray<Placement>): ReadonlyArray<PointerFinding> => {
  const read = fieldMarks(schema.ast)
  const rows = A.filter(placements, (row) => row.entry === entry)
  const differs = A.flatMap(read, (field) =>
    O.match(
      A.findFirst(rows, (row) => row.field === field.name),
      {
        onNone: () => [finding(entry, "P13", O.some(field.name), "the table gives this field no mark")],
        onSome: (row) =>
          MarkReading.equivalence(row.mark, field.mark)
            ? []
            : [finding(entry, "P13", O.some(field.name), "the field's mark is not the one section 3 gives it")]
      }
    )
  )
  const missing = A.flatMap(rows, (row) =>
    A.some(read, (field) => field.name === row.field)
      ? []
      : [finding(entry, "P13", O.some(row.field), "the table names a field the record does not have")]
  )
  return [...differs, ...missing]
})

/** Every property a mark of `schema`'s fields names: a field's term, and each property of a path. */
const marksNamed = (schema: S.Top): ReadonlyArray<string> =>
  A.flatMap(fieldMarks(schema.ast), (field) =>
    MarkReading.match(field.mark, {
      None: () => [],
      Several: () => [],
      Malformed: () => [],
      NoTerm: () => [],
      Term: (term) => [term.term],
      Path: ({ path }) => [
        ...A.flatMap(path.nodes, (step) => [...A.map(step.fixed, (fix) => fix.property), step.property]),
        path.value.property
      ]
    })
  )

const propertiesNamed: {
  (context: Context): (schema: S.Top) => ReadonlyArray<string>
  (schema: S.Top, context: Context): ReadonlyArray<string>
} = dual(2, (schema: S.Top, context: Context): ReadonlyArray<string> =>
  schema.pipe(marksNamed, A.filterMap(Filter.fromPredicateOption((curie) => context.local(curie))))
)

/** P12: the collection is an array whose one element is the named variant itself. */
const collectionFindings: {
  (context: Context, entry: CollectionEntry): (schema: S.Top) => ReadonlyArray<PointerFinding>
  (schema: S.Top, context: Context, entry: CollectionEntry): ReadonlyArray<PointerFinding>
} = dual(3, (schema: S.Top, context: Context, entry: CollectionEntry): ReadonlyArray<PointerFinding> => {
  const key = EnrolmentEntry.keyOf(entry)
  const { entry: ownerKey, variant } = entry.of
  const spelling = encodeCollectionReference(entry.of)
  // The element is resolved from the class's own variants, not from Enrolled.data.ts's table, which only P10 reads.
  const element = O.flatMap(R.get(context.enrolled, ownerKey), (owner) =>
    owner.pipe(
      ownVariants,
      O.flatMap((own) =>
        O.map(
          A.findFirst(own, ([name]) => name === variant),
          ([, schema]) => schema
        )
      )
    )
  )
  if (O.isNone(element)) {
    return [finding(key, "P1", O.none(), `${spelling} names no variant of an enrolled class`)]
  }
  const ast = schema.ast
  const holds =
    SchemaAST.isArrays(ast) &&
    A.isReadonlyArrayEmpty(ast.elements) &&
    ast.rest.length === 1 &&
    O.exists(A.head(ast.rest), (rest) => rest === element.value.ast)
  return holds ? [] : [finding(key, "P12", O.none(), `the collection is not an array of ${spelling} itself`)]
})

// ---------------------------------------------------------------------------------------------------------------
// The gate
// ---------------------------------------------------------------------------------------------------------------

type EnrolledSchemas = R.ReadonlyRecord<string, S.Top>
type VariantSchemas = R.ReadonlyRecord<string, EnrolledSchemas>

/**
 * Runs P1 to P15 and returns every finding. The list is empty when all enrolled schemas and their variants
 * satisfy the pointer rules in section 3.
 *
 * @category getters
 */
export const pointerFindings: {
  /**
   * Data-last. Detecting a schema missing from the enrolment list.
   *
   * **Example** (Detecting a schema missing from the enrolment list)
   *
   * ```ts
   * import * as A from "effect/Array"
   * import { PointerInput, pointerFindings } from "./Pointers.rules.ts"
   * import { Vocabulary } from "@beep/vocabulary/Model"
   * import { vocabulary } from "@inventory/kernel/Terms"
   * import * as Effect from "effect/Effect"
   * import * as S from "effect/Schema"
   *
   * const terms = await Effect.runPromise(S.decodeEffect(Vocabulary)(vocabulary))
   * const input = PointerInput.make({ vocabulary: terms, prefix: "inv", tenant: "Tenant", slices: [], enrolment: [], placements: [] })
   * const found = pointerFindings({ Unlisted: S.String }, {})(input)
   * A.some(found, (item) => item.entry === "Unlisted" && item.rule === "P1") // => true
   * ```
   */
  (enrolled: EnrolledSchemas, variants: VariantSchemas): (input: PointerInput) => ReadonlyArray<PointerFinding>
  /**
   * Data-first. Detecting a schema missing from the enrolment list.
   *
   * **Example** (Detecting a schema missing from the enrolment list)
   *
   * ```ts
   * import * as A from "effect/Array"
   * import { PointerInput, pointerFindings } from "./Pointers.rules.ts"
   * import { Vocabulary } from "@beep/vocabulary/Model"
   * import { vocabulary } from "@inventory/kernel/Terms"
   * import * as Effect from "effect/Effect"
   * import * as S from "effect/Schema"
   *
   * const terms = await Effect.runPromise(S.decodeEffect(Vocabulary)(vocabulary))
   * const input = PointerInput.make({ vocabulary: terms, prefix: "inv", tenant: "Tenant", slices: [], enrolment: [], placements: [] })
   * const found = pointerFindings(input, { Unlisted: S.String }, {})
   * A.some(found, (item) => item.entry === "Unlisted" && item.rule === "P1") // => true
   * ```
   */
  (input: PointerInput, enrolled: EnrolledSchemas, variants: VariantSchemas): ReadonlyArray<PointerFinding>
} = dual(
  3,
  (input: PointerInput, enrolled: EnrolledSchemas, variants: VariantSchemas): ReadonlyArray<PointerFinding> => {
    const context: Context = Struct.assign(input, { enrolled, local: localOf(input.prefix) })
    const keys = A.map(input.enrolment, EnrolmentEntry.keyOf)
    const listed = R.keys(enrolled)
    const p1 = [
      ...A.map(A.difference(keys, listed), (key) =>
        finding(key, "P1", O.none(), "enrolment.json lists it, Enrolled.data.ts does not")
      ),
      ...A.map(A.difference(listed, keys), (key) =>
        finding(key, "P1", O.none(), "Enrolled.data.ts maps it, enrolment.json does not")
      ),
      ...A.map(
        A.filter(A.dedupe(keys), (key) => A.filter(keys, (other) => other === key).length > 1),
        (key) => finding(key, "P1", O.none(), "enrolment.json lists it twice")
      )
    ]
    const perEntry = A.flatMap(input.enrolment, (entry) => {
      const key = EnrolmentEntry.keyOf(entry)
      return O.match(R.get(enrolled, key), {
        onNone: () => [],
        onSome: (schema) =>
          EnrolmentEntry.match(entry, {
            record: () => [
              ...recordFindings(schema, context, key),
              ...variantFindings(schema, key, R.get(variants, key)),
              ...placementFindings(schema, key, input.placements)
            ],
            scheme: () => {
              const local = O.flatMap(schemaTermOf(schema.ast), context.local)
              const pointed = O.flatMap(local, (name) =>
                O.map(R.get(input.vocabulary.schemes, name), (scheme) => Tuple.make(name, scheme))
              )
              const literals = literalsOf(schema.ast)
              if (O.isNone(pointed) || O.isNone(literals)) {
                return [finding(key, "P2", O.none(), "the schema is no union of literals pointing at a scheme")]
              }
              const [name, scheme] = pointed.value
              return schemeNotationFindings(scheme, name, schema.ast, literals, key, O.none())
            },
            collection: (collection) => collectionFindings(schema, context, collection),
            noTerm: () => noTermFindings(schema, context, key)
          })
      })
    })
    const recordKeys = A.map(A.filter(input.enrolment, EnrolmentEntry.isAnyOf(["record"])), EnrolmentEntry.keyOf)
    const records = A.filterMap(
      recordKeys,
      Filter.fromPredicateOption((key) => R.get(enrolled, key))
    )
    const used = A.flatMap(records, (schema) => propertiesNamed(schema, context))
    // A retired property is left out of P11: P14 refuses every mark that would name it (V14).
    const properties = A.filter(
      [
        ...R.collect(input.vocabulary.objectProperties, (key, term) => [key, term.evidence] as const),
        ...R.collect(input.vocabulary.datatypeProperties, (key, term) => [key, term.evidence] as const)
      ],
      ([key]) => !retiredProperty(input.vocabulary, key)
    )
    const p11 = A.map(
      A.filter(properties, ([key, evidence]) => !A.contains(used, key) && O.isNone(evidence)),
      ([key]) =>
        finding("vocabulary", "P11", O.some(key), "no mark of an enrolled record names it, and it states no evidence")
    )
    const strayRows = A.map(
      A.filter(input.placements, (row) => !A.contains(recordKeys, row.entry)),
      (row) => finding(row.entry, "P13", O.some(row.field), "the table names an entry that is not an enrolled record")
    )
    const strayVariants = A.map(
      A.filter(R.keys(variants), (key) => !A.contains(recordKeys, key)),
      (key) =>
        finding(key, "P10", O.none(), "Enrolled.data.ts maps variants for an entry that is not an enrolled record")
    )
    return [...p1, ...perEntry, ...p11, ...strayRows, ...strayVariants]
  }
)
