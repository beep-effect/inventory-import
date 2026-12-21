/**
 * One edit and the result of checking its exact bytes in its own checkout.
 *
 * @packageDocumentation
 */

import type * as A from "effect/Array"
import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import { RepoFile } from "../../Sync.schema.ts"
import { $I } from "../../internal/identity.ts"
import { Sha256Hex } from "../Ci/PrePushWorkflows.schema.ts"

const checkoutRoot = S.String.check(
  S.isPattern(/^(?:\/(?:[^/\0.][^/\0]*|\.[^/\0.][^/\0]*|\.\.[^/\0]+))+$/, {
    expected: "an absolute checkout directory without dot segments"
  })
)

/**
 * One version of a file in one checkout
 *
 * @see {@link TypeCheckQuestion.Encoded} for the root, file and digest a caller supplies.
 * @category models
 */
export class TypeCheckQuestion extends S.Opaque<TypeCheckQuestion, { readonly brand: unique symbol }>()(
  S.Struct({
    root: checkoutRoot.pipe(S.annotateKey({ description: "The checkout's absolute physical directory" })),
    file: RepoFile.pipe(S.annotateKey({ description: "The edited file relative to that directory" })),
    sha256: Sha256Hex.pipe(S.annotateKey({ description: "The SHA-256 of the edited bytes" }))
  }).pipe($I.annotate("TypeCheckQuestion", { description: "One version of a file in one checkout" }))
) {
  static readonly FromJson = S.fromJsonString(TypeCheckQuestion).pipe(
    withStatics((codec) => ({
      decodeUnknownOption: S.decodeUnknownOption(codec),
      encodeEffect: S.encodeEffect(codec)
    }))
  )
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(TypeCheckQuestion)
}

export declare namespace TypeCheckQuestion {
  /**
   * The question as sent to the checker.
   *
   * @see {@link TypeCheckQuestion} for the schema that refuses a relative root, a file outside it and a short digest.
   * @category models
   */
  export interface Encoded {
    readonly root: string
    readonly file: RepoFile.Encoded
    readonly sha256: Sha256Hex.Encoded
  }
}

const positive = S.Int.check(S.isGreaterThan(0))

/**
 * One type error located in the edited file
 *
 * @see {@link FileDiagnostic.Encoded} for the line, column, code and message a checker supplies.
 * @category models
 */
export class FileDiagnostic extends S.Opaque<FileDiagnostic, { readonly brand: unique symbol }>()(
  S.Struct({
    line: positive.pipe(S.annotateKey({ description: "The line counting from one" })),
    column: positive.pipe(S.annotateKey({ description: "The column counting from one in UTF-16 code units" })),
    code: positive.pipe(S.annotateKey({ description: "The numeric diagnostic code" })),
    message: S.NonEmptyString.pipe(S.annotateKey({ description: "The checker's explanation" }))
  }).pipe($I.annotate("FileDiagnostic", { description: "One type error located in the edited file" }))
) {}

export declare namespace FileDiagnostic {
  /**
   * The location and explanation as sent by the checker.
   *
   * @see {@link FileDiagnostic} for the schema that holds each number above zero and the message non-empty.
   * @category models
   */
  export interface Encoded {
    readonly line: number
    readonly column: number
    readonly code: number
    readonly message: string
  }
}

const unansweredReason = LiteralKit(["NotRunning", "Busy", "UnknownFile", "TimedOut"]).pipe(
  $I.annotate("UnansweredReason", { description: "Why the checker gave no verdict" })
)

/**
 * The verdict on the requested bytes or why there is none
 *
 * **Details**
 *
 * Only Errors can refuse an edit. ContentChanged discards the request when the checker cannot match its bytes.
 *
 * @see {@link TypeCheckAnswer.Encoded} for the tagged reply a checker supplies.
 * @category models
 */
export const TypeCheckAnswer = S.TaggedUnion({
  Clean: {},
  Errors: {
    diagnostics: S.NonEmptyArray(FileDiagnostic.pipe(S.annotateKey({ description: "One error in the file" }))).pipe(
      S.annotateKey({ description: "All type errors found in the requested file" })
    )
  },
  Unanswered: { reason: unansweredReason.pipe(S.annotateKey({ description: "What prevented the check" })) },
  ContentChanged: {}
}).pipe($I.annotate("TypeCheckAnswer", { description: "The verdict on the requested bytes or why there is none" }))

export type TypeCheckAnswer = typeof TypeCheckAnswer.Type

export declare namespace TypeCheckAnswer {
  /**
   * The reply to a single question as sent by the checker.
   *
   * @see {@link TypeCheckAnswer} for the schema that reads the reply by its tag and refuses an empty list of errors.
   * @category models
   */
  export type Encoded =
    | { readonly _tag: "Clean" }
    | { readonly _tag: "Errors"; readonly diagnostics: A.NonEmptyReadonlyArray<FileDiagnostic.Encoded> }
    | { readonly _tag: "Unanswered"; readonly reason: "NotRunning" | "Busy" | "UnknownFile" | "TimedOut" }
    | { readonly _tag: "ContentChanged" }
}

/**
 * A checked version and the identity of the server process that checked it.
 *
 * @see {@link TypeReply.Encoded} for the wire representation.
 *
 * @category models
 */
export class TypeReply extends S.Opaque<TypeReply, { readonly brand: unique symbol }>()(
  S.Struct({
    server: S.String.check(S.isUUID()).pipe(
      S.annotateKey({ description: "Random identifier for one server lifetime" })
    ),
    answer: TypeCheckAnswer.pipe(S.annotateKey({ description: "The verdict for this connection's question" }))
  }).pipe($I.annotate("TypeReply", { description: "One server's reply to an edit" }))
) {
  static readonly FromJson = S.fromJsonString(TypeReply).pipe(
    withStatics((codec) => ({
      decodeUnknownOption: S.decodeUnknownOption(codec),
      encodeEffect: S.encodeEffect(codec)
    }))
  )
}

export declare namespace TypeReply {
  /**
   * The wire representation of one reply.
   *
   * @see {@link TypeReply} for the validated reply.
   *
   * @category models
   */
  export interface Encoded {
    readonly server: string
    readonly answer: TypeCheckAnswer.Encoded
  }
}
