/**
 * The model the table assistant asks, as the assistant needs it: whether one can be asked, and one reading of a
 * person's words as changes to their view of a table. Which provider answers, and what it is told, is behind the
 * port (`ViewReaderViaAnswerer`, `ViewReaderOpenRouter`). The one thing not to break: a model that cannot answer, or
 * whose answer does not fit, fails `AiUnavailable`, so the assistant answers by the rules and says why.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import type * as Effect from "effect/Effect"

import type { AiUnavailable } from "@inventory/catalog-contract/Answer/AiUnavailable.rejection"
import type { ViewRequest } from "@inventory/catalog-contract/Assistant/View.payload"

import { $I } from "../internal/identity.ts"
import type { ModelAvailability } from "../values/ModelAvailability.value.ts"
import type { ViewReading } from "./values/ViewReading.value.ts"

/**
 * What the table assistant's model does: say whether it can be asked, and read one request.
 *
 * @category services
 */
export interface ViewReaderShape {
  /** Whether a model can be asked now, so a call is taken from the day's allowance only when one will be made. */
  readonly status: ModelAvailability
  /**
   * The request's words read as changes to the view, with the model that answered. The question is
   * `viewQuestion`'s, and the caller asks it first: a request it answers `None` (too long for the model) is answered
   * by the rules and never read here, and one read anyway is a defect. A model that cannot answer, or whose answer
   * does not fit `ViewCommand`, is an `AiUnavailable`.
   */
  readonly read: (request: ViewRequest) => Effect.Effect<ViewReading, AiUnavailable>
}

/**
 * The model the table assistant asks: it proposes changes to a person's view and never writes.
 *
 * @category services
 */
export class ViewReader extends Context.Service<ViewReader, ViewReaderShape>()($I.id("ViewReader")) {}
