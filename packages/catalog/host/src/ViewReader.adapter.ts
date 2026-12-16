/**
 * The table assistant's `ViewReader`, answered by a real model: over the catalog's `Answerer` port on OpenRouter.
 *
 * @packageDocumentation
 */

import * as Layer from "effect/Layer"

import { ViewReaderViaAnswerer } from "@inventory/catalog-domain/Assistant/ViewReader.memory"

import { AnswererOpenRouter } from "./Answerer.adapter.ts"

/**
 * `ViewReader` over OpenRouter: the model service's availability, and one structured answer held to `ViewCommand`.
 *
 * **Details**
 *
 * A model that cannot answer, or whose answer does not fit `ViewCommand`, fails `AiUnavailable` as the port says it,
 * so the assistant answers by the rules with the reason. The provider's own text is never passed on.
 *
 * @category layers
 */
export const ViewReaderOpenRouter = ViewReaderViaAnswerer.pipe(Layer.provide(AnswererOpenRouter))
