/**
 * The table assistant's `ViewReader` over the catalog's `Answerer` port: what the catalog in memory gives the
 * assistant on any of the port's twins, and what the host's adapter puts on the model service.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"

import { ViewCommand } from "@inventory/catalog-contract/Assistant/values/ViewCommand.value"
import { Invariant } from "@inventory/kernel/Invariant"

import { Answerer } from "../Answer/Answerer.port.ts"
import { viewQuestion } from "./ViewQuestion.rules.ts"
import type { ViewReaderShape } from "./ViewReader.port.ts"
import { ViewReader } from "./ViewReader.port.ts"
import { ViewReading } from "./values/ViewReading.value.ts"

/**
 * `ViewReader` over the `Answerer` port: the port's availability, and `viewQuestion`'s question answered as one
 * structured answer held to `ViewCommand`.
 *
 * **Details**
 *
 * A model that cannot answer, or whose answer does not fit `ViewCommand`, fails `AiUnavailable` as the port says it,
 * so the assistant answers by the rules with the reason. A request too long for the model is never sent: the
 * assistant answers it by the rules before it reads, so one that reaches here is a defect.
 *
 * @category layers
 */
export const ViewReaderViaAnswerer: Layer.Layer<ViewReader, never, Answerer> = Layer.effect(
  ViewReader,
  Effect.gen(function* () {
    const answerer = yield* Answerer
    const reader = readerFor({ answerer })
    const status: ViewReaderShape["status"] = reader.status
    const read: ViewReaderShape["read"] = reader.read
    return ViewReader.of({ status, read })
  })
)

/**
 * Bind the hosted item reads to a view request. Scripted readers may omit them.
 *
 * @category constructors
 */
export const readerFor = ({
  answerer,
  toolkit
}: {
  readonly answerer: Answerer["Service"]
  readonly toolkit?: Parameters<Answerer["Service"]["ask"]>[2]
}): ViewReaderShape => {
  const status: ViewReaderShape["status"] = answerer.status
  const read: ViewReaderShape["read"] = (request) =>
    viewQuestion(request).pipe(
      Effect.flatMap(
        O.match({
          onNone: () =>
            Effect.die(Invariant.make({ message: "ViewReader.read: the request is too long for the model" })),
          onSome: (question) => answerer.ask(question, ViewCommand, toolkit)
        })
      ),
      Effect.map(({ value, answeredBy }) => ViewReading.make({ command: value, answeredBy }))
    )
  return { status, read }
}
