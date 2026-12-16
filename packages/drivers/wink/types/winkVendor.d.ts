/**
 * The shapes the services read three wink modules through: the BM25 vectorizer and the similarity helpers of
 * `wink-nlp`, named by their files, and `wink-nlp-utils`, which ships no types. The services import each one's
 * default export. The helpers' term sets are typed by what the similarity reads of them (a size, a membership test
 * and a walk), so the service hands it an immutable set.
 *
 * @packageDocumentation
 */

declare module "wink-nlp/utilities/bm25-vectorizer.js" {
  export type BM25Accessor<T> = (...args: ReadonlyArray<never>) => T

  export interface BM25DocumentView {
    readonly out: <T>(accessor: BM25Accessor<T>) => T
  }

  export interface BM25VectorizerInstance {
    readonly bowOf: (tokens: Array<string>, processOov?: boolean) => Record<string, number>
    readonly doc: (index: number) => BM25DocumentView
    readonly learn: (tokens: Array<string>) => void
    readonly out: <T>(accessor: BM25Accessor<T>) => T
    readonly vectorOf: (tokens: Array<string>) => Array<number>
  }

  export interface BM25VectorizerConfig {
    readonly b?: number
    readonly k?: number
    readonly k1?: number
    readonly norm?: "none" | "l1" | "l2"
  }

  export type BM25VectorizerFactory = (config?: BM25VectorizerConfig) => BM25VectorizerInstance

  const bm25Vectorizer: BM25VectorizerFactory
  export default bm25Vectorizer
}

declare module "wink-nlp/utilities/similarity.js" {
  export interface TermSet {
    readonly size: number
    readonly has: (element: string) => boolean
    readonly forEach: (visit: (element: string) => void) => void
  }

  export interface SimilarityHelpers {
    readonly bow: {
      readonly cosine: (left: Record<string, number>, right: Record<string, number>) => number
    }
    readonly set: {
      readonly tversky: (left: TermSet, right: TermSet, alpha: number, beta: number) => number
    }
    readonly vector: {
      readonly cosine: (left: ReadonlyArray<number>, right: ReadonlyArray<number>) => number
    }
  }

  const similarity: SimilarityHelpers
  export default similarity
}

declare module "wink-nlp-utils" {
  export interface StringHelpers {
    readonly bagOfNGrams: (text: string, size: number) => Record<string, number>
    readonly edgeNGrams: (text: string, size: number) => ReadonlyArray<string>
    readonly lowerCase: (text: string) => string
    readonly removeElisions: (text: string) => string
    readonly removeExtraSpaces: (text: string) => string
    readonly removeHTMLTags: (text: string) => string
    readonly removePunctuations: (text: string) => string
    readonly removeSplChars: (text: string) => string
    readonly retainAlphaNums: (text: string) => string
    readonly sentences: (text: string) => ReadonlyArray<string>
    readonly setOfNGrams: (text: string, size: number) => Iterable<string>
    readonly trim: (text: string) => string
    readonly upperCase: (text: string) => string
  }

  export interface TokenHelpers {
    readonly phonetize: (tokens: ReadonlyArray<string>) => ReadonlyArray<string>
    readonly soundex: (tokens: ReadonlyArray<string>) => ReadonlyArray<string>
  }

  export interface WinkNlpUtils {
    readonly string: StringHelpers
    readonly tokens: TokenHelpers
  }

  const winkNlpUtils: WinkNlpUtils
  export default winkNlpUtils
}
