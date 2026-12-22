/**
 * The one error a D1 statement fails with: its request could not be encoded, the SQL failed, or its rows did not
 * decode. And the defects a statement dies with: a batch answered for the wrong number of statements, a write refused
 * by one of our named checks.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { CheckName, refusedCheck } from "./D1Check.schema.ts"
import { $I } from "./internal/identity.ts"

/**
 * Encoding a request, running SQL, or decoding its rows
 *
 * **Details**
 *
 * Where a statement failed: encoding its request, running its SQL, or decoding the rows it answered.
 *
 * @see {@link D1Stage.Encoded} for the input alternatives including `"Encode"` and `"Execute"`
 * @category models
 */
export const D1Stage = LiteralKit(["Encode", "Execute", "Decode"]).pipe(
  $I.annotate("D1Stage", { description: "Encoding a request, running SQL, or decoding its rows" })
)

export type D1Stage = typeof D1Stage.Type

export declare namespace D1Stage {
  /**
   * Whether preparation, SQL execution or answer decoding failed.
   *
   * @see {@link D1Stage} for the schema that distinguishes the cases including `"Encode"` and `"Execute"`
   * @category models
   */
  export type Encoded = "Encode" | "Execute" | "Decode"
}

/**
 * One D1 statement could not be encoded, run or decoded
 *
 * **Details**
 *
 * One statement could not be encoded, run or decoded. `statement` is its zero-based position for encode and decode
 * failures. It is 0 for a statement run alone and for batch-wide execute failures, where the adapter has no index.
 * `cause` keeps the underlying error for diagnosis. It can contain bound values. Services log the driver tag
 * and operation when translating the failure.
 *
 * @see {@link D1Error.Encoded} for fields such as `_tag` and `stage`
 * @category errors
 */
export class D1Error extends S.TaggedError<D1Error, { readonly brand: unique symbol }>($I.id("D1Error"))(
  "D1Error",
  {
    stage: D1Stage.pipe(S.annotateKey({ description: "Encoding a request, running SQL, or decoding its rows" })),
    statement: S.Natural.pipe(
      S.annotateKey({
        description: "Zero-based position, or 0 for a standalone statement or batch-wide execute failure"
      })
    ),
    cause: S.Defect({ includeStack: true }).pipe(S.annotateKey({ description: "The underlying error" }))
  },
  { description: "One D1 statement could not be encoded, run or decoded" }
) {
  /** Builds a cause mapper for a known stage and statement index. */
  static readonly during: {
    /**
     * Data-first. Capture the failure stage and statement together.
     *
     * **Example** (Record which statement failed during execution)
     *
     * ```ts
     * import { D1Error } from "@beep/d1/D1Error"
     *
     * const failed = D1Error.during("Execute", 2)
     * const error = failed("Database was unavailable")
     *
     * const details = [error.stage, error.statement]
     * details
     * // => ["Execute", 2]
     * ```
     */
    (stage: D1Stage, statement: number): (cause: unknown) => D1Error
    /**
     * Data-last. Capture the statement before its failure stage is known.
     *
     * **Example** (Keep the same statement position when decoding fails)
     *
     * ```ts
     * import { D1Error } from "@beep/d1/D1Error"
     *
     * const statement = D1Error.during(1)
     * const error = statement("Decode")("Response did not match the schema")
     *
     * const details = [error.stage, error.statement]
     * details
     * // => ["Decode", 1]
     * ```
     */
    (statement: number): (stage: D1Stage) => (cause: unknown) => D1Error
  } = dual(
    2,
    (stage: D1Stage, statement: number) =>
      (cause: unknown): D1Error =>
        D1Error.make({ stage, statement, cause })
  )

  /** Maps an SQL execution failure for which the adapter reports no statement index. */
  static readonly atExecution = D1Error.during(D1Stage.Enum.Execute, 0)

  /** Assigns a batch position while preserving the stage and underlying error. */
  static readonly atStatement =
    (statement: number) =>
    (error: D1Error): D1Error =>
      D1Error.during(error.stage, statement)(error.cause)

  /** A short sentence for the log: the stage and the statement's position. */
  override get message(): string {
    return `D1 statement ${this.statement} ${D1Stage.match(this.stage, {
      Encode: () => "could not be encoded from its request",
      Execute: () => "failed in SQL",
      Decode: () => "answered rows its result Schema refuses"
    })}`
  }

  static readonly encodeEffect = S.encodeEffect(this)
  static readonly is = S.is(this)
}

export declare namespace D1Error {
  /**
   * The failed statement's position, stage and cause.
   *
   * @see {@link D1Error} for the schema that checks fields such as `_tag` and `stage`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "D1Error"
    readonly stage: D1Stage.Encoded
    readonly statement: number
    readonly cause: S.Json
  }
}

/**
 * A D1 batch answered a different number of statements than it sent
 *
 * **Details**
 *
 * A batch whose binding answered a different number of statements than it was sent: one answer is owed per statement,
 * so this is the adapter breaking its own rule, a defect, never a failure a caller handles. The batch may already
 * have committed, so it is not retried; both counts are kept for the log.
 *
 * @see {@link D1BatchMismatch.Encoded} for fields such as `_tag` and `statements`
 * @category errors
 */
export class D1BatchMismatch extends S.TaggedError<D1BatchMismatch, { readonly brand: unique symbol }>(
  $I.id("D1BatchMismatch")
)(
  "D1BatchMismatch",
  {
    statements: S.Natural.pipe(S.annotateKey({ description: "How many statements the batch sent" })),
    answers: S.Natural.pipe(S.annotateKey({ description: "How many answers the binding returned" }))
  },
  {
    description: "A D1 batch answered a different number of statements than it sent"
  }
) {
  override get message(): string {
    return `D1 batch sent ${this.statements} statements and got ${this.answers} answers`
  }
}

export declare namespace D1BatchMismatch {
  /**
   * The expected and actual numbers of answers in a D1 batch.
   *
   * @see {@link D1BatchMismatch} for the schema that checks fields such as `_tag` and `statements`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "D1BatchMismatch"
    readonly statements: number
    readonly answers: number
  }
}

/**
 * D1 refused a write by one of our named checks
 *
 * **Details**
 *
 * A write D1 refused by one of our named checks (`<table>_<column>_<rule>`, TB-10). Every write is encoded by its
 * schema first, and a check is never stricter than its schema, so a refusal means the two disagree: right code rules
 * it out, and the statement dies with this defect, never a failure a caller handles. Its batch wrote nothing. It keeps
 * the table and the check's name, never a bound value and never the rest of D1's message. An unnamed check, a
 * `UNIQUE`, `NOT NULL` or `FOREIGN KEY` failure stays a {@link D1Error} at `execute`.
 *
 * @see {@link D1CheckRefused.Encoded} for fields such as `_tag` and `table`
 * @category errors
 */
export class D1CheckRefused extends S.TaggedError<D1CheckRefused, { readonly brand: unique symbol }>(
  $I.id("D1CheckRefused")
)(
  "D1CheckRefused",
  {
    table: S.String.pipe(S.annotateKey({ description: "The table whose check refused the write, as stored" })),
    check: CheckName.pipe(S.annotateKey({ description: "The refused check's name, <table>_<column>_<rule>" }))
  },
  {
    description: "D1 refused a write by one of our named checks"
  }
) {
  /**
   * What an SQL failure becomes: a death by `D1CheckRefused` when D1's message names one of our checks, otherwise the
   * `D1Error` at `execute` it always was.
   */
  static readonly orExecution = (failure: unknown): Effect.Effect<never, D1Error> =>
    O.match(refusedCheck(failure), {
      onNone: () => Effect.fail(D1Error.atExecution(failure)),
      onSome: (check) => Effect.die(D1CheckRefused.make({ table: check.table, check }))
    })

  override get message(): string {
    return `D1 refused a write by the check ${this.check.table}_${this.check.column}_${this.check.rule} on ${this.table}`
  }

  static readonly encodeEffect = S.encodeEffect(this)
  static readonly is = S.is(this)
}

export declare namespace D1CheckRefused {
  /**
   * The identified table check that refused a database write.
   *
   * @see {@link D1CheckRefused} for the schema that checks fields such as `_tag` and `table`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "D1CheckRefused"
    readonly table: string
    readonly check: CheckName.Encoded
  }
}

/**
 * How many values D1 binds in one statement at most. Local workerd refuses one more with "too many SQL variables",
 * as D1 does; a long list goes as `json_each` pieces instead (TB-15).
 *
 * @category constants
 */
export const D1BoundValuesLimit = 100

/**
 * A statement binds more values than D1 takes in one statement
 *
 * **Details**
 *
 * A statement built to bind more values than D1 takes in one statement: refused before it is sent, so nothing of its
 * batch runs. It keeps the two counts, never a value.
 *
 * @see {@link D1TooManyValues.Encoded} for fields such as `_tag` and `values`
 * @category errors
 */
export class D1TooManyValues extends S.TaggedError<D1TooManyValues, { readonly brand: unique symbol }>(
  $I.id("D1TooManyValues")
)(
  "D1TooManyValues",
  {
    values: S.Natural.pipe(S.annotateKey({ description: "How many values the statement binds" })),
    limit: S.Natural.pipe(S.annotateKey({ description: "How many values D1 binds in one statement at most" }))
  },
  {
    description: "A statement binds more values than D1 takes in one statement"
  }
) {
  override get message(): string {
    return `The statement binds ${this.values} values; D1 binds at most ${this.limit} in one statement`
  }
}

export declare namespace D1TooManyValues {
  /**
   * The statement's bound-value count that exceeds the driver's limit.
   *
   * @see {@link D1TooManyValues} for the schema that checks fields such as `_tag` and `values`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "D1TooManyValues"
    readonly values: number
    readonly limit: number
  }
}

/**
 * A Drizzle-built statement answers a field that is not a column under its own stored name
 *
 * **Details**
 *
 * A query built with Drizzle for our batch whose answer names a field D1 would not answer under that name: a field
 * that is not a column, or a column under another key. The bridge hands `Result` the rows as D1 answers them, keyed
 * by the stored column name and holding the stored value, so such a field would commit the write and then fail to
 * decode. It is refused before anything is sent. It keeps the key, never a value.
 *
 * @see {@link DrizzleAnswerRefused.Encoded} for the `_tag` and `field` fields
 * @category errors
 */
export class DrizzleAnswerRefused extends S.TaggedError<DrizzleAnswerRefused, { readonly brand: unique symbol }>(
  $I.id("DrizzleAnswerRefused")
)(
  "DrizzleAnswerRefused",
  {
    field: S.String.pipe(S.annotateKey({ description: "The key of the answered field, as the selection writes it" }))
  },
  {
    description: "A Drizzle-built statement answers a field that is not a column under its own stored name"
  }
) {
  override get message(): string {
    return `The answered field ${this.field} is not a column under its own stored name; Result decodes D1's rows as stored`
  }
}

export declare namespace DrizzleAnswerRefused {
  /**
   * The schema failure encountered while decoding an answer from Drizzle.
   *
   * @see {@link DrizzleAnswerRefused} for the schema that checks the `_tag` and `field` fields
   * @category models
   */
  export interface Encoded {
    readonly _tag: "DrizzleAnswerRefused"
    readonly field: string
  }
}
