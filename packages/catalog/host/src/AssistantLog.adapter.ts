/**
 * The table assistant's audit line, on D1.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"

import { D1 } from "@beep/d1/D1"
import type { D1Error } from "@beep/d1/D1Error"
import { Drizzle } from "@beep/d1/Drizzle"

import type { AssistantLogShape } from "@inventory/catalog-domain/Assistant/AssistantLog.port"
import { AssistantLog } from "@inventory/catalog-domain/Assistant/AssistantLog.port"

import { auditLine } from "./internal/auditLine.ts"
import { storageRefused } from "./internal/storage.ts"

/**
 * `AssistantLog` on D1: one insert into the audit trail.
 *
 * @category layers
 */
export const AssistantLogD1 = Layer.effect(
  AssistantLog,
  Effect.gen(function* () {
    const { run } = yield* D1
    const line = yield* auditLine
    const record: AssistantLogShape["record"] = Effect.fn("TableAssistant.item")(
      function* (entry: Parameters<AssistantLogShape["record"]>[0]): Effect.fn.Return<void, D1Error> {
        yield* run(line({ line: entry.line, fact: O.some(entry.fact) }))
      },
      storageRefused({ step: "AssistantLog.item", during: "Write" })
    )
    return AssistantLog.of({ record })
  })
).pipe(Layer.provide(Drizzle.layer))
