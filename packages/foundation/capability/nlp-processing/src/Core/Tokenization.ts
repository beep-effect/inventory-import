/**
 * The tokenization service: splits a text into tokens and sentences and builds a document from it, with the failure it
 * raises and one program for each of its operations.
 *
 * **Details**
 *
 * The service is a port: a backend provides it. Each program reads the service from the context and runs its span
 * under the operation's name.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { alwaysEquivalent } from "@beep/schema/SchemaUtils"

import { $I } from "../internal/identity.ts"
import type { Document } from "./Document.schema.ts"
import type { Sentence } from "./Sentence.schema.ts"
import type { Token } from "./Token.ts"

/**
 * Failure raised by an NLP tokenization service.
 *
 * **Details**
 *
 * Two failures are equal when their operations are; the cause is kept for diagnosis and left out of the comparison.
 *
 * **Example** (Raising a tokenization failure)
 *
 * ```ts
 * import { TokenizationError } from "@beep/nlp-processing/Core/Tokenization"
 *
 * TokenizationError.make({ cause: "backend offline", operation: "tokenize" }).operation // => "tokenize"
 * ```
 *
 * @see {@link TokenizationError.Encoded} for fields such as `_tag` and `cause`
 * @category errors
 */
export class TokenizationError extends S.TaggedError<TokenizationError, { readonly brand: unique symbol }>(
  $I.id("TokenizationError")
)(
  "TokenizationError",
  {
    cause: S.Defect({ includeStack: true }).pipe(
      S.annotateKey({ description: "The failure the backend raised." }),
      S.overrideToEquivalence(alwaysEquivalent)
    ),
    operation: S.String.pipe(S.annotateKey({ description: "The tokenization operation that failed." }))
  },
  {
    description: "Failure raised by an NLP tokenization service."
  }
) {
  static readonly equivalence = S.toEquivalence(this)
}

export declare namespace TokenizationError {
  /**
   * Encoded representation of {@link TokenizationError}.
   *
   * @see {@link TokenizationError} for the schema that checks fields such as `_tag` and `cause`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "TokenizationError"
    readonly cause: S.Json
    readonly operation: string
  }
}

/**
 * What a tokenization backend does.
 *
 * @category services
 */
export interface TokenizationShape {
  /** Splits a text into its tokens, in order. */
  readonly tokenize: (text: string) => Effect.Effect<ReadonlyArray<Token>, TokenizationError>
  /** Splits a text into its sentences, in order. */
  readonly sentences: (text: string) => Effect.Effect<ReadonlyArray<Sentence>, TokenizationError>
  /** Builds a document from a text, with its tokens and sentences. */
  readonly document: (text: string) => Effect.Effect<Document, TokenizationError>
  /** Counts a text's tokens. */
  readonly tokenCount: (text: string) => Effect.Effect<number, TokenizationError>
}

/**
 * The tokenization service a backend provides.
 *
 * **Example** (Providing a tokenizer that finds nothing)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import { constant } from "effect/Function"
 * import { Tokenization, tokenCount } from "@beep/nlp-processing/Core/Tokenization"
 *
 * const program = tokenCount("typed effects").pipe(
 *   Effect.provideService(
 *     Tokenization,
 *     Tokenization.of({
 *       document: constant(Effect.die("unused")),
 *       sentences: constant(Effect.succeed([])),
 *       tokenCount: constant(Effect.succeed(0)),
 *       tokenize: constant(Effect.succeed([]))
 *     })
 *   )
 * )
 * Effect.runSync(program) // => 0
 * ```
 *
 * @category services
 */
export class Tokenization extends Context.Service<Tokenization, TokenizationShape>()($I.id("Tokenization")) {}

/**
 * Splits a text into its tokens with the provided tokenization service.
 *
 * **Example** (Tokenizing a text)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import { constant } from "effect/Function"
 * import { Tokenization, tokenize } from "@beep/nlp-processing/Core/Tokenization"
 *
 * const nothingFound = Tokenization.of({
 *   document: constant(Effect.die("unused")),
 *   sentences: constant(Effect.succeed([])),
 *   tokenCount: constant(Effect.succeed(0)),
 *   tokenize: constant(Effect.succeed([]))
 * })
 * tokenize("typed effects").pipe(Effect.provideService(Tokenization, nothingFound), Effect.runSync) // => []
 * ```
 *
 * @category programs
 */
export const tokenize = Effect.fn("Nlp.Core.Tokenization.tokenize")(function* (
  text: string
): Effect.fn.Return<ReadonlyArray<Token>, TokenizationError, Tokenization> {
  const tokenization = yield* Tokenization
  return yield* tokenization.tokenize(text)
})

/**
 * Splits a text into its sentences with the provided tokenization service.
 *
 * **Example** (Splitting a text into sentences)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import { constant } from "effect/Function"
 * import { Tokenization, sentences } from "@beep/nlp-processing/Core/Tokenization"
 *
 * const nothingFound = Tokenization.of({
 *   document: constant(Effect.die("unused")),
 *   sentences: constant(Effect.succeed([])),
 *   tokenCount: constant(Effect.succeed(0)),
 *   tokenize: constant(Effect.succeed([]))
 * })
 * sentences("One. Two.").pipe(Effect.provideService(Tokenization, nothingFound), Effect.runSync) // => []
 * ```
 *
 * @category programs
 */
export const sentences = Effect.fn("Nlp.Core.Tokenization.sentences")(function* (
  text: string
): Effect.fn.Return<ReadonlyArray<Sentence>, TokenizationError, Tokenization> {
  const tokenization = yield* Tokenization
  return yield* tokenization.sentences(text)
})

/**
 * Builds a document from a text with the provided tokenization service.
 *
 * **Example** (Building a document)
 *
 * ```ts
 * import * as Chunk from "effect/Chunk"
 * import * as Effect from "effect/Effect"
 * import { constant, flow } from "effect/Function"
 * import { Document, DocumentId } from "@beep/nlp-processing/Core/Document"
 * import { Tokenization, tokenizeToDocument } from "@beep/nlp-processing/Core/Tokenization"
 *
 * const wholeText = Tokenization.of({
 *   document: flow(
 *     (text: string) => Document.make({ id: DocumentId.make("doc-1"), sentences: Chunk.empty(), text, tokens: Chunk.empty() }),
 *     Effect.succeed
 *   ),
 *   sentences: constant(Effect.succeed([])),
 *   tokenCount: constant(Effect.succeed(0)),
 *   tokenize: constant(Effect.succeed([]))
 * })
 * tokenizeToDocument("typed effects").pipe(Effect.provideService(Tokenization, wholeText), Effect.runSync).text
 * // => "typed effects"
 * ```
 *
 * @category programs
 */
export const tokenizeToDocument = Effect.fn("Nlp.Core.Tokenization.tokenizeToDocument")(function* (
  text: string
): Effect.fn.Return<Document, TokenizationError, Tokenization> {
  const tokenization = yield* Tokenization
  return yield* tokenization.document(text)
})

/**
 * Counts a text's tokens with the provided tokenization service.
 *
 * **Example** (Counting tokens)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import { constant } from "effect/Function"
 * import { Tokenization, tokenCount } from "@beep/nlp-processing/Core/Tokenization"
 *
 * const nothingFound = Tokenization.of({
 *   document: constant(Effect.die("unused")),
 *   sentences: constant(Effect.succeed([])),
 *   tokenCount: constant(Effect.succeed(0)),
 *   tokenize: constant(Effect.succeed([]))
 * })
 * tokenCount("typed effects").pipe(Effect.provideService(Tokenization, nothingFound), Effect.runSync) // => 0
 * ```
 *
 * @category programs
 */
export const tokenCount = Effect.fn("Nlp.Core.Tokenization.tokenCount")(function* (
  text: string
): Effect.fn.Return<number, TokenizationError, Tokenization> {
  const tokenization = yield* Tokenization
  return yield* tokenization.tokenCount(text)
})
