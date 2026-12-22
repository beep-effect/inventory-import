/**
 * in-toto Statement v1: the value that gets signed.
 *
 * **Details**
 *
 * This module reaches nothing — no `@sigstore/*`, no filesystem, no clock. That is deliberate: a statement, a subject
 * and a digest are exactly what a verifier needs, and a verifier must be able to depend on the shapes without loading
 * Fulcio's transport. It is also what lets a caller build, inspect and serialize a statement in a test with no layers
 * at all.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import type * as Brand from "effect/Brand"
import * as Effect from "effect/Effect"
import { dual, identity } from "effect/Function"
import * as P from "effect/Predicate"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Str from "effect/String"

import { withStatics } from "@beep/schema/SchemaUtils"
import { defect } from "@beep/utils/Defect"

import type { SbomJsonOptions } from "./Sbom.ts"
import { $I } from "./internal/identity.ts"

/**
 * The in-toto Statement v1 type URI, stamped onto every statement this package emits.
 *
 * **Details**
 *
 * Reference: [in-toto Statement v1](https://github.com/in-toto/attestation/blob/main/spec/v1/statement.md).
 *
 * **Example** (Inspect the statement version URI)
 *
 * ```ts
 * import { IN_TOTO_STATEMENT_V1 } from "@beep/sbom/InTotoStatement"
 *
 * IN_TOTO_STATEMENT_V1 // => "https://in-toto.io/Statement/v1"
 * ```
 *
 * @category constants
 */
export const IN_TOTO_STATEMENT_V1 = "https://in-toto.io/Statement/v1" as const

/**
 * The CycloneDX BOM predicate type, for attesting an SBOM.
 *
 * **Example** (Identify a CycloneDX predicate)
 *
 * ```ts
 * import { CYCLONEDX_BOM_PREDICATE } from "@beep/sbom/InTotoStatement"
 *
 * CYCLONEDX_BOM_PREDICATE // => "https://cyclonedx.org/bom"
 * ```
 *
 * @category constants
 */
export const CYCLONEDX_BOM_PREDICATE = "https://cyclonedx.org/bom" as const

/**
 * The URI naming what a statement asserts about its subjects.
 *
 * **Details**
 *
 * Deliberately an open string rather than a union: the predicate vocabulary is extensible by design, and a closed union
 * here would refuse a valid statement for a predicate type this package has never heard of.
 * `SlsaProvenance.predicateType` and {@link CYCLONEDX_BOM_PREDICATE} are the two this package produces.
 *
 * @category models
 */
export type PredicateType = string

/**
 * Raised when a string is not a SHA-256 digest.
 *
 * **Example** (Inspect the invalid digest input)
 *
 * ```ts
 * import { InvalidSha256DigestError } from "@beep/sbom/InTotoStatement"
 *
 * InvalidSha256DigestError.make({ input: "bad" }).input // => "bad"
 * ```
 *
 * @see {@link InvalidSha256DigestError.Encoded} for the `_tag` and `input` fields
 * @see {@link Sha256Digest} for the digest syntax the parser accepts
 * @category errors
 */
export class InvalidSha256DigestError extends S.TaggedError<
  InvalidSha256DigestError,
  { readonly brand: unique symbol }
>($I.id("InvalidSha256DigestError"))(
  "InvalidSha256DigestError",
  {
    /** The offending input, preserved verbatim. */
    input: S.String.pipe(S.annotateKey({ description: "The offending input, preserved verbatim." }))
  },
  {
    description: "Raised when a string is not a SHA-256 digest."
  }
) {
  static readonly is = S.is(InvalidSha256DigestError)
  static readonly decodeEffect = S.decodeEffect(InvalidSha256DigestError)
  static readonly encodeEffect = S.encodeEffect(InvalidSha256DigestError)
  static readonly equivalence = S.toEquivalence(InvalidSha256DigestError)

  /**
   * Explains the digest format required for the rejected input.
   *
   * **Example** (Read the digest validation failure)
   *
   * ```ts
   * import { InvalidSha256DigestError } from "@beep/sbom/InTotoStatement"
   *
   * InvalidSha256DigestError.make({ input: "bad" }).message // => 'Invalid SHA-256 digest "bad": expected 64 hexadecimal characters'
   * ```
   *
   * @category getters
   */
  override get message(): string {
    return `Invalid SHA-256 digest "${this.input}": expected 64 hexadecimal characters`
  }
}

export declare namespace InvalidSha256DigestError {
  /**
   * `InvalidSha256DigestError` as it is encoded.
   *
   * @see {@link InvalidSha256DigestError} for the schema that checks the `_tag` and `input` fields
   * @category models
   */
  export interface Encoded {
    readonly _tag: "InvalidSha256DigestError"
    readonly input: string
  }
}

const SHA256_RE = /^[0-9a-f]{64}$/u

const SHA256_PREFIX_RE = /^sha256:/i

const LowercaseText = S.String.pipe(
  S.decodeTo(S.String, SchemaTransformation.toLowerCase()),
  withStatics((schema) => ({
    decodeResult: S.decodeResult(schema)
  }))
)

const normalizeDigest = (value: string): string =>
  Result.match(LowercaseText.decodeResult(Str.replace(SHA256_PREFIX_RE, "")(value)), {
    onFailure: defect,
    onSuccess: identity
  })

type Sha256DigestValue = string & Brand.Brand<"Sha256Digest">

/**
 * A SHA-256 digest as 64 lowercase hexadecimal characters, without an algorithm prefix.
 *
 * **Details**
 *
 * Values are branded strings validated against the 64-character lowercase hex pattern. `Sha256Digest.parseResult` and
 * `Sha256Digest.parse` strip an optional `sha256:` prefix and lowercase hex before validating.
 *
 * **Gotchas**
 *
 * The identity annotation sits on the string before the pattern check, so the JSON Schema keeps its inline pattern
 * while the base schema carries the canonical identity.
 *
 * **Example** (Normalize a prefixed uppercase digest)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as Str from "effect/String"
 *
 * import { Sha256Digest } from "@beep/sbom/InTotoStatement"
 *
 * const digest = await Effect.runPromise(Sha256Digest.parse(`sha256:${Str.repeat(32)("AB")}`))
 * digest === Str.repeat(32)("ab") // => true
 * ```
 *
 * @see {@link Sha256Digest.Encoded} for the sha256 digest supplied as a string
 * @category models
 */
export const Sha256Digest = S.String.pipe(
  S.check(S.isPattern(SHA256_RE)),
  S.brand("Sha256Digest"),
  $I.annotate("Sha256Digest", {
    description: "A SHA-256 digest as 64 lowercase hexadecimal characters, without an algorithm prefix."
  }),
  withStatics((schema) => {
    const is = S.is(schema)
    const parseResult = (value: string): Result.Result<Sha256DigestValue, InvalidSha256DigestError> => {
      const normalized = normalizeDigest(value)
      return is(normalized) ? Result.succeed(normalized) : Result.fail(InvalidSha256DigestError.make({ input: value }))
    }
    return {
      is,
      decodeEffect: S.decodeEffect(schema),
      encodeEffect: S.encodeEffect(schema),
      equivalence: S.toEquivalence(schema),
      isValid: (value: string): boolean => is(normalizeDigest(value)),
      parseResult,
      parse: Effect.fn("Sha256Digest.parse")(function* (
        value: string
      ): Effect.fn.Return<Sha256DigestValue, InvalidSha256DigestError> {
        return yield* Effect.fromResult(parseResult(value))
      })
    }
  })
)

export type Sha256Digest = typeof Sha256Digest.Type

export declare namespace Sha256Digest {
  /**
   * `Sha256Digest` as it is encoded.
   *
   * @see {@link Sha256Digest} for the schema that checks the sha256 digest supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * A content-addressed artifact an attestation is about.
 *
 * **Details**
 *
 * `name` is conventionally a package URL (`pkg:npm/%40scope/name@1.0.0`), but the specification requires only that it
 * be unique within the statement. `digest` is an open algorithm-to-hex map because in-toto permits several; this
 * package writes `sha256`.
 *
 * **Example** (Build a content-addressed package subject)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as Str from "effect/String"
 *
 * import { InTotoSubject, Sha256Digest } from "@beep/sbom/InTotoStatement"
 *
 * const digest = await Effect.runPromise(Sha256Digest.parse(Str.repeat(32)("AB")))
 * const subject = InTotoSubject.forSha256("pkg:npm/widget@1.0.0", digest)
 * subject.digest["sha256"] === Str.repeat(32)("ab") // => true
 * ```
 *
 * @see {@link InTotoSubject.Encoded} for the `name` and `digest` fields
 * @category models
 */
export class InTotoSubject extends S.Opaque<InTotoSubject, { readonly brand: unique symbol }>()(
  S.Struct({
    /** How the subject is identified — a purl for an npm package. */
    name: S.String.pipe(S.annotateKey({ description: "How the subject is identified — a purl for an npm package." })),
    /** Algorithm to hex digest. */
    digest: S.Record(S.String, S.String).pipe(S.annotateKey({ description: "Algorithm to hex digest." }))
  }).pipe($I.annotate("InTotoSubject", { description: "A content-addressed artifact an attestation is about." }))
) {
  static readonly is = S.is(InTotoSubject)
  static readonly decodeEffect = S.decodeEffect(InTotoSubject)
  static readonly encodeEffect = S.encodeEffect(InTotoSubject)
  static readonly equivalence = S.toEquivalence(InTotoSubject)

  /**
   * A subject identified by a SHA-256 digest.
   *
   * **Details**
   *
   * **Total** — the digest is already validated, which is what `Sha256Digest.parseResult` is for.
   *
   * @category constructors
   */
  static readonly forSha256: {
    /**
     * Data-first: pass the subject name and validated SHA-256 digest.
     *
     * **Example** (Attach the validated SHA-256 digest)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import * as Str from "effect/String"
     *
     * import { InTotoSubject, Sha256Digest } from "@beep/sbom/InTotoStatement"
     *
     * const digest = await Effect.runPromise(Sha256Digest.parse(Str.repeat(32)("AB")))
     * InTotoSubject.forSha256("widget", digest).name // => "widget"
     * ```
     */
    (name: string, digest: Sha256Digest): InTotoSubject
    /**
     * Data-last: fix the validated SHA-256 digest for a pipe.
     *
     * **Example** (Pipe a subject name into its SHA-256 digest)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import { pipe } from "effect/Function"
     * import * as Str from "effect/String"
     *
     * import { InTotoSubject, Sha256Digest } from "@beep/sbom/InTotoStatement"
     *
     * const digest = await Effect.runPromise(Sha256Digest.parse(Str.repeat(32)("AB")))
     * pipe("widget", InTotoSubject.forSha256(digest)).name // => "widget"
     * ```
     */
    (digest: Sha256Digest): (name: string) => InTotoSubject
  } = dual(2, (name: string, digest: Sha256Digest): InTotoSubject =>
    InTotoSubject.make({ name, digest: { sha256: digest } })
  )
}

export declare namespace InTotoSubject {
  /**
   * `InTotoSubject` as it is encoded.
   *
   * @see {@link InTotoSubject} for the schema that checks the `name` and `digest` fields
   * @category models
   */
  export interface Encoded {
    readonly name: string
    readonly digest: { readonly [x: string]: string }
  }
}

const statementAssertionFields = () => ({
  /** What the statement asserts. */
  predicateType: S.String.pipe(S.annotateKey({ description: "What the statement asserts." })),
  /** The assertion's body — a `SlsaProvenance`, a BOM, or a caller's own shape. */
  predicate: S.Unknown.pipe(
    S.annotateKey({
      description: "The assertion's body — a SlsaProvenance, a BOM, or a caller's own shape."
    })
  )
})

/**
 * Input to InTotoStatement.of.
 *
 * **Details**
 *
 * The two predicate members are spelled out here and again on {@link InTotoSubjectInput} rather than shared through a
 * base interface so the public schema stays self-contained.
 *
 * **Example** (Validate a statement input record)
 *
 * ```ts
 * import { CYCLONEDX_BOM_PREDICATE, InTotoStatementInput } from "@beep/sbom/InTotoStatement"
 *
 * const input = InTotoStatementInput.make({ subject: [], predicateType: CYCLONEDX_BOM_PREDICATE, predicate: {} })
 * InTotoStatementInput.is(input) // => true
 * ```
 *
 * @see {@link InTotoStatementInput.Encoded} for fields such as `subject` and `predicateType`
 * @see {@link InTotoStatement.of} for how these fields form a statement
 * @category models
 */
export class InTotoStatementInput extends S.Opaque<InTotoStatementInput, { readonly brand: unique symbol }>()(
  S.Struct({
    /** The artifacts the statement is about. */
    subject: S.Array(InTotoSubject).pipe(S.annotateKey({ description: "The artifacts the statement is about." })),
    ...statementAssertionFields()
  }).pipe($I.annotate("InTotoStatementInput", { description: "Input to InTotoStatement.of." }))
) {
  static readonly is = S.is(InTotoStatementInput)
  static readonly decodeEffect = S.decodeEffect(InTotoStatementInput)
  static readonly encodeEffect = S.encodeEffect(InTotoStatementInput)
  static readonly equivalence = S.toEquivalence(InTotoStatementInput)
}

export declare namespace InTotoStatementInput {
  /**
   * `InTotoStatementInput` as it is encoded.
   *
   * @see {@link InTotoStatementInput} for the schema that checks fields such as `subject` and `predicateType`
   * @category models
   */
  export interface Encoded {
    readonly subject: ReadonlyArray<InTotoSubject.Encoded>
    readonly predicateType: string
    readonly predicate: unknown
  }
}

/**
 * Input to InTotoStatement.forSubject.
 *
 * **Details**
 *
 * A record rather than positional arguments on purpose: `name` and `predicateType` are both strings, and a positional
 * constructor invites a statement that silently attests the wrong thing.
 *
 * **Example** (Validate a single-subject input)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as Str from "effect/String"
 *
 * import { CYCLONEDX_BOM_PREDICATE, InTotoSubjectInput, Sha256Digest } from "@beep/sbom/InTotoStatement"
 *
 * const digest = await Effect.runPromise(Sha256Digest.parse(Str.repeat(32)("AB")))
 * const input = InTotoSubjectInput.make({
 *   name: "widget",
 *   digest,
 *   predicateType: CYCLONEDX_BOM_PREDICATE,
 *   predicate: {}
 * })
 * InTotoSubjectInput.is(input) // => true
 * ```
 *
 * @see {@link InTotoSubjectInput.Encoded} for fields such as `name` and `digest`
 * @see {@link InTotoStatement.forSubject} for how to build a statement for a single subject
 * @category models
 */
export class InTotoSubjectInput extends S.Opaque<InTotoSubjectInput, { readonly brand: unique symbol }>()(
  S.Struct({
    /** How the single subject is identified. */
    name: S.String.pipe(S.annotateKey({ description: "How the single subject is identified." })),
    /** Its SHA-256 digest. */
    digest: Sha256Digest.pipe(S.annotateKey({ description: "Its SHA-256 digest." })),
    ...statementAssertionFields()
  }).pipe($I.annotate("InTotoSubjectInput", { description: "Input to InTotoStatement.forSubject." }))
) {
  static readonly is = S.is(InTotoSubjectInput)
  static readonly decodeEffect = S.decodeEffect(InTotoSubjectInput)
  static readonly encodeEffect = S.encodeEffect(InTotoSubjectInput)
  static readonly equivalence = S.toEquivalence(InTotoSubjectInput)
}

export declare namespace InTotoSubjectInput {
  /**
   * `InTotoSubjectInput` as it is encoded.
   *
   * @see {@link InTotoSubjectInput} for the schema that checks fields such as `name` and `digest`
   * @category models
   */
  export interface Encoded {
    readonly name: string
    readonly digest: string
    readonly predicateType: string
    readonly predicate: unknown
  }

  /**
   * The admitted field values `InTotoStatement.forSubject` takes: the record's fields with `digest` as a validated
   * `Sha256Digest`.
   *
   * @category models
   */
  export interface Admitted {
    readonly name: string
    readonly digest: Sha256Digest
    readonly predicateType: string
    readonly predicate: unknown
  }
}

/**
 * An in-toto Statement v1.
 *
 * **Details**
 *
 * `predicate` is `unknown` by design — SLSA provenance, a CycloneDX BOM and a caller's own predicate all travel here,
 * and the statement layer has no reason to introspect any of them.
 *
 * **Example** (Create a statement for a SHA-256 subject)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as Str from "effect/String"
 *
 * import { InTotoStatement, Sha256Digest } from "@beep/sbom/InTotoStatement"
 * import { SlsaProvenance } from "@beep/sbom/SlsaProvenance"
 *
 * const digest = await Effect.runPromise(Sha256Digest.parse(Str.repeat(32)("ab")))
 * const statement = InTotoStatement.forSubject({
 *   name: "pkg:npm/%40scope/pkg@1.0.0",
 *   digest,
 *   predicateType: SlsaProvenance.predicateType,
 *   predicate: {}
 * })
 * statement.subject[0]?.name // => "pkg:npm/%40scope/pkg@1.0.0"
 * ```
 *
 * @see {@link InTotoStatement.Encoded} for fields such as `_type` and `subject`
 * @category models
 */
export class InTotoStatement extends S.Class<InTotoStatement, { readonly brand: unique symbol }>(
  $I.id("InTotoStatement")
)(
  {
    /** Always the in-toto Statement v1 URI. */
    _type: S.tag(IN_TOTO_STATEMENT_V1).pipe(S.annotateKey({ description: "Always the in-toto Statement v1 URI." })),
    /** The artifacts attested. */
    subject: S.Array(InTotoSubject).pipe(S.annotateKey({ description: "The artifacts attested." })),
    /** What is being asserted about them. */
    predicateType: S.String.pipe(S.annotateKey({ description: "What is being asserted about them." })),
    /** The assertion body. */
    predicate: S.Unknown.pipe(S.annotateKey({ description: "The assertion body." }))
  },
  {
    description: "An in-toto Statement v1."
  }
) {
  static readonly is = S.is(InTotoStatement)
  static readonly decodeEffect = S.decodeEffect(InTotoStatement)
  static readonly encodeEffect = S.encodeEffect(InTotoStatement)
  static readonly equivalence = S.toEquivalence(InTotoStatement)
  static readonly FromJson = S.fromJsonString(InTotoStatement).pipe(
    withStatics((schema) => ({
      decodeEffect: S.decodeEffect(schema),
      encodeEffect: S.encodeEffect(schema)
    }))
  )

  /**
   * A statement over any number of subjects.
   *
   * **Example** (Create a statement without subjects)
   *
   * ```ts
   * import * as A from "effect/Array"
   *
   * import { CYCLONEDX_BOM_PREDICATE, InTotoStatement } from "@beep/sbom/InTotoStatement"
   *
   * const statement = InTotoStatement.of({ subject: [], predicateType: CYCLONEDX_BOM_PREDICATE, predicate: {} })
   * A.length(statement.subject) // => 0
   * ```
   *
   * @category constructors
   */
  static of(input: InTotoStatementInput.Encoded): InTotoStatement {
    return InTotoStatement.make({
      _type: IN_TOTO_STATEMENT_V1,
      subject: input.subject,
      predicateType: input.predicateType,
      predicate: input.predicate
    })
  }

  /**
   * A statement over a single artifact — the common case.
   *
   * **Example** (Attest one artifact)
   *
   * ```ts
   * import * as A from "effect/Array"
   * import * as Effect from "effect/Effect"
   * import * as Str from "effect/String"
   *
   * import { CYCLONEDX_BOM_PREDICATE, InTotoStatement, Sha256Digest } from "@beep/sbom/InTotoStatement"
   *
   * const digest = await Effect.runPromise(Sha256Digest.parse(Str.repeat(32)("AB")))
   * const statement = InTotoStatement.forSubject({
   *   name: "widget",
   *   digest,
   *   predicateType: CYCLONEDX_BOM_PREDICATE,
   *   predicate: {}
   * })
   * A.length(statement.subject) // => 1
   * ```
   *
   * @category constructors
   */
  static forSubject(input: InTotoSubjectInput.Admitted): InTotoStatement {
    return InTotoStatement.of({
      subject: [{ name: input.name, digest: { sha256: input.digest } }],
      predicateType: input.predicateType,
      predicate: input.predicate
    })
  }

  /**
   * The statement as JSON — the bytes a DSSE envelope carries as its payload.
   *
   * **Details**
   *
   * Compact and in a fixed key order by default, so the same statement serializes to the same bytes on every run. Pass
   * `space` for a form meant to be read by a person.
   *
   * **Example** (Serialize a compact statement payload)
   *
   * ```ts
   * import { InTotoStatement } from "@beep/sbom/InTotoStatement"
   *
   * const statement = InTotoStatement.of({ subject: [], predicateType: "https://example.com/predicate", predicate: {} })
   * statement.toJson() // => '{"_type":"https://in-toto.io/Statement/v1","subject":[],"predicateType":"https://example.com/predicate","predicate":{}}'
   * ```
   *
   * @category converting
   */
  toJson(options?: SbomJsonOptions.Encoded): string {
    const space = P.isNotUndefined(options) && P.isNotUndefined(options.space) ? options.space : 0
    return Result.match(
      S.encodeResult(S.fromJsonString(S.Unknown, { space }))({
        _type: this._type,
        subject: A.map(this.subject, (subject) => ({ name: subject.name, digest: subject.digest })),
        predicateType: this.predicateType,
        predicate: this.predicate
      }),
      { onFailure: defect, onSuccess: identity }
    )
  }
}

export declare namespace InTotoStatement {
  /**
   * `InTotoStatement` as it is encoded.
   *
   * @see {@link InTotoStatement} for the schema that checks fields such as `_type` and `subject`
   * @category models
   */
  export interface Encoded {
    readonly _type: "https://in-toto.io/Statement/v1"
    readonly subject: ReadonlyArray<InTotoSubject.Encoded>
    readonly predicateType: string
    readonly predicate: unknown
  }
}
