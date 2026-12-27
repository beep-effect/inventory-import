/**
 * Gate 4's coherence rules: what must hold across the entries of a decoded vocabulary, its list of classes allowed no
 * gist parent, and the decision log's headings. Each broken rule is one `Finding`, data that names the rule and the
 * term's key; nothing here fails or throws.
 *
 * **Details**
 *
 * Do not break: the rules read only their arguments. No file is read, no vocabulary of any one project is imported,
 * and no term's name is written here. C12 asks only whether a named decision number is in the set it is given; it
 * never reads what the decision says.
 *
 * Rules the decoded value already holds are not repeated: a scheme key ends in `Scheme`, a notation is unique in its
 * scheme, a label and a definition are not empty (C2), a datatype is in the registry, a tag is one of decision 18's
 * nine, a version is a semantic version, a retirement with no successor states its reason, and a retired term keeps
 * its label and definition. C14 (a category's place), C15 (a retirement, report 05's V14) and C16 (what an identity
 * criterion rests on, report 05's V18) are named after report 14 section 6.4's thirteen. C16 reads what a criterion
 * states it rests on and never its sentence: a word match cannot tell "the named level" from a name.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Data from "effect/Data"
import * as Filter from "effect/Filter"
import { dual, identity } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as Iterable from "effect/Iterable"
import * as MutableHashMap from "effect/MutableHashMap"
import * as MutableHashSet from "effect/MutableHashSet"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as SemVer from "effect/SemVer"
import * as Str from "effect/String"
import * as Tuple from "effect/Tuple"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import type { ClassTerm, Vocabulary } from "./Model.schema.ts"
import {
  ClassKey,
  Definition,
  Deprecation,
  Designation,
  GistProperty,
  IdentityCriterion,
  KindTag,
  ParentLink,
  RangeTarget,
  Ratification,
  XsdDatatype
} from "./Model.schema.ts"
import { $I } from "./internal/identity.ts"

// ---------------------------------------------------------------------------------------------------------------
// The inputs and the finding
// ---------------------------------------------------------------------------------------------------------------

/**
 * One class allowed no gist parent, and why
 *
 * **Details**
 *
 * One class allowed no gist parent (decision 97): the class's key, the reason its `none` parent must state word for
 * word, and the decision that allowed it.
 *
 * **Example** (Recording why a class has no gist parent)
 *
 * ```ts
 * import { Ratification } from "@beep/vocabulary/Model"
 * import { ParentException } from "@beep/vocabulary/Rules"
 *
 * const genre = ParentException.make({ class: "Genre", reason: "The class names a local genre.", ratification: Ratification.make({ decision: 2 }) })
 * genre.ratification.decision
 * // => 2
 * ```
 *
 * @see {@link ParentException.Encoded} for fields such as `class` and `reason`
 * @category models
 */
export class ParentException extends S.Opaque<ParentException, { readonly brand: unique symbol }>()(
  S.Struct({
    class: ClassKey.pipe(S.annotateKey({ description: "The key of the class allowed no gist parent" })),
    reason: Definition.pipe(S.annotateKey({ description: "Why no gist class fits; the class's parent says the same" })),
    ratification: Ratification.pipe(S.annotateKey({ description: "The decision that allowed it" }))
  }).pipe($I.annotate("ParentException", { description: "One class allowed no gist parent, and why" }))
) {}

export declare namespace ParentException {
  /**
   * `ParentException` on the wire.
   *
   * @see {@link ParentException} for the schema that checks fields such as `class` and `reason`
   * @category models
   */
  export interface Encoded {
    readonly class: ClassKey.Encoded
    readonly reason: Definition.Encoded
    readonly ratification: Ratification.Encoded
  }
}

/**
 * The classes allowed no gist parent
 *
 * **Details**
 *
 * The committed list of classes allowed no gist parent, in the order it is written.
 *
 * @see {@link ExceptionList.Encoded} for the list of parent exceptions
 * @category models
 */
export const ExceptionList = S.Array(
  ParentException.annotateKey({ description: "One class allowed no gist parent" }).pipe(S.Opaque<ParentException>())
).pipe(
  $I.annotate("ExceptionList", { description: "The classes allowed no gist parent" }),
  withStatics((schema) => ({
    decodeEffect: S.decodeEffect(schema),
    decodeUnknownEffect: S.decodeUnknownEffect(schema)
  }))
)
export type ExceptionList = typeof ExceptionList.Type

export declare namespace ExceptionList {
  /**
   * `ExceptionList` on the wire.
   *
   * @see {@link ExceptionList} for the schema that checks the list of parent exceptions
   * @category models
   */
  export type Encoded = ReadonlyArray<ParentException.Encoded>
}

/**
 * A coherence rule of gate 4
 *
 * **Details**
 *
 * The rules gate 4 runs, by their names in report 14 section 6.4, and C14 to C16 after them. C2 is not here (the
 * file's header says why).
 *
 * @see {@link RuleId.Encoded} for the input alternatives including `"C1"` and `"C3"`
 * @category models
 */
export const RuleId = LiteralKit([
  "C1",
  "C3",
  "C4",
  "C5",
  "C6",
  "C7",
  "C8",
  "C9",
  "C10",
  "C11",
  "C12",
  "C13",
  "C14",
  "C15",
  "C16"
]).pipe($I.annotate("RuleId", { description: "A coherence rule of gate 4" }))
export type RuleId = typeof RuleId.Type

export declare namespace RuleId {
  /**
   * `RuleId` on the wire.
   *
   * @see {@link RuleId} for the schema that distinguishes the cases including `"C1"` and `"C3"`
   * @category models
   */
  export type Encoded =
    | "C1"
    | "C3"
    | "C4"
    | "C5"
    | "C6"
    | "C7"
    | "C8"
    | "C9"
    | "C10"
    | "C11"
    | "C12"
    | "C13"
    | "C14"
    | "C15"
    | "C16"
}

/**
 * The table of the vocabulary a finding's key belongs to
 *
 * **Details**
 *
 * Which table of the vocabulary the finding's key is a key of.
 *
 * @see {@link TermKind.Encoded} for the input alternatives including `"Class"` and `"ObjectProperty"`
 * @category models
 */
export const TermKind = LiteralKit([
  "Class",
  "ObjectProperty",
  "DatatypeProperty",
  "Scheme",
  "Concept",
  "Gist",
  "Exception",
  "Vocabulary"
]).pipe($I.annotate("RulesTermKind", { description: "The table of the vocabulary a finding's key belongs to" }))
export type TermKind = typeof TermKind.Type

export declare namespace TermKind {
  /**
   * `TermKind` on the wire.
   *
   * @see {@link TermKind} for the schema that distinguishes the cases including `"Class"` and `"ObjectProperty"`
   * @category models
   */
  export type Encoded =
    | "Class"
    | "ObjectProperty"
    | "DatatypeProperty"
    | "Scheme"
    | "Concept"
    | "Gist"
    | "Exception"
    | "Vocabulary"
}

/**
 * One broken coherence rule, naming the term
 *
 * **Details**
 *
 * One broken rule. `key` is the term's key in its table; a concept's is `<scheme>-<notation>`, an exception entry's
 * is its class key, and the vocabulary's own (C13) is its namespace.
 *
 * @see {@link Finding.Encoded} for fields such as `rule` and `kind`
 * @category models
 */
export class Finding extends S.Opaque<Finding, { readonly brand: unique symbol }>()(
  S.Struct({
    rule: RuleId.pipe(S.annotateKey({ description: "The rule that is broken" })),
    kind: TermKind.pipe(S.annotateKey({ description: "The table the key is a key of" })),
    key: S.String.check(S.isMinLength(1), S.isMaxLength(200)).pipe(
      S.annotateKey({ description: "The key of the term that breaks it" })
    ),
    // No upper bound: a sentence quotes what the vocabulary wrote (two versions, with any build metadata), and a cap
    // would make the gate throw on a vocabulary that decoded, losing every finding.
    detail: S.String.check(S.isNonEmpty()).pipe(S.annotateKey({ description: "What is wrong, in one sentence" }))
  }).pipe($I.annotate("Finding", { description: "One broken coherence rule, naming the term" }))
) {}

export declare namespace Finding {
  /**
   * `Finding` on the wire.
   *
   * @see {@link Finding} for the schema that checks fields such as `rule` and `kind`
   * @category models
   */
  export interface Encoded {
    readonly rule: RuleId.Encoded
    readonly kind: TermKind.Encoded
    readonly key: string
    readonly detail: string
  }
}

/**
 * What gate 4 reads: the decoded vocabulary, its exception list, and the decision numbers that have a heading.
 *
 * @category models
 */
export type CoherenceInput = {
  readonly vocabulary: Vocabulary
  readonly exceptions: ExceptionList
  readonly decisions: HashSet.HashSet<number>
}

// ---------------------------------------------------------------------------------------------------------------
// The decision log's headings
// ---------------------------------------------------------------------------------------------------------------

const headingPattern = /^### ([1-9][0-9]*)\. /
const isDecisionNumber = S.is(Ratification.fields.decision)

/**
 * The decision numbers a decision log answers: every line that begins `### <n>. `. A combined heading
 * (`### 39 and 43.`) gives neither number, and an open decision, a table row, has no heading.
 *
 * **Example** (Counting only individually numbered decisions)
 *
 * ```ts
 * import * as HashSet from "effect/HashSet"
 * import { decisionHeadings } from "@beep/vocabulary/Rules"
 *
 * const decisions = decisionHeadings("### 97. A class with no gist parent\n### 39 and 43. Combined")
 * HashSet.has(decisions, 97)
 * // => true
 * HashSet.size(decisions)
 * // => 1
 * ```
 *
 * @category converting
 */
export const decisionHeadings = (text: string): HashSet.HashSet<number> =>
  HashSet.fromIterable(
    A.filterMap(Str.split(text, /\r?\n/), (line) =>
      Str.match(headingPattern)(line).pipe(
        O.flatMap((found) => O.flatMap(A.get(found, 1), Num.parse)),
        // A number no ratification can name (past a safe integer, or Infinity) is no decision heading.
        O.filter(isDecisionNumber),
        Result.fromOption(() => undefined)
      )
    )
  )

// ---------------------------------------------------------------------------------------------------------------
// The rules
// ---------------------------------------------------------------------------------------------------------------

const finding: {
  (kind: TermKind, key: string, detail: string): (rule: RuleId) => Finding
  (rule: RuleId, kind: TermKind, key: string, detail: string): Finding
} = dual(4, (rule: RuleId, kind: TermKind, key: string, detail: string): Finding =>
  Finding.make({ rule, kind, key, detail })
)

const isLocalParent = ParentLink.isAnyOf(["Local"])

const gistParentName = (term: ClassTerm): O.Option<string> =>
  ParentLink.matchOrElse(term.parent, { Gist: ({ name }) => O.some(name) }, () => O.none<string>())

const localParentKey = (term: ClassTerm): O.Option<string> =>
  ParentLink.matchOrElse(term.parent, { Local: ({ key }) => O.some(key) }, () => O.none<string>())

const noParentReason = (term: ClassTerm): O.Option<string> =>
  ParentLink.matchOrElse(term.parent, { None: ({ reason }) => O.some(reason) }, () => O.none<string>())

/**
 * Every key reached from `from` by following `next` once or more. Each key is visited once, so the walk ends on a
 * cycle; `from` is among the result only when a chain comes back to it.
 */
const reached: {
  (next: (key: string) => ReadonlyArray<string>): (from: string) => HashSet.HashSet<string>
  (from: string, next: (key: string) => ReadonlyArray<string>): HashSet.HashSet<string>
} = dual(2, (from: string, next: (key: string) => ReadonlyArray<string>): HashSet.HashSet<string> => {
  const empty = HashSet.empty<string>()
  const frontier: ReadonlyArray<string> = [from]
  const levels = Iterable.unfold({ seen: empty, frontier }, ({ seen, frontier }) => {
    const fresh = A.dedupe(A.filter(A.flatMap(frontier, next), (key) => !HashSet.has(seen, key)))
    if (A.isReadonlyArrayEmpty(fresh)) return O.none()
    const reached = A.reduce(fresh, seen, (keys, key) => HashSet.add(keys, key))
    return O.some([reached, { seen: reached, frontier: fresh }])
  })
  return Iterable.reduce(levels, empty, (_, reached) => reached)
})

/** A class's parents in the vocabulary: its local identity-bearing parent, then its category parents (decision 12). */
const classParents =
  (vocabulary: Vocabulary) =>
  (key: string): ReadonlyArray<string> =>
    O.match(R.get(vocabulary.classes, key), {
      onNone: () => [],
      onSome: (term) => [...A.fromOption(localParentKey(term)), ...term.categoryParents]
    })

/** A gist class and its ancestors, including when the range names the gist class directly. */
const gistLineage: {
  (key: string): (vocabulary: Vocabulary) => ReadonlyArray<string>
  (vocabulary: Vocabulary, key: string): ReadonlyArray<string>
} = dual(2, (vocabulary: Vocabulary, key: string): ReadonlyArray<string> => {
  const gistParent = (name: string): ReadonlyArray<string> =>
    R.get(vocabulary.gist.classes, name).pipe(
      O.flatMap((gist) => gist.parent),
      A.fromOption
    )
  return [key, ...A.fromIterable(reached(key, gistParent))]
})

/** The gist classes a class falls under: the gist parent of the class or of any class above it, and their ancestors. */
const gistAncestors: {
  (key: string): (vocabulary: Vocabulary) => HashSet.HashSet<string>
  (vocabulary: Vocabulary, key: string): HashSet.HashSet<string>
} = dual(2, (vocabulary: Vocabulary, key: string): HashSet.HashSet<string> => {
  const lineage = [key, ...A.fromIterable(reached(key, classParents(vocabulary)))]
  const named = A.filterMap(
    lineage,
    Filter.fromPredicateOption((cls) => O.flatMap(R.get(vocabulary.classes, cls), gistParentName))
  )
  return HashSet.fromIterable(A.flatMap(named, (name) => gistLineage(vocabulary, name)))
})

const tables = (vocabulary: Vocabulary): ReadonlyArray<readonly [TermKind, ReadonlyArray<string>]> => [
  ["Class", R.keys(vocabulary.classes)],
  ["ObjectProperty", R.keys(vocabulary.objectProperties)],
  ["DatatypeProperty", R.keys(vocabulary.datatypeProperties)],
  ["Scheme", R.keys(vocabulary.schemes)]
]

/** C1: a key names one term across classes, properties and schemes. Reported at each table after the first. */
const c1 = (vocabulary: Vocabulary): ReadonlyArray<Finding> => {
  const [, collisions] = A.mapAccum(tables(vocabulary), HashSet.empty<string>(), (earlier, [kind, keys]) => [
    A.reduce(keys, earlier, (seen, key) => HashSet.add(seen, key)),
    A.flatMap(keys, (key) =>
      HashSet.has(earlier, key) ? [finding("C1", kind, key, `The key ${key} is used by more than one term.`)] : []
    )
  ])
  return A.flatten(collisions)
}

/** True when following local and category parents from `start` comes back to it. */
const onCycle: {
  (start: string): (vocabulary: Vocabulary) => boolean
  (vocabulary: Vocabulary, start: string): boolean
} = dual(2, (vocabulary: Vocabulary, start: string): boolean =>
  HashSet.has(reached(start, classParents(vocabulary)), start)
)

/**
 * The classes whose chains of parents all end, settled from the top: first the classes with no parent in the
 * vocabulary, then each class when its last parent is settled. A class that is left over is on a cycle or below one.
 */
const settledClasses = (vocabulary: Vocabulary): HashSet.HashSet<string> => {
  const keys = R.keys(vocabulary.classes)
  const parentsOf = (key: string) =>
    A.filter(A.dedupe(classParents(vocabulary)(key)), (parent) => R.has(vocabulary.classes, parent))
  const links = A.flatMap(keys, (key) => A.map(parentsOf(key), (parent) => ({ parent, key })))
  const children = A.groupBy(links, ({ parent }) => parent)
  const open = MutableHashMap.fromIterable(A.map(keys, (key) => Tuple.make(key, A.length(parentsOf(key)))))
  const isOpen = (key: string) =>
    open.pipe(
      MutableHashMap.get(key),
      O.exists((count) => count > 0)
    )
  const closed = (parent: string): ReadonlyArray<string> =>
    O.match(R.get(children, parent), {
      onNone: () => [],
      onSome: A.flatMap(({ key }) => {
        open.pipe(MutableHashMap.modify(key, Num.decrement))
        return isOpen(key) ? [] : [key]
      })
    })
  const levels = Iterable.unfold(A.filter(keys, P.not(isOpen)), (level) =>
    A.isReadonlyArrayNonEmpty(level) ? O.some([level, A.flatMap(level, closed)]) : O.none()
  )
  return HashSet.fromIterable(Iterable.flatten(levels))
}

/** The classes on a cycle of parents. Only a class that `settledClasses` leaves over is walked on its own. */
const classCycleMembers = (vocabulary: Vocabulary): HashSet.HashSet<string> => {
  const settled = settledClasses(vocabulary)
  return HashSet.fromIterable(
    A.filter(R.keys(vocabulary.classes), (key) => !HashSet.has(settled, key) && onCycle(vocabulary, key))
  )
}

/**
 * C3: a gist parent is on the gist list, a local parent and each category parent are classes of the vocabulary, and
 * no class is its own ancestor through either kind of parent (decision 12).
 */
const c3 = (vocabulary: Vocabulary): ReadonlyArray<Finding> => {
  const cycle = classCycleMembers(vocabulary)
  return A.flatMap(R.toEntries(vocabulary.classes), ([key, term]) => [
    ...O.match(gistParentName(term), {
      onNone: () => [],
      onSome: (name) =>
        R.has(vocabulary.gist.classes, name)
          ? []
          : [finding("C3", "Class", key, `Its gist parent ${name} is not on the gist list.`)]
    }),
    ...O.match(localParentKey(term), {
      onNone: () => [],
      onSome: (parent) =>
        R.has(vocabulary.classes, parent)
          ? []
          : [finding("C3", "Class", key, `Its parent ${parent} is not a class of the vocabulary.`)]
    }),
    ...A.flatMap(term.categoryParents, (category) =>
      R.has(vocabulary.classes, category)
        ? []
        : [finding("C3", "Class", key, `Its category parent ${category} is not a class of the vocabulary.`)]
    ),
    ...(HashSet.has(cycle, key) ? [finding("C3", "Class", key, "Its chain of parents comes back to it.")] : [])
  ])
}

/**
 * C4 (decision 97): the classes with no parent are exactly the entries of the exception list, each with the same
 * reason, and the list names each class once.
 */
const c4: {
  (exceptions: ExceptionList): (vocabulary: Vocabulary) => ReadonlyArray<Finding>
  (vocabulary: Vocabulary, exceptions: ExceptionList): ReadonlyArray<Finding>
} = dual(2, (vocabulary: Vocabulary, exceptions: ExceptionList): ReadonlyArray<Finding> => {
  const [firstExceptions, byEntry] = A.mapAccum(
    exceptions,
    HashMap.empty<string, ParentException>(),
    (first, entry) => {
      const repeated = HashMap.has(first, entry.class)
      const parentless = R.get(vocabulary.classes, entry.class).pipe(O.flatMap(noParentReason), O.isSome)
      return [
        repeated ? first : HashMap.set(first, entry.class, entry),
        [
          ...(repeated ? [finding("C4", "Exception", entry.class, "The exception list names this class twice.")] : []),
          ...(parentless
            ? []
            : [
                finding(
                  "C4",
                  "Exception",
                  entry.class,
                  "The exception list names a class that has a parent or does not exist."
                )
              ])
        ]
      ]
    }
  )
  const fromClasses = A.flatMap(R.toEntries(vocabulary.classes), ([key, term]) =>
    O.match(noParentReason(term), {
      onNone: () => [],
      onSome: (reason) =>
        firstExceptions.pipe(
          HashMap.get(key),
          O.match({
            onNone: () => [finding("C4", "Class", key, "It has no parent and no entry on the exception list.")],
            onSome: (entry) =>
              Definition.equivalence(entry.reason, reason)
                ? []
                : [finding("C4", "Class", key, "Its reason differs from its entry on the exception list.")]
          })
        )
    })
  )
  return A.appendAll(fromClasses, A.flatten(byEntry))
})

/**
 * The gist classes on a cycle of gist parents, a self-parent included, each walked once: a walk stops at a class on the
 * list it has already classified, and a class that only leads into a cycle is not on it. A loop, not a recursion: a
 * chain of 20,000 gist parents ran out of stack one frame a level.
 */
const gistCycleMembers = (vocabulary: Vocabulary): HashSet.HashSet<string> => {
  const parentOf = (name: string): O.Option<string> =>
    O.flatMap(R.get(vocabulary.gist.classes, name), (gist) => gist.parent)
  const cycleMembers = (function* (): Generator<string> {
    // These keys have already had their entire parent chain classified.
    const classified = MutableHashSet.empty<string>()
    for (const start of R.keys(vocabulary.gist.classes)) {
      const onPath = MutableHashSet.empty<string>()
      const path = A.unfold(O.fromUndefinedOr(start), (current) => {
        if (
          O.isNone(current) ||
          !R.has(vocabulary.gist.classes, current.value) ||
          MutableHashSet.has(classified, current.value) ||
          MutableHashSet.has(onPath, current.value)
        )
          return O.none()
        MutableHashSet.add(onPath, current.value)
        return O.some([current.value, parentOf(current.value)])
      })
      const end = O.flatMap(A.last(path), parentOf)
      if (O.isSome(end) && MutableHashSet.has(onPath, end.value)) {
        yield* A.dropWhile(path, (name) => name !== end.value)
      }
      A.forEach(path, (name) => MutableHashSet.add(classified, name))
    }
  })()
  return HashSet.fromIterable(cycleMembers)
}

/**
 * C5 (decision 14): the gist list is closed upward, each gist class's parent is on it, and no gist class is its own
 * ancestor. A cycle is refused here so that every later walk up the gist ancestors (a projection's named ancestors, a
 * range that is the parent's class or an ancestor of it) ends.
 */
const c5 = (vocabulary: Vocabulary): ReadonlyArray<Finding> => {
  const cycle = gistCycleMembers(vocabulary)
  return A.flatMap(R.toEntries(vocabulary.gist.classes), ([name, gist]) => [
    ...O.match(gist.parent, {
      onNone: () => [],
      onSome: (parent) =>
        R.has(vocabulary.gist.classes, parent)
          ? []
          : [finding("C5", "Gist", name, `Its gist parent ${parent} is not on the gist list.`)]
    }),
    ...(HashSet.has(cycle, name) ? [finding("C5", "Gist", name, "Its chain of gist parents comes back to it.")] : [])
  ])
}

/**
 * C6 (decision 15): each disjoint pair names two different classes on the gist list, and no two pairs name the same
 * classes, in either order. A name not on the list is reported at that name; a pair naming one class twice, or
 * repeating an earlier pair, at its first name. A class disjoint with itself has no instance, so every term under it
 * would fail the reasoner for a reason other than its own.
 */
const c6 = (vocabulary: Vocabulary): ReadonlyArray<Finding> => {
  const [, findings] = A.mapAccum(vocabulary.gist.disjointPairs, HashSet.empty<string>(), (seen, pair) => {
    const key = A.join(A.sort(pair, Str.Order), ":")
    const repeated = HashSet.has(seen, key)
    return [
      HashSet.add(seen, key),
      [
        ...A.flatMap(pair, (name) =>
          R.has(vocabulary.gist.classes, name)
            ? []
            : [finding("C6", "Gist", name, `A disjoint pair names ${name}, which is not on the gist list.`)]
        ),
        ...(pair[0] === pair[1] ? [finding("C6", "Gist", pair[0], `A disjoint pair names ${pair[0]} twice.`)] : []),
        ...(repeated
          ? [finding("C6", "Gist", pair[0], `The disjoint pair of ${pair[0]} and ${pair[1]} is stated twice.`)]
          : [])
      ]
    ]
  })
  return A.flatten(findings)
}

// The word a finding reads for each identity criterion, and the absence of one.
const identityWord = { Stated: "stated", Inherited: "inherited", Absent: "absent" } as const

/**
 * The identity criterion each tag carries (report 05's V17, as far as the metamodel holds it): a rigid sort states
 * its own, a subkind, phase or role inherits its bearer's, and a category supplies none (decision 12).
 */
const identityByTag: R.ReadonlyRecord<KindTag, keyof typeof identityWord> = {
  Kind: "Stated",
  Subkind: "Inherited",
  Role: "Inherited",
  Phase: "Inherited",
  Relator: "Stated",
  Event: "Stated",
  Information: "Stated",
  Category: "Absent",
  Value: "Stated"
}

// The word a finding reads for each tag.

/**
 * C7: a class's identity criterion agrees with its tag, and an inherited one has a local parent to inherit it from.
 * One finding a class: a criterion of the wrong shape is reported before a missing parent. A role with no local
 * parent is C11's alone: it has no bearer whose criterion it could inherit, and V17's `notApplicable` is not built.
 */
const c7 = (vocabulary: Vocabulary): ReadonlyArray<Finding> =>
  A.flatMap(R.toEntries(vocabulary.classes), ([key, term]) => {
    const expected = identityByTag[term.tag]
    const actual = O.match(term.identity, {
      onNone: (): "Absent" => "Absent",
      onSome: (identity) => identity.kind
    })
    const hasLocalParent = isLocalParent(term.parent)
    if (term.tag === "Role" && !hasLocalParent) {
      return []
    }
    if (expected !== actual) {
      return [
        finding(
          "C7",
          "Class",
          key,
          `It is tagged ${KindTag.tagWord(term.tag)}, so its identity criterion is ${identityWord[expected]}, not ${identityWord[actual]}.`
        )
      ]
    }
    return actual === "Inherited" && !hasLocalParent
      ? [finding("C7", "Class", key, "It inherits its identity criterion but has no parent in the vocabulary.")]
      : []
  })

const domainFindings: {
  (kind: TermKind, key: string, domain: O.Option<string>): (vocabulary: Vocabulary) => ReadonlyArray<Finding>
  (vocabulary: Vocabulary, kind: TermKind, key: string, domain: O.Option<string>): ReadonlyArray<Finding>
} = dual(4, (vocabulary: Vocabulary, kind: TermKind, key: string, domain: O.Option<string>): ReadonlyArray<Finding> =>
  O.match(domain, {
    onNone: () => [],
    onSome: (cls) =>
      R.has(vocabulary.classes, cls)
        ? []
        : [finding("C8", kind, key, `Its domain ${cls} is not a class of the vocabulary.`)]
  })
)

/** C8: a property's domain is a class of the vocabulary or absent; an object property's range is a class or scheme of it. */
const c8 = (vocabulary: Vocabulary): ReadonlyArray<Finding> =>
  A.appendAll(
    A.flatMap(R.toEntries(vocabulary.objectProperties), ([key, term]) => [
      ...domainFindings(vocabulary, "ObjectProperty", key, term.domain),
      ...RangeTarget.match(term.range, {
        External: ({ key: name }) =>
          name === "Unspecified" || R.has(vocabulary.gist.classes, name)
            ? []
            : [finding("C8", "ObjectProperty", key, "Unknown gist range.")],
        Class: (range) =>
          R.has(vocabulary.classes, range.key)
            ? []
            : [finding("C8", "ObjectProperty", key, `Its range ${range.key} is not a class of the vocabulary.`)],
        Scheme: (range) =>
          R.has(vocabulary.schemes, range.key)
            ? []
            : [finding("C8", "ObjectProperty", key, `Its range ${range.key} is not a scheme of the vocabulary.`)]
      })
    ]),
    A.flatMap(R.toEntries(vocabulary.datatypeProperties), ([key, term]) =>
      domainFindings(vocabulary, "DatatypeProperty", key, term.domain)
    )
  )

/** True when the class `key` falls under the gist class `gist` names, or when `gist` names none. */
const domainFits: {
  (key: O.Option<string>, gist: O.Option<string>): (vocabulary: Vocabulary) => boolean
  (vocabulary: Vocabulary, key: O.Option<string>, gist: O.Option<string>): boolean
} = dual(3, (vocabulary: Vocabulary, key: O.Option<string>, gist: O.Option<string>): boolean =>
  O.match(gist, {
    onNone: () => true,
    onSome: (name) => O.exists(key, (cls) => HashSet.has(gistAncestors(vocabulary, cls), name))
  })
)

const domainCheck: {
  (
    kind: TermKind,
    key: string,
    domain: O.Option<string>,
    gist: GistProperty
  ): (vocabulary: Vocabulary) => ReadonlyArray<Finding>
  (
    vocabulary: Vocabulary,
    kind: TermKind,
    key: string,
    domain: O.Option<string>,
    gist: GistProperty
  ): ReadonlyArray<Finding>
} = dual(
  5,
  (
    vocabulary: Vocabulary,
    kind: TermKind,
    key: string,
    domain: O.Option<string>,
    gist: GistProperty
  ): ReadonlyArray<Finding> =>
    domainFits(vocabulary, domain, gist.domain)
      ? []
      : [finding("C9", kind, key, "Its domain does not fall under the domain of the gist property it sits under.")]
)

/**
 * C9 (decision 16): a gist property's declared domain and class range are gist classes on the gist list, reported at
 * the gist property, as C6 reports a disjoint pair's name; a property's gist parent is a gist property of its own kind
 * on the gist list, and the property's domain and range fall under that gist property's. A domain falls under a gist
 * class its class reaches through its parents, category parents included; a scheme range falls under no gist class,
 * since concepts are typed by SKOS only (decision 17); a datatype falls under the same datatype only. A gist property
 * that declares no domain or range accepts any. A gist property no property sits under is not refused, as C5 refuses
 * no gist class that no class reaches.
 */
const c9 = (vocabulary: Vocabulary): ReadonlyArray<Finding> => {
  const parentOf = (name: string): O.Option<GistProperty> => R.get(vocabulary.gist.properties, name)
  const missing: {
    (key: string, name: string): (kind: TermKind) => Finding
    (kind: TermKind, key: string, name: string): Finding
  } = dual(3, (kind: TermKind, key: string, name: string): Finding =>
    finding("C9", kind, key, `Its gist parent ${name} is not on the gist list.`)
  )
  // A property's gist parent: nothing to say when it states none, C9's finding when the parent is off the gist list,
  // and otherwise what the property's own kind checks against it.
  const underParent = (property: {
    readonly kind: TermKind
    readonly key: string
    readonly subPropertyOf: O.Option<{ readonly name: string }>
    readonly against: (parent: { readonly name: string; readonly gist: GistProperty }) => ReadonlyArray<Finding>
  }): ReadonlyArray<Finding> =>
    O.match(property.subPropertyOf, {
      onNone: () => [],
      onSome: ({ name }) =>
        O.match(parentOf(name), {
          onNone: () => [missing(property.kind, property.key, name)],
          onSome: (gist) => property.against({ name, gist })
        })
    })
  const onList: {
    (part: string, declared: O.Option<string>): (name: string) => ReadonlyArray<Finding>
    (name: string, part: string, declared: O.Option<string>): ReadonlyArray<Finding>
  } = dual(3, (name: string, part: string, declared: O.Option<string>): ReadonlyArray<Finding> =>
    O.match(declared, {
      onNone: () => [],
      onSome: (cls) =>
        R.has(vocabulary.gist.classes, cls)
          ? []
          : [finding("C9", "Gist", name, `Its ${part} ${cls} is not on the gist list.`)]
    })
  )
  return [
    ...A.flatMap(R.toEntries(vocabulary.gist.properties), ([name, gist]) => [
      ...onList(name, "domain", gist.domain),
      ...GistProperty.match(gist, {
        Object: (relation) => onList(name, "range", relation.range),
        Datatype: () => []
      })
    ]),
    ...A.flatMap(R.toEntries(vocabulary.objectProperties), ([key, term]) =>
      underParent({
        kind: "ObjectProperty",
        key,
        subPropertyOf: term.subPropertyOf,
        against: ({ name, gist }) =>
          GistProperty.match(gist, {
            Datatype: () => [
              finding("C9", "ObjectProperty", key, `It is a relation and its gist parent ${name} an attribute.`)
            ],
            Object: (relation) => [
              ...domainCheck(vocabulary, "ObjectProperty", key, term.domain, relation),
              ...(RangeTarget.match(term.range, {
                External: ({ key: external }) =>
                  O.match(relation.range, {
                    onNone: () => true,
                    onSome: (parent) =>
                      external !== "Unspecified" && A.contains(gistLineage(vocabulary, external), parent)
                  }),
                Class: (range) => domainFits(vocabulary, O.some(range.key), relation.range),
                Scheme: () => O.isNone(relation.range)
              })
                ? []
                : [
                    finding(
                      "C9",
                      "ObjectProperty",
                      key,
                      `Its range does not fall under the range of its gist parent ${name}.`
                    )
                  ])
            ]
          })
      })
    ),
    ...A.flatMap(R.toEntries(vocabulary.datatypeProperties), ([key, term]) =>
      underParent({
        kind: "DatatypeProperty",
        key,
        subPropertyOf: term.subPropertyOf,
        against: ({ name, gist }) =>
          GistProperty.match(gist, {
            Object: () => [
              finding("C9", "DatatypeProperty", key, `It is an attribute and its gist parent ${name} a relation.`)
            ],
            Datatype: (attribute) => [
              ...domainCheck(vocabulary, "DatatypeProperty", key, term.domain, attribute),
              ...(O.match(attribute.range, {
                onNone: () => true,
                onSome: (datatype) => XsdDatatype.equivalence(datatype, term.datatype)
              })
                ? []
                : [
                    finding(
                      "C9",
                      "DatatypeProperty",
                      key,
                      `Its datatype is not the datatype of its gist parent ${name}.`
                    )
                  ])
            ]
          })
      })
    )
  ]
}

/** C10: a scheme has at least one concept, and a concept's `alsoInstanceOf` names a class of the vocabulary. */
const c10 = (vocabulary: Vocabulary): ReadonlyArray<Finding> =>
  A.flatMap(R.toEntries(vocabulary.schemes), ([schemeKey, scheme]) => [
    ...(R.isEmptyReadonlyRecord(scheme.concepts) ? [finding("C10", "Scheme", schemeKey, "It has no concept.")] : []),
    ...A.flatMap(R.toEntries(scheme.concepts), ([notation, concept]) =>
      O.match(concept.alsoInstanceOf, {
        onNone: () => [],
        onSome: (cls) =>
          R.has(vocabulary.classes, cls)
            ? []
            : [
                finding(
                  "C10",
                  "Concept",
                  `${schemeKey}-${notation}`,
                  `It is an individual of ${cls}, which is not a class of the vocabulary.`
                )
              ]
      })
    )
  ])

/** C11: a `role` class has a parent in the vocabulary, the kind it is a role of. */
const c11 = (vocabulary: Vocabulary): ReadonlyArray<Finding> =>
  A.flatMap(R.toEntries(vocabulary.classes), ([key, term]) =>
    term.tag === "Role" && !isLocalParent(term.parent)
      ? [finding("C11", "Class", key, "It is tagged role but has no parent in the vocabulary.")]
      : []
  )

const ratified: {
  (kind: TermKind, key: string, decision: number): (decisions: HashSet.HashSet<number>) => ReadonlyArray<Finding>
  (decisions: HashSet.HashSet<number>, kind: TermKind, key: string, decision: number): ReadonlyArray<Finding>
} = dual(
  4,
  (decisions: HashSet.HashSet<number>, kind: TermKind, key: string, decision: number): ReadonlyArray<Finding> =>
    HashSet.has(decisions, decision)
      ? []
      : [finding("C12", kind, key, `It names decision ${decision}, which has no heading in the decision log.`)]
)

/**
 * C12 (decisions 107 and 111): every term and every exception entry names a decision number that has a heading. Only
 * the number is checked, never what the decision says.
 */
const c12: {
  (exceptions: ExceptionList, decisions: HashSet.HashSet<number>): (vocabulary: Vocabulary) => ReadonlyArray<Finding>
  (vocabulary: Vocabulary, exceptions: ExceptionList, decisions: HashSet.HashSet<number>): ReadonlyArray<Finding>
} = dual(
  3,
  (vocabulary: Vocabulary, exceptions: ExceptionList, decisions: HashSet.HashSet<number>): ReadonlyArray<Finding> => [
    ...A.flatMap(R.toEntries(vocabulary.classes), ([key, term]) =>
      ratified(decisions, "Class", key, term.ratification.decision)
    ),
    ...A.flatMap(R.toEntries(vocabulary.objectProperties), ([key, term]) =>
      ratified(decisions, "ObjectProperty", key, term.ratification.decision)
    ),
    ...A.flatMap(R.toEntries(vocabulary.datatypeProperties), ([key, term]) =>
      ratified(decisions, "DatatypeProperty", key, term.ratification.decision)
    ),
    ...A.flatMap(R.toEntries(vocabulary.schemes), ([schemeKey, scheme]) => [
      ...ratified(decisions, "Scheme", schemeKey, scheme.ratification.decision),
      ...A.flatMap(R.toEntries(scheme.concepts), ([notation, concept]) =>
        ratified(decisions, "Concept", `${schemeKey}-${notation}`, concept.ratification.decision)
      )
    ]),
    ...A.flatMap(exceptions, (entry) => ratified(decisions, "Exception", entry.class, entry.ratification.decision))
  ]
)

/**
 * C13 (decision 24): the version is three numbers, with no pre-release or build part, and while it is `0.y` (before
 * publication) its third number is 0: any change advances `y`.
 */
const c13 = (vocabulary: Vocabulary): ReadonlyArray<Finding> => {
  const { build, major, patch, prerelease } = vocabulary.version
  return [
    ...(A.isReadonlyArrayNonEmpty(prerelease) || A.isReadonlyArrayNonEmpty(build)
      ? [finding("C13", "Vocabulary", vocabulary.namespace, "Its version has more than three numbers.")]
      : []),
    ...(major === 0 && patch !== 0
      ? [finding("C13", "Vocabulary", vocabulary.namespace, "Before publication its version is 0.y.0.")]
      : [])
  ]
}

/**
 * C14 (decision 12): a category parent is a class tagged category, named once; and a category is never a class's one
 * identity-bearing parent, since it supplies no identity criterion to inherit. A category parent that is no class at
 * all is C3's.
 */
const c14 = (vocabulary: Vocabulary): ReadonlyArray<Finding> =>
  A.flatMap(R.toEntries(vocabulary.classes), ([key, term]) => {
    const [, categoryFindings] = A.mapAccum(term.categoryParents, HashSet.empty<string>(), (seen, category) => {
      const repeated = HashSet.has(seen, category)
      return [
        HashSet.add(seen, category),
        [
          ...(O.exists(R.get(vocabulary.classes, category), (term) => term.tag !== "Category")
            ? [finding("C14", "Class", key, `Its category parent ${category} is not tagged category.`)]
            : []),
          ...(repeated ? [finding("C14", "Class", key, `It names the category parent ${category} twice.`)] : [])
        ]
      ]
    })
    return [
      ...A.flatten(categoryFindings),
      ...O.match(localParentKey(term), {
        onNone: () => [],
        onSome: (parent) =>
          O.exists(R.get(vocabulary.classes, parent), (parentTerm) => parentTerm.tag === "Category")
            ? [finding("C14", "Class", key, `Its one parent ${parent} is a category, which supplies no identity.`)]
            : []
      })
    ]
  })

type Retirable = { readonly deprecation: O.Option<Deprecation> }

const successorOf =
  <T extends Retirable>(table: R.ReadonlyRecord<string, T>) =>
  (key: string): ReadonlyArray<string> =>
    R.get(table, key).pipe(
      O.flatMap((term) => term.deprecation),
      O.flatMap((retired) =>
        Deprecation.matchOrElse(retired, { Replaced: ({ replacedBy }) => O.some(replacedBy) }, () => O.none<string>())
      ),
      A.fromOption
    )

/** The retirement findings of one table: a successor of the same table, no cycle of successors, a version not ahead. */
const retirements: {
  (
    vocabulary: Vocabulary,
    kind: TermKind,
    keyOf: (key: string) => string
  ): <T extends Retirable>(table: R.ReadonlyRecord<string, T>) => ReadonlyArray<Finding>
  <T extends Retirable>(
    table: R.ReadonlyRecord<string, T>,
    vocabulary: Vocabulary,
    kind: TermKind,
    keyOf: (key: string) => string
  ): ReadonlyArray<Finding>
} = dual(
  4,
  <T extends Retirable>(
    table: R.ReadonlyRecord<string, T>,
    vocabulary: Vocabulary,
    kind: TermKind,
    keyOf: (key: string) => string
  ): ReadonlyArray<Finding> =>
    A.flatMap(R.toEntries(table), ([key, term]) =>
      O.match(term.deprecation, {
        onNone: () => [],
        onSome: (retired) => [
          ...(SemVer.isGreaterThan(retired.since, vocabulary.version)
            ? [
                finding(
                  "C15",
                  kind,
                  keyOf(key),
                  `It is retired from ${SemVer.format(retired.since)}, after the vocabulary's ${SemVer.format(vocabulary.version)}.`
                )
              ]
            : []),
          ...Deprecation.match(retired, {
            Withdrawn: () => [],
            Replaced: ({ replacedBy }) =>
              !R.has(table, replacedBy)
                ? [finding("C15", kind, keyOf(key), `Its successor ${replacedBy} is not a term of the same table.`)]
                : HashSet.has(reached(key, successorOf(table)), key)
                  ? [finding("C15", kind, keyOf(key), "Its chain of successors comes back to it.")]
                  : []
          })
        ]
      })
    )
)

const isRetired: {
  (key: string): <T extends Retirable>(table: R.ReadonlyRecord<string, T>) => boolean
  <T extends Retirable>(table: R.ReadonlyRecord<string, T>, key: string): boolean
} = dual(2, <T extends Retirable>(table: R.ReadonlyRecord<string, T>, key: string): boolean =>
  O.exists(R.get(table, key), (term) => O.isSome(term.deprecation))
)

/** One finding when a live term's link names a retired term of the table: decision 33 drops the retired term's axioms. */
const liveLink: {
  (
    kind: TermKind,
    key: string,
    link: string,
    target: string
  ): <T extends Retirable>(table: R.ReadonlyRecord<string, T>) => ReadonlyArray<Finding>
  <T extends Retirable>(
    table: R.ReadonlyRecord<string, T>,
    kind: TermKind,
    key: string,
    link: string,
    target: string
  ): ReadonlyArray<Finding>
} = dual(
  5,
  <T extends Retirable>(
    table: R.ReadonlyRecord<string, T>,
    kind: TermKind,
    key: string,
    link: string,
    target: string
  ): ReadonlyArray<Finding> =>
    isRetired(table, target)
      ? [finding("C15", kind, key, `Its ${link} ${target} is retired; retarget the link or retire the term.`)]
      : []
)

/**
 * C15 (decision 33, report 05's V14): a retired term's successor is a term of its own table (a concept's, a notation of
 * its scheme), the successors form no cycle, and its retirement is not dated after the vocabulary's version. A
 * successor may itself retire later: the earlier edge stays the fact of that retirement. A live class's parent and
 * category parents, and a live property's domain and range, name no retired term.
 */
const c15 = (vocabulary: Vocabulary): ReadonlyArray<Finding> => {
  const { classes, datatypeProperties, objectProperties, schemes } = vocabulary
  const live = <T extends Retirable>(table: R.ReadonlyRecord<string, T>): ReadonlyArray<readonly [string, T]> =>
    A.filter(R.toEntries(table), ([, term]) => O.isNone(term.deprecation))
  return [
    ...retirements(classes, vocabulary, "Class", identity),
    ...retirements(objectProperties, vocabulary, "ObjectProperty", identity),
    ...retirements(datatypeProperties, vocabulary, "DatatypeProperty", identity),
    ...retirements(schemes, vocabulary, "Scheme", identity),
    ...A.flatMap(R.toEntries(schemes), ([schemeKey, scheme]) =>
      retirements(scheme.concepts, vocabulary, "Concept", (notation) => `${schemeKey}-${notation}`)
    ),
    ...A.flatMap(live(classes), ([key, term]) => [
      ...A.flatMap(A.fromOption(localParentKey(term)), (parent) => liveLink(classes, "Class", key, "parent", parent)),
      ...A.flatMap(term.categoryParents, (category) => liveLink(classes, "Class", key, "category parent", category))
    ]),
    ...A.flatMap(live(objectProperties), ([key, term]) => [
      ...A.flatMap(A.fromOption(term.domain), (domain) => liveLink(classes, "ObjectProperty", key, "domain", domain)),
      ...RangeTarget.match(term.range, {
        External: () => [],
        Class: (range) => liveLink(classes, "ObjectProperty", key, "range", range.key),
        Scheme: (range) => liveLink(schemes, "ObjectProperty", key, "range", range.key)
      })
    ]),
    ...A.flatMap(live(datatypeProperties), ([key, term]) =>
      A.flatMap(A.fromOption(term.domain), (domain) => liveLink(classes, "DatatypeProperty", key, "domain", domain))
    )
  ]
}

/** The properties a class's stated criterion rests on; none for an inherited criterion or a class with none. */
const basisOf = (term: ClassTerm): ReadonlyArray<string> =>
  O.match(term.identity, {
    onNone: () => [],
    onSome: (identity) =>
      IdentityCriterion.match(identity, {
        Stated: (stated) => stated.restsOn,
        Inherited: () => []
      })
  })

/** What the vocabulary says of a property key: no such property, a property with no designation, or its designation. */
type PropertyDesignation = Data.TaggedEnum<{
  readonly Unknown: {}
  readonly Plain: {}
  readonly Designated: { readonly designation: Designation }
}>
const PropertyDesignation = Data.taggedEnum<PropertyDesignation>()

/** A property's designation, a relation's or an attribute's: `Unknown` when the vocabulary has no property of that key. */
const designationOf: {
  (key: string): (vocabulary: Vocabulary) => PropertyDesignation
  (vocabulary: Vocabulary, key: string): PropertyDesignation
} = dual(2, (vocabulary: Vocabulary, key: string): PropertyDesignation =>
  R.get(vocabulary.objectProperties, key).pipe(
    O.map((term) => term.designation),
    O.orElse(() => O.map(R.get(vocabulary.datatypeProperties, key), (term) => term.designation)),
    O.match({
      onNone: () => PropertyDesignation.Unknown(),
      onSome: O.match({
        onNone: () => PropertyDesignation.Plain(),
        onSome: (designation) => PropertyDesignation.Designated({ designation })
      })
    })
  )
)

/**
 * C16 (decision 146, report 05's V18): a stated identity criterion rests only on properties of the vocabulary, and on
 * none whose values are a name or an email, since two parties may share a name and one may change its address (report
 * 04's CQ-I08). Only the basis the criterion states is read, never its sentence, so a criterion whose basis is left
 * empty passes; report 05's review list of sentences is not kept here.
 */
const c16 = (vocabulary: Vocabulary): ReadonlyArray<Finding> =>
  A.flatMap(R.toEntries(vocabulary.classes), ([key, term]) =>
    A.flatMap(basisOf(term), (property) =>
      PropertyDesignation.$match(designationOf(vocabulary, property), {
        Unknown: () => [
          finding(
            "C16",
            "Class",
            key,
            `Its identity criterion rests on ${property}, which is not a property of the vocabulary.`
          )
        ],
        Plain: () => [],
        Designated: ({ designation }) => [
          finding(
            "C16",
            "Class",
            key,
            `Its identity criterion rests on ${property}, whose values are ${Designation.match(designation, {
              Name: () => "a name",
              Email: () => "an email address"
            })}, which tells nothing apart.`
          )
        ]
      })
    )
  )

/**
 * Gate 4: every broken coherence rule of a decoded vocabulary, in rule order, then in the order the terms are written.
 * An empty result means the vocabulary is coherent. The caller decodes the vocabulary and the exception list first,
 * and reads the decision numbers with {@link decisionHeadings}.
 *
 * @category getters
 */
export const coherenceFindings = (input: CoherenceInput): ReadonlyArray<Finding> => {
  const { decisions, exceptions, vocabulary } = input
  return [
    ...c1(vocabulary),
    ...c3(vocabulary),
    ...c4(vocabulary, exceptions),
    ...c5(vocabulary),
    ...c6(vocabulary),
    ...c7(vocabulary),
    ...c8(vocabulary),
    ...c9(vocabulary),
    ...c10(vocabulary),
    ...c11(vocabulary),
    ...c12(vocabulary, exceptions, decisions),
    ...c13(vocabulary),
    ...c14(vocabulary),
    ...c15(vocabulary),
    ...c16(vocabulary)
  ]
}
