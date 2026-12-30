/**
 * What a page asks of the worker beyond its own answers: to keep a file already read, and to say why it refused.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as SecureRandom from "effect/crypto/SecureRandom"

import type { Draft, RefusedBecause } from "@inventory/catalog-local/Draft"
import { Command, Enrollment, Reply, Source } from "@inventory/catalog-local/Draft"
import type { LocalFile } from "@inventory/catalog-web/Reading/values/LocalFile.value"

import type { Owner } from "./Owner.browser.ts"
import { operation } from "./Owner.browser.ts"
import { OfflineRefusal } from "./values/OfflineRefusal.value.ts"

/**
 * Save a file the reader has read, a workbook or a CSV, as a new draft.
 *
 * @category programs
 */
export const stage = Effect.fn("Offline.stage")(function* (input: {
  readonly owner: Owner
  readonly file: Pick<LocalFile, "chunks" | "start">
}): Effect.fn.Return<O.Option<Draft>, OfflineRefusal> {
  const { chunks, start } = input.file
  const source = yield* Source.makeEffect({ id: SecureRandom.uuidV4Unsafe(), start, chunks }).pipe(
    Effect.mapError(OfflineRefusal.because("Storage"))
  )
  const { draft } = yield* input.owner.send(operation(Command.cases.Stage.make({ source })))
  return draft
})

/**
 * Hear the worker's own reason for each refusal until the page closes.
 *
 * @category programs
 */
export const hearRefusals = (input: {
  readonly enrollment: Enrollment
  readonly heard: (because: RefusedBecause) => void
}): void => {
  new BroadcastChannel(Enrollment.channel(input.enrollment)).onmessage = (event: MessageEvent<unknown>) =>
    Reply.decodeUnknownOption(event.data).pipe(
      O.filter(Reply.guards.Failed),
      O.map(({ because }) => input.heard(because))
    )
}
