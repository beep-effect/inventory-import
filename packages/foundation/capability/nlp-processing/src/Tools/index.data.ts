/**
 * Every NLP AI tool, its result schemas, the toolkit and the positional export, under the names their own modules
 * give them.
 *
 * @packageDocumentation
 */

import { Analyze as AnalyzeSource } from "./Analyze.data.ts"
import { BagOfWords as BagOfWordsSource } from "./BagOfWords.data.ts"
import { BowCosineSimilarity as BowCosineSimilaritySource } from "./BowCosineSimilarity.data.ts"
import { ChunkBySentences as ChunkBySentencesSource } from "./ChunkBySentences.data.ts"
import { CorpusStats as CorpusStatsSource } from "./CorpusStats.data.ts"
import { CreateCorpus as CreateCorpusSource } from "./CreateCorpus.data.ts"
import { DeleteCorpus as DeleteCorpusSource } from "./DeleteCorpus.data.ts"
import { DocumentStats as DocumentStatsSource } from "./DocumentStats.data.ts"
import { ExtractEntities as ExtractEntitiesSource } from "./ExtractEntities.data.ts"
import { ExtractKeywords as ExtractKeywordsSource } from "./ExtractKeywords.data.ts"
import { LearnCorpus as LearnCorpusSource } from "./LearnCorpus.data.ts"
import { LearnCustomEntities as LearnCustomEntitiesSource } from "./LearnCustomEntities.data.ts"
import { NGrams as NGramsSource } from "./NGrams.data.ts"
import { NlpToolkit as NlpToolkitSource, NlpTools as NlpToolsSource } from "./NlpToolkit.data.ts"
import { Paragraphize as ParagraphizeSource } from "./Paragraphize.data.ts"
import { PhoneticMatch as PhoneticMatchSource } from "./PhoneticMatch.data.ts"
import { QueryCorpus as QueryCorpusSource } from "./QueryCorpus.data.ts"
import { RankByRelevance as RankByRelevanceSource } from "./RankByRelevance.data.ts"
import { RemoveStopWords as RemoveStopWordsSource } from "./RemoveStopWords.data.ts"
import { Sentences as SentencesSource } from "./Sentences.data.ts"
import { Stem as StemSource } from "./Stem.data.ts"
import { TextSimilarity as TextSimilaritySource } from "./TextSimilarity.data.ts"
import { Tokenize as TokenizeSource } from "./Tokenize.data.ts"
import { exportTools as exportToolsSource } from "./ToolExport.ts"
import { TransformText as TransformTextSource } from "./TransformText.data.ts"
import { TverskySimilarity as TverskySimilaritySource } from "./TverskySimilarity.data.ts"
import { WordCount as WordCountSource } from "./WordCount.data.ts"
import {
  AiAnalysis as AiAnalysisSource,
  AiCorpusConfig as AiCorpusConfigSource,
  AiCorpusIdf as AiCorpusIdfSource,
  AiCorpusMatrixShape as AiCorpusMatrixShapeSource,
  AiCorpusRankedDocument as AiCorpusRankedDocumentSource,
  AiCorpusStats as AiCorpusStatsSource,
  AiCorpusSummary as AiCorpusSummarySource,
  AiDocumentStats as AiDocumentStatsSource,
  AiEntity as AiEntitySource,
  AiKeyword as AiKeywordSource,
  AiNGram as AiNGramSource,
  AiPhoneticMatch as AiPhoneticMatchSource,
  AiRankedText as AiRankedTextSource,
  AiSentence as AiSentenceSource,
  AiSentenceChunk as AiSentenceChunkSource,
  AiToken as AiTokenSource,
  AiToolError as AiToolErrorSource
} from "./_schemas.schema.ts"

/**
 * The `AiAnalysis` result schema of `./_schemas`, under the same name.
 *
 * @category models
 */
export const AiAnalysis: typeof AiAnalysisSource = AiAnalysisSource

/**
 * The `AiCorpusConfig` result schema of `./_schemas`, under the same name.
 *
 * @category models
 */
export const AiCorpusConfig: typeof AiCorpusConfigSource = AiCorpusConfigSource

/**
 * The `AiCorpusIdf` result schema of `./_schemas`, under the same name.
 *
 * @category models
 */
export const AiCorpusIdf: typeof AiCorpusIdfSource = AiCorpusIdfSource

/**
 * The `AiCorpusMatrixShape` result schema of `./_schemas`, under the same name.
 *
 * @category models
 */
export const AiCorpusMatrixShape: typeof AiCorpusMatrixShapeSource = AiCorpusMatrixShapeSource

/**
 * The `AiCorpusRankedDocument` result schema of `./_schemas`, under the same name.
 *
 * @category models
 */
export const AiCorpusRankedDocument: typeof AiCorpusRankedDocumentSource = AiCorpusRankedDocumentSource

/**
 * The `AiCorpusStats` result schema of `./_schemas`, under the same name.
 *
 * @category models
 */
export const AiCorpusStats: typeof AiCorpusStatsSource = AiCorpusStatsSource

/**
 * The `AiCorpusSummary` result schema of `./_schemas`, under the same name.
 *
 * @category models
 */
export const AiCorpusSummary: typeof AiCorpusSummarySource = AiCorpusSummarySource

/**
 * The `AiDocumentStats` result schema of `./_schemas`, under the same name.
 *
 * @category models
 */
export const AiDocumentStats: typeof AiDocumentStatsSource = AiDocumentStatsSource

/**
 * The `AiEntity` result schema of `./_schemas`, under the same name.
 *
 * @category models
 */
export const AiEntity: typeof AiEntitySource = AiEntitySource

/**
 * The `AiKeyword` result schema of `./_schemas`, under the same name.
 *
 * @category models
 */
export const AiKeyword: typeof AiKeywordSource = AiKeywordSource

/**
 * The `AiNGram` result schema of `./_schemas`, under the same name.
 *
 * @category models
 */
export const AiNGram: typeof AiNGramSource = AiNGramSource

/**
 * The `AiPhoneticMatch` result schema of `./_schemas`, under the same name.
 *
 * @category models
 */
export const AiPhoneticMatch: typeof AiPhoneticMatchSource = AiPhoneticMatchSource

/**
 * The `AiRankedText` result schema of `./_schemas`, under the same name.
 *
 * @category models
 */
export const AiRankedText: typeof AiRankedTextSource = AiRankedTextSource

/**
 * The `AiSentence` result schema of `./_schemas`, under the same name.
 *
 * @category models
 */
export const AiSentence: typeof AiSentenceSource = AiSentenceSource

/**
 * The `AiSentenceChunk` result schema of `./_schemas`, under the same name.
 *
 * @category models
 */
export const AiSentenceChunk: typeof AiSentenceChunkSource = AiSentenceChunkSource

/**
 * The `AiToken` result schema of `./_schemas`, under the same name.
 *
 * @category models
 */
export const AiToken: typeof AiTokenSource = AiTokenSource

/**
 * The `AiToolError` result schema of `./_schemas`, under the same name.
 *
 * @category models
 */
export const AiToolError: typeof AiToolErrorSource = AiToolErrorSource

/**
 * The `Analyze` tool, under the same name.
 *
 * @category constants
 */
export const Analyze: typeof AnalyzeSource = AnalyzeSource

/**
 * The `BagOfWords` tool, under the same name.
 *
 * @category constants
 */
export const BagOfWords: typeof BagOfWordsSource = BagOfWordsSource

/**
 * The `BowCosineSimilarity` tool, under the same name.
 *
 * @category constants
 */
export const BowCosineSimilarity: typeof BowCosineSimilaritySource = BowCosineSimilaritySource

/**
 * The `ChunkBySentences` tool, under the same name.
 *
 * @category constants
 */
export const ChunkBySentences: typeof ChunkBySentencesSource = ChunkBySentencesSource

/**
 * The `CorpusStats` tool, under the same name.
 *
 * @category constants
 */
export const CorpusStats: typeof CorpusStatsSource = CorpusStatsSource

/**
 * The `CreateCorpus` tool, under the same name.
 *
 * @category constants
 */
export const CreateCorpus: typeof CreateCorpusSource = CreateCorpusSource

/**
 * The `DeleteCorpus` tool, under the same name.
 *
 * @category constants
 */
export const DeleteCorpus: typeof DeleteCorpusSource = DeleteCorpusSource

/**
 * The `DocumentStats` tool, under the same name.
 *
 * @category constants
 */
export const DocumentStats: typeof DocumentStatsSource = DocumentStatsSource

/**
 * The `ExtractEntities` tool, under the same name.
 *
 * @category constants
 */
export const ExtractEntities: typeof ExtractEntitiesSource = ExtractEntitiesSource

/**
 * The `ExtractKeywords` tool, under the same name.
 *
 * @category constants
 */
export const ExtractKeywords: typeof ExtractKeywordsSource = ExtractKeywordsSource

/**
 * The `LearnCorpus` tool, under the same name.
 *
 * @category constants
 */
export const LearnCorpus: typeof LearnCorpusSource = LearnCorpusSource

/**
 * The `LearnCustomEntities` tool, under the same name.
 *
 * @category constants
 */
export const LearnCustomEntities: typeof LearnCustomEntitiesSource = LearnCustomEntitiesSource

/**
 * The `NGrams` tool, under the same name.
 *
 * @category constants
 */
export const NGrams: typeof NGramsSource = NGramsSource

/**
 * The `Paragraphize` tool, under the same name.
 *
 * @category constants
 */
export const Paragraphize: typeof ParagraphizeSource = ParagraphizeSource

/**
 * The `PhoneticMatch` tool, under the same name.
 *
 * @category constants
 */
export const PhoneticMatch: typeof PhoneticMatchSource = PhoneticMatchSource

/**
 * The `QueryCorpus` tool, under the same name.
 *
 * @category constants
 */
export const QueryCorpus: typeof QueryCorpusSource = QueryCorpusSource

/**
 * The `RankByRelevance` tool, under the same name.
 *
 * @category constants
 */
export const RankByRelevance: typeof RankByRelevanceSource = RankByRelevanceSource

/**
 * The `RemoveStopWords` tool, under the same name.
 *
 * @category constants
 */
export const RemoveStopWords: typeof RemoveStopWordsSource = RemoveStopWordsSource

/**
 * The `Sentences` tool, under the same name.
 *
 * @category constants
 */
export const Sentences: typeof SentencesSource = SentencesSource

/**
 * The `Stem` tool, under the same name.
 *
 * @category constants
 */
export const Stem: typeof StemSource = StemSource

/**
 * The `TextSimilarity` tool, under the same name.
 *
 * @category constants
 */
export const TextSimilarity: typeof TextSimilaritySource = TextSimilaritySource

/**
 * The `Tokenize` tool, under the same name.
 *
 * @category constants
 */
export const Tokenize: typeof TokenizeSource = TokenizeSource

/**
 * The `TransformText` tool, under the same name.
 *
 * @category constants
 */
export const TransformText: typeof TransformTextSource = TransformTextSource

/**
 * The `TverskySimilarity` tool, under the same name.
 *
 * @category constants
 */
export const TverskySimilarity: typeof TverskySimilaritySource = TverskySimilaritySource

/**
 * The `WordCount` tool, under the same name.
 *
 * @category constants
 */
export const WordCount: typeof WordCountSource = WordCountSource

/**
 * The toolkit of every NLP tool, under the same name.
 *
 * @category constants
 */
export const NlpToolkit: typeof NlpToolkitSource = NlpToolkitSource

/**
 * Every NLP tool in toolkit order, under the same name.
 *
 * @category constants
 */
export const NlpTools: typeof NlpToolsSource = NlpToolsSource

/**
 * The positional export of every NLP tool, under its own name.
 *
 * @category programs
 */
export const exportTools: typeof exportToolsSource = exportToolsSource
