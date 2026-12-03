/**
 * The redactor capture runs with. Until the redactor of secret formats is built, capture keeps the bytes as read and
 * counts nothing: the outbox is on the machine and nothing leaves it. The one thing not to break: nothing sends an
 * outbox written under this layer.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"

import type { RedactorShape } from "@beep/agent-record-model/Redactor"
import { Redacted, Redactor } from "@beep/agent-record-model/Redactor"

/**
 * A redactor that replaces nothing, for an outbox that stays on the machine.
 *
 * @category constructors
 */
export const redactorKeepsAll: RedactorShape = Redactor.of({
  redact: Effect.fn("Redactor.redact")((bytes: Uint8Array) => Effect.succeed(Redacted.make({ bytes, redactions: [] })))
})
