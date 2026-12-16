/**
 * A backend that only tokenizes, the stand-in this package's tests compose, wrap and trace.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"

import type { BackendCapabilities, NLPBackendShape } from "@beep/nlp-processing/Backend/NLPBackend"

/**
 * The parts a stub backend is built from: what it says it can do, its name and its tokenizer.
 *
 * @category models
 */
export interface StubParts {
  readonly capabilities: BackendCapabilities
  readonly name: string
  readonly tokenize: NLPBackendShape["tokenize"]
}

/**
 * A backend that tokenizes with the given tokenizer and answers every other operation with nothing.
 *
 * @category constructors
 */
export const stubBackend = (parts: StubParts): NLPBackendShape => {
  const capabilities: NLPBackendShape["capabilities"] = parts.capabilities
  const extractEntities: NLPBackendShape["extractEntities"] = () => Effect.succeed([])
  const extractRelations: NLPBackendShape["extractRelations"] = () => Effect.succeed([])
  const lemmatize: NLPBackendShape["lemmatize"] = () => Effect.succeed([])
  const name: NLPBackendShape["name"] = parts.name
  const parseDependencies: NLPBackendShape["parseDependencies"] = () => Effect.succeed([])
  const posTag: NLPBackendShape["posTag"] = () => Effect.succeed([])
  const sentencize: NLPBackendShape["sentencize"] = () => Effect.succeed([])
  const tokenize: NLPBackendShape["tokenize"] = parts.tokenize
  return {
    capabilities,
    extractEntities,
    extractRelations,
    lemmatize,
    name,
    parseDependencies,
    posTag,
    sentencize,
    tokenize
  }
}
