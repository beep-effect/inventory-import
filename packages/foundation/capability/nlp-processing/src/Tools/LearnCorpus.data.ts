/**
 * The `LearnCorpus` tool: learns documents into an existing corpus session for incremental indexing.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import * as S from "effect/Schema"
import * as Tool from "effect/ai/Tool"

import { $I } from "../internal/identity.ts"
import { AiToolError } from "./_schemas.schema.ts"

class LearnCorpusDocument extends S.Opaque<LearnCorpusDocument, { readonly brand: unique symbol }>()(
  S.Struct({
    id: S.optionalKey(S.String.check(S.isMinLength(1))).annotateKey({ description: "The document's identifier" }),
    text: S.String.annotateKey({ description: "The document's text" })
  }).pipe($I.annotate("LearnCorpusDocument", { description: "One document to learn into a corpus session." }))
) {}

class LearnCorpusParameters extends S.Opaque<LearnCorpusParameters, { readonly brand: unique symbol }>()(
  S.Struct({
    corpusId: S.String.check(S.isMinLength(1)).annotateKey({
      description: "Corpus identifier returned by CreateCorpus"
    }),
    dedupeById: S.optionalKey(S.Boolean).annotateKey({
      description: "If true, skip incoming documents whose ids already exist in the corpus."
    }),
    documents: S.NonEmptyArray(LearnCorpusDocument).annotateKey({ description: "Documents to learn into the corpus" })
  }).pipe(
    $I.annotate("LearnCorpusParameters", {
      description: "Inputs required to incrementally learn documents into an existing corpus session."
    })
  )
) {}

class LearnCorpusSuccess extends S.Opaque<LearnCorpusSuccess, { readonly brand: unique symbol }>()(
  S.Struct({
    corpusId: S.String.annotateKey({ description: "The corpus learned into" }),
    learnedCount: S.Natural.annotateKey({ description: "Number of documents learned" }),
    reindexRequired: S.Boolean.annotateKey({ description: "Whether the corpus must be reindexed before a query" }),
    skippedCount: S.Natural.annotateKey({ description: "Number of documents skipped as duplicates" }),
    totalDocuments: S.Natural.annotateKey({ description: "Number of documents now in the corpus" }),
    vocabularySize: S.Natural.annotateKey({ description: "Number of unique normalized terms now in the corpus" })
  }).pipe(
    $I.annotate("LearnCorpusSuccess", { description: "Learning result summary for an incremental corpus update." })
  )
) {}

/**
 * The agent-facing tool contract for incrementally learning documents into an existing corpus session.
 *
 * **When to use**
 *
 * After `CreateCorpus`, to add searchable documents, optionally skipping duplicate document ids during repeated
 * ingestion.
 *
 * @category constants
 */
export const LearnCorpus = Tool.make("LearnCorpus", {
  description: "Learn one or more documents into an existing corpus session for incremental indexing.",
  failure: AiToolError,
  failureMode: "return",
  parameters: LearnCorpusParameters,
  success: S.toEncoded(LearnCorpusSuccess)
}).annotateMerge(
  Context.make(Tool.Readonly, false).pipe(
    Context.add(Tool.Destructive, false),
    Context.add(Tool.Idempotent, false),
    Context.add(Tool.OpenWorld, false)
  )
)
