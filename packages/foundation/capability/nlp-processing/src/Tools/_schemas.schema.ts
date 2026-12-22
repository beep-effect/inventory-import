/**
 * What the NLP tools hand back to an AI caller: tokens, sentences, keywords, entities, n-grams, corpus summaries and
 * statistics, and the structured failure every tool returns.
 *
 * **Details**
 *
 * Every model here is shared by more than one tool, so each tool publishes it under the same JSON Schema
 * identifier. A source span is a `Position` of `@beep/text/OffsetUnit`, counted in UTF-16 code units.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { UnitInterval } from "@beep/schema/UnitInterval"
import { Position } from "@beep/text/OffsetUnit"

import { BM25Norm } from "../Core/Vectorization.schema.ts"
import { $I } from "../internal/identity.ts"

// literal-case: the entity source words an AI tool caller reads in the tool's published JSON Schema
const AiEntitySource = LiteralKit(["builtin", "custom"]).pipe(
  $I.annotate("AiEntitySource", { description: "Source used to extract a named entity." })
)

/**
 * The phonetic encoding algorithms a tool can compare text with
 *
 * **Example** (Checking an algorithm name)
 *
 * ```ts
 * import { AiPhoneticAlgorithmKit } from "@beep/nlp-processing/Tools/_schemas"
 *
 * AiPhoneticAlgorithmKit.is.soundex("soundex") // => true
 * ```
 *
 * @see {@link AiPhoneticAlgorithmKit.Encoded} for the input alternatives `"soundex"` and `"phonetize"`
 * @category models
 */
// literal-case: the algorithm names an AI tool caller sends, as the phonetic library names them
export const AiPhoneticAlgorithmKit = LiteralKit(["soundex", "phonetize"]).pipe(
  $I.annotate("AiPhoneticAlgorithmKit", {
    description: "The phonetic encoding algorithms a tool can compare text with"
  })
)

export type AiPhoneticAlgorithmKit = typeof AiPhoneticAlgorithmKit.Type

export declare namespace AiPhoneticAlgorithmKit {
  /**
   * Encoded representation of {@link AiPhoneticAlgorithmKit}.
   *
   * @see {@link AiPhoneticAlgorithmKit} for the schema that distinguishes the cases `"soundex"` and `"phonetize"`
   * @category models
   */
  // literal-case: the algorithm names an AI tool caller sends
  export type Encoded = "soundex" | "phonetize"
}

/**
 * Phonetic encoding algorithm used to compare text
 *
 * **Example** (Checking an algorithm name)
 *
 * ```ts
 * import { AiPhoneticAlgorithm } from "@beep/nlp-processing/Tools/_schemas"
 *
 * AiPhoneticAlgorithm.is.phonetize("phonetize") // => true
 * ```
 *
 * @see {@link AiPhoneticAlgorithm.Encoded} for the input alternatives `"soundex"` and `"phonetize"`
 * @see {@link AiPhoneticAlgorithmKit} for the supported algorithm names
 * @category models
 */
export const AiPhoneticAlgorithm = AiPhoneticAlgorithmKit.pipe(
  $I.annotate("AiPhoneticAlgorithm", { description: "Phonetic encoding algorithm used to compare text" })
)

export type AiPhoneticAlgorithm = typeof AiPhoneticAlgorithm.Type

export declare namespace AiPhoneticAlgorithm {
  /**
   * Encoded representation of {@link AiPhoneticAlgorithm}.
   *
   * @see {@link AiPhoneticAlgorithm} for the schema that distinguishes the cases `"soundex"` and `"phonetize"`
   * @category models
   */
  // literal-case: the algorithm names an AI tool caller sends
  export type Encoded = "soundex" | "phonetize"
}

/**
 * A linguistic token with POS, lemma, stemming, and a UTF-16 source span
 *
 * **Details**
 *
 * The model keeps both linguistic annotations and source offsets so callers can map normalized NLP data back to the
 * original text.
 *
 * **Example** (Making an annotated token)
 *
 * ```ts
 * import { AiToken } from "@beep/nlp-processing/Tools/_schemas"
 * import { Position } from "@beep/text/OffsetUnit"
 *
 * const token = AiToken.make({
 *   isPunctuation: false,
 *   isStopWord: false,
 *   lemma: "quick",
 *   pos: "ADJ",
 *   span: Position.make({ unit: "Utf16CodeUnit", start: 1, end: 6 }),
 *   stem: "quick",
 *   text: "quick"
 * })
 * token.lemma // => "quick"
 * ```
 *
 * @see {@link AiToken.Encoded} for fields such as `isPunctuation` and `isStopWord`
 * @category models
 */
export class AiToken extends S.Opaque<AiToken, { readonly brand: unique symbol }>()(
  S.Struct({
    isPunctuation: S.Boolean.annotateKey({ description: "Whether the token represents punctuation." }),
    isStopWord: S.Boolean.annotateKey({ description: "Whether the token is a common stop word." }),
    lemma: S.String.annotateKey({ description: "Base or dictionary form of the token." }),
    pos: S.String.annotateKey({
      description: "Part-of-speech tag such as NOUN, VERB, or ADJ.",
      examples: ["NOUN", "VERB", "ADJ", "DET", "ADP"]
    }),
    span: Position.annotateKey({ description: "UTF-16 code-unit span of the token in the source text." }),
    stem: S.String.annotateKey({ description: "Stemmed form of the token." }),
    text: S.String.annotateKey({ description: "The token text as it appears in the source input." })
  }).pipe(
    $I.annotate("AiToken", {
      description: "A linguistic token with POS, lemma, stemming, and a UTF-16 source span"
    })
  )
) {}

export declare namespace AiToken {
  /**
   * Encoded representation of {@link AiToken}.
   *
   * @see {@link AiToken} for the schema that checks fields such as `isPunctuation` and `isStopWord`
   * @category models
   */
  export interface Encoded {
    readonly isPunctuation: boolean
    readonly isStopWord: boolean
    readonly lemma: string
    readonly pos: string
    readonly span: Position.Encoded
    readonly stem: string
    readonly text: string
  }
}

/**
 * Composite linguistic analysis of a text: counts, sentences, and annotated tokens
 *
 * **Details**
 *
 * The model bundles document-level counts, detected sentence texts, and the full annotated token stream so a single
 * tool call can return the data that tokenization, sentence, and statistics tools would otherwise produce.
 *
 * **Example** (Making an empty analysis)
 *
 * ```ts
 * import { AiAnalysis } from "@beep/nlp-processing/Tools/_schemas"
 *
 * const analysis = AiAnalysis.make({
 *   characterCount: 0,
 *   sentenceCount: 0,
 *   sentences: [],
 *   tokenCount: 0,
 *   tokens: [],
 *   wordCount: 0
 * })
 * analysis.tokenCount // => 0
 * ```
 *
 * @see {@link AiAnalysis.Encoded} for fields such as `characterCount` and `sentenceCount`
 * @see {@link AiToken} for the fields of each token
 * @category models
 */
export class AiAnalysis extends S.Opaque<AiAnalysis, { readonly brand: unique symbol }>()(
  S.Struct({
    characterCount: S.Natural.annotateKey({ description: "Character count of the analyzed text." }),
    sentenceCount: S.Natural.annotateKey({ description: "Number of detected sentences." }),
    sentences: S.Array(S.String).annotateKey({ description: "Detected sentence texts in document order." }),
    tokenCount: S.Natural.annotateKey({ description: "Number of tokens including punctuation." }),
    tokens: S.Array(AiToken).annotateKey({
      description: "Annotated tokens with POS, lemma, stem, and UTF-16 source spans."
    }),
    wordCount: S.Natural.annotateKey({
      description: "Approximate count of word-like tokens excluding punctuation."
    })
  }).pipe(
    $I.annotate("AiAnalysis", {
      description: "Composite linguistic analysis of a text: counts, sentences, and annotated tokens"
    })
  )
) {}

export declare namespace AiAnalysis {
  /**
   * Encoded representation of {@link AiAnalysis}.
   *
   * @see {@link AiAnalysis} for the schema that checks fields such as `characterCount` and `sentenceCount`
   * @category models
   */
  export interface Encoded {
    readonly characterCount: number
    readonly sentenceCount: number
    readonly sentences: ReadonlyArray<string>
    readonly tokenCount: number
    readonly tokens: ReadonlyArray<AiToken.Encoded>
    readonly wordCount: number
  }
}

/**
 * A sentence with token count and a UTF-16 source span
 *
 * **Details**
 *
 * Use this model when an NLP result needs sentence text plus enough metadata to preserve ordering and trace each
 * sentence back to the source document.
 *
 * **Example** (Making a sentence)
 *
 * ```ts
 * import { AiSentence } from "@beep/nlp-processing/Tools/_schemas"
 * import { Position } from "@beep/text/OffsetUnit"
 *
 * const sentence = AiSentence.make({
 *   index: 0,
 *   span: Position.make({ unit: "Utf16CodeUnit", start: 0, end: 12 }),
 *   text: "Hello world.",
 *   tokenCount: 3
 * })
 * sentence.tokenCount // => 3
 * ```
 *
 * @see {@link AiSentence.Encoded} for fields such as `index` and `span`
 * @category models
 */
export class AiSentence extends S.Opaque<AiSentence, { readonly brand: unique symbol }>()(
  S.Struct({
    index: S.Natural.annotateKey({ description: "Zero-based sentence index in the document." }),
    span: Position.annotateKey({ description: "UTF-16 code-unit span of the sentence in the source text." }),
    text: S.String.annotateKey({ description: "The sentence text." }),
    tokenCount: S.Natural.annotateKey({ description: "Number of tokens contained in the sentence." })
  }).pipe($I.annotate("AiSentence", { description: "A sentence with token count and a UTF-16 source span" }))
) {}

export declare namespace AiSentence {
  /**
   * Encoded representation of {@link AiSentence}.
   *
   * @see {@link AiSentence} for the schema that checks fields such as `index` and `span`
   * @category models
   */
  export interface Encoded {
    readonly index: number
    readonly span: Position.Encoded
    readonly text: string
    readonly tokenCount: number
  }
}

/**
 * A keyword term paired with its ranking score
 *
 * **Details**
 *
 * Higher scores represent stronger keyword relevance within the extraction result returned by `ExtractKeywords`.
 *
 * @see {@link AiKeyword.Encoded} for the `score` and `term` fields
 * @category models
 */
export class AiKeyword extends S.Opaque<AiKeyword, { readonly brand: unique symbol }>()(
  S.Struct({
    score: S.Finite.annotateKey({ description: "Keyword importance score." }),
    term: S.String.annotateKey({ description: "The extracted keyword term." })
  }).pipe($I.annotate("AiKeyword", { description: "A keyword term paired with its ranking score" }))
) {}

export declare namespace AiKeyword {
  /**
   * Encoded representation of {@link AiKeyword}.
   *
   * @see {@link AiKeyword} for the schema that checks the `score` and `term` fields
   * @category models
   */
  export interface Encoded {
    readonly score: number
    readonly term: string
  }
}

/**
 * High-level statistics describing a text document
 *
 * **Details**
 *
 * The counts are intended for routing and sizing decisions, such as deciding whether a text should be chunked before
 * retrieval or summarization.
 *
 * @see {@link AiDocumentStats.Encoded} for fields such as `avgSentenceLength` and `charCount`
 * @category models
 */
export class AiDocumentStats extends S.Opaque<AiDocumentStats, { readonly brand: unique symbol }>()(
  S.Struct({
    avgSentenceLength: S.Finite.annotateKey({ description: "Average number of word-like tokens per sentence." }),
    charCount: S.Natural.annotateKey({ description: "Character count of the input text." }),
    sentenceCount: S.Natural.annotateKey({ description: "Number of detected sentences." }),
    wordCount: S.Natural.annotateKey({
      description: "Approximate count of word-like tokens excluding punctuation."
    })
  }).pipe($I.annotate("AiDocumentStats", { description: "High-level statistics describing a text document" }))
) {}

export declare namespace AiDocumentStats {
  /**
   * Encoded representation of {@link AiDocumentStats}.
   *
   * @see {@link AiDocumentStats} for the schema that checks fields such as `avgSentenceLength` and `charCount`
   * @category models
   */
  export interface Encoded {
    readonly avgSentenceLength: number
    readonly charCount: number
    readonly sentenceCount: number
    readonly wordCount: number
  }
}

/**
 * A sentence-aligned chunk of text with boundary metadata
 *
 * **Details**
 *
 * Chunk boundaries are expressed in sentence indexes so callers can preserve document order and avoid slicing
 * through a sentence.
 *
 * @see {@link AiSentenceChunk.Encoded} for fields such as `charCount` and `endSentenceIndex`
 * @category models
 */
export class AiSentenceChunk extends S.Opaque<AiSentenceChunk, { readonly brand: unique symbol }>()(
  S.Struct({
    charCount: S.Natural.annotateKey({ description: "Character count of the chunk." }),
    endSentenceIndex: S.Natural.annotateKey({ description: "Inclusive sentence index where the chunk ends." }),
    sentenceCount: S.Natural.annotateKey({ description: "Number of sentences in the chunk." }),
    startSentenceIndex: S.Natural.annotateKey({ description: "Inclusive sentence index where the chunk starts." }),
    text: S.String.annotateKey({ description: "Chunk text built from one or more complete sentences." })
  }).pipe($I.annotate("AiSentenceChunk", { description: "A sentence-aligned chunk of text with boundary metadata" }))
) {}

export declare namespace AiSentenceChunk {
  /**
   * Encoded representation of {@link AiSentenceChunk}.
   *
   * @see {@link AiSentenceChunk} for the schema that checks fields such as `charCount` and `endSentenceIndex`
   * @category models
   */
  export interface Encoded {
    readonly charCount: number
    readonly endSentenceIndex: number
    readonly sentenceCount: number
    readonly startSentenceIndex: number
    readonly text: string
  }
}

/**
 * A ranked candidate entry for query-to-text relevance scoring
 *
 * **Details**
 *
 * The `index` points back to the caller-provided candidate array and `score` ranks the candidate relative to the
 * query.
 *
 * @see {@link AiRankedText.Encoded} for the `index` and `score` fields
 * @category models
 */
export class AiRankedText extends S.Opaque<AiRankedText, { readonly brand: unique symbol }>()(
  S.Struct({
    index: S.Natural.annotateKey({ description: "Index of the original input text in the candidate array." }),
    score: S.Finite.annotateKey({ description: "Relevance score where higher means more relevant." })
  }).pipe($I.annotate("AiRankedText", { description: "A ranked candidate entry for query-to-text relevance scoring" }))
) {}

export declare namespace AiRankedText {
  /**
   * Encoded representation of {@link AiRankedText}.
   *
   * @see {@link AiRankedText} for the schema that checks the `index` and `score` fields
   * @category models
   */
  export interface Encoded {
    readonly index: number
    readonly score: number
  }
}

/**
 * A named entity with a source span, token boundaries, and extraction source
 *
 * **Details**
 *
 * The model carries entity text, type labels, token boundaries, a UTF-16 source span, and whether the match came
 * from built-in or custom entity logic.
 *
 * **Example** (Making an extracted email)
 *
 * ```ts
 * import { AiEntity } from "@beep/nlp-processing/Tools/_schemas"
 * import { Position } from "@beep/text/OffsetUnit"
 *
 * const entity = AiEntity.make({
 *   endTokenIndex: 2,
 *   source: "builtin",
 *   span: Position.make({ unit: "Utf16CodeUnit", start: 4, end: 20 }),
 *   startTokenIndex: 1,
 *   type: "EMAIL",
 *   value: "john@example.com"
 * })
 * entity.type // => "EMAIL"
 * ```
 *
 * @see {@link AiEntity.Encoded} for fields such as `endTokenIndex` and `source`
 * @category models
 */
export class AiEntity extends S.Opaque<AiEntity, { readonly brand: unique symbol }>()(
  S.Struct({
    endTokenIndex: S.Natural.annotateKey({ description: "Inclusive token index where the entity ends." }),
    source: S.optionalKey(AiEntitySource).annotateKey({
      description: "Whether the entity came from built-in or custom matching."
    }),
    span: Position.annotateKey({ description: "UTF-16 code-unit span of the entity in the source text." }),
    startTokenIndex: S.Natural.annotateKey({ description: "Inclusive token index where the entity begins." }),
    type: S.String.annotateKey({ description: "Entity type label such as DATE, MONEY, EMAIL, or URL." }),
    value: S.String.annotateKey({ description: "The extracted entity text." })
  }).pipe(
    $I.annotate("AiEntity", {
      description: "A named entity with a source span, token boundaries, and extraction source"
    })
  )
) {}

export declare namespace AiEntity {
  /**
   * Encoded representation of {@link AiEntity}.
   *
   * @see {@link AiEntity} for the schema that checks fields such as `endTokenIndex` and `source`
   * @category models
   */
  export interface Encoded {
    readonly endTokenIndex: number
    // literal-case: the entity source words an AI tool caller reads
    readonly source?: "builtin" | "custom"
    readonly span: Position.Encoded
    readonly startTokenIndex: number
    readonly type: string
    readonly value: string
  }
}

/**
 * An n-gram value paired with its frequency count
 *
 * **Details**
 *
 * Use this model for entries returned by the `NGrams` tool in bag, edge, or set modes.
 *
 * @see {@link AiNGram.Encoded} for the `count` and `value` fields
 * @category models
 */
export class AiNGram extends S.Opaque<AiNGram, { readonly brand: unique symbol }>()(
  S.Struct({
    count: S.Natural.annotateKey({ description: "Number of occurrences for the n-gram." }),
    value: S.String.annotateKey({ description: "The n-gram string value." })
  }).pipe($I.annotate("AiNGram", { description: "An n-gram value paired with its frequency count" }))
) {}

export declare namespace AiNGram {
  /**
   * Encoded representation of {@link AiNGram}.
   *
   * @see {@link AiNGram} for the schema that checks the `count` and `value` fields
   * @category models
   */
  export interface Encoded {
    readonly count: number
    readonly value: string
  }
}

/**
 * Phonetic overlap details for two texts
 *
 * **Details**
 *
 * The code arrays show which phonetic keys were generated for each side and which keys contributed to the overlap
 * score.
 *
 * @see {@link AiPhoneticMatch.Encoded} for fields such as `algorithm` and `leftCodes`
 * @category models
 */
export class AiPhoneticMatch extends S.Opaque<AiPhoneticMatch, { readonly brand: unique symbol }>()(
  S.Struct({
    algorithm: AiPhoneticAlgorithm.annotateKey({ description: "The phonetic encoding algorithm that was used." }),
    leftCodes: S.Array(S.String).annotateKey({
      description: "Sorted unique phonetic codes derived from the first text."
    }),
    rightCodes: S.Array(S.String).annotateKey({
      description: "Sorted unique phonetic codes derived from the second text."
    }),
    score: UnitInterval.annotateKey({ description: "Jaccard overlap score over unique phonetic codes." }),
    sharedCodes: S.Array(S.String).annotateKey({ description: "Sorted phonetic codes that appear in both texts." })
  }).pipe($I.annotate("AiPhoneticMatch", { description: "Phonetic overlap details for two texts" }))
) {}

export declare namespace AiPhoneticMatch {
  /**
   * Encoded representation of {@link AiPhoneticMatch}.
   *
   * @see {@link AiPhoneticMatch} for the schema that checks fields such as `algorithm` and `leftCodes`
   * @category models
   */
  export interface Encoded {
    readonly algorithm: AiPhoneticAlgorithm.Encoded
    readonly leftCodes: ReadonlyArray<string>
    readonly rightCodes: ReadonlyArray<string>
    readonly score: number
    readonly sharedCodes: ReadonlyArray<string>
  }
}

/**
 * Structured AI tool failure with stable routing fields and retry metadata
 *
 * **Details**
 *
 * Tool implementations fail with this model for expected operational failures so AI clients can inspect the tool,
 * operation, stable reason, and retry hint without parsing logs or natural-language exception text.
 *
 * **Example** (Making a tool failure)
 *
 * ```ts
 * import { AiToolError } from "@beep/nlp-processing/Tools/_schemas"
 *
 * const failure = AiToolError.make({
 *   message: "Corpus not found",
 *   operation: "query",
 *   reason: "CorpusNotFound",
 *   retryable: false,
 *   toolName: "QueryCorpus"
 * })
 * failure.retryable // => false
 * ```
 *
 * @see {@link AiToolError.Encoded} for fields such as `message` and `operation`
 * @category models
 */
export class AiToolError extends S.Opaque<AiToolError, { readonly brand: unique symbol }>()(
  S.Struct({
    message: S.String.annotateKey({
      description: "Human-readable failure message safe to return to an AI tool caller."
    }),
    operation: S.String.annotateKey({ description: "Driver or tool operation that failed." }),
    reason: S.optionalKey(S.String).annotateKey({ description: "Stable failure category or driver error tag." }),
    retryable: S.Boolean.annotateKey({ description: "Whether retrying the same tool call may reasonably succeed." }),
    toolName: S.String.annotateKey({ description: "Name of the AI tool that returned the failure." })
  }).pipe(
    $I.annotate("AiToolError", {
      description: "Structured AI tool failure with stable routing fields and retry metadata"
    })
  )
) {}

export declare namespace AiToolError {
  /**
   * Encoded representation of {@link AiToolError}.
   *
   * @see {@link AiToolError} for the schema that checks fields such as `message` and `operation`
   * @category models
   */
  export interface Encoded {
    readonly message: string
    readonly operation: string
    readonly reason?: string
    readonly retryable: boolean
    readonly toolName: string
  }
}

/**
 * Resolved BM25 configuration values for a managed corpus
 *
 * **Details**
 *
 * The values reflect the configuration actually used by the corpus after defaults and caller overrides are applied.
 *
 * @see {@link AiCorpusConfig.Encoded} for fields such as `b` and `k`
 * @category models
 */
export class AiCorpusConfig extends S.Opaque<AiCorpusConfig, { readonly brand: unique symbol }>()(
  S.Struct({
    b: S.Finite.annotateKey({ description: "BM25 document length normalization parameter." }),
    k: S.Finite.annotateKey({ description: "BM25 inverse-document-frequency saturation parameter." }),
    k1: S.Finite.annotateKey({ description: "BM25 term-frequency saturation parameter." }),
    norm: BM25Norm.annotateKey({ description: "Vector normalization mode applied by the BM25 corpus." })
  }).pipe($I.annotate("AiCorpusConfig", { description: "Resolved BM25 configuration values for a managed corpus" }))
) {}

export declare namespace AiCorpusConfig {
  /**
   * Encoded representation of {@link AiCorpusConfig}.
   *
   * @see {@link AiCorpusConfig} for the schema that checks fields such as `b` and `k`
   * @category models
   */
  export interface Encoded {
    readonly b: number
    readonly k: number
    readonly k1: number
    readonly norm: BM25Norm.Encoded
  }
}

/**
 * Summary information describing a managed BM25 corpus session
 *
 * **Details**
 *
 * Returned by corpus creation and useful for confirming the stable corpus id, resolved BM25 config, current document
 * count, and vocabulary size.
 *
 * @see {@link AiCorpusSummary.Encoded} for fields such as `config` and `corpusId`
 * @see {@link AiCorpusConfig} for the settings used to build the corpus
 * @category models
 */
export class AiCorpusSummary extends S.Opaque<AiCorpusSummary, { readonly brand: unique symbol }>()(
  S.Struct({
    config: AiCorpusConfig,
    corpusId: S.String.annotateKey({ description: "Stable corpus identifier." }),
    createdAtMs: S.Finite.annotateKey({
      description: "Unix epoch timestamp in milliseconds when the corpus was created."
    }),
    documentCount: S.Natural.annotateKey({ description: "Number of learned documents currently in the corpus." }),
    vocabularySize: S.Natural.annotateKey({ description: "Number of unique normalized terms across the corpus." })
  }).pipe(
    $I.annotate("AiCorpusSummary", { description: "Summary information describing a managed BM25 corpus session" })
  )
) {}

export declare namespace AiCorpusSummary {
  /**
   * Encoded representation of {@link AiCorpusSummary}.
   *
   * @see {@link AiCorpusSummary} for the schema that checks fields such as `config` and `corpusId`
   * @category models
   */
  export interface Encoded {
    readonly config: AiCorpusConfig.Encoded
    readonly corpusId: string
    readonly createdAtMs: number
    readonly documentCount: number
    readonly vocabularySize: number
  }
}

/**
 * A ranked document returned from a corpus query
 *
 * **Details**
 *
 * The optional `text` field is present only when the query requested source text inclusion.
 *
 * @see {@link AiCorpusRankedDocument.Encoded} for fields such as `id` and `index`
 * @category models
 */
export class AiCorpusRankedDocument extends S.Opaque<AiCorpusRankedDocument, { readonly brand: unique symbol }>()(
  S.Struct({
    id: S.String.annotateKey({ description: "Document identifier." }),
    index: S.Natural.annotateKey({ description: "Zero-based index of the learned document inside the corpus." }),
    score: S.Finite.annotateKey({ description: "Similarity score assigned to the document." }),
    text: S.optionalKey(S.String).annotateKey({
      description: "Source document text when the caller requested text inclusion."
    })
  }).pipe($I.annotate("AiCorpusRankedDocument", { description: "A ranked document returned from a corpus query" }))
) {}

export declare namespace AiCorpusRankedDocument {
  /**
   * Encoded representation of {@link AiCorpusRankedDocument}.
   *
   * @see {@link AiCorpusRankedDocument} for the schema that checks fields such as `id` and `index`
   * @category models
   */
  export interface Encoded {
    readonly id: string
    readonly index: number
    readonly score: number
    readonly text?: string
  }
}

/**
 * An inverse document frequency entry for a corpus term
 *
 * **Details**
 *
 * IDF entries help explain why specific terms influence retrieval scores.
 *
 * @see {@link AiCorpusIdf.Encoded} for the `idf` and `term` fields
 * @category models
 */
export class AiCorpusIdf extends S.Opaque<AiCorpusIdf, { readonly brand: unique symbol }>()(
  S.Struct({
    idf: S.Finite.annotateKey({ description: "Inverse document frequency value for the term." }),
    term: S.String.annotateKey({ description: "Corpus term associated with the IDF value." })
  }).pipe($I.annotate("AiCorpusIdf", { description: "An inverse document frequency entry for a corpus term" }))
) {}

export declare namespace AiCorpusIdf {
  /**
   * Encoded representation of {@link AiCorpusIdf}.
   *
   * @see {@link AiCorpusIdf} for the schema that checks the `idf` and `term` fields
   * @category models
   */
  export interface Encoded {
    readonly idf: number
    readonly term: string
  }
}

/**
 * Shape metadata for the optional document-term matrix
 *
 * **Details**
 *
 * Rows correspond to learned documents and columns correspond to vocabulary terms in the matrix payload.
 *
 * @see {@link AiCorpusMatrixShape.Encoded} for the `cols` and `rows` fields
 * @category models
 */
export class AiCorpusMatrixShape extends S.Opaque<AiCorpusMatrixShape, { readonly brand: unique symbol }>()(
  S.Struct({
    cols: S.Natural.annotateKey({ description: "Number of columns in the document-term matrix." }),
    rows: S.Natural.annotateKey({ description: "Number of rows in the document-term matrix." })
  }).pipe($I.annotate("AiCorpusMatrixShape", { description: "Shape metadata for the optional document-term matrix" }))
) {}

export declare namespace AiCorpusMatrixShape {
  /**
   * Encoded representation of {@link AiCorpusMatrixShape}.
   *
   * @see {@link AiCorpusMatrixShape} for the schema that checks the `cols` and `rows` fields
   * @category models
   */
  export interface Encoded {
    readonly cols: number
    readonly rows: number
  }
}

/**
 * Detailed statistics for a managed corpus session
 *
 * **Details**
 *
 * Use this model for corpus inspection responses that may include vocabulary, IDF values, and the optional
 * document-term matrix.
 *
 * @see {@link AiCorpusStats.Encoded} for fields such as `averageDocumentLength` and `corpusId`
 * @see {@link AiCorpusMatrixShape} for the dimensions of the matrix
 * @see {@link AiCorpusIdf} for the inverse document frequencies
 * @category models
 */
export class AiCorpusStats extends S.Opaque<AiCorpusStats, { readonly brand: unique symbol }>()(
  S.Struct({
    averageDocumentLength: S.Finite.annotateKey({
      description: "Average normalized token count per learned document."
    }),
    corpusId: S.String.annotateKey({ description: "Stable corpus identifier." }),
    documentTermMatrix: S.optionalKey(
      S.Finite.pipe(S.Array, S.Array).annotateKey({
        description: "Optional document-term matrix, one row per learned document."
      })
    ),
    idfValues: S.optionalKey(
      S.Array(AiCorpusIdf).annotateKey({ description: "Optional IDF values sorted by descending score." })
    ),
    matrixShape: S.optionalKey(AiCorpusMatrixShape),
    terms: S.Array(S.String).annotateKey({ description: "Learned corpus vocabulary terms in vector order." }),
    totalDocuments: S.Natural.annotateKey({ description: "Number of learned documents currently in the corpus." }),
    vocabularySize: S.Natural.annotateKey({ description: "Number of unique normalized terms across the corpus." })
  }).pipe($I.annotate("AiCorpusStats", { description: "Detailed statistics for a managed corpus session" }))
) {}

export declare namespace AiCorpusStats {
  /**
   * Encoded representation of {@link AiCorpusStats}.
   *
   * @see {@link AiCorpusStats} for the schema that checks fields such as `averageDocumentLength` and `corpusId`
   * @category models
   */
  export interface Encoded {
    readonly averageDocumentLength: number
    readonly corpusId: string
    readonly documentTermMatrix?: ReadonlyArray<ReadonlyArray<number>>
    readonly idfValues?: ReadonlyArray<AiCorpusIdf.Encoded>
    readonly matrixShape?: AiCorpusMatrixShape.Encoded
    readonly terms: ReadonlyArray<string>
    readonly totalDocuments: number
    readonly vocabularySize: number
  }
}
