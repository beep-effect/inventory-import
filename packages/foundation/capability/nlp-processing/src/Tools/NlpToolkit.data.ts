/**
 * The driver-neutral NLP toolkit: every NLP tool in one stable order, and the Effect AI toolkit built from them.
 *
 * @packageDocumentation
 */

import * as Toolkit from "effect/ai/Toolkit"

import { Analyze } from "./Analyze.data.ts"
import { BagOfWords } from "./BagOfWords.data.ts"
import { BowCosineSimilarity } from "./BowCosineSimilarity.data.ts"
import { ChunkBySentences } from "./ChunkBySentences.data.ts"
import { CorpusStats } from "./CorpusStats.data.ts"
import { CreateCorpus } from "./CreateCorpus.data.ts"
import { DeleteCorpus } from "./DeleteCorpus.data.ts"
import { DocumentStats } from "./DocumentStats.data.ts"
import { ExtractEntities } from "./ExtractEntities.data.ts"
import { ExtractKeywords } from "./ExtractKeywords.data.ts"
import { LearnCorpus } from "./LearnCorpus.data.ts"
import { LearnCustomEntities } from "./LearnCustomEntities.data.ts"
import { NGrams } from "./NGrams.data.ts"
import { Paragraphize } from "./Paragraphize.data.ts"
import { PhoneticMatch } from "./PhoneticMatch.data.ts"
import { QueryCorpus } from "./QueryCorpus.data.ts"
import { RankByRelevance } from "./RankByRelevance.data.ts"
import { RemoveStopWords } from "./RemoveStopWords.data.ts"
import { Sentences } from "./Sentences.data.ts"
import { Stem } from "./Stem.data.ts"
import { TextSimilarity } from "./TextSimilarity.data.ts"
import { Tokenize } from "./Tokenize.data.ts"
import { TransformText } from "./TransformText.data.ts"
import { TverskySimilarity } from "./TverskySimilarity.data.ts"
import { WordCount } from "./WordCount.data.ts"

type NlpToolList = readonly [
  typeof Analyze,
  typeof BagOfWords,
  typeof BowCosineSimilarity,
  typeof ChunkBySentences,
  typeof CorpusStats,
  typeof CreateCorpus,
  typeof DeleteCorpus,
  typeof DocumentStats,
  typeof ExtractEntities,
  typeof ExtractKeywords,
  typeof LearnCorpus,
  typeof LearnCustomEntities,
  typeof NGrams,
  typeof Paragraphize,
  typeof PhoneticMatch,
  typeof QueryCorpus,
  typeof RankByRelevance,
  typeof RemoveStopWords,
  typeof Sentences,
  typeof Stem,
  typeof TextSimilarity,
  typeof Tokenize,
  typeof TransformText,
  typeof TverskySimilarity,
  typeof WordCount
]

type NlpToolkitTools = Toolkit.ToolsByName<NlpToolList>

/**
 * Every NLP tool in its one stable order, used to build the toolkit and the export adapters.
 *
 * **Details**
 *
 * The order is stable for export adapters that present tools to runtimes outside Effect, and for agents that inspect
 * the available NLP surface.
 *
 * **Example** (Count the tools)
 *
 * ```ts
 * import { NlpTools } from "@beep/nlp-processing/Tools/NlpToolkit"
 *
 * NlpTools.length
 * // => 25
 * ```
 *
 * @category constants
 */
export const NlpTools: NlpToolList = [
  Analyze,
  BagOfWords,
  BowCosineSimilarity,
  ChunkBySentences,
  CorpusStats,
  CreateCorpus,
  DeleteCorpus,
  DocumentStats,
  ExtractEntities,
  ExtractKeywords,
  LearnCorpus,
  LearnCustomEntities,
  NGrams,
  Paragraphize,
  PhoneticMatch,
  QueryCorpus,
  RankByRelevance,
  RemoveStopWords,
  Sentences,
  Stem,
  TextSimilarity,
  Tokenize,
  TransformText,
  TverskySimilarity,
  WordCount
]

/**
 * The Effect AI toolkit holding the whole NLP tool surface.
 *
 * **Details**
 *
 * A driver provides the handler layer for this contract (`@beep/wink` provides a wink-backed one).
 *
 * **Example** (Find a tool by name)
 *
 * ```ts
 * import { NlpToolkit } from "@beep/nlp-processing/Tools/NlpToolkit"
 *
 * NlpToolkit.tools.Tokenize.name
 * // => "Tokenize"
 * ```
 *
 * @category constants
 */
export const NlpToolkit: Toolkit.Toolkit<NlpToolkitTools> = Toolkit.make(...NlpTools)
