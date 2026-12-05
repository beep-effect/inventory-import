/**
 * The shapes a document's frontmatter values take, as the YAML reader gives them (YAML 1.2 with the core schema, so a
 * day such as `2026-12-03` is text): words, a day, a list of words, a path, a lifecycle's literal set, the trust field
 * `generated`. Each carries an `expected` annotation, the words a refusal prints for a value of the wrong shape, so a
 * schema of a document type says once what each key takes and the check reads it back from the schema.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { CalendarDay } from "@beep/schema/LocalDate"

import { $I } from "../../internal/identity.ts"
import { CivilDay } from "../../internal/time.ts"

/** Rejects unexpected keys before a struct can discard them during decoding. */
export const closedFields = <const Fields extends S.Struct.Fields>(struct: S.Struct<Fields>) => {
  const undeclared = S.String.check(S.makeFilter((key) => !R.has(struct.fields, key)))
  return struct.rebuild(S.StructWithRest(struct, [S.Record(undeclared, S.Never)]).ast)
}

/**
 * Names in a sentence as choices: `a`, `a or b`, `a, b or c`.
 *
 * **Example** (Names in a sentence as choices: a, a or b, a, b or c)
 *
 * ```ts
 * import { choicesSaid } from "./FrontmatterValue.schema.ts"
 *
 * choicesSaid(["active", "done", "dropped"]) // => "active, done or dropped"
 * ```
 *
 * @category rendering
 */
export const choicesSaid = (names: A.NonEmptyReadonlyArray<string>): string =>
  names.length === 1 ? A.headNonEmpty(names) : `${A.join(A.initNonEmpty(names), ", ")} or ${A.lastNonEmpty(names)}`

/**
 * Words a frontmatter key holds, never empty
 *
 * **Details**
 *
 * Words a frontmatter key holds: text, never empty.
 *
 * @category models
 */
export const DocumentText = S.NonEmptyString.pipe(
  $I.annotate("DocumentText", { description: "Words a frontmatter key holds, never empty", expected: "text" })
)

/** The decoded value of `DocumentText`. */
export type DocumentText = typeof DocumentText.Type

export declare namespace DocumentText {
  /**
   * The encoded value of `DocumentText`, written out.
   *
   * @category models
   */
  export type Encoded = string
}

/**
 * A day a frontmatter key gives, written YYYY-MM-DD
 *
 * **Details**
 *
 * A day a frontmatter key gives, written year-month-day, as YAML 1.2 reads it: text.
 *
 * @category models
 */
export const DocumentDay = CivilDay.pipe(
  S.annotateEncoded({ expected: "a day written YYYY-MM-DD" }),
  $I.annotate("DocumentDay", {
    description: "A day a frontmatter key gives, written YYYY-MM-DD",
    expected: "a day written YYYY-MM-DD"
  })
)

/** The decoded value of `DocumentDay`. */
export type DocumentDay = typeof DocumentDay.Type

export declare namespace DocumentDay {
  /**
   * The encoded value of `DocumentDay`, written out.
   *
   * @category models
   */
  export type Encoded = string
}

/**
 * A path from the repository's root that a frontmatter key names
 *
 * **Details**
 *
 * A path from the repository's root a frontmatter key names, such as the folder of an exploration or of a goal.
 *
 * @category models
 */
export const DocumentPath = S.NonEmptyString.pipe(
  $I.annotate("DocumentPath", {
    description: "A path from the repository's root that a frontmatter key names",
    expected: "a path from the repository's root, as text"
  })
)

/** The decoded value of `DocumentPath`. */
export type DocumentPath = typeof DocumentPath.Type

export declare namespace DocumentPath {
  /**
   * The encoded value of `DocumentPath`, written out.
   *
   * @category models
   */
  export type Encoded = string
}

/**
 * Free words that group a document
 *
 * **Details**
 *
 * The free words of `tags`, a list, each word text: `[ui, review]`.
 *
 * @category models
 */
export const Tags = S.Array(S.NonEmptyString.pipe(S.annotateKey({ description: "One tag" }))).pipe(
  $I.annotate("Tags", { description: "Free words that group a document", expected: "a list of words, as [a, b]" })
)

/** The decoded value of `Tags`. */
export type Tags = typeof Tags.Type

export declare namespace Tags {
  /**
   * The encoded value of `Tags`, written out.
   *
   * @category models
   */
  export type Encoded = ReadonlyArray<string>
}

/**
 * A list of words a frontmatter key holds
 *
 * **Details**
 *
 * The words of a list a frontmatter key holds, such as an exploration's `goals`.
 *
 * @category models
 */
export const WordList = S.Array(S.NonEmptyString.pipe(S.annotateKey({ description: "One entry" }))).pipe(
  $I.annotate("WordList", { description: "A list of words a frontmatter key holds", expected: "a list of words" })
)

/** Optional glossary references shared by the document types that can use terms. */
export const termReferenceFields = {
  terms: WordList.pipe(
    S.annotateKey({ description: "Glossary terms this document uses, by identifier" }),
    S.OptionFromOptionalKey,
    $I.annotate("Terms", { description: "Glossary terms this document uses, by identifier" }),
    S.withConstructorDefault(Effect.succeedNone)
  )
}

/** The decoded value of `WordList`. */
export type WordList = typeof WordList.Type

export declare namespace WordList {
  /**
   * The encoded value of `WordList`, written out.
   *
   * @category models
   */
  export type Encoded = ReadonlyArray<string>
}

/**
 * Words a frontmatter key holds, as one text or as a list of texts
 *
 * **Details**
 *
 * Words a frontmatter key holds as one text or as a list of texts, such as a decision's `supersedes`: the shape is held
 * here, and what each entry names is left to the check that owns the key.
 *
 * @category models
 */
export const TextOrList = S.Union([
  DocumentText.pipe(S.annotateKey({ description: "A single entry" })),
  S.NonEmptyArray(S.NonEmptyString.pipe(S.annotateKey({ description: "One entry" }))).pipe(
    S.annotateKey({ description: "Several entries" })
  )
]).pipe(
  $I.annotate("TextOrList", {
    description: "Words a frontmatter key holds, as one text or as a list of texts",
    expected: "text, or a list of texts, one a line"
  })
)

/** The decoded value of `TextOrList`. */
export type TextOrList = typeof TextOrList.Type

export declare namespace TextOrList {
  /**
   * The encoded value of `TextOrList`, written out.
   *
   * @category models
   */
  export type Encoded = string | readonly [string, ...ReadonlyArray<string>]
}

const goalStatuses = ["active", "done", "dropped"] as const

/**
 * Where a goal stands
 *
 * **Details**
 *
 * Where a goal stands, the words the goals' README names: `active`, `done` or `dropped`.
 *
 * @category models
 */
export const GoalStatus = LiteralKit(goalStatuses).pipe(
  $I.annotate("GoalStatus", { description: "Where a goal stands", expected: choicesSaid(goalStatuses) })
)

/** The decoded value of `GoalStatus`. */
export type GoalStatus = typeof GoalStatus.Type

export declare namespace GoalStatus {
  /**
   * The encoded value of `GoalStatus`, written out.
   *
   * @category models
   */
  export type Encoded = "active" | "done" | "dropped"
}

const explorationStatuses = ["active", "parked", "graduated", "dropped"] as const

/**
 * Where an exploration stands
 *
 * **Details**
 *
 * Where an exploration stands, the words the explorations' README names: `active`, `parked`, `graduated` or
 * `dropped`.
 *
 * @category models
 */
export const ExplorationStatus = LiteralKit(explorationStatuses).pipe(
  $I.annotate("ExplorationStatus", {
    description: "Where an exploration stands",
    expected: choicesSaid(explorationStatuses)
  })
)

/** The decoded value of `ExplorationStatus`. */
export type ExplorationStatus = typeof ExplorationStatus.Type

export declare namespace ExplorationStatus {
  /**
   * The encoded value of `ExplorationStatus`, written out.
   *
   * @category models
   */
  export type Encoded = "active" | "parked" | "graduated" | "dropped"
}

const explorationStages = ["capture", "research", "shape", "graduated"] as const

/**
 * How far an exploration's question is shaped
 *
 * **Details**
 *
 * How far an exploration's question is shaped, the words the explorations' README names: `capture`, `research`,
 * `shape` or `graduated`.
 *
 * @category models
 */
export const ExplorationStage = LiteralKit(explorationStages).pipe(
  $I.annotate("ExplorationStage", {
    description: "How far an exploration's question is shaped",
    expected: choicesSaid(explorationStages)
  })
)

/** The decoded value of `ExplorationStage`. */
export type ExplorationStage = typeof ExplorationStage.Type

export declare namespace ExplorationStage {
  /**
   * The encoded value of `ExplorationStage`, written out.
   *
   * @category models
   */
  export type Encoded = "capture" | "research" | "shape" | "graduated"
}

const pageStatuses = ["draft", "stable", "deprecated"] as const

/**
 * Where a page of the documentation stands; an unreviewed one is draft
 *
 * **Details**
 *
 * Where a page of the documentation stands, Open Knowledge Format's three: an unreviewed page is `draft`.
 *
 * @category models
 */
export const PageStatus = LiteralKit(pageStatuses).pipe(
  $I.annotate("PageStatus", {
    description: "Where a page of the documentation stands; an unreviewed one is draft",
    expected: choicesSaid(pageStatuses)
  })
)

/** The decoded value of `PageStatus`. */
export type PageStatus = typeof PageStatus.Type

export declare namespace PageStatus {
  /**
   * The encoded value of `PageStatus`, written out.
   *
   * @category models
   */
  export type Encoded = "draft" | "stable" | "deprecated"
}

/**
 * Who wrote a page and when
 *
 * **Details**
 *
 * Who wrote a page and when, the trust field `generated`: `{ by: <the writer>, at: <a UTC time> }`.
 *
 * @category models
 */
export class Generated extends S.Opaque<Generated, { readonly brand: unique symbol }>()(
  S.Struct({
    by: S.String.check(S.isPattern(/\S/)).pipe(
      S.annotateKey({ description: "The writer: the harness and the model, or a person" })
    ),
    at: S.String.check(
      S.isPattern(/^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d+)?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/),
      S.makeFilter((value) => S.is(CalendarDay)(Str.slice(0, 10)(value)))
    ).pipe(S.decodeTo(S.DateTimeUtcFromString), S.annotateKey({ description: "When it was written, an ISO 8601 time" }))
  }).pipe(
    closedFields,
    $I.annotate("Generated", {
      description: "Who wrote a page and when",
      expected: "a mapping of by (the writer) and at (an ISO 8601 time), as { by: <writer>, at: <time> }"
    })
  )
) {}

export declare namespace Generated {
  /**
   * The encoded value of `Generated`, written out.
   *
   * @category models
   */
  export interface Encoded {
    readonly by: string
    readonly at: string
  }
}
